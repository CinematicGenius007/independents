import { DurableObject } from 'cloudflare:workers'
import type { Env } from './env'
import { CLOCKS, LIMITS, newCode } from './protocol'
import type { Seat } from './protocol'
import type { Setup } from './table'

interface Tag { seat: Seat; clock: string; done?: boolean }

/** Pairs people who want a game now, and counts the tables opened each day. */
export class Lobby extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async open(clock: string, seats: Setup['seats'], paired: boolean): Promise<string | null> {
    const day = new Date().toISOString().slice(0, 10)
    const c = (await this.ctx.storage.get<{ day: string; n: number }>('count')) ?? { day, n: 0 }
    const n = c.day === day ? c.n : 0
    if (n >= LIMITS.tablesPerDay) return null
    await this.ctx.storage.put('count', { day, n: n + 1 })
    const code = newCode()
    const ok = await this.env.TABLES.getByName(code).open({ code, clock: CLOCKS[clock] ?? null, paired, seats })
    return ok ? code : null
  }

  async waiting(): Promise<Record<string, number>> {
    const out: Record<string, number> = {}
    for (const s of this.ctx.getWebSockets()) {
      const t = s.deserializeAttachment() as Tag
      if (!t.done) out[t.clock] = (out[t.clock] ?? 0) + 1
    }
    return out
  }

  async fetch(req: Request): Promise<Response> {
    const { id, name, clock } = JSON.parse(req.headers.get('x-join') ?? '{}') as { id: string; name: string; clock: string }
    const all = this.ctx.getWebSockets()
    if (all.length >= LIMITS.waiting) return new Response('The lobby is full', { status: 429 })
    const [a, b] = Object.values(new WebSocketPair())
    const me: Tag = { seat: { id, name }, clock }
    this.ctx.acceptWebSocket(b)
    b.serializeAttachment(me)
    let other: WebSocket | undefined
    for (const s of all) {
      const t = s.deserializeAttachment() as Tag
      if (t.done || s.readyState !== 1) continue
      if (t.seat.id === id) s.close(4000, 'opened somewhere else')
      else if (t.clock === clock && !other) other = s
    }
    if (other) {
      const them = other.deserializeAttachment() as Tag
      // Marked before the first await, so nobody else can be paired with either of them.
      other.serializeAttachment({ ...them, done: true })
      b.serializeAttachment({ ...me, done: true })
      const first = crypto.getRandomValues(new Uint8Array(1))[0] & 1
      const code = await this.open(clock, first ? [me.seat, them.seat] : [them.seat, me.seat], true)
      for (const s of [other, b]) {
        s.send(JSON.stringify(code ? { t: 'paired', code } : { t: 'busy' }))
        s.close(1000, 'paired')
      }
    } else b.send(JSON.stringify({ t: 'waiting' }))
    return new Response(null, { status: 101, webSocket: a })
  }
  async webSocketMessage(ws: WebSocket) { ws.close(1008, 'nothing to say here') }
  async webSocketClose() {}
}
