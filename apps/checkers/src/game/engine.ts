/**
 * The Hopstitch engine: iterative deepening alpha-beta over a mailbox board,
 * with a transposition table and exact endings from the solved tables.
 */
import { STEP, legalMoves, long } from './rules.ts'
import type { Board, Move, Side } from './rules.ts'

export const WIN = 30000
/** Returns the ending code for the side to move: 0 draw, else plies + 1 (even = win, odd = loss), or -1 if not covered. */
export type Probe = (b: ArrayLike<number>, side: number) => number

const rnd = (() => {
  let a = 0x9e3779b9
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (t ^ (t >>> 14)) | 0
  }
})()
const ZL = new Int32Array(33 * 5)
const ZH = new Int32Array(33 * 5)
for (let i = 0; i < ZL.length; i++) { ZL[i] = rnd(); ZH[i] = rnd() }
const SIDE_L = rnd()
const SIDE_H = rnd()

const BITS = 19
const SIZE = 1 << BITS
const MASK = SIZE - 1

/** Piece-square values from Red's side. White reads them turned around. */
const PST_MAN = new Int16Array(33)
const PST_KING = new Int16Array(33)
for (let s = 1; s <= 32; s++) {
  const r = (s - 1) >> 2
  const i = (s - 1) & 3
  const c = r % 2 ? i * 2 : i * 2 + 1
  const centre = c >= 2 && c <= 5
  PST_MAN[s] = 100 + [0, 1, 3, 6, 9, 14, 22, 0][r] + (centre ? 3 : 0) + (r === 0 ? (s === 1 || s === 3 ? 10 : 5) : 0)
  PST_KING[s] = 138 + (centre && r >= 2 && r <= 5 ? 9 : 0) + (r === 0 || r === 7 || c === 0 || c === 7 ? -6 : 0) + (s === 4 || s === 29 ? 8 : 0)
}

export interface Line {
  move: Move
  score: number
  pv: Move[]
}
export interface SearchResult {
  lines: Line[]
  depth: number
  nodes: number
}
export interface SearchOptions {
  depth?: number
  ms?: number
  /** Score every root move exactly, not only the best. */
  all?: boolean
  probe?: Probe
  stop?: () => boolean
}

class Abort extends Error {}

export class Engine {
  private b = new Int8Array(33)
  private hl = 0
  private hh = 0
  private tl = new Int32Array(SIZE)
  private th = new Int32Array(SIZE)
  private tv = new Int16Array(SIZE)
  private td = new Int8Array(SIZE)
  private tf = new Int8Array(SIZE)
  private tm = new Int16Array(SIZE)
  private hist = new Int32Array(33 * 33)
  private nodes = 0
  private end = Infinity
  private probe: Probe | undefined
  private pathL = new Int32Array(256)
  private pathH = new Int32Array(256)
  private men = 0

  private load(b: Board, side: Side) {
    this.hl = side > 0 ? 0 : SIDE_L
    this.hh = side > 0 ? 0 : SIDE_H
    this.men = 0
    for (let s = 1; s <= 32; s++) {
      this.b[s] = b[s]
      if (b[s]) { this.toggle(s, b[s]); this.men++ }
    }
  }
  private toggle(s: number, p: number) {
    const k = s * 5 + p + 2
    this.hl ^= ZL[k]
    this.hh ^= ZH[k]
  }

  /** Static score for the side to move. Positive is good for it. */
  evaluate(side: number): number {
    const b = this.b
    let v = 0
    let red = 0
    let white = 0
    for (let s = 1; s <= 32; s++) {
      const p = b[s]
      if (p === 0) continue
      if (p === 1) {
        v += PST_MAN[s]; red++
        const a = STEP[s][2], c = STEP[s][3]
        if ((a && b[a] > 0) || (c && b[c] > 0)) v += 3
      } else if (p === -1) {
        v -= PST_MAN[33 - s]; white++
        const a = STEP[s][0], c = STEP[s][1]
        if ((a && b[a] < 0) || (c && b[c] < 0)) v -= 3
      } else if (p === 2) { v += PST_KING[s]; red++ } else { v -= PST_KING[33 - s]; white++ }
    }
    // Ahead: trade down. Behind: keep pieces on.
    if (red !== white) v += Math.trunc(((red - white) * 160) / (red + white))
    // The move: worth a little, and only when few pieces are left.
    return side > 0 ? v + 2 : -v + 2
  }

  /** Moves as flat numbers: jumps carry their full path separately. */
  private gen(side: number): Move[] {
    return legalMoves(this.b as unknown as Board, side as Side)
  }

  private make(m: Move): number {
    const b = this.b
    const f = m.path[0]
    const t = m.path[m.path.length - 1]
    const p = b[f]
    this.toggle(f, p)
    b[f] = 0
    let taken = 0
    for (let i = 0; i < m.caps.length; i++) {
      const c = m.caps[i]
      taken = taken * 3 + Math.abs(b[c])
      this.toggle(c, b[c])
      b[c] = 0
    }
    this.men -= m.caps.length
    const q = p === 1 && t > 28 ? 2 : p === -1 && t < 5 ? -2 : p
    b[t] = q
    this.toggle(t, q)
    this.hl ^= SIDE_L
    this.hh ^= SIDE_H
    return taken * 8 + (p + 2)
  }
  private unmake(m: Move, u: number) {
    const b = this.b
    const f = m.path[0]
    const t = m.path[m.path.length - 1]
    const p = (u & 7) - 2
    let taken = u >> 3
    this.toggle(t, b[t])
    b[t] = 0
    const foe = p > 0 ? -1 : 1
    for (let i = m.caps.length - 1; i >= 0; i--) {
      const c = m.caps[i]
      b[c] = foe * (taken % 3)
      taken = Math.trunc(taken / 3)
      this.toggle(c, b[c])
    }
    this.men += m.caps.length
    b[f] = p
    this.toggle(f, p)
    this.hl ^= SIDE_L
    this.hh ^= SIDE_H
  }

  private search(side: number, depth: number, alpha: number, beta: number, ply: number): number {
    if ((++this.nodes & 2047) === 0 && performance.now() > this.end) throw new Abort()
    for (let i = ply - 2; i >= 0; i -= 2) if (this.pathL[i] === this.hl && this.pathH[i] === this.hh) return 0
    if (this.probe && this.men <= 4 && ply > 0) {
      const v = this.probe(this.b, side)
      if (v >= 0) return v === 0 ? 0 : v % 2 === 0 ? WIN - ply - (v - 1) : -WIN + ply + (v - 1)
    }
    const ms = this.gen(side)
    if (ms.length === 0) return -WIN + ply
    const forced = ms[0].caps.length > 0
    if (depth <= 0 && !forced) return this.evaluate(side)
    if (ply > 90) return this.evaluate(side)

    const i = this.hl & MASK
    const hit = this.tl[i] === this.hl && this.th[i] === this.hh
    let first = 0
    if (hit) {
      first = this.tm[i]
      if (this.td[i] >= depth) {
        let v = this.tv[i]
        if (v > WIN - 300) v -= ply
        else if (v < -WIN + 300) v += ply
        const f = this.tf[i]
        if (f === 0 || (f === 1 && v >= beta) || (f === 2 && v <= alpha)) return v
      }
    }
    const h = this.hist
    if (ms.length > 1) {
      const w = (m: Move) => {
        const k = m.path[0] * 33 + m.path[m.path.length - 1]
        return (k === first ? 1e9 : 0) + m.caps.length * 1e7 + h[k]
      }
      ms.sort((x, y) => w(y) - w(x))
    }
    this.pathL[ply] = this.hl
    this.pathH[ply] = this.hh
    const a0 = alpha
    let best = -WIN * 2
    let bm = 0
    // A single reply or a jump costs no depth, so shots are followed to the end.
    const next = forced || ms.length === 1 ? depth - (forced ? 0 : 1) : depth - 1
    for (let k = 0; k < ms.length; k++) {
      const m = ms[k]
      const u = this.make(m)
      let v: number
      try {
        if (k === 0) v = -this.search(-side, next, -beta, -alpha, ply + 1)
        else {
          const red = k > 3 && next > 3 && !forced ? 1 : 0
          v = -this.search(-side, next - red, -alpha - 1, -alpha, ply + 1)
          if (v > alpha && (red || v < beta)) v = -this.search(-side, next, -beta, -alpha, ply + 1)
        }
      } finally {
        this.unmake(m, u)
      }
      if (v > best) { best = v; bm = m.path[0] * 33 + m.path[m.path.length - 1] }
      if (v > alpha) alpha = v
      if (alpha >= beta) { if (!forced) h[bm] += depth * depth; break }
    }
    this.tl[i] = this.hl
    this.th[i] = this.hh
    this.td[i] = Math.max(depth, -1)
    this.tf[i] = best <= a0 ? 2 : best >= beta ? 1 : 0
    this.tv[i] = best > WIN - 300 ? best + ply : best < -WIN + 300 ? best - ply : best
    this.tm[i] = bm
    return best
  }

  private pvFrom(side: number, first: Move, max = 16): Move[] {
    const undo: [Move, number][] = []
    const pv = [first]
    let u = this.make(first)
    undo.push([first, u])
    let s = -side
    const seen = new Set<number>()
    while (pv.length < max) {
      const ms = this.gen(s)
      if (!ms.length) break
      let m: Move | undefined
      const i = this.hl & MASK
      if (ms.length === 1) m = ms[0]
      else if (this.tl[i] === this.hl && this.th[i] === this.hh && !seen.has(this.hl)) {
        const k = this.tm[i]
        m = ms.find(x => x.path[0] * 33 + x.path[x.path.length - 1] === k)
      }
      if (!m) break
      seen.add(this.hl)
      pv.push(m)
      u = this.make(m)
      undo.push([m, u])
      s = -s
    }
    for (const [m, x] of undo.reverse()) this.unmake(m, x)
    return pv
  }

  think(board: Board, side: Side, o: SearchOptions = {}): SearchResult {
    this.probe = o.probe
    this.nodes = 0
    this.end = o.ms ? performance.now() + o.ms : Infinity
    this.load(board, side)
    this.hist.fill(0)
    let roots: Line[] = this.gen(side).map(move => ({ move, score: 0, pv: [move] }))
    let done = 0
    if (!roots.length) return { lines: [], depth: 0, nodes: 0 }
    const max = o.depth ?? 40
    this.pathL[0] = this.hl
    this.pathH[0] = this.hh
    for (let d = 1; d <= max; d++) {
      const out: Line[] = []
      let alpha = -WIN * 2
      try {
        for (const r of roots) {
          const u = this.make(r.move)
          let v: number
          try {
            if (o.all || out.length === 0) v = -this.search(-side, d - 1, -WIN * 2, WIN * 2, 1)
            else {
              v = -this.search(-side, d - 1, -alpha - 1, -alpha, 1)
              if (v > alpha) v = -this.search(-side, d - 1, -WIN * 2, -alpha, 1)
            }
          } finally {
            this.unmake(r.move, u)
          }
          out.push({ move: r.move, score: v, pv: r.pv })
          if (v > alpha) alpha = v
        }
      } catch (e) {
        if (e instanceof Abort) { this.load(board, side); break }
        throw e
      }
      out.sort((a, b) => b.score - a.score)
      roots = out
      done = d
      roots[0].pv = this.pvFrom(side, roots[0].move)
      if (o.all) for (const r of roots.slice(1, 4)) r.pv = this.pvFrom(side, r.move)
      if (Math.abs(roots[0].score) > WIN - 300 && d >= WIN - Math.abs(roots[0].score)) break
      if (roots.length === 1 && o.ms && d >= 8) break
      if (o.stop?.()) break
    }
    return { lines: roots, depth: done, nodes: this.nodes }
  }
}

export const describeScore = (v: number): string =>
  v > WIN - 300 ? `wins in ${Math.ceil((WIN - v) / 2)}` : v < -WIN + 300 ? `loses in ${Math.ceil((WIN + v) / 2)}` : (v / 100).toFixed(1)
export const sameMove = (a: Move, b: Move) => long(a) === long(b)
