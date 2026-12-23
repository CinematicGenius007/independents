/** When to show something again. The scheduler is FSRS-6, the open one that Anki uses. */
import { FSRS6Algorithm, FSRS6_DEFAULT_WEIGHTS, FSRS6_MODEL_BOUNDS } from 'ts-fsrs/models/fsrs-6'

/** How an answer went: right by yourself, right after a hint, or wrong at least once. */
export type How = 'clean' | 'hint' | 'miss'
export interface Card {
  /** Stability: the days until the chance of remembering falls to 90%. */
  s: number
  /** Difficulty, from 1 to 10. */
  d: number
  /** The start of the day it comes back, and the time of the last answer. */
  due: number
  at: number
  /** Answers that counted, and how many of them were misses. */
  n: number
  miss: number
  /** The last answer: 1 missed, 2 with a hint, 3 right, 4 right at first sight. */
  g: number
  /** What is needed to show it again, when the key alone does not say. */
  x?: string
}
export type Cards = Record<string, Card>
const AGAIN = 1, HARD = 2, GOOD = 3, EASY = 4
const KEEP = 0.9
const FAR = 365
/** Longer than this and it counts as mastered. */
export const MASTERED = 21
const model = new FSRS6Algorithm([...FSRS6_DEFAULT_WEIGHTS], false, FSRS6_MODEL_BOUNDS)

/** Midnight at the start of a day, `add` days later. Goes through the calendar, so a clock change does not shift it. */
export const dayStart = (t: number, add = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add).getTime() }
export const dayName = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
const daysBetween = (a: number, b: number) => Math.max(0, Math.round((dayStart(b) - dayStart(a)) / 86_400_000))
const waiting = (at: number, x?: string): Card => ({ s: 0, d: 0, due: dayStart(at, 1), at, n: 0, miss: 0, g: 0, ...(x ? { x } : {}) })

/** Puts something in the pile without an answer. It comes up tomorrow. */
export const plant = (cards: Cards, key: string, x?: string, now = Date.now()): Cards => (cards[key] ? cards : { ...cards, [key]: waiting(now, x) })
/** The card after an answer. Only the first answer of a day counts, unless a later one is a miss. */
export function answer(card: Card | undefined, how: How, x?: string, sight = false, now = Date.now()): Card {
  const c = card ?? waiting(now, x)
  if (c.n && dayName(c.at) === dayName(now) && (how !== 'miss' || c.g === AGAIN)) return c
  const g = how === 'miss' ? AGAIN : how === 'hint' ? HARD : sight && !c.n ? EASY : GOOD
  const m = model.next_state(c.n ? { difficulty: c.d, stability: c.s } : null, c.n ? daysBetween(c.at, now) : 0, g)
  const gap = g === AGAIN ? 1 : Math.min(FAR, Math.max(1, Math.round(model.next_interval(m.stability, KEEP))))
  return { ...c, ...(x ? { x } : {}), s: +m.stability.toFixed(3), d: +m.difficulty.toFixed(3), due: dayStart(now, gap), at: now, n: c.n + 1, miss: c.miss + (g === AGAIN ? 1 : 0), g }
}
export const isDue = (c: Card, now = Date.now()) => c.due <= now
export const stage = (c?: Card): 'new' | 'learning' | 'mastered' => (!c?.n ? 'new' : c.s >= MASTERED ? 'mastered' : 'learning')
/** "tomorrow", "in 4 days", "in 3 weeks". */
export function when(due: number, now = Date.now()): string {
  const n = daysBetween(now, due)
  return n < 1 ? 'today' : n === 1 ? 'tomorrow' : n < 14 ? `in ${n} days` : n < 60 ? `in ${Math.round(n / 7)} weeks` : n < 350 ? `in ${Math.round(n / 30)} months` : 'in a year'
}

/** Cards from a saved copy. Anything that is not a card is left out. */
export function readCards(raw: unknown): Cards {
  const out: Cards = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, Partial<Card> | null>)) {
    if (!v || !/^[a-z]:./.test(k)) continue
    const { s, d, due, at, n, miss, g, x } = v
    if (![s, d, due, at, n, miss, g].every(Number.isFinite) || (n! > 0 && (s! <= 0 || d! < 1 || d! > 10))) continue
    out[k] = { s: s!, d: d!, due: due!, at: at!, n: n!, miss: miss!, g: g!, ...(typeof x === 'string' ? { x } : {}) }
  }
  return out
}
/** Older copies kept missed puzzles in boxes of 1, 3, 7 and 16 days. */
export function fromBoxes(missed: unknown): Cards {
  const out: Cards = {}
  if (!missed || typeof missed !== 'object') return out
  for (const [id, m] of Object.entries(missed as Record<string, { due?: number; box?: number; shard?: string } | null>)) {
    if (!m || !Number.isFinite(m.due)) continue
    const gap = [1, 1, 3, 7, 16][m.box ?? 0] ?? 1
    out[`p:${id}`] = { s: gap, d: 6, due: dayStart(m.due!), at: dayStart(m.due!, -gap), n: 1 + (m.box ?? 0), miss: 1, g: m.box ? GOOD : AGAIN, ...(m.shard ? { x: m.shard } : {}) }
  }
  return out
}

/** What the person wants to learn. */
export interface Plan<T extends string = string> { level: string; topics: T[]; openings: Pick[]; fresh: number }
/** An opening to learn: its name, the moves that lead to it, and the side to play. */
export interface Pick { name: string; line: string; side: 'w' | 'b' }
export interface Day { d: string; done: number; fresh: number }
export function readPlan<T extends string>(raw: unknown, levels: readonly string[], topics: readonly T[]): Plan<T> | null {
  const p = raw as Partial<Plan<T>> | null | undefined
  if (!p || !levels.includes(p.level!) || !Array.isArray(p.topics)) return null
  return {
    level: p.level!, topics: topics.filter(t => p.topics!.includes(t)), fresh: [5, 10, 15].includes(p.fresh!) ? p.fresh! : 5,
    openings: (Array.isArray(p.openings) ? p.openings : []).filter(o => typeof o?.name === 'string' && typeof o.line === 'string' && (o.side === 'w' || o.side === 'b')).map(({ name, line, side }) => ({ name, line, side })),
  }
}
export const sameDay = (d: Day): Day => (d.d === dayName() ? d : { d: dayName(), done: 0, fresh: 0 })
/** Spreads the new ones evenly between the ones that came back. */
export function mix<V>(back: V[], fresh: V[]): V[] {
  const out: V[] = []
  const gap = back.length / (fresh.length + 1)
  let k = 0
  back.forEach((b, i) => { while (k < fresh.length && i >= gap * (k + 1)) out.push(fresh[k++]); out.push(b) })
  return [...out, ...fresh.slice(k)]
}
/** Takes one from each list in turn. */
export function turns<V>(lists: V[][], n: number): V[] {
  const out: V[] = []
  for (let i = 0; out.length < n && lists.some(l => i < l.length); i++) for (const l of lists) if (i < l.length && out.length < n) out.push(l[i])
  return out
}
