import { DurableObject } from 'cloudflare:workers'
import type { Env } from './env'
import { LIMITS } from './protocol'
import type { Rec, View } from './protocol'
import type { Game, Rules } from './rules'

interface Tag { seat: 0 | 1 | -1; name: string }
export interface Setup { code: string; clock: Rec['clock']; paired: boolean; seats: Rec['seats'] }

/**
 * One game between two people. The server owns the position and the clock: a
 * client can only ask for a move, and an illegal one is refused.
 */
export function tableClass(rules: Rules) {
  return class Table extends DurableObject<Env> {
    rec: Rec | null = null
    game: Game | null = null
    buckets = new Map<WebSocket, { n: number; at: number }>()

    constructor(ctx: DurableObjectState, env: Env) {
      super(ctx, env)
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
      ctx.blockConcurrencyWhile(async () => {
        this.rec = (await ctx.storage.get<Rec>('rec')) ?? null
        if (this.rec) this.game = rules.load(this.rec.moves)
      })
    }

    async open(s: Setup): Promise<boolean> {
      if (this.rec) return false
      const base = s.clock?.base ?? 0
      this.rec = { ...s, moves: [], left: [base, base], since: null, offer: null, over: null, again: [false, false], round: 1, touched: Date.now() }
      this.game = rules.load([])
      await this.save()
      return true
    }

    async info() {
      const r = this.rec
      if (!r) return null
      return { code: r.code, open: r.seats.filter(s => !s).length, moves: r.moves.length, over: r.over, names: r.seats.map(s => s?.name ?? null) }
    }

    /** `id` is a hash of the player's secret, worked out by the Worker. */
    async fetch(req: Request): Promise<Response> {
      const r = this.rec
      if (!r) return new Response('No such table', { status: 404 })
      const { id, name, watch } = JSON.parse(req.headers.get('x-join') ?? '{}') as { id: string; name: string; watch: boolean }
      let seat: number = r.seats.findIndex(s => s?.id === id)
      if (seat < 0 && !watch) {
        seat = r.seats.findIndex(s => !s)
        if (seat >= 0) { r.seats[seat] = { id, name }; await this.save() }
      }
      if (seat >= 0) {
        r.seats[seat]!.name = name
        const mine = this.ctx.getWebSockets(`s${seat}`)
        if (mine.length >= LIMITS.socketsPerSeat) mine[0].close(4000, 'opened somewhere else')
      } else if (this.ctx.getWebSockets('watch').length >= LIMITS.watchers) return new Response('This table is full', { status: 429 })
      const [a, b] = Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(b, [seat < 0 ? 'watch' : `s${seat}`])
      b.serializeAttachment({ seat, name } as Tag)
      this.tell()
      return new Response(null, { status: 101, webSocket: a })
    }

    async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
      if (typeof raw !== 'string' || raw.length > LIMITS.messageBytes) return ws.close(1009, 'message too large')
      const now = Date.now()
      const k = this.buckets.get(ws) ?? { n: LIMITS.burst, at: now }
      k.n = Math.min(LIMITS.burst, k.n + ((now - k.at) / 1000) * LIMITS.perSecond) - 1
      k.at = now
      this.buckets.set(ws, k)
      if (k.n < 0) return ws.close(1008, 'too many messages')
      let m: { t?: unknown; m?: unknown; n?: unknown; i?: unknown }
      try { m = JSON.parse(raw) } catch { return ws.close(1007, 'not JSON') }
      const { seat } = ws.deserializeAttachment() as Tag
      const r = this.rec
      const g = this.game
      if (!r || !g || seat < 0 || !m || typeof m !== 'object') return
      const me = seat as 0 | 1
      const you = (1 - me) as 0 | 1
      if (m.t === 'say') {
        const i = Number(m.i)
        if (Number.isInteger(i) && i >= 0 && i < 6) this.send(JSON.stringify({ t: 'say', from: me, i }))
        return
      }
      if (r.over) {
        if (m.t !== 'again') return
        r.again[me] = true
        if (r.again[0] && r.again[1]) {
          // Sides swap on a rematch, so every socket changes seat too.
          r.seats = [r.seats[1], r.seats[0]]
          const base = r.clock?.base ?? 0
          Object.assign(r, { moves: [], left: [base, base], since: null, offer: null, over: null, again: [false, false], round: r.round + 1 })
          this.game = rules.load([])
          for (const s of this.ctx.getWebSockets()) {
            const t = s.deserializeAttachment() as Tag
            if (t.seat >= 0) s.serializeAttachment({ ...t, seat: 1 - t.seat })
          }
        }
      } else if (m.t === 'move') {
        if (!r.seats[0] || !r.seats[1]) return this.refuse(ws, 'Wait for the other player.')
        if (m.n !== r.moves.length || g.turn() !== me) return this.refuse(ws, 'It is not your turn.')
        if (this.flag(now)) { await this.save(); return this.tell() }
        const done = typeof m.m === 'string' && m.m.length <= rules.maxMove ? g.play(m.m) : null
        if (!done) return this.refuse(ws, 'That move is not legal.')
        if (r.clock && r.since !== null) r.left[me] += r.clock.inc - (now - r.since)
        r.moves = g.moves.slice()
        // Nobody loses time before both players have made a move.
        r.since = r.clock && r.moves.length >= 2 ? now : null
        // A move turns down an offer from the other side.
        if (r.offer === you) r.offer = null
        const end = g.result()
        if (end) this.finish(end)
      } else if (m.t === 'resign') {
        if (!r.seats[you]) return
        this.finish(r.moves.length < 2 ? { winner: null, why: 'called off' } : { winner: you, why: 'resigned' })
      } else if (m.t === 'draw') {
        if (r.offer === you) this.finish({ winner: null, why: 'agreed' })
        else r.offer = me
      } else if (m.t === 'no') r.offer = null
      else return
      r.touched = now
      await this.save()
      this.tell()
    }

    async webSocketClose(ws: WebSocket) { this.buckets.delete(ws); this.tell(ws) }
    async webSocketError(ws: WebSocket) { this.buckets.delete(ws); this.tell(ws) }

    async alarm() {
      const r = this.rec
      if (!r) return
      const now = Date.now()
      if (this.flag(now)) { await this.save(); return this.tell() }
      if (!r.over && r.paired && r.moves.length < 2 && now - r.touched >= LIMITS.noShowMs) {
        this.finish({ winner: null, why: 'called off' })
        await this.save()
        return this.tell()
      }
      if (now >= r.touched + this.keepFor()) {
        for (const s of this.ctx.getWebSockets()) s.close(4001, 'this table has closed')
        this.rec = this.game = null
        await this.ctx.storage.deleteAlarm()
        await this.ctx.storage.deleteAll()
        return
      }
      await this.schedule()
    }

    keepFor() {
      const r = this.rec!
      return r.over ? LIMITS.finishedMs : r.moves.length ? LIMITS.idleMs : LIMITS.unstartedMs
    }
    finish(over: NonNullable<Rec['over']>) {
      const r = this.rec!
      if (r.clock && r.since !== null) {
        const t = this.game!.turn()
        r.left[t] = Math.max(0, r.left[t] - (Date.now() - r.since))
      }
      r.over = over
      r.since = null
      r.offer = null
    }
    /** Ends the game if the side to move has run out of time. */
    flag(now: number): boolean {
      const r = this.rec!
      if (!r.clock || r.since === null || r.over) return false
      const t = this.game!.turn()
      if (r.left[t] - (now - r.since) > 0) return false
      const w = (1 - t) as 0 | 1
      this.finish(this.game!.canWin(w) ? { winner: w, why: 'time' } : { winner: null, why: 'time, not enough pieces' })
      return true
    }
    async save() {
      await this.ctx.storage.put('rec', this.rec)
      await this.schedule()
    }
    async schedule() {
      const r = this.rec!
      let at = r.touched + this.keepFor()
      if (r.since !== null && !r.over) at = Math.min(at, r.since + r.left[this.game!.turn()] + 50)
      if (r.paired && !r.over && r.moves.length < 2) at = Math.min(at, r.touched + LIMITS.noShowMs)
      await this.ctx.storage.setAlarm(at)
    }
    refuse(ws: WebSocket, why: string) {
      ws.send(JSON.stringify({ t: 'no', why }))
      ws.send(JSON.stringify(this.view(ws)))
    }
    view(ws: WebSocket, gone?: WebSocket): View {
      const r = this.rec!
      const left: [number, number] = [...r.left]
      if (r.since !== null) left[this.game!.turn()] -= Date.now() - r.since
      const on = (i: number) => this.ctx.getWebSockets().some(s => s !== gone && s.readyState === 1 && (s.deserializeAttachment() as Tag).seat === i)
      return {
        t: 'state', code: r.code, moves: r.moves, seats: r.seats.map((s, i) => s && { name: s.name, on: on(i) }),
        you: (ws.deserializeAttachment() as Tag).seat, clock: r.clock, left, running: r.since !== null,
        offer: r.offer, over: r.over, again: r.again, round: r.round,
        watching: this.ctx.getWebSockets('watch').filter(s => s !== gone).length,
      }
    }
    tell(gone?: WebSocket) {
      if (!this.rec) return
      for (const s of this.ctx.getWebSockets()) if (s !== gone) this.push(s, JSON.stringify(this.view(s, gone)))
    }
    send(text: string) { for (const s of this.ctx.getWebSockets()) this.push(s, text) }
    push(s: WebSocket, text: string) { try { s.send(text) } catch { /* the socket is already gone */ } }
  }
}
