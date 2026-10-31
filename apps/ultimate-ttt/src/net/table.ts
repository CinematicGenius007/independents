/**
 * An online table, as a fold over the room's message log.
 *
 * There is no host. The rooms service stamps every message with a sequence
 * number, and every browser — including the sender, via echo — applies the
 * messages in that order through {@link reduceTable}. Same messages, same
 * order, same pure function: same table everywhere, with nobody in charge.
 *
 * That also makes the awkward cases simple:
 *
 * - **Races.** Two people claim X at once; the one sequenced first gets it,
 *   and both browsers agree which that was.
 * - **Cheating, of the lazy kind.** A move from someone not seated on the side
 *   to play is ignored by every reducer, so there is nothing to argue about.
 * - **Late joiners and reloads.** The service keeps the log for this game and
 *   replays it on join; folding it rebuilds the board exactly. The log is
 *   never rebased, so the history every browser folds is the same history.
 *
 * Variant games add sourced events: an optional opening `rules` message, and
 * undo requests answered by the rival. The service still only sequences; all
 * validation happens here, identically on every client.
 */

import { parseRules } from '../rules'
import type { Rules } from '../rules'
import { applyGameEvent, canRequestUndo, newGameLog, undoRequestTarget, undoTargetIn } from '../gameLog'
import type { GameEvent, GameLog, PendingUndo } from '../gameLog'
import type { GameState, Move, Player } from '../game'
import type { MatchRecord } from '../record'

export type TableMessage =
  /** Take a side. Ignored if it is taken or the sender already has one. */
  | { k: 'claim'; side: Player }
  /** Set variant rules before the first move. Ignored once play has started. */
  | { k: 'rules'; rules?: Rules }
  | { k: 'move'; board: number; cell: number }
  /** Ask to return to before your latest move. `to` is the number of moves kept. */
  | { k: 'undo-request'; to: number }
  /** The rival agrees to the pending request. */
  | { k: 'undo-accept' }
  /** The rival refuses the pending request. */
  | { k: 'undo-decline' }
  /**
   * Start a fresh game once this one is over. Sides swap, so the other player
   * opens. The new seats are derived from the table, never taken from the
   * message, and the log is never rebased: every browser — present from the
   * start or joining later — validates the rematch against the same complete
   * history, so a bogus one is ignored by all of them alike.
   */
  | { k: 'rematch' }

export interface Seats {
  X: string | null
  O: string | null
}

export interface Table {
  seats: Seats
  game: GameState
  /** How many games this table has started, so the UI can tell them apart. */
  round: number
  /** Who opens the current game. Always X today, kept for the record codec. */
  starter: Player
  /** The effective moves of the current game, after any undos. */
  moves: Move[]
  /** Every accepted game event, including moves later undone. */
  events: GameEvent[]
  /** Variant rules, or absent for a classic game. */
  rules?: Rules
  /** Whether the opening rules have been fixed (by a rules message or the first move). */
  rulesSet: boolean
  /** An undo asked for and not yet answered, declined, or overtaken by a move. */
  pendingUndo: PendingUndo | null
  /** Undo requests left to each side this game. */
  undoBudget: { X: number; O: number }
}

export function emptyTable(rules?: Rules): Table {
  const parsed = parseRules(rules)
  const normal = parsed.ok ? parsed.rules : undefined
  return {
    seats: { X: null, O: null },
    round: 1,
    ...newGameLog('X', normal),
    rulesSet: normal !== undefined,
  }
}

/** The side a client sits on, or null for a spectator. */
export function sideOf(table: Table, client: string): Player | null {
  if (table.seats.X === client) return 'X'
  if (table.seats.O === client) return 'O'
  return null
}

function isMessage(value: unknown): value is TableMessage {
  if (!value || typeof value !== 'object') return false
  const m = value as Record<string, unknown>
  if (m.k === 'claim') return m.side === 'X' || m.side === 'O'
  if (m.k === 'rules') {
    return m.rules === undefined || m.rules === null || (typeof m.rules === 'object' && !Array.isArray(m.rules))
  }
  if (m.k === 'move') return typeof m.board === 'number' && typeof m.cell === 'number'
  if (m.k === 'undo-request') return typeof m.to === 'number' && Number.isInteger(m.to)
  if (m.k === 'undo-accept') return true
  if (m.k === 'undo-decline') return true
  if (m.k === 'rematch') return true
  return false
}

function asLog(table: Table): GameLog {
  const log: GameLog = {
    starter: table.starter,
    moves: table.moves,
    events: table.events,
    game: table.game,
    pendingUndo: table.pendingUndo,
    undoBudget: table.undoBudget,
  }
  if (table.rules) log.rules = table.rules
  return log
}

function withLog(table: Table, log: GameLog, rulesSet: boolean = table.rulesSet): Table {
  const next: Table = {
    seats: table.seats,
    round: table.round,
    rulesSet,
    starter: log.starter,
    game: log.game,
    moves: log.moves,
    events: log.events,
    pendingUndo: log.pendingUndo,
    undoBudget: log.undoBudget,
  }
  if (log.rules) next.rules = log.rules
  return next
}

/**
 * Applies one sequenced message. Anything malformed or not allowed is a no-op,
 * never an exception: a bad message from one client must not be able to stop
 * everyone else's game.
 */
export function reduceTable(table: Table, from: string, data: unknown): Table {
  if (!isMessage(data)) return table

  switch (data.k) {
    case 'claim': {
      if (table.seats[data.side] !== null || sideOf(table, from) !== null) return table
      return { ...table, seats: { ...table.seats, [data.side]: from } }
    }
    case 'rules': {
      // Rules are an opening choice, not something to change mid-game or after
      // another client has already fixed them.
      if (table.rulesSet || table.moves.length > 0 || table.events.length > 0) return table
      const parsed = parseRules(data.rules)
      if (!parsed.ok) return table
      return withLog(table, newGameLog('X', parsed.rules), true)
    }
    case 'move': {
      if (sideOf(table, from) !== table.game.current) return table
      if (!table.seats.X || !table.seats.O) return table // no moves until both sit
      const next = applyGameEvent(asLog(table), { k: 'move', board: data.board, cell: data.cell })
      return next ? withLog(table, next, true) : table
    }
    case 'undo-request': {
      const side = sideOf(table, from)
      if (side === null || !table.seats.X || !table.seats.O) return table
      const next = applyGameEvent(asLog(table), { k: 'undo-request', by: side, to: data.to })
      return next ? withLog(table, next) : table
    }
    case 'undo-accept': {
      const side = sideOf(table, from)
      if (side === null) return table
      const next = applyGameEvent(asLog(table), { k: 'undo-accept', by: side })
      return next ? withLog(table, next) : table
    }
    case 'undo-decline': {
      const side = sideOf(table, from)
      if (side === null) return table
      const next = applyGameEvent(asLog(table), { k: 'undo-decline', by: side })
      return next ? withLog(table, next) : table
    }
    case 'rematch': {
      // Only a seated player, and only once the game is over: nobody can reset
      // a game in progress or reseat anyone.
      if (sideOf(table, from) === null || table.game.winner === null) return table
      const log = newGameLog('X', table.rules)
      return withLog(
        { ...table, seats: { X: table.seats.O, O: table.seats.X }, round: table.round + 1 },
        log,
      )
    }
  }
}

/** The rematch a seated player sends once the game is over. */
export function rematchMessage(): TableMessage {
  return { k: 'rematch' }
}

/** The opening rules message. */
export function rulesMessage(rules?: Rules): TableMessage {
  return rules ? { k: 'rules', rules } : { k: 'rules' }
}

/** Where an undo would cut the move line, or null when there is nothing to undo. */
export function undoTarget(table: Table, side: Player): number | null {
  return undoTargetIn(table.moves, table.starter, side)
}

/** Whether this side may ask to undo right now. */
export function canUndo(table: Table, side: Player): boolean {
  return canRequestUndo(asLog(table), side)
}

/** A ready-to-send undo request, or null when the side cannot ask. */
export function undoRequestMessage(table: Table, side: Player): TableMessage | null {
  const to = undoRequestTarget(asLog(table), side)
  return to === null ? null : { k: 'undo-request', to }
}

export function undoAcceptMessage(): TableMessage {
  return { k: 'undo-accept' }
}

export function undoDeclineMessage(): TableMessage {
  return { k: 'undo-decline' }
}

/** Whether this side is the rival who can answer the pending request. */
export function canRespondToUndo(table: Table, side: Player): boolean {
  return table.pendingUndo !== null && table.pendingUndo.by !== side
}

/** The current game as a record, ready for a replay link. */
export function tableRecord(table: Table): MatchRecord {
  const record: MatchRecord = { starter: table.starter, moves: table.moves }
  if (table.rules) record.rules = table.rules
  if (table.rules || table.events.some(event => event.k !== 'move')) record.events = table.events
  return record
}

/** Folds a whole log, oldest first. */
export function replay(log: { from: string; data: unknown }[], start: Table = emptyTable()): Table {
  return log.reduce((table, entry) => reduceTable(table, entry.from, entry.data), start)
}
