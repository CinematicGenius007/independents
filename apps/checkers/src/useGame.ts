import { useCallback, useMemo, useState } from 'react'
import { key, legalMoves, long, outcome, play } from './game/rules.ts'
import type { Board, Move, Side } from './game/rules.ts'

export interface Ply { b: Board; side: Side; move: Move | null; quiet: number }
/** One game as a list of positions. The last one is now. */
export function useGame(start: Board, first: Side = 1) {
  const [plies, setPlies] = useState<Ply[]>(() => [{ b: start, side: first, move: null, quiet: 0 }])
  const now = plies[plies.length - 1]
  const over = useMemo(() => outcome(now.b, now.side, plies.map(p => key(p.b, p.side)), now.quiet), [plies, now])
  const moves = useMemo(() => (over ? [] : legalMoves(now.b, now.side)), [now, over])
  const add = useCallback((m: Move) => setPlies(ps => {
    const p = ps[ps.length - 1]
    const quiet = m.caps.length || Math.abs(p.b[m.path[0]]) === 1 ? 0 : p.quiet + 1
    return [...ps, { b: play(p.b, m), side: -p.side as Side, move: m, quiet }]
  }), [])
  const back = useCallback((n: number) => setPlies(ps => ps.slice(0, Math.max(1, ps.length - n))), [])
  const reset = useCallback((b: Board, s: Side = 1, list: Move[] = []) => {
    const ps: Ply[] = [{ b, side: s, move: null, quiet: 0 }]
    for (const m of list) { const p = ps[ps.length - 1]; ps.push({ b: play(p.b, m), side: -p.side as Side, move: m, quiet: 0 }) }
    setPlies(ps)
  }, [])
  const text = useMemo(() => plies.slice(1).map(p => long(p.move!)), [plies])
  return { plies, now, over, moves, add, back, reset, text }
}
