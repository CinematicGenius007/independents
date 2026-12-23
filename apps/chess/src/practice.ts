/** What to practise today: the cards that are due, a few new ones, and the lines of an opening. */
import { isDue, mix, sameDay, stage, turns } from './cards.ts'
import type { Card, Cards, Pick, Plan } from './cards.ts'
import { THEMES, bands, loadExplorer, nextMoves } from './data.ts'
import { ENDINGS } from './game/endings.ts'
import { LESSONS } from './game/lessons.ts'
import { epd, plies, turnOf } from './game/line.ts'
import { LEVELS } from './plan.ts'
import type { Topic } from './plan.ts'
import { get } from './store.ts'
import type { State } from './store.ts'
import { MIX, nextPuzzle } from './ui/pick.ts'

/** One thing to practise. The keys '?tactics' and '?patterns' stand for a puzzle that is chosen when its turn comes. */
export interface Item { key: string; x?: string; fresh: boolean }
export const PATTERNS = THEMES.filter(g => /^Mate/.test(g.name)).flatMap(g => g.ids)
const TACTICS = [...new Set(MIX.filter(t => !PATTERNS.includes(t) && !t.endsWith('Endgame')))]
export const isPattern = (shard = '') => PATTERNS.includes(shard.replace(/-\d+$/, ''))
export const DEFENCE = /Defen[sc]e/
export const sideOf = (name: string): 'w' | 'b' => (DEFENCE.test(name) ? 'b' : 'w')

export interface Line { key: string; moves: string[]; from: number; n: number }
/**
 * The lines of one opening for one side. You learn one move for every position of yours, the most played one,
 * and an answer to each reply that comes up often. The most common line comes first.
 */
export function repertoire(book: Record<string, string>, pick: Pick, depth: number): Line[] {
  const base = plies(pick.line.split(' ').filter(Boolean))
  const from = base.length - 1
  const start = base.slice(1).map(p => p.move!.san)
  const cap = Math.max(from + 4, depth)
  const ends = new Map<string, { moves: string[]; n: number }>()
  const walk = (fen: string, moves: string[], n: number) => {
    const all = moves.length < cap ? nextMoves(book[epd(fen)]) : []
    const total = all.reduce((a, r) => a + r.n, 0)
    const next = turnOf(fen) === pick.side ? all.filter(r => r.n >= 3).slice(0, 1) : all.filter(r => r.n >= Math.max(5, total * 0.08)).slice(0, 4)
    if (!next.length) {
      // A line ends with your move, not with theirs.
      const l = turnOf(fen) === pick.side ? moves.slice(0, -1) : moves
      const k = l.join(' ')
      if (l.length && (ends.get(k)?.n ?? -1) < n) ends.set(k, { moves: l, n })
      return
    }
    for (const r of next) walk(plies([r.san], fen)[1].fen, [...moves, r.san], r.n)
  }
  walk(base[from].fen, start, Infinity)
  const lines = [...ends].filter(([k]) => ![...ends.keys()].some(o => o !== k && o.startsWith(k + ' '))).map(([, l]) => l).sort((a, b) => b.n - a.n).slice(0, 40)
  // The first line is learned from move one. The others begin where the opening does.
  return lines.map((l, i) => ({ key: `o:${pick.side}:${l.moves.join(' ')}`, moves: l.moves, from: i && l.moves.length > from ? from : 0, n: l.n }))
}
export const lineNote = (l: Line, p: Pick) => `${l.from}|${p.name}`
export const readNote = (x = '') => { const i = x.indexOf('|'); return { from: +x.slice(0, i) || 0, name: x.slice(i + 1) } }
export const levelOf = (plan: Plan<Topic>) => LEVELS.find(l => l.id === plan.level)!
export const linesFor = async (plan: Plan<Topic>) => { const { at } = await loadExplorer(); return plan.openings.map(p => ({ pick: p, lines: repertoire(at, p, levelOf(plan).depth) })) }

export const lessonStep = (key: string) => {
  const [, id, n] = key.split(':')
  const s = LESSONS.find(l => l.id === id)?.steps[+n]
  return s?.t === 'move' ? s : null
}
/** Openings and endings rest while they are not in the plan. Mistakes and lessons always come back. */
function wanted(key: string, c: Card, plan: Plan<Topic> | null): boolean {
  if (key[0] === 'o') return !plan || (plan.topics.includes('openings') && plan.openings.some(o => o.name === readNote(c.x).name && o.side === key[2]))
  if (key[0] === 'e') return ENDINGS.some(e => `e:${e.id}` === key) && (!plan || plan.topics.includes('endings'))
  if (key[0] === 'l') return !!lessonStep(key)
  return !!c.x
}
const kept = (s: State): [string, Card][] => Object.entries(s.cards).filter(([k, c]) => wanted(k, c, s.plan))
export const due = (s: State, now = Date.now()): Item[] => kept(s).filter(([, c]) => isDue(c, now)).sort((a, b) => a[1].due - b[1].due).map(([key, c]) => ({ key, x: c.x, fresh: false }))
export const nextDue = (s: State): number | null => kept(s).reduce<number | null>((a, [, c]) => (a === null || c.due < a ? c.due : a), null)
export const freshLeft = (s: State) => (s.plan?.topics.length ? Math.max(0, s.plan.fresh - sameDay(s.day).fresh) : 0)

/** Hard endings wait until the others are known. */
const HARD = ['bishop-knight', 'queen-rook']
const ORDER = [...ENDINGS].sort((a, b) => +HARD.includes(a.id) - +HARD.includes(b.id))
async function freshItems(s: State, n: number): Promise<Item[]> {
  const plan = s.plan
  if (!plan || !n) return []
  const lists = await Promise.all(plan.topics.map(async (t): Promise<Item[]> => {
    if (t === 'endings') return ORDER.filter(e => !s.cards[`e:${e.id}`]).map(e => ({ key: `e:${e.id}`, fresh: true }))
    if (t === 'openings') return turns((await linesFor(plan)).map(({ pick, lines }) => lines.filter(l => !s.cards[l.key]).map(l => ({ key: l.key, x: lineNote(l, pick), fresh: true }))), n)
    return Array.from({ length: n }, () => ({ key: `?${t}`, fresh: true }))
  }))
  return turns(lists, n)
}
/** Today's session. `more` asks for new ones beyond the daily number. */
export async function session(more = 0): Promise<Item[]> {
  const s = get()
  return mix(due(s), await freshItems(s, more || freshLeft(s)))
}
const any = <V,>(l: V[]) => l[Math.floor(Math.random() * l.length)]
/** A new puzzle for a topic, near the level of the person. */
export async function freshPuzzle(key: string, not: Set<string>) {
  const { rating } = get().puzzles
  let themes = TACTICS
  if (key === '?patterns') {
    const near = await Promise.all(PATTERNS.map(async t => { const b = (await bands(t, rating))[0]; return b && Math.abs(+b.split('-')[1] * 100 + 100 - rating) <= 250 ? t : '' }))
    themes = near.filter(Boolean)
    if (!themes.length) themes = ['mateIn1', 'mateIn2', 'mateIn3']
  }
  for (let i = 0; i < 5; i++) { const p = await nextPuzzle(any(themes), rating + 40, not); if (p) return p }
  return null
}

export interface Tally { mastered: number; learning: number; left: number | null }
export const count = (cards: Cards, keys: string[]): Tally => {
  const t = { mastered: 0, learning: 0, left: 0 }
  for (const k of keys) { const g = stage(cards[k]); if (g === 'new') t.left++; else t[g]++ }
  return t
}
/** Puzzles have no end, so nothing is left over there. */
export const countPuzzles = (cards: Cards, pattern: boolean): Tally => ({ ...count(cards, Object.keys(cards).filter(k => k[0] === 'p' && isPattern(cards[k].x) === pattern)), left: null })
export const countKind = (cards: Cards, kind: string): Tally => count(cards, Object.keys(cards).filter(k => k[0] === kind))
