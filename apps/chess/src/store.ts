/** Everything the app remembers. It lives in this browser, and in the account of those who have one: see sync.ts. */
import { useSyncExternalStore } from 'react'
import { linked } from './account/account.ts'
import * as M from './account/merge.ts'
import { answer, fromBoxes, plant, readCards, readPlan, sameDay } from './cards.ts'
import type { Cards, Day, How, Pick, Plan } from './cards.ts'
import { LEVELS, TOPICS } from './plan.ts'
import type { Topic } from './plan.ts'

export type Coach = 'off' | 'nudge' | 'ideas' | 'answer'
export interface SavedGame {
  id: string
  at: number
  /** Written moves, such as Nf3. */
  moves: string[]
  you: 'w' | 'b'
  foe: string
  winner: 'w' | 'b' | null
  why: string
  /** Set when the game did not begin from the usual position. */
  start?: string
}
export interface State {
  v: 1
  name: string
  /** Lesson id to the number of finished steps. */
  lessons: Record<string, number>
  puzzles: { rating: number; streak: number; best: number; solved: Record<string, 1>; themes: Record<string, [right: number, tried: number]>; daily: string }
  endings: Record<string, 1>
  /**
   * Everything that comes back, by key. p: a puzzle (x is its file), o: an opening line (x is where to start and its opening),
   * e: an ending, l: a lesson step, g: a mistake from your own game (x is the position, the best move and the one played).
   */
  cards: Cards
  plan: Plan<Topic> | null
  day: Day
  games: SavedGame[]
  /** What was dropped, and when, so that another device does not bring it back. A card by its key, a game as game:id. */
  gone: Record<string, number>
  /** When each of these was last changed. */
  at: M.Stamps<'name' | 'plan' | 'skill' | 'settings'>
  /** Grows when everything is erased or replaced. */
  epoch: number
  settings: { coords: boolean; sound: boolean; coach: Coach; level: string; shapes: boolean; bases: boolean }
}
export const KEY = 'masterstroke:v1'
const fresh = (): State => ({
  v: 1, name: '', lessons: {},
  puzzles: { rating: 800, streak: 0, best: 0, solved: {}, themes: {}, daily: '' },
  endings: {}, cards: {}, plan: null, day: { d: '', done: 0, fresh: 0 }, games: [],
  gone: {}, at: { name: 0, plan: 0, skill: 0, settings: 0 }, epoch: 0,
  settings: { coords: true, sound: true, coach: 'ideas', level: 'charcoal', shapes: true, bases: true },
})
function clean(raw: unknown): State {
  const f = fresh()
  const r = raw as Partial<State> | null
  if (!r || r.v !== 1) return f
  const { missed, ...puzzles } = { ...r.puzzles } as Partial<State['puzzles']> & { missed?: unknown }
  return {
    v: 1, name: String(r.name ?? '').slice(0, 24), lessons: { ...r.lessons },
    puzzles: { ...f.puzzles, ...puzzles }, endings: { ...r.endings },
    cards: { ...fromBoxes(missed), ...readCards(r.cards) }, plan: readPlan(r.plan, LEVELS.map(l => l.id), TOPICS.map(t => t.id)), day: { ...f.day, ...r.day },
    games: Array.isArray(r.games) ? r.games.filter(g => Array.isArray(g?.moves) && typeof g.id === 'string') : [],
    gone: M.numbers(r.gone), epoch: Number(r.epoch) || 0,
    // A copy from before we kept count: 1 if there is something.
    at: { name: r.name ? 1 : 0, plan: r.plan ? 1 : 0, skill: Object.keys(r.puzzles?.solved ?? {}).length ? 1 : 0, settings: r.settings ? 1 : 0, ...M.numbers(r.at) },
    settings: { ...f.settings, ...r.settings },
  }
}
let state: State = (() => {
  try { return clean(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { return fresh() }
})()
const listeners = new Set<() => void>()
export const get = () => state
export function update(f: (s: State) => State) {
  state = f(state)
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* Private mode: keep going without saving. */ }
  listeners.forEach(l => l())
}
window.addEventListener('storage', e => {
  if (e.key !== KEY || !e.newValue) return
  try { state = clean(JSON.parse(e.newValue)); listeners.forEach(l => l()) } catch { /* ignore */ }
})
export const watch = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const useStore = () => useSyncExternalStore(watch, get)
const touch = (s: State, ...k: (keyof State['at'])[]) => ({ ...s.at, ...Object.fromEntries(k.map(x => [x, Date.now()])) })

export const setting = (p: Partial<State['settings']>) => update(s => ({ ...s, at: touch(s, 'settings'), settings: { ...s.settings, ...p } }))
export const setName = (name: string) => update(s => ({ ...s, at: touch(s, 'name'), name: name.slice(0, 24) }))
export const saveGame = (g: Omit<SavedGame, 'id' | 'at'>): string => {
  const id = Date.now().toString(36)
  update(s => ({ ...s, games: [{ ...g, id, at: Date.now() }, ...s.games].slice(0, 300) }))
  return id
}
export const dropGame = (id: string) => update(s => ({ ...s, gone: { ...s.gone, [`game:${id}`]: Date.now() }, games: s.games.filter(g => g.id !== id) }))
export const endingDone = (id: string) => update(s => ({ ...s, endings: { ...s.endings, [id]: 1 } }))
export const dailyDone = (day: string) => update(s => ({ ...s, puzzles: { ...s.puzzles, daily: day } }))
export const finishStep = (id: string, n: number) =>
  update(s => ({ ...s, lessons: { ...s.lessons, [id]: Math.max(s.lessons[id] ?? 0, n) } }))

/** First tries move the rating. A miss or a hint makes a card, and so does every puzzle met in practice (`learn`). */
export function puzzleDone(id: string, rating: number, how: How, shard: string, tags: string[], learn = false) {
  update(s => {
    const h = s.puzzles
    const key = `p:${id}`
    const ok = how === 'clean'
    const again = !!h.solved[id] || !!s.cards[key]
    const expect = 1 / (1 + 10 ** ((rating - h.rating) / 400))
    const k = Object.keys(h.solved).length < 20 ? 48 : 24
    const streak = ok ? h.streak + 1 : 0
    const themes = { ...h.themes }
    if (!again) for (const t of tags) { const [r, n] = themes[t] ?? [0, 0]; themes[t] = [r + (ok ? 1 : 0), n + 1] }
    const cards = learn || !ok || s.cards[key] ? { ...s.cards, [key]: answer(s.cards[key], how, shard, true) } : s.cards
    return { ...s, at: touch(s, 'skill'), cards, puzzles: { ...h, themes, rating: again ? h.rating : Math.max(400, Math.round(h.rating + k * ((ok ? 1 : 0) - expect))), streak, best: Math.max(h.best, streak), solved: ok ? { ...h.solved, [id]: 1 } : h.solved } }
  })
}
/** An answer to anything that is not a puzzle. */
export const cardDone = (key: string, how: How, x?: string) => update(s => ({ ...s, cards: { ...s.cards, [key]: answer(s.cards[key], how, x) } }))
/** Adds something to practise that has not been answered yet. */
export const plantCard = (key: string, x?: string) => update(s => ({ ...s, cards: plant(s.cards, key, x) }))
export const dropCard = (key: string) => update(s => { const { [key]: _, ...cards } = s.cards; return { ...s, gone: { ...s.gone, [key]: Date.now() }, cards } })
export const tally = (isNew: boolean) => update(s => { const d = sameDay(s.day); return { ...s, day: { ...d, done: d.done + 1, fresh: d.fresh + (isNew ? 1 : 0) } } })
/** A new level also sets where the puzzles begin. */
export const setPlan = (plan: Plan<Topic>) => update(s => {
  const l = LEVELS.find(x => x.id === plan.level)!
  const same = (s.plan?.level ?? likelyLevel()) === plan.level
  return { ...s, plan, at: same ? touch(s, 'plan') : touch(s, 'plan', 'skill'), puzzles: same ? s.puzzles : { ...s.puzzles, rating: l.rating } }
})
/** The level that fits someone who has already solved puzzles here. */
export const likelyLevel = () => LEVELS.reduce((a, b) => (Math.abs(b.rating - state.puzzles.rating) < Math.abs(a.rating - state.puzzles.rating) ? b : a)).id
export const learnOpening = (o: Pick) => {
  const p = state.plan ?? { level: likelyLevel(), topics: [], openings: [], fresh: 5 }
  const same = (a: Pick) => a.name === o.name && a.side === o.side
  update(s => ({ ...s, at: touch(s, 'plan'), plan: { ...p, topics: TOPICS.map(t => t.id).filter(t => t === 'openings' || p.topics.includes(t)), openings: [...p.openings.filter(a => !same(a)), o] } }))
}
export const exportAll = () => JSON.stringify(state)
/** With an account, a copy that is loaded or erased also replaces what the account has. */
const epoch = () => (linked(`${KEY}:sync`) ? Math.max(Date.now(), state.epoch + 1) : state.epoch)
export function importAll(text: string): boolean {
  try {
    const r = JSON.parse(text)
    if (r?.v !== 1) return false
    update(() => ({ ...clean(r), epoch: epoch() }))
    return true
  } catch { return false }
}
export const eraseAll = () => update(() => ({ ...fresh(), epoch: epoch() }))

/** Two copies of the progress as one. The order does not matter. */
export function merge(a: State, b: State): State {
  const gone = M.most(a.gone, b.gone)
  const skill = M.latest(a.puzzles, a.at.skill, b.puzzles, b.at.skill)
  return {
    v: 1, epoch: a.epoch, gone, at: M.most(a.at, b.at) as State['at'],
    name: M.latest(a.name, a.at.name, b.name, b.at.name),
    lessons: M.most(a.lessons, b.lessons),
    puzzles: {
      ...skill, best: Math.max(a.puzzles.best, b.puzzles.best), solved: { ...a.puzzles.solved, ...b.puzzles.solved },
      themes: M.both(a.puzzles.themes, b.puzzles.themes, M.tries), daily: M.laterDay(a.puzzles.daily, b.puzzles.daily),
    },
    endings: { ...a.endings, ...b.endings },
    cards: M.cards(a.cards, b.cards, gone), games: M.games(a.games, b.games, gone, 300),
    plan: M.latest(a.plan, a.at.plan, b.plan, b.at.plan), day: M.days(a.day, b.day),
    settings: M.latest(a.settings, a.at.settings, b.settings, b.at.settings),
  }
}
/** What is saved under each name in the account. Each is a part of the state, so a change sends only its own part. */
const isGame = (k: string) => k.startsWith('game:')
export const PARTS = {
  practice: (s: State) => ({ cards: s.cards, gone: M.part(s.gone, k => !isGame(k)), plan: s.plan, day: s.day, puzzles: s.puzzles, endings: s.endings, at: { plan: s.at.plan, skill: s.at.skill } }),
  games: (s: State) => ({ games: s.games, gone: M.part(s.gone, isGame) }),
  lessons: (s: State) => ({ lessons: s.lessons }),
  settings: (s: State) => ({ name: s.name, settings: s.settings, at: { name: s.at.name, settings: s.at.settings } }),
}
export const blend = (theirs: unknown) => update(s => merge(s, clean({ ...(theirs as object), v: 1 })))
export const reset = (epoch: number) => update(() => ({ ...fresh(), epoch }))
export const join = (epoch: number, first: boolean) => update(s => ({ ...s, epoch, at: first ? M.yielding(s.at) : s.at }))
