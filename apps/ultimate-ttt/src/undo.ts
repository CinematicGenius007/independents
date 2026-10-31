/**
 * Undo for local and machine games.
 *
 * Online games use the table's consent flow; a local game just needs the pure
 * answer to "what is the position if my last move and the reply to it go?".
 * The helper returns the truncated line and the rebuilt state, so the caller
 * can keep its budget in ordinary React state.
 */

import { stateFromMoves } from './game'
import type { GameState, Move, Player } from './game'
import { otherPlayer, undoTargetIn } from './gameLog'

export interface LocalUndo {
  /** The line with your latest move (and the rival reply) removed. */
  moves: Move[]
  /** The position after that line. */
  game: GameState
  /** Number of moves kept. */
  to: number
  /** Undo requests left after this one. */
  remainingBudget: number
}

/**
 * Pops your latest move and, if it has already happened, the reply to it.
 * Returns null when the rules do not allow undo, the budget is spent, the game
 * is over, or this side has not moved.
 */
export function undoLast(
  state: GameState,
  moves: readonly Move[],
  side: Player,
  remainingBudget: number = state.rules?.undo?.budget ?? 0,
): LocalUndo | null {
  if (state.winner) return null
  if (!state.rules?.undo) return null
  if (!(remainingBudget > 0)) return null

  // `current` after n moves is the starter when n is even, the other side when odd.
  const starter: Player = moves.length % 2 === 0 ? state.current : otherPlayer(state.current)
  const to = undoTargetIn(moves, starter, side)
  if (to === null) return null
  // Only the latest move and the one reply after it can be undone.
  if (moves.length - to > 2) return null

  const line = moves.slice(0, to)
  return {
    moves: line,
    game: stateFromMoves(starter, line, state.rules),
    to,
    remainingBudget: remainingBudget - 1,
  }
}
