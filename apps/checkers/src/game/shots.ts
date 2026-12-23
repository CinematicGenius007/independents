/**
 * Finds shots: give pieces away, force every reply, come out ahead.
 * Used both to mine the shot collection and to spot shots during a game.
 */
import { count, legalMoves, play } from './rules.ts'
import type { Board, Move, Side } from './rules.ts'

export interface Shot {
  line: Move[]
  /** Pieces ahead at the end, compared with the start. */
  gain: number
  gives: number
  takes: number
  /** Pieces taken by the biggest single jump. */
  big: number
  kings: boolean
}
const worth = (b: Board, s: Side) => {
  let v = 0
  for (let i = 1; i <= 32; i++) if (b[i]) v += (b[i] * s > 0 ? 1 : -1) * (Math.abs(b[i]) === 2 ? 1.5 : 1)
  return v
}

/** Best forced result for `me`. Every reply must be a jump, so the tree stays tiny. */
function solve(b: Board, side: Side, me: Side, gifts: number, budget: { n: number }): { v: number; line: Move[] } {
  if (--budget.n < 0) return { v: -99, line: [] }
  const ms = legalMoves(b, side)
  if (!ms.length) return { v: side === me ? -50 : 50, line: [] }
  const jump = ms[0].caps.length > 0
  let best: { v: number; line: Move[] } | null = null
  const better = (v: number) => !best || (side === me ? v > best.v : v < best.v)
  if (jump) {
    for (const m of ms) {
      const r = solve(play(b, m), -side as Side, me, gifts, budget)
      if (better(r.v)) best = { v: r.v, line: [m, ...r.line] }
    }
    return best!
  }
  best = { v: worth(b, me), line: [] }
  if (side !== me || gifts <= 0) return best
  for (const m of ms) {
    const n = play(b, m)
    const rs = legalMoves(n, -side as Side)
    if (!rs.length || !rs[0].caps.length) continue
    const r = solve(n, -side as Side, me, gifts - 1, budget)
    if (better(r.v)) best = { v: r.v, line: [m, ...r.line] }
  }
  return best
}

export function findShot(b: Board, side: Side, gifts = 4): Shot | null {
  const ms = legalMoves(b, side)
  if (!ms.length || ms[0].caps.length) return null
  const r = solve(b, side, side, gifts, { n: 6000 })
  if (!r.line.length || r.v < worth(b, side) + 1) return null
  let n = b
  let s = side
  let gives = 0
  let takes = 0
  let big = 0
  for (const m of r.line) {
    if (s === side) { takes += m.caps.length; big = Math.max(big, m.caps.length) } else gives += m.caps.length
    n = play(n, m)
    s = -s as Side
  }
  if (!gives) return null
  return { line: r.line, gain: r.v - worth(b, side), gives, takes, big, kings: count(n, side).kings > count(b, side).kings }
}

/** What `me` is worth after the forced play from here, and the line that gets there. */
export const follow = (b: Board, side: Side, me: Side, gifts = 5) => {
  const n = { n: 20000 }
  const r = solve(b, side, me, gifts, n)
  return { value: r.v, line: r.line }
}
