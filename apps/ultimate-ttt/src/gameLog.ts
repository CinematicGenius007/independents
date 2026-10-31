/**
 * The accepted history of one game, and the pure fold that applies it.
 *
 * Moves and undo events share one append-only log. Undo never deletes an
 * entry: it appends an event that truncates the *effective* move line, and
 * replaying the events from the start reconstructs the same position. The
 * online table and the record codec both fold through this one function, so a
 * log that rebuilds a table in a browser also rebuilds the same game from a
 * replay link.
 */

import { applyMove, initialState, stateFromMoves } from './game'
import type { GameState, Move, Player } from './game'
import type { Rules } from './rules'

export interface MoveEvent {
  k: 'move'
  board: number
  cell: number
}

export interface UndoRequest {
  k: 'undo-request'
  /** The side asking; encoded in records so a replay needs no client ids. */
  by: Player
  /** The number of effective moves kept if the undo goes through. */
  to: number
}

export interface UndoAccept {
  k: 'undo-accept'
  by: Player
}

export interface UndoDecline {
  k: 'undo-decline'
  by: Player
}

export type GameEvent = MoveEvent | UndoRequest | UndoAccept | UndoDecline

export interface PendingUndo {
  /** The side that asked. */
  by: Player
  /** The effective move count the game returns to if accepted. */
  to: number
}

export interface GameLog {
  starter: Player
  rules?: Rules
  /** The effective line, after undos. */
  moves: Move[]
  /** Every accepted event, including moves that were later undone. */
  events: GameEvent[]
  game: GameState
  pendingUndo: PendingUndo | null
  undoBudget: { X: number; O: number }
}

export function otherPlayer(player: Player): Player {
  return player === 'X' ? 'O' : 'X'
}

export function initialUndoBudget(rules?: Rules): { X: number; O: number } {
  const budget = rules?.undo?.budget ?? 0
  return { X: budget, O: budget }
}

export function newGameLog(starter: Player = 'X', rules?: Rules): GameLog {
  const log: GameLog = {
    starter,
    moves: [],
    events: [],
    game: initialState(starter, rules),
    pendingUndo: null,
    undoBudget: initialUndoBudget(rules),
  }
  if (rules) log.rules = rules
  return log
}

/** Who made the move at index `index` in a game with this starter. */
export function playerAt(starter: Player, index: number): Player {
  return index % 2 === 0 ? starter : otherPlayer(starter)
}

/** The index of a side's most recent move, or null if they have not moved. */
export function undoTargetIn(moves: readonly Move[], starter: Player, side: Player): number | null {
  for (let i = moves.length - 1; i >= 0; i--) {
    if (playerAt(starter, i) === side) return i
  }
  return null
}

/**
 * A target is valid only for the mover's latest move. `to` is the number of
 * moves kept, so the rival's reply (if it happened) goes with it.
 */
function validTarget(log: GameLog, by: Player, to: unknown): to is number {
  if (typeof to !== 'number' || !Number.isInteger(to) || to < 0 || to >= log.moves.length) return false
  if (log.moves.length - to > 2) return false
  return playerAt(log.starter, to) === by
}

export function canRequestUndo(log: GameLog, side: Player): boolean {
  if (log.game.winner) return false
  if (!log.rules?.undo || log.undoBudget[side] <= 0) return false
  if (log.pendingUndo) return false
  const to = undoTargetIn(log.moves, log.starter, side)
  return to !== null && validTarget(log, side, to)
}

/** The message target for a side's latest move, or null when there is none. */
export function undoRequestTarget(log: GameLog, side: Player): number | null {
  if (!canRequestUndo(log, side)) return null
  return undoTargetIn(log.moves, log.starter, side)
}

function undoTo(log: GameLog, by: Player, to: number): GameLog {
  const moves = log.moves.slice(0, to)
  const game = stateFromMoves(log.starter, moves, log.rules)
  return {
    ...log,
    moves,
    game,
    pendingUndo: null,
    undoBudget: { ...log.undoBudget, [by]: log.undoBudget[by] - 1 },
  }
}

/**
 * Applies one accepted event, or returns null if it is not allowed. The
 * online reducer treats null as "ignore this message"; the record decoder
 * treats it as "reject this record", which is why validation is strict here.
 */
export function applyGameEvent(log: GameLog, event: GameEvent): GameLog | null {
  switch (event.k) {
    case 'move': {
      const next = applyMove(log.game, { board: event.board, cell: event.cell })
      if (!next) return null
      return {
        ...log,
        moves: [...log.moves, { board: event.board, cell: event.cell }],
        events: [...log.events, event],
        game: next,
        // A move answers an undo request by declining it.
        pendingUndo: null,
      }
    }
    case 'undo-request': {
      if (event.by !== 'X' && event.by !== 'O') return null
      if (!canRequestUndo(log, event.by)) return null
      if (!validTarget(log, event.by, event.to)) return null
      const asked: GameLog = { ...log, events: [...log.events, event] }
      if (log.rules?.undo?.mode === 'consent') {
        return { ...asked, pendingUndo: { by: event.by, to: event.to } }
      }
      return undoTo(asked, event.by, event.to)
    }
    case 'undo-accept': {
      if (event.by !== 'X' && event.by !== 'O') return null
      const pending = log.pendingUndo
      if (!pending || pending.by === event.by || log.game.winner) return null
      if (log.undoBudget[pending.by] <= 0) return null
      if (!validTarget(log, pending.by, pending.to)) return null
      const accepted = { ...log, events: [...log.events, event] }
      return undoTo(accepted, pending.by, pending.to)
    }
    case 'undo-decline': {
      if (event.by !== 'X' && event.by !== 'O') return null
      const pending = log.pendingUndo
      if (!pending || pending.by === event.by) return null
      return { ...log, events: [...log.events, event], pendingUndo: null }
    }
  }
}
