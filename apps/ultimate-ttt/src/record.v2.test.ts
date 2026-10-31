import { describe, expect, it } from 'vitest'
import { applyMove, initialState, legalMoves } from './game'
import type { Move } from './game'
import { applyGameEvent, newGameLog, playerAt } from './gameLog'
import type { GameEvent } from './gameLog'
import { hashSeed } from './seed'
import type { Rules } from './rules'
import { decodeRecord, encodeRecord, matchNumber, stateAt } from './record'
import type { MatchRecord } from './record'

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

/** The baseline is a classic game generated before variants existed. */
function classicGame(limit: number, firstSeed = 7): MatchRecord {
  let state = initialState('X')
  const moves: Move[] = []
  let seed = firstSeed
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  while (!state.winner && moves.length < limit) {
    const legal = legalMoves(state)
    const move = legal[Math.floor(rand() * legal.length)]
    moves.push(move)
    state = applyMove(state, move)!
  }
  return { starter: 'X', moves }
}

function fold(events: GameEvent[], rules?: Rules): { moves: Move[]; game: ReturnType<typeof initialState> } {
  let log = newGameLog('X', rules)
  for (const event of events) {
    const next = applyGameEvent(log, event)
    if (!next) throw new Error(`illegal event ${event.k}`)
    log = next
  }
  return { moves: log.moves, game: log.game }
}

function moveEvents(moves: Move[]): GameEvent[] {
  return moves.map(move => ({ k: 'move' as const, ...move }))
}

describe('record v2', () => {
  it('keeps classic replay links byte-for-byte and their match numbers unchanged', async () => {
    const record = classicGame(20)
    expect(encodeRecord(record)).toBe('AigCCFkJ2VmcSVQUwA')
    expect(await matchNumber(record)).toBe('KSS-V9V')
    expect(decodeRecord('AigCCFkJ2VmcSVQUwA')).toEqual(record)
  })

  it('still spells a move-only classic record as v1, whatever extra event array it carries', () => {
    const record = classicGame(10, 3)
    const withEvents: MatchRecord = { ...record, events: moveEvents(record.moves) }
    expect(encodeRecord(withEvents)).toBe(encodeRecord(record))
    // Classic links have no event array; the moves are the whole game.
    expect(decodeRecord(encodeRecord(withEvents))).toEqual(record)
  })

  it('round-trips a game containing an undo', async () => {
    const rules: Rules = { v: 1, undo: { mode: 'free', budget: 2 } }
    const events = [...moveEvents(CAPTURE), { k: 'undo-request' as const, by: 'O' as const, to: 9 }]
    const after = fold(events, rules)
    const record: MatchRecord = { starter: 'X', moves: after.moves, rules, events }

    const code = encodeRecord(record)
    const decoded = decodeRecord(code)
    expect(decoded).toEqual(record)
    expect(decoded!.moves).toHaveLength(9)
    expect(stateAt(decoded!, decoded!.moves.length)).toEqual(after.game)
    expect(after.game.boardWinners[0]).toBeNull()
    expect(await matchNumber(decoded!)).toBe(await matchNumber(record))
  })

  it('round-trips a consent request, decline, request and accept', () => {
    const rules: Rules = { v: 1, undo: { mode: 'consent', budget: 2 } }
    const events: GameEvent[] = [
      ...moveEvents(CAPTURE.slice(0, 4)),
      { k: 'undo-request', by: 'O', to: 3 },
      { k: 'undo-decline', by: 'X' },
      { k: 'undo-request', by: 'O', to: 3 },
      { k: 'undo-accept', by: 'X' },
    ]
    const after = fold(events, rules)
    const record: MatchRecord = { starter: 'X', moves: after.moves, rules, events }
    expect(decodeRecord(encodeRecord(record))).toEqual(record)
    expect(after.moves).toHaveLength(3)
  })

  it('round-trips a pending request that a move auto-declines', () => {
    const rules: Rules = { v: 1, undo: { mode: 'consent', budget: 2 } }
    let log = newGameLog('X', rules)
    const events: GameEvent[] = []
    for (const move of CAPTURE.slice(0, 2)) {
      const event: GameEvent = { k: 'move', ...move }
      log = applyGameEvent(log, event)!
      events.push(event)
    }
    const request: GameEvent = { k: 'undo-request', by: 'O', to: 1 }
    log = applyGameEvent(log, request)!
    events.push(request)
    expect(log.pendingUndo).not.toBeNull()
    const answer: GameEvent = { k: 'move', ...legalMoves(log.game)[0] }
    log = applyGameEvent(log, answer)!
    events.push(answer)
    expect(log.pendingUndo).toBeNull()

    const record: MatchRecord = { starter: 'X', moves: log.moves, rules, events }
    expect(decodeRecord(encodeRecord(record))).toEqual(record)
  })

  it('gives variant games their own match numbers', async () => {
    const rules: Rules = { v: 1, undo: { mode: 'free', budget: 2 } }
    const events = [...moveEvents(CAPTURE.slice(0, 6)), { k: 'undo-request' as const, by: 'O' as const, to: 5 }]
    const after = fold(events, rules)
    const variant: MatchRecord = { starter: 'X', moves: after.moves, rules, events }
    const classic: MatchRecord = { starter: 'X', moves: after.moves }
    expect(await matchNumber(variant)).toMatch(/^[0-9A-Z]{3}-[0-9A-Z]{3}$/)
    expect(await matchNumber(variant)).not.toBe(await matchNumber(classic))
    expect(await matchNumber(variant)).not.toBe(
      await matchNumber({ ...variant, rules: { v: 1, undo: { mode: 'consent', budget: 2 } } }),
    )
  })

  it('round-trips a locks-only variant and rebuilds its starting locks', () => {
    const rules: Rules = {
      v: 1,
      locks: {
        start: { kind: 'cell', count: 4, plies: 5, seed: hashSeed('record-room') },
        capture: { plies: 2 },
      },
    }
    const record: MatchRecord = { starter: 'X', moves: [], rules }
    const decoded = decodeRecord(encodeRecord(record))
    expect(decoded).toEqual(record)
    expect(decoded!.events).toBeUndefined()
    expect(stateAt(decoded!, 0).locks).toEqual(stateAt(record, 0).locks)
    expect(stateAt(decoded!, 0).locks).toHaveLength(4)
  })

  it('round-trips a variant with only moves and no undo history', () => {
    const rules: Rules = { v: 1, locks: { capture: { plies: 2 } } }
    const record: MatchRecord = { starter: 'X', moves: [{ board: 4, cell: 4 }, { board: 4, cell: 0 }], rules }
    const decoded = decodeRecord(encodeRecord(record))
    expect(decoded).toEqual(record)
    expect(decoded!.events).toBeUndefined()
  })

  it('round-trips start locks and a capture lock together with an undo', () => {
    const rules: Rules = {
      v: 1,
      undo: { mode: 'free', budget: 2 },
      locks: {
        start: { kind: 'cell', count: 6, plies: 20, seed: hashSeed('combo-room') },
        capture: { plies: 2 },
      },
    }
    let log = newGameLog('X', rules)
    while (log.moves.length < 8 && !log.game.winner) {
      const move = legalMoves(log.game)[0]
      log = applyGameEvent(log, { k: 'move', ...move })!
    }
    const to = log.moves.length - 1
    const by = playerAt(log.starter, to)
    log = applyGameEvent(log, { k: 'undo-request', by, to })!
    expect(log.moves).toHaveLength(to)

    const record: MatchRecord = { starter: 'X', moves: log.moves, rules, events: log.events }
    const decoded = decodeRecord(encodeRecord(record))
    expect(decoded).toEqual(record)
    expect(stateAt(decoded!, decoded!.moves.length)).toEqual(log.game)
  })

  it('rejects non-canonical and inconsistent variant records', () => {
    const rules: Rules = { v: 1, undo: { mode: 'free', budget: 2 } }
    const events = [...moveEvents(CAPTURE.slice(0, 6)), { k: 'undo-request' as const, by: 'O' as const, to: 5 }]
    const after = fold(events, rules)
    const record: MatchRecord = { starter: 'X', moves: after.moves, rules, events }
    const code = encodeRecord(record)

    expect(decodeRecord(code)).not.toBeNull()
    expect(decodeRecord(code.slice(0, -4))).toBeNull()
    expect(decodeRecord(code + 'A')).toBeNull()
    expect(() => encodeRecord({ ...record, moves: [] })).toThrow()

    // Flipping the last character either breaks the padding or the events.
    const last = code[code.length - 1]
    const bumped = code.slice(0, -1) + (last === 'A' ? 'B' : 'A')
    expect(decodeRecord(bumped)).toBeNull()
  })
})
