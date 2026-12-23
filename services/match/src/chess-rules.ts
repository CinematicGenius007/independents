import { Chess } from 'chess.js'
import type { Game, Result, Rules } from './rules'

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/

export const chessRules: Rules = {
  id: 'chess',
  maxMove: 5,
  load(moves) {
    const g = new Chess()
    const out: string[] = []
    const play = (text: string): string | null => {
      const m = UCI.exec(text)
      if (!m || g.isGameOver()) return null
      try {
        const done = g.move({ from: m[1], to: m[2], promotion: m[3] })
        const uci = done.from + done.to + (done.promotion ?? '')
        // A promotion must be spelled out, and nothing else may carry one.
        if (uci !== text) { g.undo(); return null }
        out.push(uci)
        return uci
      } catch {
        return null
      }
    }
    for (const m of moves) if (!play(m)) throw new Error(`stored move is not legal: ${m}`)
    const game: Game = {
      moves: out,
      turn: () => (g.turn() === 'w' ? 0 : 1),
      play,
      result(): Result | null {
        if (g.isCheckmate()) return { winner: g.turn() === 'w' ? 1 : 0, why: 'checkmate' }
        if (g.isStalemate()) return { winner: null, why: 'stalemate' }
        if (g.isInsufficientMaterial()) return { winner: null, why: 'not enough pieces' }
        if (g.isThreefoldRepetition()) return { winner: null, why: 'repetition' }
        if (g.isDrawByFiftyMoves()) return { winner: null, why: 'fifty quiet moves' }
        return null
      },
      canWin(side) {
        const own = g.board().flat().filter(p => p && p.color === (side ? 'b' : 'w')).map(p => p!.type)
        return own.some(t => t === 'q' || t === 'r' || t === 'p') || own.length > 2
      },
    }
    return game
  },
}
