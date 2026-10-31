import { describe, expect, it } from 'vitest'
import { applyMove, forcedBoard, initialState, legalMoves } from './game'
import type { Move, Player } from './game'
import type { Rules } from './rules'
import {
  canRespondToUndo,
  canUndo,
  emptyTable,
  reduceTable,
  replay,
  sideOf,
  tableRecord,
  undoTarget,
  undoRequestMessage,
} from './net/table'
import type { Table, TableMessage } from './net/table'
import { decodeRecord, encodeRecord, stateAt } from './record'
import { undoLast } from './undo'

const A = 'alice-client-01'
const B = 'bob-client-0002'

/** O takes board 0 on move ten; undoing that move must take the capture back. */
const CAPTURE: Move[] = [
  { board: 0, cell: 0 },
  { board: 0, cell: 3 },
  { board: 3, cell: 0 },
  { board: 0, cell: 4 },
  { board: 4, cell: 0 },
  { board: 0, cell: 8 },
  { board: 8, cell: 0 },
  { board: 0, cell: 6 },
  { board: 6, cell: 0 },
  { board: 0, cell: 7 },
]

const FREE: Rules = { v: 1, undo: { mode: 'free', budget: 2 } }
const CONSENT: Rules = { v: 1, undo: { mode: 'consent', budget: 2 } }

function seated(rules?: Rules): Table {
  return replay([
    { from: A, data: { k: 'claim', side: 'X' } },
    { from: B, data: { k: 'claim', side: 'O' } },
    ...(rules ? [{ from: A, data: { k: 'rules', rules } }] : []),
  ])
}

function send(table: Table, side: Player, message: TableMessage): Table {
  return reduceTable(table, side === 'X' ? A : B, message)
}

function play(table: Table, moves: Move[]): Table {
  for (const move of moves) {
    const before = table.game.moveCount
    table = send(table, table.game.current, { k: 'move', ...move })
    if (table.game.moveCount !== before + 1) {
      throw new Error(`refused ${JSON.stringify(move)} at ply ${before}`)
    }
  }
  return table
}

describe('undo', () => {
  it('takes back a capture and restores the forcing, without deleting history', () => {
    let table = play(seated(FREE), CAPTURE)
    expect(table.game.boardWinners[0]).toBe('O')
    expect(table.game.moveCount).toBe(10)
    expect(undoTarget(table, 'O')).toBe(9)

    table = send(table, 'O', { k: 'undo-request', to: 9 })
    expect(table.moves).toHaveLength(9)
    expect(table.game.boardWinners[0]).toBeNull()
    expect(table.game.moveCount).toBe(9)
    expect(table.game.current).toBe('O')
    expect(forcedBoard(table.game)).toBe(0)
    expect(table.undoBudget).toEqual({ X: 2, O: 1 })
    // The ten move events are still in the log; the undo was appended.
    expect(table.events.filter(event => event.k === 'move')).toHaveLength(10)
    expect(table.events[table.events.length - 1]).toEqual({ k: 'undo-request', by: 'O', to: 9 })

    const decoded = decodeRecord(encodeRecord(tableRecord(table)))
    expect(decoded).not.toBeNull()
    expect(decoded!.rules).toEqual(FREE)
    expect(decoded!.moves).toEqual(table.moves)
    expect(decoded!.events).toEqual(table.events)
    expect(stateAt(decoded!, decoded!.moves.length)).toEqual(table.game)
  })

  it('holds a consent request until the rival accepts', () => {
    const start = play(seated(CONSENT), CAPTURE.slice(0, 2))
    let table = send(start, 'X', { k: 'undo-request', to: 0 })
    expect(table.pendingUndo).toEqual({ by: 'X', to: 0 })
    expect(table.moves).toHaveLength(2)
    expect(table.undoBudget.X).toBe(2)
    expect(canUndo(table, 'X')).toBe(false)
    expect(canRespondToUndo(table, 'O')).toBe(true)
    expect(canRespondToUndo(table, 'X')).toBe(false)

    const accepted = send(table, 'O', { k: 'undo-accept' })
    expect(accepted.pendingUndo).toBeNull()
    expect(accepted.moves).toEqual([])
    expect(accepted.game.moveCount).toBe(0)
    expect(accepted.undoBudget.X).toBe(1)
    expect(accepted.events[accepted.events.length - 1]).toEqual({ k: 'undo-accept', by: 'O' })

    const declined = send(table, 'O', { k: 'undo-decline' })
    expect(declined.pendingUndo).toBeNull()
    expect(declined.moves).toEqual(start.moves)
    expect(declined.game).toEqual(start.game)
    expect(declined.undoBudget.X).toBe(2)
  })

  it('auto-declines a pending request when a move arrives', () => {
    let table = play(seated(CONSENT), CAPTURE.slice(0, 2))
    table = send(table, 'O', { k: 'undo-request', to: 1 })
    expect(table.pendingUndo).toEqual({ by: 'O', to: 1 })
    const move = legalMoves(table.game)[0]
    table = send(table, 'X', { k: 'move', ...move })
    expect(table.pendingUndo).toBeNull()
    expect(table.moves).toHaveLength(3)
    expect(table.undoBudget.O).toBe(2)
  })

  it('lets the first of two simultaneous requests win', () => {
    let table = play(seated(CONSENT), CAPTURE.slice(0, 2))
    table = send(table, 'X', { k: 'undo-request', to: 0 })
    const second = send(table, 'O', { k: 'undo-request', to: 1 })
    expect(second).toBe(table)
    expect(second.pendingUndo).toEqual({ by: 'X', to: 0 })
    expect(second.events.filter(event => event.k === 'undo-request')).toHaveLength(1)
  })

  it('refuses undo once the budget is spent', () => {
    const once: Rules = { v: 1, undo: { mode: 'free', budget: 1 } }
    let table = play(seated(once), CAPTURE.slice(0, 2))
    table = send(table, 'O', { k: 'undo-request', to: 1 })
    expect(table.moves).toHaveLength(1)
    expect(table.undoBudget.O).toBe(0)

    for (let i = 0; i < 2; i++) {
      table = send(table, table.game.current, { k: 'move', ...legalMoves(table.game)[0] })
    }
    const before = table.moves.length
    const target = undoTarget(table, 'O')
    expect(target).not.toBeNull()
    const refused = send(table, 'O', { k: 'undo-request', to: target! })
    expect(refused).toBe(table)
    expect(refused.moves).toHaveLength(before)
  })

  it('offers a request only when it can work', () => {
    let table = play(seated(CONSENT), CAPTURE.slice(0, 2))
    expect(undoRequestMessage(table, 'X')).toEqual({ k: 'undo-request', to: 0 })
    table = send(table, 'X', { k: 'undo-request', to: 0 })
    expect(undoRequestMessage(table, 'X')).toBeNull()
  })

  it('rebuilds the same table by folding the same log again', () => {
    const log = [
      { from: A, data: { k: 'claim', side: 'X' } },
      { from: B, data: { k: 'claim', side: 'O' } },
      { from: A, data: { k: 'rules', rules: CONSENT } },
      ...CAPTURE.slice(0, 4).map((move, i) => ({
        from: i % 2 === 0 ? A : B,
        data: { k: 'move', ...move },
      })),
      { from: B, data: { k: 'undo-request', to: 3 } },
      { from: A, data: { k: 'undo-decline' } },
      { from: B, data: { k: 'undo-request', to: 3 } },
      { from: A, data: { k: 'undo-accept' } },
    ]
    const first = replay(log)
    const second = replay(log)
    expect(second).toEqual(first)
    expect(first.moves).toHaveLength(3)
    expect(first.undoBudget.O).toBe(1)
    expect(sideOf(first, A)).toBe('X')
  })

  it('pops a human move and the machine reply together', () => {
    const rules: Rules = { v: 1, undo: { mode: 'free', budget: 2 } }
    let state = initialState('X', rules)
    const line: Move[] = []
    for (let i = 0; i < 4; i++) {
      const move = legalMoves(state)[0]
      line.push(move)
      state = applyMove(state, move)!
    }
    expect(state.current).toBe('X')
    expect(state.moveCount).toBe(4)

    const undone = undoLast(state, line, 'X')
    expect(undone).not.toBeNull()
    expect(undone!.to).toBe(2)
    expect(undone!.moves).toHaveLength(2)
    expect(undone!.game.moveCount).toBe(2)
    expect(undone!.game.current).toBe('X')
    expect(undone!.remainingBudget).toBe(1)

    const machine: Rules = { v: 1, undo: { mode: 'free', budget: 1 } }
    state = initialState('O', machine)
    const secondLine: Move[] = []
    for (let i = 0; i < 4; i++) {
      const move = legalMoves(state)[0]
      secondLine.push(move)
      state = applyMove(state, move)!
    }
    const reply = undoLast(state, secondLine, 'O')
    expect(reply!.to).toBe(2)
    expect(reply!.moves).toHaveLength(2)
  })

  it('does not allow local undo when the rules or budget say no', () => {
    const state = initialState('X')
    expect(undoLast(state, [{ board: 4, cell: 4 }], 'X', 1)).toBeNull()
    const rules: Rules = { v: 1, undo: { mode: 'free', budget: 1 } }
    const played = initialState('X', rules)
    expect(undoLast(played, [], 'X', 1)).toBeNull()
    expect(undoLast(played, [{ board: 4, cell: 4 }], 'X', 0)).toBeNull()
  })

  it('keeps a rematch on the same rules and refills the budgets', () => {
    let table = play(seated(CONSENT), CAPTURE.slice(0, 2))
    table = send(table, 'X', { k: 'undo-request', to: 0 })
    table = send(table, 'O', { k: 'undo-accept' })
    expect(table.undoBudget.X).toBe(1)

    table = { ...table, game: { ...table.game, winner: 'X' } }
    const next = send(table, 'O', { k: 'rematch' })
    expect(next.round).toBe(2)
    expect(next.rules).toEqual(CONSENT)
    expect(next.moves).toEqual([])
    expect(next.events).toEqual([])
    expect(next.pendingUndo).toBeNull()
    expect(next.undoBudget).toEqual({ X: 2, O: 2 })
  })

  it('refuses undo after the game is over', () => {
    const table = play(seated(FREE), CAPTURE.slice(0, 2))
    const over = { ...table, game: { ...table.game, winner: 'X' as const } }
    expect(canUndo(over, 'O')).toBe(false)
    expect(send(over, 'O', { k: 'undo-request', to: 1 })).toBe(over)
    const state = { ...initialState('X', FREE), winner: 'X' as const }
    expect(undoLast(state, CAPTURE.slice(0, 2), 'O')).toBeNull()
  })

  it('starts a local table with its rules already fixed', () => {
    const table = emptyTable(FREE)
    expect(table.rules).toEqual(FREE)
    expect(table.rulesSet).toBe(true)
    expect(table.undoBudget).toEqual({ X: 2, O: 2 })
    expect(reduceTable(table, A, { k: 'rules', rules: CONSENT })).toBe(table)
  })

  it('ignores undo in a classic table', () => {
    const classic = play(seated(), CAPTURE.slice(0, 2))
    expect(send(classic, 'X', { k: 'undo-request', to: 0 })).toBe(classic)
    expect(emptyTable().undoBudget).toEqual({ X: 0, O: 0 })
  })

  it('only accepts a rules message before play starts', () => {
    let table = seated()
    table = send(table, 'X', { k: 'rules', rules: FREE })
    expect(table.rules).toEqual(FREE)
    // The first rules message wins; a second cannot change the room underneath it.
    expect(send(table, 'O', { k: 'rules', rules: CONSENT })).toBe(table)
    table = play(table, CAPTURE.slice(0, 1))
    const late = send(table, 'O', { k: 'rules', rules: CONSENT })
    expect(late).toBe(table)
  })
})
