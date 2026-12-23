import { parseMove, play, startBoard } from './rules.ts'
import type { Board, Move, Side } from './rules.ts'
export function linePlies(moves: string[], b: Board = startBoard(), side: Side = 1): { b: Board; side: Side; move: Move | null }[] {
  const out: { b: Board; side: Side; move: Move | null }[] = [{ b, side, move: null }]
  for (const t of moves) {
    const m = parseMove(b, side, t)
    if (!m) break
    b = play(b, m)
    side = -side as Side
    out.push({ b, side, move: m })
  }
  return out
}
