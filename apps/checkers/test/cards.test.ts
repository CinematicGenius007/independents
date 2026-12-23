import { describe, expect, it } from 'vitest'
import { answer, dayStart, fromBoxes, isDue, mix, plant, readCards, readPlan, stage, turns, when } from '../src/cards.ts'
import type { Card, How } from '../src/cards.ts'

const T0 = new Date(2026, 2, 2, 21, 30).getTime()
const gap = (c: Card) => Math.round((c.due - dayStart(c.at)) / 86_400_000)
/** Answers every time the card is due and returns the gaps in days. */
function run(hows: How[], sight = false) {
  let c: Card | undefined
  let now = T0
  return hows.map((h, i) => { c = answer(c, h, undefined, sight && !i, now); now = c.due + 9 * 3_600_000; return gap(c) })
}
describe('the schedule', () => {
  it('waits longer after every right answer', () => {
    const g = run(['clean', 'clean', 'clean', 'clean', 'clean'])
    expect(g[0]).toBe(2)
    for (let i = 1; i < g.length; i++) expect(g[i]).toBeGreaterThan(g[i - 1])
    expect(g[4]).toBeLessThanOrEqual(365)
  })
  it('brings a miss back tomorrow, however well it was known', () => {
    const g = run(['clean', 'clean', 'clean', 'miss', 'clean'])
    expect(g[3]).toBe(1)
    expect(g[4]).toBeLessThan(g[2])
  })
  it('waits less after a hint and more after a first sight', () => {
    expect(run(['hint'])[0]).toBeLessThan(run(['clean'])[0])
    expect(run(['clean'], true)[0]).toBeGreaterThan(run(['clean'])[0])
  })
  it('never waits more than a year', () => { expect(Math.max(...run(Array(12).fill('clean')))).toBe(365) })
  it('counts one answer a day, but a later miss still counts', () => {
    const a = answer(undefined, 'clean', undefined, false, T0)
    expect(answer(a, 'clean', undefined, false, T0 + 60_000)).toBe(a)
    const b = answer(a, 'miss', undefined, false, T0 + 60_000)
    expect(b.miss).toBe(1)
    expect(answer(b, 'miss', undefined, false, T0 + 120_000)).toBe(b)
    expect(answer(b, 'clean', undefined, false, T0 + 120_000)).toBe(b)
  })
  it('is due from the start of the day, not from the hour', () => {
    const c = answer(undefined, 'miss', undefined, false, T0)
    expect(isDue(c, T0 + 3_600_000)).toBe(false)
    expect(isDue(c, new Date(2026, 2, 3, 0, 1).getTime())).toBe(true)
  })
  it('keeps whole days over a clock change', () => {
    for (let m = 0; m < 12; m++) for (let d = 1; d < 29; d++) expect(new Date(dayStart(new Date(2026, m, d, 23, 50).getTime(), 1)).getHours()).toBe(0)
  })
  it('names the stages', () => {
    const p = plant({}, 'g:x', 'data', T0)['g:x']
    expect(stage(p)).toBe('new')
    expect(stage(undefined)).toBe('new')
    let c = answer(p, 'clean', undefined, false, T0)
    expect(c.x).toBe('data')
    expect(stage(c)).toBe('learning')
    for (let i = 0; i < 6; i++) c = answer(c, 'clean', undefined, false, c.due)
    expect(stage(c)).toBe('mastered')
  })
  it('says when', () => {
    expect(when(dayStart(T0, 1), T0)).toBe('tomorrow')
    expect(when(dayStart(T0, 4), T0)).toBe('in 4 days')
    expect(when(dayStart(T0, 21), T0)).toBe('in 3 weeks')
    expect(when(dayStart(T0, 90), T0)).toBe('in 3 months')
    expect(when(dayStart(T0, 365), T0)).toBe('in a year')
  })
})
describe('saved copies', () => {
  it('turns the old boxes into cards that can be answered', () => {
    const c = fromBoxes({ abc: { due: T0, box: 2, shard: 'fork-9' }, bad: null, worse: { box: 1 } })
    expect(Object.keys(c)).toEqual(['p:abc'])
    expect(c['p:abc']).toMatchObject({ x: 'fork-9', due: dayStart(T0), miss: 1 })
    expect(answer(c['p:abc'], 'clean', undefined, false, T0).due).toBeGreaterThan(T0)
    expect(readCards(c)).toEqual(c)
  })
  it('drops what is not a card', () => {
    const ok = answer(undefined, 'clean', 'x', false, T0)
    expect(readCards({ 'p:a': ok, 'p:b': { ...ok, s: 'no' }, 'p:c': { ...ok, d: 0 }, junk: ok, 'p:d': null })).toEqual({ 'p:a': ok })
    expect(readCards('text')).toEqual({})
  })
  it('reads a plan and refuses a broken one', () => {
    const p = readPlan({ level: 'club', topics: ['endings', 'nope'], fresh: 99, openings: [{ name: 'A', line: 'e4', side: 'w' }, { name: 'B' }] }, ['club'], ['openings', 'endings'])
    expect(p).toEqual({ level: 'club', topics: ['endings'], fresh: 5, openings: [{ name: 'A', line: 'e4', side: 'w' }] })
    expect(readPlan({ level: 'x', topics: [] }, ['club'], ['endings'])).toBeNull()
    expect(readPlan(undefined, ['club'], ['endings'])).toBeNull()
  })
})
describe('the queue', () => {
  it('spreads new ones between the others and loses none', () => {
    expect(mix([1, 2, 3, 4, 5, 6], [91, 92])).toEqual([1, 2, 91, 3, 4, 92, 5, 6])
    expect(mix([], [1, 2])).toEqual([1, 2])
    expect(mix([1], [])).toEqual([1])
    expect(mix([1], [7, 8, 9]).length).toBe(4)
  })
  it('takes turns between topics', () => { expect(turns([[1, 2, 3], [10], [20, 21]], 5)).toEqual([1, 10, 20, 2, 21]) })
})
