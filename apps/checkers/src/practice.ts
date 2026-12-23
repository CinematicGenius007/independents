/** What to practise today: the cards that are due, a few new ones, and the lines of an opening. */
import { isDue, mix, sameDay, stage, turns } from './cards.ts'
import type { Card, Cards, Pick, Plan } from './cards.ts'
import { loadLines, loadOpenings, loadShots } from './data.ts'
import type { ShotRow } from './data.ts'
import { look, sample } from './game/ask.ts'
import { SETS } from './game/famous.ts'
import { LESSONS } from './game/lessons.ts'
import { linePlies } from './game/line.ts'
import { fromKey, key as keyOf, long, parseMove, play } from './game/rules.ts'
import type { Board, Side } from './game/rules.ts'
import { LEVELS } from './plan.ts'
import type { Topic } from './plan.ts'
import { get } from './store.ts'
import type { State } from './store.ts'

/** One thing to practise. '?shots', '?traps' and '?endings' stand for a position that is chosen when its turn comes. */
export interface Item { key: string; x?: string; fresh: boolean }
/** A saved side: b moves first and is Red here, w is White. */
export const sideOf = (s: string): Side => (s === 'w' ? -1 : 1)

/** Position to the moves played there: how often, and how the games stood for Red. */
type Book = Map<string, Map<string, { n: number; sum: number }>>
const DEEP = 24
export function bookOf(rows: { game: string[]; score: number }[]): Book {
  const book: Book = new Map()
  for (const r of rows) {
    const p = linePlies(r.game.slice(0, DEEP))
    for (let i = 0; i + 1 < p.length; i++) {
      const k = keyOf(p[i].b, p[i].side)
      const at = book.get(k) ?? new Map()
      book.set(k, at)
      const m = long(p[i + 1].move!)
      const e = at.get(m) ?? { n: 0, sum: 0 }
      at.set(m, { n: e.n + 1, sum: e.sum + r.score })
    }
  }
  return book
}
let book: Promise<Book> | null = null
const loadBook = () => (book ??= Promise.all([loadOpenings(), loadLines()]).then(([a, b]) => bookOf([...a, ...b])).catch(e => { book = null; throw e }))

export interface Line { key: string; moves: string[]; from: number; n: number }
/** The lines of one opening for one side: one move for every position of yours, the one that did best, and an answer to each common reply. */
export function repertoire(book: Book, pick: Pick, depth: number): Line[] {
  const me = sideOf(pick.side)
  const base = linePlies(pick.line.split(' ').filter(Boolean))
  const from = base.length - 1
  const cap = Math.min(DEEP, Math.max(from + 4, depth))
  const ends = new Map<string, { moves: string[]; n: number }>()
  const walk = (b: Board, side: Side, moves: string[], n: number) => {
    const all = moves.length < cap ? [...(book.get(keyOf(b, side)) ?? [])].map(([m, e]) => ({ m, n: e.n, v: (e.sum / e.n) * me })) : []
    const next = side === me ? all.sort((a, b) => b.v - a.v || b.n - a.n).slice(0, 1) : all.sort((a, b) => b.n - a.n).slice(0, 3)
    if (!next.length) {
      // A line ends with your move, not with theirs.
      const l = side === me ? moves.slice(0, -1) : moves
      const k = l.join(' ')
      if (l.length && (ends.get(k)?.n ?? -1) < n) ends.set(k, { moves: l, n })
      return
    }
    for (const r of next) walk(play(b, parseMove(b, side, r.m)!), -side as Side, [...moves, r.m], r.n)
  }
  walk(base[from].b, base[from].side, base.slice(1).map(p => long(p.move!)), Infinity)
  const lines = [...ends].filter(([k]) => ![...ends.keys()].some(o => o !== k && o.startsWith(k + ' '))).map(([, l]) => l).sort((a, b) => b.n - a.n).slice(0, 30)
  // The first line is learned from move one. The others begin where the opening does.
  return lines.map((l, i) => ({ key: `o:${pick.side}:${l.moves.join(' ')}`, moves: l.moves, from: i && l.moves.length > from ? from : 0, n: l.n }))
}
export const lineNote = (l: Line, p: Pick) => `${l.from}|${p.name}`
export const readNote = (x = '') => { const i = x.indexOf('|'); return { from: +x.slice(0, i) || 0, name: x.slice(i + 1) } }
export const levelOf = (plan: Plan<Topic>) => LEVELS.find(l => l.id === plan.level)!
export const linesFor = async (plan: Plan<Topic>) => { const b = await loadBook(); return plan.openings.map(p => ({ pick: p, lines: repertoire(b, p, levelOf(plan).depth) })) }

export const lessonStep = (key: string) => {
  const [, id, n] = key.split(':')
  const s = LESSONS.find(l => l.id === id)?.steps[+n]
  return s?.t === 'move' ? s : null
}
/** Openings and endings rest while they are not in the plan. Mistakes and lessons always come back. */
function wanted(key: string, c: Card, plan: Plan<Topic> | null): boolean {
  if (key[0] === 'o') return !plan || (plan.topics.includes('openings') && plan.openings.some(o => o.name === readNote(c.x).name && o.side === key[2]))
  if (key[0] === 'e') return !plan || plan.topics.includes('endings')
  if (key[0] === 'l') return !!lessonStep(key)
  return key[0] === 'p' || !!c.x
}
const kept = (s: State): [string, Card][] => Object.entries(s.cards).filter(([k, c]) => wanted(k, c, s.plan))
export const due = (s: State, now = Date.now()): Item[] => kept(s).filter(([, c]) => isDue(c, now)).sort((a, b) => a[1].due - b[1].due).map(([key, c]) => ({ key, x: c.x, fresh: false }))
export const nextDue = (s: State): number | null => kept(s).reduce<number | null>((a, [, c]) => (a === null || c.due < a ? c.due : a), null)
export const freshLeft = (s: State) => (s.plan?.topics.length ? Math.max(0, s.plan.fresh - sameDay(s.day).fresh) : 0)

async function freshItems(s: State, n: number): Promise<Item[]> {
  const plan = s.plan
  if (!plan || !n) return []
  const lists = await Promise.all(plan.topics.map(async (t): Promise<Item[]> => {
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
/** A shot nobody here has met, near the level of the person. */
export function nearShot(all: ShotRow[], fits: (s: ShotRow) => boolean, not?: Set<string>): ShotRow | null {
  const { shots: h, cards } = get()
  const near = all.filter(s => !h.solved[s.id] && !cards[`p:${s.id}`] && !not?.has(s.id) && fits(s)).map(s => ({ s, d: Math.abs(s.rating - h.rating - 40) })).sort((a, b) => a.d - b.d).slice(0, 60)
  return any(near)?.s ?? null
}
export const freshShot = async (key: string, not: Set<string>) => nearShot(await loadShots(), s => !!s.opening === (key === '?traps'), not)

export const endingName = (b: Board) => SETS.find(s => s.side > 0 && keyOf(s.b, 1) === keyOf(b, 1))?.name
/** Buttons and kings on each side: red, red kings, white, white kings. */
const MATERIAL: [number, number, number, number][] = [[0, 2, 0, 1], [1, 1, 0, 1], [0, 1, 1, 0], [0, 2, 1, 1], [1, 2, 0, 1], [2, 1, 0, 1], [1, 1, 1, 1], [2, 0, 1, 1], [0, 2, 2, 0]]
/** A won ending with Red to move. The famous ones come first, as far as the level reaches. */
export async function freshEnding(not: Set<string>): Promise<Board | null> {
  const s = get()
  const [min, max] = s.plan ? levelOf(s.plan).ends : LEVELS[1].ends
  const open = (b: Board) => { const k = keyOf(b, 1); return !s.cards[`e:${k}`] && !not.has(k) }
  const famous = SETS.filter(f => f.side > 0 && open(f.b))
  const v = await look(famous.map(f => [f.b, 1]))
  if (!v) throw new Error('no tables')
  const first = famous.map((f, i) => ({ b: f.b, v: v[i] })).filter(f => f.v > 0 && f.v % 2 === 0 && f.v - 1 <= max).sort((a, b) => a.v - b.v)[0]
  if (first) return first.b
  for (let i = 0; i < 12; i++) { const r = (await sample(any(MATERIAL), 1, min, max))[0]; if (r && open(r.b)) return r.b }
  return null
}
export const endingBoard = (key: string) => fromKey(key.slice(2)).board

export interface Tally { mastered: number; learning: number; left: number | null }
export const count = (cards: Cards, keys: string[]): Tally => {
  const t = { mastered: 0, learning: 0, left: 0 }
  for (const k of keys) { const g = stage(cards[k]); if (g === 'new') t.left++; else t[g]++ }
  return t
}
export const countKind = (cards: Cards, kind: string): Tally => count(cards, Object.keys(cards).filter(k => k[0] === kind))
/** Shots have no end, so nothing is left over there. */
export const countShots = (cards: Cards, trap: boolean): Tally => ({ ...count(cards, Object.keys(cards).filter(k => k[0] === 'p' && (cards[k].x === 'trap') === trap)), left: null })
