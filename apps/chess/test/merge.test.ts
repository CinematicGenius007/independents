import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { canon } from '../src/account/account.ts'
import { LEVELS } from '../src/plan.ts'

const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) })
vi.stubGlobal('window', { addEventListener() {} })
let S: typeof import('../src/store.ts')
type State = ReturnType<typeof S.get>
beforeAll(async () => { S = await import('../src/store.ts') })
beforeEach(() => { box.clear(); S.update(() => empty()); vi.useFakeTimers({ now: new Date(2026, 0, 28, 12) }) })
const empty = () => { S.reset(0); return S.get() }
const wait = (min: number) => vi.advanceTimersByTime(min * 60_000)

let seed = 7
const roll = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n }
/** One thing that a person does. */
function act() {
  const n = roll(8), how = (['clean', 'hint', 'miss'] as const)[roll(3)]
  ;[
    () => S.puzzleDone(`z${n}`, 900, how, 'fork-1', ['fork']),
    () => S.cardDone(`l:step/${n}`, how), () => S.dropCard(`l:step/${n}`), () => S.tally(n % 2 === 0),
    () => S.finishStep(`r${n}`, 1 + roll(4)), () => S.setName(`N${n}`), () => S.setting({ sound: n % 2 === 0 }),
    () => S.setPlan({ level: LEVELS[n % LEVELS.length].id, topics: [], openings: [], fresh: 5 }),
    () => S.saveGame({ moves: ['a'], you: 'w', foe: 'x', winner: null, why: '' }),
    () => { const g = S.get().games; if (g.length) S.dropGame(g[roll(g.length)].id) },
  ][roll(10)]()
  wait(roll(400))
}
const live = (from: State, n: number) => { S.update(() => from); for (let i = 0; i < n; i++) act(); return S.get() }

test('in whatever order copies meet, all devices end the same', () => {
  for (let i = 0; i < 60; i++) {
    const base = live(empty(), 12)
    const [a, b, c] = [live(base, 15), live(base, 15), live(empty(), 10)]
    const m = S.merge
    expect(canon(m(a, b))).toBe(canon(m(b, a)))
    expect(canon(m(m(a, b), c))).toBe(canon(m(a, m(b, c))))
    expect(canon(m(m(a, b), b))).toBe(canon(m(a, b)))
    expect(canon(m(a, a))).toBe(canon(a))
  }
})
test('sent part by part and read back, it is the same', () => {
  for (let i = 0; i < 20; i++) {
    const a = live(empty(), 40)
    S.reset(a.epoch)
    for (const p of Object.values(S.PARTS)) S.blend(JSON.parse(canon(p(a))))
    expect(canon(S.get())).toBe(canon(a))
  }
})
test('what is dropped stays away, until it is met again', () => {
  S.cardDone('l:x', 'miss')
  const old = S.get()
  wait(5); S.dropCard('l:x')
  expect(S.merge(S.get(), old).cards).toEqual({})
  wait(5); S.cardDone('l:x', 'clean')
  expect(S.merge(old, S.get()).cards['l:x'].g).toBe(3)
})
test('joining keeps the plan of the account, but a plan here beats none', () => {
  S.setPlan({ level: LEVELS[0].id, topics: [], openings: [], fresh: 5 })
  const cloud = S.get()
  wait(60); S.reset(0); S.setPlan({ level: LEVELS[1].id, topics: [], openings: [], fresh: 10 })
  S.join(3, true)
  expect(S.get().epoch).toBe(3)
  expect(S.merge(S.get(), cloud).plan!.level).toBe(LEVELS[0].id)
  expect(S.merge(S.get(), empty()).plan!.level).toBe(LEVELS[1].id)
})
test('erasing or loading a copy starts a new epoch only with an account', () => {
  S.join(5, true); S.eraseAll()
  expect(S.get().epoch).toBe(5)
  box.set('masterstroke:v1:sync', JSON.stringify({ on: true, who: 'x', items: {} }))
  S.eraseAll()
  expect(S.get().epoch).toBe(Date.now())
  const before = S.get().epoch
  expect(S.importAll(JSON.stringify({ v: 1, name: 'Old', lessons: { a: 1 } }))).toBe(true)
  expect(S.get()).toMatchObject({ epoch: before + 1, name: 'Old', at: { name: 1, plan: 0 } })
})
