/**
 * Ultimate tic-tac-toe, as a pure function of the moves made.
 *
 * The rules used to live inside the click handler. They live here now because
 * online play needs every browser in a room to reach the same board from the
 * same list of moves, and the only way to be sure of that is for the rules to
 * be one deterministic function that nothing else can reach into.
 *
 * Variant rules (undo, locks) are passed in from {@link Rules} and never read
 * from a clock or an unseeded random source, so a game is still entirely
 * described by its moves and its rules.
 */

import { activeLocks, blockingLock, locked, lockRemaining, pruneLocks, startLocks } from './locks'
import type { Lock } from './locks'
import type { Rules } from './rules'

export type Player = 'X' | 'O'
export type Cell = Player | null
export type BoardWinner = Player | 'tie' | null

export interface GameState {
  /** Nine small boards of nine cells each. */
  boards: Cell[][]
  /** Who has taken each small board, if anyone. */
  boardWinners: BoardWinner[]
  current: Player
  /** The small board the next move must be played in; null means any. */
  activeBoard: number | null
  winner: BoardWinner
  moveCount: number
  /** Locks still in force, in deterministic order. Empty in classic games. */
  locks: Lock[]
  /** The rules this game was started under; absent means classic. */
  rules?: Rules
}

export interface Move {
  board: number
  cell: number
}

export const WIN_LINES: [number, number, number][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
]

export function checkWinner(board: (Cell | BoardWinner)[]): BoardWinner {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] !== 'tie' && board[a] === board[b] && board[a] === board[c]) {
      return board[a] as Player
    }
  }
  if (board.every(cell => cell !== null)) return 'tie'
  return null
}

export function initialState(starter: Player = 'X', rules?: Rules): GameState {
  const state: GameState = {
    boards: Array.from({ length: 9 }, () => Array<Cell>(9).fill(null)),
    boardWinners: Array<BoardWinner>(9).fill(null),
    current: starter,
    activeBoard: null,
    winner: null,
    moveCount: 0,
    locks: rules?.locks?.start ? startLocks(rules.locks.start) : [],
  }
  if (rules) state.rules = rules
  return state
}

/**
 * The board the player is confined to, or null for a free choice.
 *
 * With no locks this is exactly `activeBoard`, preserving classic rules. With
 * locks, a forced board that is locked — or whose empty cells are all locked —
 * stops forcing, which is what makes a lock worth playing around.
 */
export function forcedBoard(state: GameState, locks: readonly Lock[] = state.locks): number | null {
  const active = state.activeBoard
  if (active === null) return null
  // With no locks this is the classic answer exactly, even for hand-built
  // positions that normal play can never produce.
  if (locks.length === 0) return active
  // ApplyMove never leaves a decided board active, but keep the classic
  // answer for hand-built states.
  if (state.boardWinners[active] !== null) return active
  if (locked(locks, active, null, state.moveCount)) return null
  for (let cell = 0; cell < 9; cell++) {
    if (!state.boards[active][cell] && !locked(locks, active, cell, state.moveCount)) return active
  }
  return null
}

/** Whether a board or cell is locked in this position. `cell` null means the board itself. */
export function isLocked(state: GameState, board: number, cell: number | null = null): boolean {
  return locked(state.locks, board, cell, state.moveCount)
}

/** The lock covering a board or cell at this ply, if any. */
export function lockAt(state: GameState, board: number, cell: number | null = null): Lock | null {
  return blockingLock(state.locks, board, cell, state.moveCount)
}

/** How many plies a board or cell stays locked, or zero when it is free. */
export function lockPliesLeft(state: GameState, board: number, cell: number | null = null): number {
  const lock = lockAt(state, board, cell)
  return lock ? lockRemaining(lock, state.moveCount) : 0
}

function lockMessage(what: 'board' | 'cell', lock: Lock, ply: number): string {
  const left = lockRemaining(lock, ply)
  return `That ${what} is locked for ${left} more ${left === 1 ? 'ply' : 'plies'}.`
}

/** Why a move cannot be played, or null if it can. */
export function moveError(state: GameState, move: Move): string | null {
  if (state.winner) return 'The game is over.'
  if (!Number.isInteger(move.board) || move.board < 0 || move.board > 8) return 'No such board.'
  if (!Number.isInteger(move.cell) || move.cell < 0 || move.cell > 8) return 'No such cell.'
  if (state.boardWinners[move.board]) return 'That board is already decided.'

  const forced = forcedBoard(state)
  if (forced !== null && forced !== move.board) return 'You must play in the highlighted board.'
  if (state.boards[move.board][move.cell]) return 'That cell is taken.'

  const boardLock = blockingLock(state.locks, move.board, null, state.moveCount)
  if (boardLock) {
    if (fallbackAllows(state, move)) return null
    return lockMessage('board', boardLock, state.moveCount)
  }
  const cellLock = blockingLock(state.locks, move.board, move.cell, state.moveCount)
  if (cellLock) {
    if (fallbackAllows(state, move)) return null
    return lockMessage('cell', cellLock, state.moveCount)
  }
  return null
}

/** Whether a move is legal ignoring the early-expiry fallback. */
function allowedWithLocks(state: GameState, move: Move, locks: readonly Lock[]): boolean {
  if (state.winner) return false
  if (!Number.isInteger(move.board) || move.board < 0 || move.board > 8) return false
  if (!Number.isInteger(move.cell) || move.cell < 0 || move.cell > 8) return false
  if (state.boardWinners[move.board] !== null) return false
  if (state.boards[move.board][move.cell]) return false
  const forced = forcedBoard(state, locks)
  if (forced !== null && forced !== move.board) return false
  if (locked(locks, move.board, null, state.moveCount)) return false
  if (locked(locks, move.board, move.cell, state.moveCount)) return false
  return true
}

function candidatesWith(state: GameState, locks: readonly Lock[]): Move[] {
  if (state.winner) return []
  const forced = forcedBoard(state, locks)
  const boards = forced === null ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [forced]
  const moves: Move[] = []
  for (const board of boards) {
    if (state.boardWinners[board] !== null) continue
    if (locked(locks, board, null, state.moveCount)) continue
    for (let cell = 0; cell < 9; cell++) {
      if (state.boards[board][cell]) continue
      if (locked(locks, board, cell, state.moveCount)) continue
      moves.push({ board, cell })
    }
  }
  return moves
}

/**
 * If a locked position has no legal move, expire the earliest-ending lock one
 * ply early. Only locks that actually block the search are dropped, so the
 * normal case is untouched.
 */
function fallbackAllows(state: GameState, move: Move): boolean {
  return legalMoves(state).some(candidate => candidate.board === move.board && candidate.cell === move.cell)
}

/** Locks to carry into the next position, dropping an early-expired lock when needed. */
function locksAfterMove(state: GameState, move: Move, nextPly: number): Lock[] {
  let kept = pruneLocks(state.locks, nextPly)
  if (allowedWithLocks(state, move, kept)) return kept

  let active = activeLocks(kept, state.moveCount)
  while (active.length > 0) {
    let earliest = 0
    for (let i = 1; i < active.length; i++) {
      if (active[i].until < active[earliest].until) earliest = i
    }
    const drop = active[earliest]
    active = active.filter((_, i) => i !== earliest)
    kept = kept.filter(lock => lock !== drop)
    if (allowedWithLocks(state, move, kept)) return kept
  }
  return kept
}

/**
 * Plays a move for whoever is to play. Returns the new state, or null if the
 * move is illegal — so a replayed log with a bad entry in it is skipped by
 * everyone identically, rather than throwing on some machines and not others.
 */
export function applyMove(state: GameState, move: Move): GameState | null {
  if (moveError(state, move)) return null

  const boards = state.boards.map((board, b) =>
    b === move.board ? board.map((cell, c) => (c === move.cell ? state.current : cell)) : board,
  )
  const boardWinners = [...state.boardWinners]
  const local = checkWinner(boards[move.board])
  if (local) boardWinners[move.board] = local

  // A drawn small board counts for nobody on the big one.
  const big = checkWinner(boardWinners.map(w => (w === 'tie' ? null : w)))
  // ...but if every small board is decided and nobody has three, it is a draw.
  const winner: BoardWinner =
    big && big !== 'tie' ? big : boardWinners.every(w => w !== null) ? 'tie' : null

  const nextPly = state.moveCount + 1
  let locks = locksAfterMove(state, move, nextPly)

  // Capturing a board can lock the board the winning cell points to.
  const capture = state.rules?.locks?.capture
  if (capture && local && local !== 'tie') {
    locks = [...locks, { kind: 'board', board: move.cell, from: nextPly, until: nextPly + capture.plies }]
  }

  // The cell you played picks the board your opponent must play in, unless
  // that board is already decided, in which case they may play anywhere.
  const next = move.cell
  const result: GameState = {
    boards,
    boardWinners,
    current: state.current === 'X' ? 'O' : 'X',
    activeBoard: boardWinners[next] ? null : next,
    winner,
    moveCount: nextPly,
    locks,
  }
  if (state.rules) result.rules = state.rules
  return result
}

/** Every legal move in a position. */
export function legalMoves(state: GameState): Move[] {
  if (state.winner) return []
  const normal = candidatesWith(state, state.locks)
  if (normal.length > 0) return normal

  // Stuck only because locks overlap: let the earliest one go, then the next
  // if that was not enough. The board still has empty cells, so this ends.
  let locks = activeLocks(state.locks, state.moveCount)
  while (locks.length > 0) {
    let earliest = 0
    for (let i = 1; i < locks.length; i++) {
      if (locks[i].until < locks[earliest].until) earliest = i
    }
    locks = locks.filter((_, i) => i !== earliest)
    const moves = candidatesWith(state, locks)
    if (moves.length > 0) return moves
  }
  return candidatesWith(state, [])
}

/** Rebuilds a position from its starter and move line. Illegal entries stop the replay. */
export function stateFromMoves(starter: Player, moves: readonly Move[], rules?: Rules): GameState {
  let state = initialState(starter, rules)
  for (const move of moves) {
    const next = applyMove(state, move)
    if (!next) break
    state = next
  }
  return state
}

export function boardsWon(state: GameState, player: Player): number {
  return state.boardWinners.filter(w => w === player).length
}
