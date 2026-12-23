import { count, key, long, outcome, legalMoves, play as apply, startBoard } from '../../../apps/checkers/src/game/rules.ts'
import type { Side } from '../../../apps/checkers/src/game/rules.ts'
import type { Rules } from './rules'

export const checkersRules: Rules = {
  id: 'checkers',
  maxMove: 40,
  load(moves) {
    let b = startBoard()
    let side: Side = 1
    let quiet = 0
    const keys = [key(b, side)]
    const out: string[] = []
    const end = () => outcome(b, side, keys, quiet)
    const play = (text: string): string | null => {
      if (end()) return null
      // Only the full path is accepted, so two jumps with the same ends never get mixed up.
      const m = legalMoves(b, side).find(x => long(x) === text)
      if (!m) return null
      quiet = m.caps.length || Math.abs(b[m.path[0]]) === 1 ? 0 : quiet + 1
      b = apply(b, m)
      side = -side as Side
      keys.push(key(b, side))
      out.push(text)
      return text
    }
    for (const m of moves) if (!play(m)) throw new Error(`stored move is not legal: ${m}`)
    return {
      moves: out,
      turn: () => (side > 0 ? 0 : 1),
      play,
      result() {
        const o = end()
        return o && { winner: o.winner === 0 ? null : o.winner > 0 ? 0 : 1, why: o.why }
      },
      canWin: s => count(b, s ? -1 : 1).all > 0,
    }
  },
}
