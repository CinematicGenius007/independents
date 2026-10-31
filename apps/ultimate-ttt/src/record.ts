/**
 * A finished game, as something small enough to put in a link.
 *
 * The rules are a pure function of the moves, so a game *is* its event list.
 * The list is bit-packed: a move in a forced board needs only the cell (4
 * bits), a free choice needs board and cell (7 bits), and undo events carry a
 * two-bit tag. Classic games keep the original version-1 spelling byte for
 * byte. Decoding replays the events through the real rules, so a link carrying
 * an illegal or non-canonical line is rejected rather than shown.
 *
 * The match number is a short hash of the same record. Anyone replaying a link
 * recomputes it, which shows the moves were not altered along the way. Variant
 * records hash their rules and full event line, so they cannot share a number
 * with a classic game of the same visible moves. It is a label, not a
 * registry: nothing stops someone inventing a legal game.
 */

import { applyMove, forcedBoard, initialState, stateFromMoves } from './game'
import type { GameState, Move, Player } from './game'
import { applyGameEvent, newGameLog } from './gameLog'
import type { GameEvent, GameLog } from './gameLog'
import { parseRules, rulesKey } from './rules'
import type { Rules } from './rules'

export interface MatchRecord {
  starter: Player
  /** The effective move line, after any undos. */
  moves: Move[]
  /** Variant rules; absent for a classic game. */
  rules?: Rules
  /**
   * The full accepted event line for a variant game, including undo events.
   * Absent for classic records, which keep their original shape and spelling.
   */
  events?: GameEvent[]
}

const VERSION = 1
const VERSION_V2 = 2
const MAX_MOVES = 81
const MAX_EVENTS = 255
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

class BitWriter {
  private bytes: number[] = []
  private used = 8 // bits used in the last byte; 8 means "start a new one"

  write(value: number, bits: number): void {
    for (let i = bits - 1; i >= 0; i--) {
      if (this.used === 8) {
        this.bytes.push(0)
        this.used = 0
      }
      this.bytes[this.bytes.length - 1] |= ((value >> i) & 1) << (7 - this.used)
      this.used++
    }
  }

  result(): number[] {
    return this.bytes
  }
}

class BitReader {
  private pos = 0
  constructor(private bytes: Uint8Array) {}

  get remaining(): number {
    return this.bytes.length * 8 - this.pos
  }

  read(bits: number): number | null {
    if (this.remaining < bits) return null
    let value = 0
    for (let i = 0; i < bits; i++) {
      const byte = this.bytes[this.pos >> 3]
      value = (value << 1) | ((byte >> (7 - (this.pos & 7))) & 1)
      this.pos++
    }
    return value
  }
}

function toBase64Url(bytes: number[]): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null
  try {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
    return Uint8Array.from(binary, c => c.charCodeAt(0))
  } catch {
    return null
  }
}

function sameMoves(a: readonly Move[], b: readonly Move[]): boolean {
  return a.length === b.length && a.every((move, i) => move.board === b[i].board && move.cell === b[i].cell)
}

function recordEvents(record: MatchRecord): GameEvent[] {
  return record.events ?? record.moves.map(move => ({ k: 'move' as const, ...move }))
}

/**
 * Rules byte:
 *   0 undo enabled, 1 consent, 2 locks, 3 start locks, 4 start locks a board,
 *   5 capture locks, 6 parameter extension follows, 7 reserved.
 * The extension holds the numeric parameters in a fixed order:
 *   undo budget, start count, start plies, 32-bit seed, capture plies.
 */
function writeRules(out: BitWriter, rules: Rules): void {
  const undo = rules.undo
  const start = rules.locks?.start
  const capture = rules.locks?.capture
  let byte = 0
  if (undo) byte |= 1
  if (undo?.mode === 'consent') byte |= 2
  if (start || capture) byte |= 4
  if (start) byte |= 8
  if (start?.kind === 'board') byte |= 16
  if (capture) byte |= 32
  if (undo || start || capture) byte |= 64
  out.write(byte, 8)
  if (!(byte & 64)) return
  if (undo) out.write(undo.budget, 8)
  if (start) {
    out.write(start.count, 8)
    out.write(start.plies, 8)
    out.write(start.seed >>> 0, 32)
  }
  if (capture) out.write(capture.plies, 8)
}

function readRules(reader: BitReader): Rules | undefined | null {
  const byte = reader.read(8)
  if (byte === null || (byte & 0x80) !== 0) return null
  const hasUndo = (byte & 1) !== 0
  const consent = (byte & 2) !== 0
  const hasLocks = (byte & 4) !== 0
  const hasStart = (byte & 8) !== 0
  const startIsBoard = (byte & 16) !== 0
  const hasCapture = (byte & 32) !== 0
  const extended = (byte & 64) !== 0
  if ((hasUndo || hasStart || hasCapture) !== extended) return null
  if (consent && !hasUndo) return null
  if (startIsBoard && !hasStart) return null
  if (hasLocks !== (hasStart || hasCapture)) return null
  if (!extended) return byte === 0 ? undefined : null

  const budget = hasUndo ? reader.read(8) : null
  if (hasUndo && budget === null) return null
  const startCount = hasStart ? reader.read(8) : null
  const startPlies = hasStart ? reader.read(8) : null
  const seed = hasStart ? reader.read(32) : null
  const capturePlies = hasCapture ? reader.read(8) : null
  if (hasStart && (startCount === null || startPlies === null || seed === null)) return null
  if (hasCapture && capturePlies === null) return null

  const raw: Record<string, unknown> = { v: 1 }
  if (budget !== null) raw.undo = { mode: consent ? 'consent' : 'free', budget }
  if (hasStart || hasCapture) {
    const locks: Record<string, unknown> = {}
    if (startCount !== null && startPlies !== null && seed !== null) {
      locks.start = {
        kind: startIsBoard ? 'board' : 'cell',
        count: startCount,
        plies: startPlies,
        seed: seed >>> 0,
      }
    }
    if (capturePlies !== null) locks.capture = { plies: capturePlies }
    raw.locks = locks
  }
  const parsed = parseRules(raw)
  if (!parsed.ok || !parsed.rules) return null
  return parsed.rules
}

function writeEvent(out: BitWriter, event: GameEvent, log: GameLog): void {
  switch (event.k) {
    case 'move': {
      if (
        !Number.isInteger(event.board) ||
        event.board < 0 ||
        event.board > 8 ||
        !Number.isInteger(event.cell) ||
        event.cell < 0 ||
        event.cell > 8
      ) {
        throw new Error('Illegal move in record.')
      }
      out.write(0, 2)
      const forced = forcedBoard(log.game)
      if (forced !== null) out.write(event.cell, 4)
      else out.write(event.board * 9 + event.cell, 7)
      return
    }
    case 'undo-request': {
      if (!Number.isInteger(event.to) || event.to < 0 || event.to > 80) throw new Error('Illegal undo in record.')
      out.write(1, 2)
      out.write(event.by === 'O' ? 1 : 0, 1)
      out.write(event.to, 7)
      return
    }
    case 'undo-accept': {
      out.write(2, 2)
      out.write(event.by === 'O' ? 1 : 0, 1)
      return
    }
    case 'undo-decline': {
      out.write(3, 2)
      out.write(event.by === 'O' ? 1 : 0, 1)
    }
  }
}

/** Classic spelling, unchanged since the first replay link. */
function encodeClassic(record: MatchRecord): string {
  if (record.moves.length > MAX_MOVES) throw new Error('Too many moves.')
  const out = new BitWriter()
  out.write(VERSION, 7)
  out.write(record.starter === 'O' ? 1 : 0, 1)
  out.write(record.moves.length, 7)

  let state = initialState(record.starter)
  for (const move of record.moves) {
    if (state.activeBoard !== null) out.write(move.cell, 4)
    else out.write(move.board * 9 + move.cell, 7)
    const next = applyMove(state, move)
    if (!next) throw new Error('Illegal move in record.')
    state = next
  }
  return toBase64Url(out.result())
}

/** Packs a record into URL-safe text. Throws if the events are not a legal game. */
export function encodeRecord(record: MatchRecord): string {
  const parsed = parseRules(record.rules)
  if (!parsed.ok) throw new Error('Unrecognised rules in record.')
  const rules = parsed.rules
  const events = recordEvents(record)
  const variant = rules !== undefined || events.some(event => event.k !== 'move')

  if (!variant) {
    if (record.events) {
      let log = newGameLog(record.starter)
      for (const event of record.events) {
        const next = applyGameEvent(log, event)
        if (!next) throw new Error('Illegal event in record.')
        log = next
      }
      if (!sameMoves(log.moves, record.moves)) throw new Error('Record moves do not match its events.')
    }
    return encodeClassic(record)
  }

  if (!rules) throw new Error('An undo event needs rules.')
  if (record.moves.length > MAX_MOVES) throw new Error('Too many moves.')
  if (events.length > MAX_EVENTS) throw new Error('Too many events.')
  let log = newGameLog(record.starter, rules)
  const out = new BitWriter()
  out.write(VERSION_V2, 7)
  out.write(record.starter === 'O' ? 1 : 0, 1)
  writeRules(out, rules)
  out.write(events.length, 8)
  for (const event of events) {
    writeEvent(out, event, log)
    const next = applyGameEvent(log, event)
    if (!next) throw new Error('Illegal event in record.')
    log = next
  }
  if (!sameMoves(log.moves, record.moves)) throw new Error('Record moves do not match its events.')
  return toBase64Url(out.result())
}

/** Replays a record's text, or returns null if it is malformed or not a legal game. */
export function decodeRecord(text: string): MatchRecord | null {
  const bytes = fromBase64Url(text)
  if (!bytes) return null
  const reader = new BitReader(bytes)
  const version = reader.read(7)
  if (version === VERSION) return decodeClassic(reader, text)
  if (version === VERSION_V2) return decodeVariant(reader, text)
  return null
}

function decodeClassic(reader: BitReader, text: string): MatchRecord | null {
  const starterBit = reader.read(1)
  const count = reader.read(7)
  if (starterBit === null || count === null || count > MAX_MOVES) return null

  const starter: Player = starterBit ? 'O' : 'X'
  const moves: Move[] = []
  let state = initialState(starter)
  for (let i = 0; i < count; i++) {
    let move: Move
    if (state.activeBoard !== null) {
      const cell = reader.read(4)
      if (cell === null) return null
      move = { board: state.activeBoard, cell }
    } else {
      const packed = reader.read(7)
      if (packed === null || packed > 80) return null
      move = { board: Math.floor(packed / 9), cell: packed % 9 }
    }
    const next = applyMove(state, move)
    if (!next) return null
    moves.push(move)
    state = next
  }
  // Only zero padding may follow, so every game has exactly one spelling.
  const record: MatchRecord = { starter, moves }
  return encodeRecord(record) === text ? record : null
}

function decodeVariant(reader: BitReader, text: string): MatchRecord | null {
  const starterBit = reader.read(1)
  if (starterBit === null) return null
  const rules = readRules(reader)
  // Version 2 is only for variants; classic records must keep their v1 spelling.
  if (rules === undefined || rules === null) return null
  const count = reader.read(8)
  if (count === null || count > MAX_EVENTS) return null

  const starter: Player = starterBit ? 'O' : 'X'
  let log = newGameLog(starter, rules)
  const events: GameEvent[] = []
  for (let i = 0; i < count; i++) {
    const tag = reader.read(2)
    if (tag === null) return null
    let event: GameEvent
    if (tag === 0) {
      const forced = forcedBoard(log.game)
      if (forced !== null) {
        const cell = reader.read(4)
        if (cell === null) return null
        event = { k: 'move', board: forced, cell }
      } else {
        const packed = reader.read(7)
        if (packed === null || packed > 80) return null
        event = { k: 'move', board: Math.floor(packed / 9), cell: packed % 9 }
      }
    } else if (tag === 1) {
      const by = reader.read(1)
      const to = reader.read(7)
      if (by === null || to === null) return null
      event = { k: 'undo-request', by: by ? 'O' : 'X', to }
    } else if (tag === 2) {
      const by = reader.read(1)
      if (by === null) return null
      event = { k: 'undo-accept', by: by ? 'O' : 'X' }
    } else {
      const by = reader.read(1)
      if (by === null) return null
      event = { k: 'undo-decline', by: by ? 'O' : 'X' }
    }
    const next = applyGameEvent(log, event)
    if (!next) return null
    log = next
    events.push(event)
  }

  const record: MatchRecord = { starter, moves: log.moves, rules }
  // A move-only event line is the move line; keep the canonical shape lean.
  if (events.some(event => event.k !== 'move')) record.events = events
  return encodeRecord(record) === text ? record : null
}

/** The position after the first `count` effective moves of a record. */
export function stateAt(record: MatchRecord, count: number): GameState {
  const parsed = parseRules(record.rules)
  const rules = parsed.ok ? parsed.rules : undefined
  return stateFromMoves(record.starter, record.moves.slice(0, Math.max(0, count)), rules)
}

function eventsKey(events: readonly GameEvent[]): string {
  return events
    .map(event => {
      switch (event.k) {
        case 'move':
          return `m${event.board}.${event.cell}`
        case 'undo-request':
          return `r${event.by}${event.to}`
        case 'undo-accept':
          return `a${event.by}`
        case 'undo-decline':
          return `d${event.by}`
      }
    })
    .join(';')
}

/** A short label for a record, such as `7QK-4M2`. */
export async function matchNumber(record: MatchRecord): Promise<string> {
  const parsed = parseRules(record.rules)
  if (!parsed.ok) throw new Error('Unrecognised rules in record.')
  const rules = parsed.rules
  const events = recordEvents(record)
  let canonical: string
  if (rules) {
    canonical = `v2|${record.starter}|${rulesKey(rules)}|${eventsKey(events)}`
  } else {
    if (events.some(event => event.k !== 'move')) throw new Error('An undo event needs rules.')
    canonical = `${record.starter}:${record.moves.map(m => m.board * 9 + m.cell).join(',')}`
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical)))
  let bits = 0
  let acc = 0
  let text = ''
  for (const byte of digest) {
    acc = (acc << 8) | byte
    bits += 8
    while (bits >= 5 && text.length < 6) {
      bits -= 5
      text += CROCKFORD[(acc >> bits) & 31]
    }
    if (text.length === 6) break
  }
  return `${text.slice(0, 3)}-${text.slice(3)}`
}

/** `#m=<record>.<number>` — the number lets a replay say whether the moves arrived intact. */
export function replayHash(code: string, number: string): string {
  return `#m=${code}.${number.replace('-', '')}`
}

export function parseReplayHash(hash: string): { record: MatchRecord; claimed: string | null } | null {
  const match = /^#?m=([A-Za-z0-9_-]+)(?:\.([0-9A-Za-z]{6}))?$/.exec(hash)
  if (!match) return null
  const record = decodeRecord(match[1])
  if (!record) return null
  const claimed = match[2] ? `${match[2].slice(0, 3)}-${match[2].slice(3)}`.toUpperCase() : null
  return { record, claimed }
}
