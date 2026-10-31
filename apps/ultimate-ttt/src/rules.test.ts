import { describe, expect, it } from 'vitest'
import { parseRules, roomRules, rulesKey } from './rules'
import { hashSeed, makeRng } from './seed'
import { locked, startLocks } from './locks'

describe('rules', () => {
  it('treats absent and empty rules as classic', () => {
    expect(parseRules(undefined)).toEqual({ ok: true, rules: undefined })
    expect(parseRules({ v: 1 })).toEqual({ ok: true, rules: undefined })
    expect(parseRules({ v: 1, locks: {} })).toEqual({ ok: true, rules: undefined })
  })

  it('validates rules from the wire', () => {
    const rules = {
      v: 1,
      undo: { mode: 'consent', budget: 3 },
      locks: { start: { kind: 'cell', count: 4, plies: 6, seed: 99 }, capture: { plies: 2 } },
    }
    expect(parseRules(rules)).toEqual({ ok: true, rules })

    for (const bad of [
      { v: 2 },
      { v: 1, undo: { mode: 'nah', budget: 1 } },
      { v: 1, undo: { mode: 'free', budget: -1 } },
      { v: 1, locks: { start: { kind: 'board', count: 2, plies: 3, seed: 1 } } },
      { v: 1, locks: { start: { kind: 'cell', count: 81, plies: 3, seed: 1 } } },
      { v: 1, locks: { start: { kind: 'cell', count: 1, plies: 0, seed: 1 } } },
      { v: 1, locks: { capture: { plies: 0 } } },
    ]) {
      expect(parseRules(bad)).toEqual({ ok: false })
    }
  })

  it('seeds room rules from the room code', () => {
    const options = {
      undo: { mode: 'free' as const, budget: 2 },
      locks: { start: { kind: 'cell' as const, count: 3, plies: 8 }, capture: { plies: 2 } },
    }
    const a = roomRules('ABCDE', options)
    const b = roomRules('ABCDE', options)
    expect(a).toEqual(b)
    expect(roomRules('FGHIJ', options)).not.toEqual(a)
    expect(a?.locks?.start?.seed).toBe(hashSeed('ABCDE'))
    expect(roomRules('ABCDE')).toBeUndefined()
  })

  it('keys different rules differently', () => {
    expect(rulesKey({ v: 1, undo: { mode: 'free', budget: 1 } })).not.toBe(
      rulesKey({ v: 1, undo: { mode: 'consent', budget: 1 } }),
    )
  })
})

describe('start locks', () => {
  it('places the same locks from the same seed, and never at the opening twice', () => {
    const rules = { kind: 'cell' as const, count: 5, plies: 7, seed: hashSeed('room') }
    const first = startLocks(rules)
    const second = startLocks(rules)
    expect(first).toEqual(second)
    expect(first).toHaveLength(5)
    expect(new Set(first.map(lock => `${lock.board}/${lock.cell}`)).size).toBe(5)
    expect(first.every(lock => lock.from === 0 && lock.until === 7)).toBe(true)
    expect(locked(first, first[0].board, first[0].cell ?? null, 0)).toBe(true)
    expect(locked(first, first[0].board, first[0].cell ?? null, 7)).toBe(false)
  })

  it('locks one board when asked for a board lock', () => {
    const locks = startLocks({ kind: 'board', count: 1, plies: 3, seed: 1 })
    expect(locks).toHaveLength(1)
    expect(locks[0].kind).toBe('board')
  })

  it('uses a deterministic seeded generator', () => {
    const a = makeRng(42)
    const b = makeRng(42)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
    expect(hashSeed('same')).toBe(hashSeed('same'))
    expect(hashSeed('same')).not.toBe(hashSeed('different'))
  })
})
