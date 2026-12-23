/** Everything that crosses the wire, and the limits on it. */
export const PROTOCOL = 1
export const LIMITS = {
  messageBytes: 256,
  /** Messages a socket may send in a burst, and how many come back each second. */
  burst: 12,
  perSecond: 3,
  watchers: 30,
  socketsPerSeat: 3,
  waiting: 500,
  /** Spending guard: new tables one deployment will open in a day. */
  tablesPerDay: 5000,
  unstartedMs: 24 * 3600_000,
  idleMs: 14 * 24 * 3600_000,
  finishedMs: 30 * 24 * 3600_000,
  noShowMs: 90_000,
} as const

export const CLIENT = /^[A-Za-z0-9_-]{8,64}$/
export const SECRET = /^[A-Za-z0-9_-]{16,128}$/
export const CODE = /^[A-HJ-NP-Z2-9]{8}$/
export const CLOCKS: Record<string, { base: number; inc: number } | null> = {
  none: null,
  '3+2': { base: 180_000, inc: 2000 },
  '10+0': { base: 600_000, inc: 0 },
  '15+10': { base: 900_000, inc: 10_000 },
}
/** Fixed phrases instead of a chat box: nothing to moderate. */
export const PHRASES = 6

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const newCode = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), x => ALPHABET[x & 31]).join('')
export const cleanName = (raw: string | null): string =>
  (raw ?? '').normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Guest'
export async function hash(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(d), x => x.toString(16).padStart(2, '0')).join('')
}

export interface Seat { id: string; name: string }
export interface Rec {
  code: string
  moves: string[]
  seats: [Seat | null, Seat | null]
  clock: { base: number; inc: number } | null
  left: [number, number]
  /** When the side to move started thinking, or null while the clock is stopped. */
  since: number | null
  offer: 0 | 1 | null
  over: { winner: 0 | 1 | null; why: string } | null
  again: [boolean, boolean]
  /** Counts rematches at this table. */
  round: number
  /** Opened by the lobby: a player who never arrives ends the game. */
  paired: boolean
  touched: number
}
export interface View {
  t: 'state'
  code: string
  moves: string[]
  seats: ({ name: string; on: boolean } | null)[]
  you: 0 | 1 | -1
  clock: { base: number; inc: number } | null
  left: [number, number]
  running: boolean
  offer: 0 | 1 | null
  over: Rec['over']
  again: [boolean, boolean]
  round: number
  watching: number
}
