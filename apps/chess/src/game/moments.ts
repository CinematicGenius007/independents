/** What was worth noticing in a move that was just played, for the board and the list of moves. */
import type { Move } from 'chess.js'
import { NAME } from './grid.ts'
import type { T } from './grid.ts'
import { motifs } from './see.ts'
import type { Motif } from './see.ts'

export interface Moment { name: string; c: string; /** Worth a line under the move in the list. */ big: boolean }
const RED = '#EF5034', YELLOW = '#F5B82E', BLUE = '#6DB6E3', PINK = '#F08BB2', GREEN = '#2FA88D'
/** Ideas that take an eye to see. Only shown to people who want the coach to name things. */
const IDEAS: [Motif, string, string][] = [
  ['fork', 'Fork', PINK], ['discovered-attack', 'Discovered attack', PINK], ['skewer', 'Skewer', PINK], ['pin', 'Pin', PINK], ['takes', 'Wins material', GREEN],
]
const seen = new WeakMap<Move, Motif[]>()
function ideas(m: Move): Motif[] {
  let out = seen.get(m)
  if (!out) { try { out = motifs(m.before, m.san) } catch { out = [] } seen.set(m, out) }
  return out
}
/** `coach` also names ideas such as forks. Without it, only what the rules make plain: check, mate, a new queen, a capture. */
export function moment(m: Move | null | undefined, coach: boolean): Moment | null {
  if (!m) return null
  if (m.san.endsWith('#')) return { name: 'Checkmate', c: RED, big: true }
  if (m.san.endsWith('+')) {
    const all = ideas(m)
    const name = all.includes('double-check') ? 'Double check' : all.includes('discovered-check') ? 'Discovered check' : 'Check'
    return { name: coach && name === 'Check' && all.includes('fork') ? 'Check and fork' : name, c: RED, big: true }
  }
  if (m.promotion) return { name: `A new ${NAME[m.promotion as T]}`, c: YELLOW, big: true }
  if (coach) { const all = ideas(m); const i = IDEAS.find(([k]) => all.includes(k)); if (i) return { name: i[1], c: i[2], big: true } }
  if (m.isEnPassant()) return { name: 'En passant', c: BLUE, big: false }
  if (m.isKingsideCastle() || m.isQueensideCastle()) return { name: 'Castles', c: BLUE, big: false }
  return m.captured && m.captured !== 'p' ? { name: `Takes the ${NAME[m.captured as T]}`, c: YELLOW, big: false } : null
}
/** Moves to underline in the list, by their place in it. */
export const moments = (moves: (Move | null)[], coach: boolean): Record<number, Moment> =>
  Object.fromEntries(moves.flatMap((m, i) => { const x = moment(m, coach); return x?.big ? [[i, x]] : [] }))
