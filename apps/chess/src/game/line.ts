import { Chess, type Move } from 'chess.js'
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export interface Ply { fen: string; move: Move | null }
export const uci = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')
export const fromUci = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
/** Plays moves (SAN or UCI) and keeps every position. Stops at the first move that is not legal. */
export function plies(moves: string[], start = START): Ply[] {
  const c = new Chess(start)
  const out: Ply[] = [{ fen: start, move: null }]
  for (const m of moves) {
    try { const v = c.move(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m) ? fromUci(m) : m); out.push({ fen: v.after, move: v }) } catch { break }
  }
  return out
}
export const legal = (fen: string): Move[] => new Chess(fen).moves({ verbose: true })
export const turnOf = (fen: string) => fen.split(' ')[1] as 'w' | 'b'
export const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
/** An engine line in written moves. */
export const say = (fen: string, moves: string[], n = 6) => plies(moves.slice(0, n), fen).slice(1).map(p => p.move!.san)
export const number = (ply: number, first: 'w' | 'b' = 'w') => { const p = ply + (first === 'b' ? 1 : 0); return `${Math.floor(p / 2) + 1}${p % 2 ? '\u2026' : '.'}` }
