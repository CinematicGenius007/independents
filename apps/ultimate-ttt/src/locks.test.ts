import { describe, expect, it } from 'vitest'
import { applyMove, initialState, isLocked, legalMoves, moveError, forcedBoard } from './game'
import type { GameState, Move } from './game'
import { chooseMove } from './ai'
import { hashSeed, makeRng } from './seed'
import type { Rules } from './rules'

/** The capture sequence from the rules tests: O takes board 0 on the tenth move. */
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

function play(moves: Move[], state = initialState()): GameState {
  for (const move of moves) {
    const next = applyMove(state, move)
    if (!next) throw new Error(`illegal: ${JSON.stringify(move)} — ${moveError(state, move)}`)
    state = next
  }
  return state
}

describe('locks', () => {
  it('applies from the start ply and stops at the end ply', () => {
    const boardLock = { kind: 'board' as const, board: 3, from: 2, until: 5 }
    const cellLock = { kind: 'cell' as const, board: 3, cell: 4, from: 2, until: 5 }
    expect(isLocked({ ...initialState(), moveCount: 1, locks: [boardLock] }, 3, 0)).toBe(false)
    expect(isLocked({ ...initialState(), moveCount: 2, locks: [boardLock] }, 3, 0)).toBe(true)
    expect(isLocked({ ...initialState(), moveCount: 4, locks: [cellLock] }, 3, 4)).toBe(true)
    expect(isLocked({ ...initialState(), moveCount: 4, locks: [cellLock] }, 3, 5)).toBe(false)
    expect(isLocked({ ...initialState(), moveCount: 5, locks: [cellLock] }, 3, 4)).toBe(false)
  })

  it('locks the board a capture points at, then expires', () => {
    const rules: Rules = { v: 1, locks: { capture: { plies: 3 } } }
    let state = play(CAPTURE, initialState('X', rules))

    expect(state.boardWinners[0]).toBe('O')
    expect(state.activeBoard).toBe(7)
    expect(isLocked(state, 7)).toBe(true)
    expect(state.locks).toContainEqual({ kind: 'board', board: 7, from: 10, until: 13 })
    // The forced board is locked, so the opponent gets a free choice.
    expect(forcedBoard(state)).toBeNull()
    expect(legalMoves(state).every(move => move.board !== 7)).toBe(true)
    expect(moveError(state, { board: 7, cell: 0 })).toMatch(/That board is locked for 3 more plies/)

    for (let i = 0; i < 3; i++) {
      const move = legalMoves(state)[0]
      state = applyMove(state, move)!
    }
    expect(isLocked(state, 7)).toBe(false)
  })

  it('lets the earliest lock expire when every remaining cell is locked', () => {
    const locks = Array.from({ length: 9 }, (_, board) => ({
      kind: 'board' as const,
      board,
      from: 0,
      until: 3,
    }))
    const state: GameState = { ...initialState(), activeBoard: 0, locks }
    const moves = legalMoves(state)
    expect(moves.length).toBeGreaterThan(0)
    const move = moves[0]
    expect(moveError(state, move)).toBeNull()
    const next = applyMove(state, move)
    expect(next).not.toBeNull()
    expect(next!.locks.length).toBeLessThan(locks.length)
  })

  it('excludes locked starting cells and explains why', () => {
    const rules: Rules = { v: 1, locks: { start: { kind: 'cell', count: 8, plies: 4, seed: hashSeed('room') } } }
    const state = initialState('X', rules)
    expect(state.locks).toHaveLength(8)
    expect(legalMoves(state).every(move => !isLocked(state, move.board, move.cell))).toBe(true)

    const locked = state.locks[0]
    const error = moveError(state, { board: locked.board, cell: locked.cell ?? 0 })
    expect(error).toMatch(/That cell is locked/)
  })

  it('the machine only chooses legal moves in a locked game', () => {
    const rules: Rules = {
      v: 1,
      locks: {
        start: { kind: 'cell', count: 6, plies: 12, seed: hashSeed('ai-room') },
        capture: { plies: 3 },
      },
    }
    const state = initialState('X', rules)
    const rng = makeRng(7)
    const move = chooseMove(state, 'rookie', rng)
    expect(moveError(state, move)).toBeNull()
  })

  it('always has a legal move and terminates in seeded fuzz playouts', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const rules: Rules = {
        v: 1,
        locks: {
          start: {
            kind: seed % 3 === 0 ? 'board' : 'cell',
            count: seed % 3 === 0 ? 1 : 1 + (seed % 8),
            plies: 1 + (seed % 12),
            seed: hashSeed(`fuzz-${seed}`),
          },
          capture: { plies: 1 + (seed % 6) },
        },
      }
      let state = initialState(seed % 2 === 0 ? 'X' : 'O', rules)
      const rng = makeRng(seed * 101)
      let movesPlayed = 0
      while (!state.winner) {
        const moves = legalMoves(state)
        expect(moves.length).toBeGreaterThan(0)
        const move = moves[Math.floor(rng() * moves.length)]
        const next = applyMove(state, move)
        expect(next).not.toBeNull()
        state = next!
        movesPlayed++
        expect(movesPlayed).toBeLessThanOrEqual(81)
      }
      expect(legalMoves(state)).toEqual([])
    }
  })
})
