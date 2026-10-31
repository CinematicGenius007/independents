/**
 * Timing locks on boards and cells.
 *
 * A lock is a half-open interval in plies: it applies while `from <= ply <
 * until`. Keeping them as data in the game state means every browser, replay
 * and AI search sees exactly the same restrictions without a clock.
 */

import type { StartLocksRules } from './rules'
import { makeRng } from './seed'

export type LockKind = 'cell' | 'board'

export interface Lock {
  kind: LockKind
  board: number
  /** Present for a cell lock; a board lock covers every cell of the board. */
  cell?: number
  /** First ply the lock applies to. */
  from: number
  /** First ply it no longer applies to. */
  until: number
}

/** Whether a lock covers `cell` (or the whole board when `cell` is null) at `ply`. */
export function locked(locks: readonly Lock[], board: number, cell: number | null, ply: number): boolean {
  return locks.some(
    lock =>
      lock.from <= ply &&
      ply < lock.until &&
      lock.board === board &&
      (lock.kind === 'board' || lock.cell === cell),
  )
}

/** The lock that blocks a position longest, for a message or a countdown. */
export function blockingLock(locks: readonly Lock[], board: number, cell: number | null, ply: number): Lock | null {
  let found: Lock | null = null
  for (const lock of locks) {
    if (lock.from > ply || ply >= lock.until || lock.board !== board) continue
    if (lock.kind !== 'board' && lock.cell !== cell) continue
    if (!found || lock.until > found.until) found = lock
  }
  return found
}

/** Locks that are still in force at `ply`. */
export function activeLocks(locks: readonly Lock[], ply: number): Lock[] {
  return locks.filter(lock => lock.from <= ply && ply < lock.until)
}

/** Drops locks that have expired by `ply`. */
export function pruneLocks(locks: readonly Lock[], ply: number): Lock[] {
  return locks.filter(lock => lock.until > ply)
}

/** How many more plies a lock has, at least zero. */
export function lockRemaining(lock: Lock, ply: number): number {
  return Math.max(0, lock.until - ply)
}

/**
 * The starting locks for a variant. Placement comes only from the seed. Cells
 * are distinct and at most eighty, and a board lock is exactly one board, so the
 * opening position always has at least one unlocked cell.
 */
export function startLocks(rules: StartLocksRules): Lock[] {
  const rng = makeRng(rules.seed)
  const from = 0
  const until = rules.plies

  if (rules.kind === 'board') {
    const board = Math.floor(rng() * 9)
    return [{ kind: 'board', board, from, until }]
  }

  const count = Math.max(1, Math.min(80, Math.floor(rules.count)))
  const pool = Array.from({ length: 81 }, (_, i) => i)
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rng() * (81 - i))
    const swap = pool[i]
    pool[i] = pool[j]
    pool[j] = swap
  }
  return pool
    .slice(0, count)
    .sort((a, b) => a - b)
    .map(index => ({
      kind: 'cell' as const,
      board: Math.floor(index / 9),
      cell: index % 9,
      from,
      until,
    }))
}
