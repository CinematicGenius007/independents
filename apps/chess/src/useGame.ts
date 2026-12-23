import { useCallback, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { START, epd, legal, plies as walk, turnOf } from './game/line.ts'
import type { Ply } from './game/line.ts'

export interface Over { winner: 'w' | 'b' | null; why: string }
export function outcome(plies: Ply[]): Over | null {
  const now = plies[plies.length - 1]
  const c = new Chess(now.fen)
  if (c.isCheckmate()) return { winner: turnOf(now.fen) === 'w' ? 'b' : 'w', why: 'checkmate' }
  if (c.isStalemate()) return { winner: null, why: 'stalemate' }
  if (c.isInsufficientMaterial()) return { winner: null, why: 'not enough pieces' }
  if (+now.fen.split(' ')[4] >= 100) return { winner: null, why: 'fifty quiet moves' }
  const k = epd(now.fen)
  return plies.filter(p => epd(p.fen) === k).length >= 3 ? { winner: null, why: 'repetition' } : null
}
/** One game as a list of positions. The last one is now. */
export function useGame(start = START) {
  const [plies, setPlies] = useState<Ply[]>(() => walk([], start))
  const now = plies[plies.length - 1]
  const over = useMemo(() => outcome(plies), [plies])
  const moves = useMemo(() => (over ? [] : legal(now.fen)), [now, over])
  const add = useCallback((u: string) => setPlies(ps => { const n = walk([u], ps[ps.length - 1].fen); return n.length > 1 ? [...ps, n[1]] : ps }), [])
  const back = useCallback((n: number) => setPlies(ps => ps.slice(0, Math.max(1, ps.length - n))), [])
  const reset = useCallback((fen = START, list: string[] = []) => setPlies(walk(list, fen)), [])
  const text = useMemo(() => plies.slice(1).map(p => p.move!.san), [plies])
  return { plies, now, turn: turnOf(now.fen), over, moves, add, back, reset, text }
}
