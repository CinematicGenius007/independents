import { beforeEach, expect, test, vi } from 'vitest'
import { Sync, canon, linked } from './account.ts'
import type { Game } from './account.ts'
import { both, latest } from './merge.ts'

// The server, as small as it can be.
let who = 'ann', signedIn = true, up = true
let store: Record<string, { v: number; b: Uint8Array }> = {}
let puts: string[] = []
let before: (() => Promise<void> | void) | null = null
const reply = (o: object, status = 200) => new Response(JSON.stringify(o), { status })
vi.stubGlobal('fetch', async (url: string, o: RequestInit) => {
  if (!up) throw new TypeError('down')
  if (!signedIn) return reply({ code: 'out', error: 'Out' }, 401)
  const name = new URL(url).pathname.split('/')[2]
  if (!name) return reply({ who, items: Object.fromEntries(Object.entries(store).map(([k, x]) => [k, x.v])) })
  if (o.method === 'GET') return new Response(store[name].b as BodyInit, { headers: { 'X-Version': String(store[name].v) } })
  const f = before; before = null; await f?.()
  const v = store[name]?.v ?? 0
  if (Number((o.headers as Record<string, string>)['If-Match']) !== v) return reply({ code: 'changed', error: 'Changed', version: v }, 409)
  store[name] = { v: v + 1, b: o.body as Uint8Array }
  puts.push(name)
  return reply({ version: v + 1 })
})
let box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) })
vi.stubGlobal('document', { visibilityState: 'visible', addEventListener() {} })
// Both devices live in one process here, and must not share the lock that tabs of one browser share.
vi.stubGlobal('navigator', {})
vi.stubGlobal('addEventListener', () => {})

// A game that remembers marks, a level with the time it was set, and notes.
interface S { marks: Record<string, number>; level: string; at: number; notes: Record<string, number>; epoch: number }
function device(format = 1) {
  const mine = new Map<string, string>()
  let s: S = { marks: {}, level: '', at: 0, notes: {}, epoch: 0 }
  const game: Game = {
    key: 'g:sync', format, items: ['a', 'b'],
    read: i => (i === 'a' ? { marks: s.marks, level: s.level, at: s.at } : { notes: s.notes }),
    blend: (_, t) => { const x = { marks: {}, level: '', at: 0, notes: {}, ...(t as Partial<S>) }; s = { ...s, marks: both(s.marks, x.marks, Math.max), notes: both(s.notes, x.notes, Math.max), level: latest(s.level, s.at, x.level, x.at), at: Math.max(s.at, x.at) } },
    epoch: () => s.epoch,
    reset: e => { s = { marks: {}, level: '', at: 0, notes: {}, epoch: e } },
    join: (e, first) => { s = { ...s, epoch: e, at: first ? Math.min(1, s.at) : s.at } },
    watch: () => {},
  }
  const sync = new Sync(game)
  const as = async <T>(f: () => Promise<T> | T) => { const was = box; box = mine; try { return await f() } finally { box = was } }
  return { get s() { return s }, set: (p: Partial<S>) => { s = { ...s, ...p } }, link: () => as(() => sync.link()), run: () => as(() => sync.run()), out: () => as(() => sync.unlink()), sync, on: () => as(() => linked('g:sync')) }
}
beforeEach(() => { store = {}; puts = []; who = 'ann'; signedIn = true; up = true; before = null })

test('the same content is the same text, whatever the order', () => {
  expect(canon({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: undefined } })).toBe('{"a":{"d":[2,{"y":2,"z":1}]},"b":1}')
})
test('two devices end the same, and then nothing more is sent', async () => {
  const a = device(), b = device()
  a.set({ marks: { x: 3, y: 1 }, level: 'one', at: 10 }); await a.link()
  b.set({ marks: { y: 5 }, notes: { n: 1 }, level: 'two', at: 20 }); await b.link()
  await a.run()
  expect(a.s).toEqual(b.s)
  // On joining, the account's level stays though the other one is newer.
  expect(a.s).toMatchObject({ marks: { x: 3, y: 5 }, notes: { n: 1 }, level: 'one' })
  puts = []
  for (const d of [a, b, a, b]) await d.run()
  expect(puts).toEqual([])
  expect(a.sync.status).toBe('saved')
})
test('only what changed is sent', async () => {
  const a = device(); await a.link(); puts = []
  a.set({ notes: { n: 2 } }); await a.run()
  expect(puts).toEqual(['b'])
})
test('a save from another device in between is blended, not written over', async () => {
  const a = device(), b = device()
  await a.link(); await b.link()
  a.set({ marks: { a: 1 } }); b.set({ marks: { b: 1 } })
  before = () => b.run()
  await a.run(); await b.run()
  expect(a.s.marks).toEqual({ a: 1, b: 1 })
  expect(b.s.marks).toEqual({ a: 1, b: 1 })
})
test('erasing reaches the other device, and an old copy does not bring it back', async () => {
  const a = device(), b = device()
  a.set({ marks: { x: 1 }, notes: { n: 1 } }); await a.link(); await b.link()
  a.set({ marks: {}, notes: {}, epoch: 99 })
  b.set({ marks: { x: 1, y: 1 } })
  await a.run(); await b.run()
  expect(b.s).toMatchObject({ marks: {}, notes: {}, epoch: 99 })
  b.set({ marks: { z: 1 } }); await b.run(); await a.run()
  expect(a.s.marks).toEqual({ z: 1 })
})
test('an empty browser does not empty the account, on the first time or when coming back', async () => {
  const a = device(), b = device()
  a.set({ marks: { x: 1 }, epoch: 50 }); await a.link(); await b.link()
  expect(b.s).toMatchObject({ marks: { x: 1 }, epoch: 50 })
  await b.out(); b.set({ marks: { w: 1 } }); await b.link(); await a.run()
  expect(a.s.marks).toEqual({ x: 1, w: 1 })
})
test('someone else on the same browser does not get mixed in', async () => {
  const a = device(); a.set({ marks: { mine: 1 } }); await a.link()
  who = 'bob'; store = {}; puts = []
  a.set({ marks: { mine: 2 } }); await a.run()
  expect(puts).toEqual([]); expect(await a.on()).toBe(false); expect(a.sync.status).toBe('out')
})
test('signed out, offline and newer formats keep what is here', async () => {
  const a = device(); a.set({ marks: { x: 1 } }); await a.link()
  up = false; a.set({ marks: { x: 2 } }); await a.run()
  expect(a.sync.status).toBe('offline'); expect(await a.on()).toBe(true)
  up = true; await a.run()
  expect(a.sync.status).toBe('saved')
  const b = device(2); await b.link(); b.set({ marks: { x: 9 } }); await b.run()
  puts = []; await a.run()
  expect(a.sync.status).toBe('old'); expect(puts).toEqual([]); expect(a.s.marks).toEqual({ x: 2 })
  signedIn = false; await b.run()
  expect(b.sync.status).toBe('out'); expect(await b.on()).toBe(false); expect(b.s.marks).toEqual({ x: 9 })
})
test('an item that is gone from the account is saved again', async () => {
  const a = device(); a.set({ marks: { x: 1 } }); await a.link()
  store = {}; a.set({ marks: { x: 2 } }); await a.run()
  expect(Object.keys(store)).toContain('a')
})
