/**
 * Ways to blend two copies of the same progress. For all of them the order does not matter and blending twice
 * changes nothing, so every device ends with the same result. The copy in services/accounts/client is the real one.
 */
import { canon } from './account.ts'

/** Any fixed choice between two values, the same on every device. */
const either = <T>(a: T, b: T): T => (a === b || canon(a) >= canon(b) ? a : b)
/** The one that was changed last. */
export const latest = <T>(a: T, at: number, b: T, bt: number): T => (at === bt ? either(a, b) : at > bt ? a : b)
/** Both records together. `pick` decides where both have something. */
export function both<T>(a: Record<string, T>, b: Record<string, T>, pick: (a: T, b: T) => T): Record<string, T> {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = Object.hasOwn(out, k) ? pick(out[k], v) : v
  return out
}
export const most = (a: Record<string, number>, b: Record<string, number>) => both(a, b, Math.max)
/** Right and tried: the one with more tries. */
export const tries = (a: [number, number], b: [number, number]): [number, number] => (a[1] === b[1] ? (a[0] >= b[0] ? a : b) : a[1] > b[1] ? a : b)

/** Cards by their last answer. One that was dropped after that stays away. */
export function cards<C extends { at: number; n: number }>(a: Record<string, C>, b: Record<string, C>, gone: Record<string, number>): Record<string, C> {
  const all = both(a, b, (x, y) => (x.at === y.at && x.n !== y.n ? (x.n > y.n ? x : y) : latest(x, x.at, y, y.at)))
  for (const [k, at] of Object.entries(gone)) if (all[k] && all[k].at <= at) delete all[k]
  return all
}
/** Games of both, newest first. A deleted one is marked game:id and stays away. */
export function games<G extends { id: string; at: number }>(a: G[], b: G[], gone: Record<string, number>, max: number): G[] {
  const by = (l: G[]) => Object.fromEntries(l.map(g => [g.id, g]))
  return Object.values(both(by(a), by(b), either)).filter(g => !gone[`game:${g.id}`]).sort((x, y) => y.at - x.at || (x.id < y.id ? 1 : -1)).slice(0, max)
}
/** A day is written 2026-1-9. */
const dayNumber = (d: string) => { const [y, m, n] = d.split('-').map(Number); return y ? y * 400 + m * 32 + n : 0 }
export const laterDay = (a: string, b: string) => (dayNumber(a) >= dayNumber(b) ? a : b)
export const days = <D extends { d: string; done: number; fresh: number }>(a: D, b: D): D =>
  a.d === b.d ? { ...a, done: Math.max(a.done, b.done), fresh: Math.max(a.fresh, b.fresh) } : laterDay(a.d, b.d) === a.d ? a : b

/** When each single value was last changed. 0 is never, 1 is before we kept count. */
export type Stamps<K extends string> = Record<K, number>
/** Joining an account: what the account has goes first, but what is here beats nothing. */
export const yielding = <K extends string>(s: Stamps<K>) => Object.fromEntries(Object.entries<number>(s).map(([k, t]) => [k, Math.min(t, 1)])) as Stamps<K>
export const numbers = (raw: unknown): Record<string, number> => Object.fromEntries(Object.entries((raw ?? {}) as Record<string, number>).filter(([, v]) => Number.isFinite(v)))
export const part = (r: Record<string, number>, keep: (k: string) => boolean) => Object.fromEntries(Object.entries(r).filter(([k]) => keep(k)))
