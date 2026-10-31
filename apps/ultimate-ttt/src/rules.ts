/**
 * The rules a game is played under, as data.
 *
 * `undefined` is classic ultimate tic-tac-toe: no undo, no locks, and the same
 * wire format every replay link has always used. A rules object switches a
 * game to a variant, and is part of the record, so a variant can never be
 * mistaken for a classic game with the same moves.
 */

import { hashSeed } from './seed'

export type UndoMode = 'free' | 'consent'

export interface UndoRules {
  /** `free` undoes at once (local play); `consent` needs the rival's yes. */
  mode: UndoMode
  /** Undo requests each side gets for the whole game. */
  budget: number
}

export interface StartLocksRules {
  /** Lock individual cells, or one whole small board. */
  kind: 'cell' | 'board'
  /** How many cells to lock. A board lock always has exactly one board. */
  count: number
  /** How long the lock lasts, counted from the first ply. */
  plies: number
  /** Seed for the deterministic placement, usually hashed from the room code. */
  seed: number
}

export interface CaptureLocksRules {
  /** Plies the board a winning cell points to stays locked after a capture. */
  plies: number
}

export interface LockRules {
  start?: StartLocksRules
  capture?: CaptureLocksRules
}

export interface Rules {
  /** Rules schema version. Only version 1 exists. */
  v: 1
  undo?: UndoRules
  locks?: LockRules
}

export type RulesParse = { ok: true; rules: Rules | undefined } | { ok: false }

export const RULES_VERSION = 1

function intIn(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : null
}

/**
 * Validates a rules object from a message or a decoded record. A valid empty
 * object means classic (returned as `undefined`); an invalid one is rejected so
 * the reducer can ignore it rather than silently changing the game.
 */
export function parseRules(value: unknown): RulesParse {
  if (value === undefined || value === null) return { ok: true, rules: undefined }
  if (typeof value !== 'object' || Array.isArray(value)) return { ok: false }
  const source = value as Record<string, unknown>
  if (source.v !== undefined && source.v !== RULES_VERSION) return { ok: false }

  const rules: Rules = { v: RULES_VERSION }

  if (source.undo !== undefined) {
    if (typeof source.undo !== 'object' || source.undo === null || Array.isArray(source.undo)) return { ok: false }
    const undo = source.undo as Record<string, unknown>
    const mode = undo.mode
    if (mode !== 'free' && mode !== 'consent') return { ok: false }
    const budget = intIn(undo.budget, 0, 255)
    if (budget === null) return { ok: false }
    rules.undo = { mode, budget }
  }

  if (source.locks !== undefined) {
    if (typeof source.locks !== 'object' || source.locks === null || Array.isArray(source.locks)) return { ok: false }
    const locks = source.locks as Record<string, unknown>
    const out: LockRules = {}

    if (locks.start !== undefined) {
      if (typeof locks.start !== 'object' || locks.start === null || Array.isArray(locks.start)) return { ok: false }
      const start = locks.start as Record<string, unknown>
      const kind = start.kind
      if (kind !== 'cell' && kind !== 'board') return { ok: false }
      const count = intIn(start.count, 1, kind === 'board' ? 1 : 80)
      if (count === null) return { ok: false }
      const plies = intIn(start.plies, 1, 99)
      if (plies === null) return { ok: false }
      const seed = intIn(start.seed, 0, 0xffffffff)
      if (seed === null) return { ok: false }
      out.start = { kind, count, plies, seed }
    }

    if (locks.capture !== undefined) {
      if (typeof locks.capture !== 'object' || locks.capture === null || Array.isArray(locks.capture)) return { ok: false }
      const capture = locks.capture as Record<string, unknown>
      const plies = intIn(capture.plies, 1, 99)
      if (plies === null) return { ok: false }
      out.capture = { plies }
    }

    if (out.start || out.capture) rules.locks = out
  }

  if (!rules.undo && !rules.locks) return { ok: true, rules: undefined }
  return { ok: true, rules }
}

/** A deterministic rules key for hashing a variant match number. */
export function rulesKey(rules: Rules): string {
  const undo = rules.undo ? `u${rules.undo.mode === 'consent' ? 'c' : 'f'}${rules.undo.budget}` : 'u-'
  const start = rules.locks?.start
    ? `s${rules.locks.start.kind === 'board' ? 'b' : 'c'}${rules.locks.start.count}.${rules.locks.start.plies}.${
        rules.locks.start.seed >>> 0
      }`
    : 's-'
  const capture = rules.locks?.capture ? `c${rules.locks.capture.plies}` : 'c-'
  return `v${rules.v}|${undo}|${start}|${capture}`
}

export interface RoomRulesOptions {
  undo?: UndoRules
  locks?: {
    start?: Omit<StartLocksRules, 'seed'>
    capture?: CaptureLocksRules
  }
}

/**
 * Rules for a room, with start locks seeded from its code. The same code gives
 * the same starting position on every device, and a different code scatters
 * the locks differently.
 */
export function roomRules(code: string, options: RoomRulesOptions = {}): Rules | undefined {
  const rules: Rules = { v: RULES_VERSION }
  if (options.undo) rules.undo = { ...options.undo }
  if (options.locks?.start || options.locks?.capture) {
    rules.locks = {}
    if (options.locks.start) rules.locks.start = { ...options.locks.start, seed: hashSeed(code) }
    if (options.locks.capture) rules.locks.capture = { ...options.locks.capture }
  }
  const parsed = parseRules(rules)
  if (!parsed.ok) throw new Error('Invalid room rules.')
  return parsed.rules
}
