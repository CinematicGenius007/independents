/** Reads a position and names what is in it. Every answer comes from the squares alone, without the engine. */
import { Chess } from 'chess.js'
import { NAME, VALUE, at, between, dirs, dist, file, find, grid, hits, king, light, name, other, rank, reach, ring, sq, trade, word, type C, type Grid, type T } from './grid.ts'
import { NAMES, type Id, type Kind } from './names.ts'

export interface Sight { id: Id; kind: Kind; side: C; name: string; text: string; squares: number[]; lines: [number, number][]; weight: number; more?: number[] }

/** The same position with the other side to move, or null when that would be illegal. */
export function pass(fen: string): Chess | null {
  const p = fen.split(' ')
  p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-'
  try { const c = new Chess(p.join(' ')); return c } catch { return null }
}
const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

/** What a piece on `s` attacks that is worth attacking. */
export function targets(g: Grid, s: number): number[] {
  const p = g[s]!
  const e = other(p.c)
  return reach(g, s).filter(q => {
    const v = g[q]
    if (!v || v.c !== e) return false
    return v.t === 'k' || VALUE[v.t] > VALUE[p.t] || (v.t !== 'p' && !hits(g, q, e).length) || (v.t === p.t && trade(g, q, p.c) > 0)
  })
}
export interface Line { kind: 'pin-king' | 'pin-piece' | 'skewer'; by: number; front: number; back: number }
/** Every line on which a long-range piece looks through one enemy piece at another. */
export function lines(g: Grid, c: C): Line[] {
  const out: Line[] = []
  const e = other(c)
  for (const s of find(g, c)) for (const [x, y] of dirs(g[s]!.t)) {
    let front = -1
    for (let i = 1; ; i++) {
      const q = sq(file(s) + x * i, rank(s) + y * i)
      if (q < 0) break
      const p = g[q]
      if (!p) continue
      if (p.c !== e) break
      if (front < 0) { front = q; continue }
      const a = VALUE[g[front]!.t]
      const b = VALUE[p.t]
      const me = VALUE[g[s]!.t]
      if (g[front]!.t === 'k') { if (p.t !== 'p' && (b > me || !hits(g, q, e, front).length)) out.push({ kind: 'skewer', by: s, front, back: q }) }
      else if (p.t === 'k') out.push({ kind: 'pin-king', by: s, front, back: q })
      else if (b > a && b > me && (a > 1 || b === 9)) out.push({ kind: 'pin-piece', by: s, front, back: q })
      else if (a > me && a >= b && p.t !== 'p' && (b > me || !hits(g, q, e, front).length)) out.push({ kind: 'skewer', by: s, front, back: q })
      break
    }
  }
  return out
}
/** Lines that open when one of the side's own pieces steps away. */
export function loaded(g: Grid, c: C): { by: number; mask: number; at: number }[] {
  const out: { by: number; mask: number; at: number }[] = []
  for (const s of find(g, c)) for (const [x, y] of dirs(g[s]!.t)) {
    let mask = -1
    for (let i = 1; ; i++) {
      const q = sq(file(s) + x * i, rank(s) + y * i)
      if (q < 0) break
      const p = g[q]
      if (!p) continue
      if (mask < 0) { if (p.c !== c || p.t === 'k') break; mask = q; continue }
      if (p.c !== c && (p.t === 'k' || VALUE[p.t] > VALUE[g[s]!.t] || (p.t !== 'p' && !hits(g, q, p.c).length))) out.push({ by: s, mask, at: q })
      break
    }
  }
  return out
}
export interface Pawns { all: number[]; files: number[][]; passed: number[]; isolated: number[]; backward: number[]; islands: number }
export function pawns(g: Grid, c: C): Pawns {
  const all = find(g, c, 'p')
  const foe = find(g, other(c), 'p')
  const up = c === 'w' ? 1 : -1
  const ahead = (a: number, b: number) => (rank(b) - rank(a)) * up > 0
  const files = Array.from({ length: 8 }, (_, f) => all.filter(s => file(s) === f))
  const passed = all.filter(s => !foe.some(q => Math.abs(file(q) - file(s)) <= 1 && ahead(s, q)) && !all.some(q => file(q) === file(s) && ahead(s, q)))
  const isolated = all.filter(s => !files[file(s) - 1]?.length && !files[file(s) + 1]?.length)
  const backward = all.filter(s => {
    const mates = [...(files[file(s) - 1] ?? []), ...(files[file(s) + 1] ?? [])]
    const stop = s + 8 * up
    return mates.length > 0 && mates.every(m => ahead(s, m)) && !passed.includes(s) && stop >= 0 && stop < 64 &&
      foe.some(q => reach(g, q).includes(stop)) && !mates.some(m => reach(g, m).includes(stop))
  })
  let islands = 0
  files.forEach((f, i) => { if (f.length && !files[i - 1]?.length) islands++ })
  return { all, files, passed, isolated, backward, islands }
}
/** No enemy pawn can ever attack this square. */
export const safe = (g: Grid, s: number, c: C) => !find(g, other(c), 'p').some(q => Math.abs(file(q) - file(s)) === 1 && (c === 'w' ? rank(q) > rank(s) : rank(q) < rank(s)))

export function see(fen: string): Sight[] {
  const g = grid(fen)
  const turn = fen.split(' ')[1] as C
  const castle = fen.split(' ')[2]
  const out: Sight[] = []
  const add = (id: Id, side: C, weight: number, text: string, squares: number[] = [], ls: [number, number][] = []) => {
    if (id === 'loose' && out.some(o => o.id === 'hanging' && o.squares[0] === squares[0])) return
    out.push({ id, kind: NAMES[id][0], name: NAMES[id][1], side, text: `${text} ${NAMES[id][2]}`.trim(), squares, lines: ls, weight })
  }
  const chess = new Chess(fen)
  const flipped = chess.inCheck() ? null : pass(fen)
  const pieces = find(g)
  const queens = find(g, undefined, 'q').length
  const minor = (c: C) => [...find(g, c, 'n'), ...find(g, c, 'b')]
  const heavy = (c: C) => [...find(g, c, 'r'), ...find(g, c, 'q')]
  const strength = (c: C) => find(g, c).reduce((a, s) => a + (g[s]!.t === 'k' ? 0 : VALUE[g[s]!.t]), 0)
  const small = strength('w') + strength('b')
  const ending = small <= 26 || (!queens && small <= 40)
  const P = { w: pawns(g, 'w'), b: pawns(g, 'b') }
  const has = (c: C, ...n: string[]) => n.every(x => { const p = g[at(x)]; return p?.t === 'p' && p.c === c })
  const no = (c: C, f: string) => !P[c].files[f.charCodeAt(0) - 97].length
  const seenLines = { w: lines(g, 'w'), b: lines(g, 'b') }

  for (const c of ['w', 'b'] as C[]) {
    const e = other(c)
    const me = word(c)
    const k = king(g, c)
    const ek = king(g, e)
    const up = c === 'w' ? 1 : -1
    const row = (r: number) => (c === 'w' ? r - 1 : 8 - r)
    const nth = (s: number) => (c === 'w' ? rank(s) + 1 : 8 - rank(s))
    const mine = P[c]
    const foe = P[e]
    const say = (s: number) => `the ${NAME[g[s]!.t]} on ${name(s)}`
    const Say = (s: number) => `The ${NAME[g[s]!.t]} on ${name(s)}`
    const rooks = find(g, c, 'r')
    const bishops = find(g, c, 'b')
    const knights = find(g, c, 'n')
    const queensC = find(g, c, 'q')
    const view = c === turn ? chess : flipped

    // Tactics
    if (view) {
      const ms = view.moves({ verbose: true })
      const mate = ms.find(m => m.san.endsWith('#'))
      if (mate) add('mate-1', c, 100, c === turn ? `${me} can end it now.` : `${me} threatens it.`, [at(mate.to)], [[at(mate.from), at(mate.to)]])
      let best: { m: typeof ms[number]; v: number; t: number[] } | null = null
      if (!mate) for (const m of ms) {
        if (m.piece === 'k') continue
        const n = grid(m.after)
        const s = at(m.to)
        if (trade(n, s, e) > (m.captured ? VALUE[m.captured as T] : 0)) continue
        const t = targets(n, s)
        const v = t.map(q => Math.min(10, VALUE[n[q]!.t])).sort((a, b) => b - a)[1] ?? 0
        if (t.length > 1 && v > 1 && (!best || v > best.v)) best = { m, v, t }
      }
      if (best) add('fork-ready', c, 78, `${best.m.san} would attack ${list(best.t.map(q => `the ${NAME[grid(best!.m.after)[q]!.t]}`))}.`, [at(best.m.to)], [[at(best.m.from), at(best.m.to)]])
    }
    for (const s of find(g, e)) {
      const p = g[s]!
      if (p.t === 'k') continue
      const v = trade(g, s, c)
      const by = hits(g, s, c)
      if (v > 0) add('hanging', c, 60 + v * 3 + (c === turn ? 5 : 0), `${me} can win ${say(s)}.`, [s], by.slice(0, 2).map(b => [b, s]))
      else if (p.t !== 'p' && !(p.t === 'r' && rank(s) === (p.c === 'w' ? 0 : 7)) && !hits(g, s, e).length && !ending) add('loose', e, 30, `${Say(s)} stands alone.`, [s])
      if (v > 0 && p.t !== 'p') {
        const out2 = reach(g, s).filter(q => g[q]?.c !== e)
        if (p.t !== 'n' || out2.length) {
          const stuck = out2.every(q => { const n = g.slice(); n[q] = n[s]; n[s] = null; return trade(n, q, c) > (g[q] ? VALUE[g[q]!.t] : 0) })
          if (stuck) add('trapped', c, 74, `${Say(s)} cannot get away.`, [s])
        }
      }
    }
    for (const l of seenLines[c]) {
      if (l.kind === 'pin-king') add('pin-king', c, 58, `${Say(l.front)} is held by ${say(l.by)}.`, [l.front], [[l.by, l.back]])
      if (l.kind === 'pin-piece') add('pin-piece', c, 48, `${Say(l.front)} shields ${say(l.back)} from ${say(l.by)}.`, [l.front], [[l.by, l.back]])
      if (l.kind === 'skewer') add('skewer', c, 66, `${Say(l.by)} looks through ${say(l.front)} at ${say(l.back)}.`, [l.front, l.back], [[l.by, l.back]])
    }
    for (const s of find(g, c)) {
      const t = targets(g, s)
      if (t.length > 1 && t.filter(q => g[q]!.t !== 'p').length > 1 && !trade(g, s, e)) add('fork', c, 70, `${Say(s)} attacks ${list(t.map(say))}.`, t, t.map(q => [s, q]))
    }
    for (const d of loaded(g, c)) {
      if (g[d.mask]!.t === 'p' && file(d.mask) === file(d.by)) continue
      add('discovery', c, 40 + (g[d.at]!.t === 'k' ? 12 : 0), `When ${say(d.mask)} moves, ${say(d.by)} attacks ${say(d.at)}.`, [d.mask], [[d.by, d.at]])
    }
    const jobs = new Map<number, number[]>()
    for (const s of find(g, e)) if (g[s]!.t !== 'k' && hits(g, s, c).length && !trade(g, s, c)) { const d = hits(g, s, e); if (d.length === 1) jobs.set(d[0], [...(jobs.get(d[0]) ?? []), s]) }
    for (const [d, s] of jobs) if (s.length > 1 && g[d]!.t !== 'k' && s.some(q => g[q]!.t !== 'p')) add('overloaded', c, 50, `${Say(d)} is the only protector of ${list(s.map(say))}.`, [d, ...s])
    for (const s of [...bishops, ...rooks, ...queensC]) for (const q of [...bishops, ...rooks, ...queensC]) {
      if (s >= q || !reach(g, s).includes(q) || !reach(g, q).includes(s) || !dirs(g[s]!.t).some(d => dirs(g[q]!.t).some(x => x[0] === d[0] && x[1] === d[1]) && Math.sign(file(q) - file(s)) === d[0] && Math.sign(rank(q) - rank(s)) === d[1])) continue
      const pair = [g[s]!.t, g[q]!.t]
      if (pair.join('') === 'rr') { if (file(s) === file(q)) add('doubled-rooks', c, 36, `${me} has rooks on ${name(s)} and ${name(q)}.`, [s, q]) }
      else if (file(s) === file(q) || (rank(s) !== rank(q))) add('battery', c, 34, `${Say(s)} and ${say(q)} line up.`, [s, q], [[s, q]])
    }
    for (const q of queensC) { const r = rooks.filter(r => file(r) === file(q) && (rank(r) - rank(q)) * up > 0); if (r.length === 2) add('alekhine-gun', c, 56, `${me} has all three heavy pieces on the ${'abcdefgh'[file(q)]}-file.`, [q, ...r]) }
    const mill = loaded(g, c).find(d => g[d.by]!.t === 'b' && g[d.mask]!.t === 'r' && g[d.at]!.t === 'k')
    if (mill && nth(mill.mask) === 7) add('windmill', c, 72, `${Say(mill.mask)} works together with ${say(mill.by)}.`, [mill.mask, mill.by], [[mill.by, mill.at]])
    for (const s of mine.all) if (nth(s) === 7) add('near-promotion', c, 64, `${Say(s)} is almost there.`, [s])

    // The king
    const home = nth(k) === 1
    const wing = file(k) >= 6 ? 1 : file(k) <= 2 ? -1 : 0
    const shield = [-1, 0, 1].map(x => file(k) + x).filter(f => f >= 0 && f < 8)
    if (!ending) {
      const rights = castle.match(c === 'w' ? /[KQ]/ : /[kq]/)
      const mid = mine.files[4].length === 0 || foe.files[4].length === 0 || mine.files[3].length === 0 || foe.files[3].length === 0
      if (home && file(k) === 4 && mid && pieces.length < 32) add('uncastled', c, rights ? 36 : 46, `${me}\u2019s king stands on ${name(k)}.`, [k])
      if (home && wing) {
        const second = shield.filter(f => g[sq(f, row(2))]?.t === 'p' && g[sq(f, row(2))]?.c === c)
        const third = shield.filter(f => g[sq(f, row(3))]?.t === 'p' && g[sq(f, row(3))]?.c === c)
        if (second.length === 3) add('castled', c, 8, `${me}\u2019s king is tucked away on ${name(k)}.`, [k])
        else if (third.length === 1 && second.length === 2) add('luft', c, 10, `${me}\u2019s king can step up.`, [k, sq(third[0], row(3))])
      }
      if (wing && heavy(e).length) {
        const o = shield.filter(f => !mine.files[f].length)
        if (o.length) add('open-king', e, 42, `The ${list(o.map(f => 'abcdefgh'[f]))}-file${o.length > 1 ? 's are' : ' is'} open in front of ${me}\u2019s king.`, [k])
        const g3 = sq(wing > 0 ? 6 : 1, row(3))
        if (g[g3]?.t === 'p' && g[g3]?.c === c && home && !bishops.some(b => light(b) === light(sq(wing > 0 ? 6 : 1, row(2))))) add('dark-holes', e, 38, `${me} misses the bishop of that colour.`, [sq(wing > 0 ? 5 : 2, row(3)), sq(wing > 0 ? 7 : 0, row(3))])
      }
      const f7 = sq(5, row(7))
      const guard = hits(g, f7, e)
      if (g[f7]?.c === e && g[f7]?.t === 'p' && ek === sq(4, row(8)) && hits(g, f7, c).length && guard.length === 1) add('weak-f', c, 54, `${me} looks at ${name(f7)}.`, [f7], hits(g, f7, c).map(s => [s, f7]))
      const zone = [ek, ...ring(ek)]
      const near = find(g, c).filter(s => !'pk'.includes(g[s]!.t) && reach(g, s).some(q => zone.includes(q)))
      if (near.length >= 3) add('king-attack', c, 44 + near.length * 2, `${me} has ${near.length} pieces near ${name(ek)}.`, near, near.map(s => [s, ek]))
      if (queens && nth(k) >= 3) add('king-walk', e, 52, `${me}\u2019s king is on ${name(k)}.`, [k])
    }
    if (home && heavy(e).length) {
      const front = ring(k).filter(s => nth(s) === 2)
      const cover = [...rooks, ...queensC].some(s => rank(s) === rank(k))
      if (front.every(s => g[s]?.c === c || hits(g, s, e).length) && front.some(s => g[s]?.t === 'p' && g[s]?.c === c) && !cover && front.filter(s => g[s]?.c === c).length >= 2) add('back-rank', e, 50, `${me}\u2019s king on ${name(k)} has nowhere to step up.`, [k, ...front])
    }
    if (ending && nth(k) >= 4 && file(k) >= 2 && file(k) <= 5) add('active-king', c, 22, `${me}\u2019s king is on ${name(k)}.`, [k])
    if (sq(6, row(8)) === ek && bishops.some(b => reach(g, b).includes(sq(7, row(7)))) && knights.some(n => reach(g, n).includes(sq(6, row(5))) || n === sq(6, row(5))) && g[sq(7, row(7))]?.t === 'p' && g[sq(4, row(5))]?.t === 'p' && g[sq(4, row(5))]?.c === c && queensC.some(q => q === sq(3, row(1)) || reach(g, q).includes(sq(7, row(5)))) && !find(g, e, 'n').some(n => reach(g, n).includes(sq(7, row(7)))))
      add('greek', c, 62, `${me} can think about giving the bishop on ${name(sq(7, row(7)))}.`, [sq(7, row(7))])

    // Pieces
    if (bishops.length === 2 && light(bishops[0]) !== light(bishops[1]) && find(g, e, 'b').length < 2) add('bishop-pair', c, 24, `${me} has them, ${word(e)} does not.`, bishops)
    for (const b of bishops) {
      const block = mine.all.filter(s => light(s) === light(b) && file(s) >= 2 && file(s) <= 5 && nth(s) >= 3)
      if (block.length >= 3 && reach(g, b).filter(q => !g[q]).length <= 4) add('bad-bishop', c, 28, `${Say(b)} has little to do.`, [b, ...block])
      const diag = [[1, 1], [6, 6], [1, 6], [6, 1]].some(([f, r]) => b === sq(f, r))
      if (diag && g[sq(file(b), row(3))]?.t === 'p' && g[sq(file(b), row(3))]?.c === c && nth(b) === 2) add('fianchetto', c, 12, `${Say(b)} is home.`, [b])
      if ((file(b) === rank(b) || file(b) + rank(b) === 7) && reach(g, b).filter(q => file(q) === rank(q) || file(q) + rank(q) === 7).length >= 6) add('long-diagonal', c, 26, `${Say(b)} has a clear view.`, [b])
    }
    for (const s of [...knights, ...bishops]) {
      const r = nth(s)
      const held = hits(g, s, c).some(q => g[q]!.t === 'p')
      if (r >= 4 && r <= 6 && held && safe(g, s, c) && file(s) > 0 && file(s) < 7) {
        if (r === 6 && g[s]!.t === 'n' && file(s) >= 2 && file(s) <= 5) add('octopus', c, 46, `${Say(s)} cannot be chased by a pawn.`, [s])
        else if (r >= 5 || (g[s]!.t === 'n' && file(s) >= 3 && file(s) <= 4)) add('outpost', c, 32, `${Say(s)} is there to stay.`, [s])
      }
    }
    if (!ending) for (const n of knights) if (file(n) === 0 || file(n) === 7) add('rim', c, 14, `${Say(n)} is at the side.`, [n])
    for (const r of rooks) {
      const f = file(r)
      if (nth(r) === 7 && (foe.all.some(s => rank(s) === rank(r)) || nth(ek) === 8)) add('seventh', c, 38, `${Say(r)} is in.`, [r])
      else if (!mine.files[f].length && !foe.files[f].length) add('open-file', c, 20, `${Say(r)} has the ${'abcdefgh'[f]}-file.`, [r])
      else if (!mine.files[f].length) add('half-open', c, 16, `${Say(r)} looks at ${name(foe.files[f][0])}.`, [r, foe.files[f][0]], [[r, foe.files[f][0]]])
      const p = [...mine.passed, ...foe.passed].find(s => file(s) === f && between(r, s)?.every(q => !g[q]) && (rank(s) - rank(r)) * (g[s]!.c === 'w' ? 1 : -1) > 0)
      if (p !== undefined) add('behind', c, 28, `${Say(r)} stands behind ${say(p)}.`, [r, p], [[r, p]])
    }
    if (rooks.filter(r => nth(r) === 7).length === 2) add('pigs', c, 60, `${me} has both rooks there.`, rooks)
    if (rooks.length === 2 && rank(rooks[0]) === rank(rooks[1]) && nth(rooks[0]) === 1 && reach(g, rooks[0]).includes(rooks[1])) add('connected-rooks', c, 9, `${me}\u2019s rooks see each other.`, rooks)
    const asleep = [sq(1, row(1)), sq(2, row(1)), sq(5, row(1)), sq(6, row(1))].filter((s, i) => g[s]?.c === c && g[s]?.t === (i % 3 ? 'b' : 'n'))
    if (asleep.length >= 3 && pieces.length < 32) add('undeveloped', c, 18, `${me} has ${asleep.length} of them.`, asleep)
    if (asleep.length >= 3 && queensC.some(q => nth(q) >= 3)) add('early-queen', c, 24, `${me}\u2019s queen is already on ${name(queensC[0])}.`, queensC)
    for (const s of foe.passed) { const q = s - 8 * up; if (g[q]?.c === c && g[q]!.t !== 'p') add('blockade', c, 26, `${Say(q)} stops ${say(s)}.`, [q, s]) }
    const dr = rooks.length - find(g, e, 'r').length
    const dm = minor(c).length - minor(e).length
    if (dr === 1 && dm === -1 && queensC.length === find(g, e, 'q').length) add('exchange', c, 26, `${me} is the exchange up.`, rooks)
    if (queensC.length > find(g, e, 'q').length && dr + dm < 0 && Math.abs(strength(c) - strength(e)) <= 4) add('imbalance', c, 30, `${me} has the queen.`, queensC)

    // Pawns
    for (const s of mine.isolated) add('isolated', c, 17, `${Say(s)} is alone.`, [s])
    mine.files.forEach((f, i) => { if (f.length === 2) add('doubled', c, 15, `${me} has two on the ${'abcdefgh'[i]}-file.`, f); if (f.length > 2) add('tripled', c, 25, `${me} has them on the ${'abcdefgh'[i]}-file.`, f) })
    for (const s of mine.backward) add('backward', c, 21, `${Say(s)} is stuck.`, [s, s + 8 * up])
    const chainOf = (s: number) => hits(g, s, c).filter(q => g[q]!.t === 'p')
    for (const s of mine.passed) if (nth(s) < 7) {
      if (chainOf(s).length) add('protected-passed', c, 31 + nth(s) * 2, `${Say(s)} is safe where it is.`, [s, ...chainOf(s)])
      else add('passed', c, 24 + nth(s) * 3, `${Say(s)} has a clear road.`, [s])
      if (ending && mine.all.length > 1 && foe.all.length && mine.all.concat(foe.all).filter(q => q !== s).every(q => Math.abs(file(q) - file(s)) >= 3)) add('outside-passed', c, 40, `${Say(s)} is far away from everything.`, [s])
      const mate = mine.passed.find(q => file(q) === file(s) + 1 && Math.abs(rank(q) - rank(s)) <= 1)
      if (mate !== undefined) add('connected-passed', c, 48, `${me} has them on ${name(s)} and ${name(mate)}.`, [s, mate])
    }
    const side = (a: number[], w: number) => a.filter(s => (w ? file(s) >= 4 : file(s) <= 3))
    if (!ending || mine.all.length + foe.all.length > 3) for (const w of [0, 1]) if (side(mine.all, w).length > side(foe.all, w).length && !side(mine.passed, w).length) add('candidate', c, 11, `${me} has ${side(mine.all, w).length} against ${side(foe.all, w).length} on the ${w ? 'king\u2019s' : 'queen\u2019s'} side.`, side(mine.all, w))
    if (mine.islands >= 3) add('islands', c, 13, `${me} has ${mine.islands}.`, mine.all)
    const longest = mine.all.map(s => { const run = [s]; for (const x of [-1, 1]) { const line = [s]; for (let q = sq(file(s) + x, rank(s) - up); q >= 0 && mine.all.includes(q); q = sq(file(q) + x, rank(q) - up)) line.push(q); if (line.length > run.length) run.splice(0, run.length, ...line) } return run }).sort((a, b) => b.length - a.length)[0]
    if (longest?.length >= 3) add('chain', c, 16, `${me}\u2019s runs from ${name(longest[longest.length - 1])} to ${name(longest[0])}.`, longest)
    const ph = mine.all.find(s => [2, 3, 4].includes(file(s)) && nth(s) >= 4 && mine.all.includes(s + 1))
    if (ph !== undefined) add('phalanx', c, 18, `${me} has ${name(ph)} and ${name(ph + 1)}.`, [ph, ph + 1])
    if (mine.files[2].length === 1 && mine.files[3].length === 1 && !mine.files[1].length && !mine.files[4].length && !foe.files[2].length && !foe.files[3].length) add('hanging2', c, 33, `${me}\u2019s c-pawn and d-pawn.`, [...mine.files[2], ...mine.files[3]])
    if (c === turn) for (const s of mine.all) for (const q of reach(g, s)) if (g[q]?.t === 'p' && g[q]?.c === e && file(q) >= 2 && file(q) <= 5) add('lever', c, 19, `${name(s)} and ${name(q)} face each other.`, [s, q])
    for (const f of [2, 3, 4, 5]) for (const r of [4, 5]) { const s = sq(f, row(r)); if (!ending && safe(g, s, c) && foe.all.length > 3 && hits(g, s, c).some(q => g[q]!.t === 'p') && !g[s] && (knights.length > 0)) add('hole', c, 27, `${word(e)} cannot cover ${name(s)} with a pawn.`, [s]) }
    const q3 = [0, 1, 2]
    const qs = (x: Pawns) => q3.filter(f => x.files[f].length).length
    if (!ending && qs(mine) === 2 && qs(foe) === 3 && mine.files[1].some(s => nth(s) >= 4) && !mine.files[2].length) add('minority-attack', c, 30, `${me}\u2019s b-pawn is on the way.`, mine.files[1])

    // Structures
    const n = (s: string) => (c === 'w' ? s : s[0] + (9 - +s[1]))
    const own = (...s: string[]) => has(c, ...s.map(n))
    const his = (...s: string[]) => has(e, ...s.map(n))
    if (own('d4', 'e4') && !ending) add('full-centre', c, 28, `${me} holds ${n('d4')} and ${n('e4')}.`, [at(n('d4')), at(n('e4'))])
    const d = mine.files[3]
    if (d.length === 1 && no(c, 'c') && no(c, 'e') && nth(d[0]) >= 4 && no(e, 'd') && !ending) add('iqp', c, 35, `${me} has it on ${name(d[0])}.`, d)
    if (own('d4', 'e3') && no(c, 'c') && his('d5', 'c6') && no(e, 'e')) add('carlsbad', c, 34, '', [at(n('d4')), at(n('d5')), at(n('c6'))])
    if (own('c4', 'e4') && no(c, 'd') && no(e, 'c') && his('d6')) add('maroczy', c, 36, `${me} has the grip.`, [at(n('c4')), at(n('e4')), at(n('d5'))])
    if (own('a3', 'b3', 'd3', 'e3') && no(c, 'c')) add('hedgehog', c, 35, `${me} is the hedgehog.`, [n('a3'), n('b3'), n('d3'), n('e3')].map(at))
    if (own('d4', 'e3', 'f4') && his('d5')) add('stonewall', c, 35, `${me} has built it.`, [n('d4'), n('e3'), n('f4')].map(at))
    if (own('d4', 'e5') && his('d5', 'e6')) add('french-chain', c, 33, '', [n('d4'), n('e5'), n('d5'), n('e6')].map(at))
    if (c === 'w' ? own('d5', 'e4') && his('d6', 'e5') : own('d5', 'e4') && his('d6', 'e5')) add('kings-indian', c, 33, '', [n('d5'), n('e4'), n('d6'), n('e5')].map(at))
    if (own('d5') && his('d6', 'c5') && no(e, 'e')) add('benoni', c, 33, '', [n('d5'), n('d6'), n('c5')].map(at))
    if (own('d3', 'e3') && no(c, 'c') && his('e5') && no(e, 'd')) add('scheveningen', c, 31, `${me} has it.`, [n('d3'), n('e3')].map(at))
    if (own('d3', 'g3', 'e2') && no(c, 'c') && no(e, 'd') && bishops.includes(at(n('g2')))) add('dragon', c, 33, `${me} has it.`, [n('d3'), n('g3'), n('g2')].map(at))
    if (own('d3', 'e4') && no(c, 'c') && his('e5') && no(e, 'd')) add('boleslavsky', c, 32, `${me} has it.`, [n('d3'), n('e4'), n('d4')].map(at))
    if (own('c3', 'd4', 'e3') && his('c5', 'd5') === false && his('d5')) add('slav', c, 24, `${me} has built it.`, [n('c3'), n('d4'), n('e3')].map(at))
    if (own('c3', 'e3') && no(c, 'd') && his('d5') && no(e, 'e')) add('caro-centre', c, 29, `${me} has it.`, [n('c3'), n('e3'), n('d5')].map(at))
    if (!queens && mine.files[2].length === 2 && no(c, 'd') && his('e4') && no(e, 'd')) add('berlin', c, 30, `${me} is the wall.`, mine.files[2])

    // Endings for one side
    const pawn = mine.all
    const total = pieces.length
    const bare = find(g, e).length === 1
    const types = find(g, c).map(s => g[s]!.t).filter(t => t !== 'k').sort().join('')
    if (bare && types === 'q') add('mate-queen', c, 70, `${me} wins.`, [])
    if (bare && types === 'r') add('mate-rook', c, 70, `${me} wins.`, [])
    if (bare && types === 'bb' && bishops.length === 2 && light(bishops[0]) !== light(bishops[1])) add('mate-bishops', c, 70, `${me} wins.`, [])
    if (bare && types === 'bn') add('mate-bishop-knight', c, 70, `${me} wins, slowly.`, [])
    if (bare && types === 'nn') add('two-knights-draw', c, 70, '', [])
    if (bare && bishops.length === 1 && types.replace('b', '').replace(/p/g, '') === '' && pawn.length && new Set(pawn.map(file)).size === 1 && [0, 7].includes(file(pawn[0]))) {
      const corner = sq(file(pawn[0]), row(8))
      if (light(corner) !== light(bishops[0])) add('wrong-bishop', c, 68, `${Say(bishops[0])} never sees ${name(corner)}.`, [bishops[0], corner])
    }
    if (types === 'q' && find(g, e).length === 2 && foe.all.length === 1) add('queen-pawn', c, 60, `${me} has the queen.`, foe.all)
    if (types === 'q' && find(g, e).length === 2 && find(g, e, 'r').length) add('queen-rook', c, 60, `${me} has the queen.`, [])
    if (types === 'r' && find(g, e).length === 2 && minor(e).length) add('rook-minor', c, 60, `${me} has the rook.`, [])
    if (total === 3 && pawn.length === 1) {
      const s = pawn[0]
      const steps = 8 - nth(s) - (nth(s) === 2 ? 1 : 0)
      const goal = sq(file(s), row(8))
      const clear = Array.from({ length: 8 - nth(s) }, (_, i) => s + 8 * up * (i + 1)).every(q => q !== k && q !== ek)
      if (clear) { if (dist(ek, goal) - (turn === e ? 1 : 0) > steps) add('runaway', c, 72, `${Say(s)} is on its way.`, [s, goal], [[s, goal]]); else add('square', c, 55, `The king on ${name(ek)} is close enough.`, [s, goal]) }
      const f = file(s)
      const r = nth(s)
      const key = f === 0 || f === 7 ? [7, 8].map(y => sq(f ? 6 : 1, row(y))) : (r <= 4 ? [r + 2] : [r + 1, r + 2].filter(y => y <= 8)).flatMap(y => [f - 1, f, f + 1].map(x => sq(x, row(y))))
      if (key.includes(k)) add('key-squares', c, 66, `${me}\u2019s king is on ${name(k)}.`, key)
    }
    if (rooks.length === 1 && find(g, e, 'r').length === 1 && !queens && !minor('w').length && !minor('b').length) {
      const s = pawn[0]
      if (pawn.length === 1 && !foe.all.length) {
        const er = find(g, e, 'r')[0]
        if (nth(s) === 7 && k === s + 8 * up && file(s) > 0 && file(s) < 7 && Math.abs(file(ek) - file(s)) >= 2) add('lucena', c, 80, `${me} wins.`, [s, k])
        if (nth(s) <= 5 && nth(ek) >= 7 && Math.abs(file(ek) - file(s)) <= 1 && nth(er) === 6 && nth(k) <= 5) add('philidor', e, 78, `${word(e)} holds.`, [er, ek], [[er, sq(file(s), row(6))]])
        if ((file(s) === 0 || file(s) === 7) && nth(s) === 6 && rank(er) === rank(s) && Math.abs(file(er) - file(s)) >= 3) add('vancura', e, 76, `${word(e)} holds.`, [er, s], [[er, s]])
      }
    }
    if (ending) for (const r of rooks) { const between2 = pawn.concat(k).every(s => (file(s) - file(r)) * (file(ek) - file(r)) < 0); if (between2 && Math.abs(file(k) - file(ek)) >= 3 && pawn.length) add('cut-off', c, 34, `${Say(r)} keeps ${word(e)}\u2019s king away.`, [r, ek]) }
  }

  // Things both sides share
  const both = pieces.filter(s => !'pk'.includes(g[s]!.t))
  const kw = king(g, 'w')
  const kb = king(g, 'b')
  if (queens && !ending && rank(kw) < 2 && rank(kb) > 5 && ((file(kw) >= 6 && file(kb) <= 2) || (file(kw) <= 2 && file(kb) >= 6))) add('opposite-castling', turn, 40, '', [kw, kb])
  const bw = find(g, 'w', 'b')
  const bb = find(g, 'b', 'b')
  if (bw.length === 1 && bb.length === 1 && light(bw[0]) !== light(bb[0]) && both.length > 2) add('opposite-bishops', turn, 24, '', [bw[0], bb[0]])
  const kinds = both.map(s => g[s]!.t).sort().join('')
  if (P.w.all.length + P.b.all.length) {
    if (!kinds) add('pawn-ending', turn, 30, '')
    if (/^r+$/.test(kinds) && find(g, 'w', 'r').length === find(g, 'b', 'r').length) add('rook-ending', turn, 26, '')
    if (kinds === 'qq' && find(g, 'w', 'q').length === 1) add('queen-ending', turn, 26, '')
    if (kinds === 'nn' && find(g, 'w', 'n').length === 1) add('knight-ending', turn, 26, '')
    if (kinds === 'bb' && bw.length === 1) add(light(bw[0]) === light(bb[0]) ? 'bishop-ending' : 'opposite-ending', turn, 30, '')
    if (kinds === 'bn' && bw.length + find(g, 'w', 'n').length === 1) add('bishop-knight-ending', turn, 26, '')
  }
  if (kinds === '' && (file(kw) === file(kb) || rank(kw) === rank(kb) || Math.abs(file(kw) - file(kb)) === Math.abs(rank(kw) - rank(kb)))) {
    const dd = dist(kw, kb)
    if (dd === 2) add('opposition', other(turn), 50, `${word(other(turn))} has it.`, [kw, kb], [[kw, kb]])
    else if (dd === 4 || dd === 6) add('distant-opposition', other(turn), 42, `${word(other(turn))} has it.`, [kw, kb], [[kw, kb]])
  }
  const d = [P.w.files[3].length, P.w.files[4].length, P.b.files[3].length, P.b.files[4].length]
  if (!ending && d.every(x => !x)) add('open-centre', turn, 27, '', [])
  if (!ending && ((has('w', 'd4', 'e5') && has('b', 'd5', 'e6')) || (has('w', 'd5', 'e4') && has('b', 'd6', 'e5')))) add('locked-centre', turn, 26, '', ['d4', 'e4', 'd5', 'e5'].map(at))
  if (!ending && P.w.all.length > 4 && pieces.length < 30 && P.w.files.every((f, i) => f.length === P.b.files[i].length)) add('symmetrical', turn, 10, '', [])
  if (!chess.isGameOver() && !chess.inCheck() && ending) { const n = chess.moves().length; if (n <= 2 && find(g, turn).length <= 2) add('stalemate', turn, 45, `${word(turn)} has ${n === 1 ? 'one move' : 'two moves'} left.`, [king(g, turn)]) }
  // The same thing twice for one side becomes one entry that lists every square.
  const one = new Map<string, Sight>()
  for (const x of out.sort((a, b) => b.weight - a.weight)) {
    const k = one.get(x.id + x.side)
    if (!k) { one.set(x.id + x.side, x); continue }
    const extra = x.squares.slice(0, 1).filter(q => !k.squares.includes(q))
    if (extra.length) k.more = [...(k.more ?? []), ...extra]
    k.squares = [...new Set([...k.squares, ...x.squares])]
    k.lines = [...k.lines, ...x.lines]
  }
  for (const x of one.values()) if (x.more) x.text += ` Also on ${list(x.more.map(name))}.`
  return [...one.values()]
}

export type Motif = 'mate' | 'double-check' | 'discovered-check' | 'discovered-attack' | 'fork' | 'pin' | 'skewer' | 'takes' | 'sacrifice' | 'promotion' | 'castles' | 'en-passant' | 'check' | 'removes' | 'clears' | 'quiet'
export const MOTIF: Record<Motif, string> = {
  mate: 'Checkmate', 'double-check': 'Double check', 'discovered-check': 'Discovered check', 'discovered-attack': 'Discovered attack', fork: 'Fork', pin: 'Pin', skewer: 'Skewer',
  takes: 'Wins material', sacrifice: 'Sacrifice', promotion: 'Promotion', castles: 'Castling', 'en-passant': 'En passant', check: 'Check', removes: 'Takes the defender', clears: 'Clears the way', quiet: 'Quiet move',
}
/** What one move does, strongest idea first. Takes a written move (Nf3) or a pair of squares (g1f3). */
export function motifs(fen: string, move: string): Motif[] {
  const c = new Chess(fen)
  const m = c.move(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move) ? move : { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
  const a = grid(fen)
  const b = grid(m.after)
  const me = m.color as C
  const e = other(me)
  const from = at(m.from)
  const to = at(m.to)
  const out: Motif[] = []
  const ek = king(b, e)
  const checks = hits(b, ek, me)
  if (c.isCheckmate()) out.push('mate')
  if (checks.length > 1) out.push('double-check')
  else if (checks.length && checks[0] !== to && !m.isKingsideCastle() && !m.isQueensideCastle()) out.push('discovered-check')
  const opened = find(b, me).filter(s => s !== to && dirs(b[s]!.t).length && reach(b, s).some(q => b[q]?.c === e && b[q]!.t !== 'k' && !reach(a, s).includes(q) && between(s, q)?.includes(from) && (VALUE[b[q]!.t] > VALUE[b[s]!.t] || trade(b, q, me) > 0)))
  if (opened.length) out.push('discovered-attack')
  const lost = trade(b, to, e)
  const won = m.captured ? VALUE[m.captured as T] : 0
  const t = targets(b, to)
  if (t.length > 1 && t.filter(q => b[q]!.t !== 'p').length > 1 && (lost <= won || checks.length)) out.push('fork')
  const was = new Set(lines(a, me).map(l => l.kind + l.front + '-' + l.back))
  for (const l of lines(b, me)) if (!was.has(l.kind + l.front + '-' + l.back) && l.by === to) out.push(l.kind === 'skewer' ? 'skewer' : 'pin')
  if (m.promotion) out.push('promotion')
  if (lost > won && !m.promotion && !c.isCheckmate()) out.push('sacrifice')
  else if (won && won > lost) out.push('takes')
  if (m.captured) for (const q of reach(a, to)) if (a[q]?.c === e && a[q]!.t !== 'k' && trade(b, q, me) > trade(a, q, me)) { out.push('removes'); break }
  if (m.isEnPassant()) out.push('en-passant')
  if (m.isKingsideCastle() || m.isQueensideCastle()) out.push('castles')
  if (!out.length) out.push(checks.length ? 'check' : 'quiet')
  return [...new Set(out)]
}
