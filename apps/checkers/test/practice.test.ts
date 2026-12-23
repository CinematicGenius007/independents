import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { NAMED, walk } from '../src/game/book.ts'
import { linePlies } from '../src/game/line.ts'
import { key } from '../src/game/rules.ts'

const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) })
vi.stubGlobal('window', { addEventListener() {} })
vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public${u}`, 'utf8')) }))
box.set('hopstitch:v1', JSON.stringify({ v: 1, shots: { rating: 910, streak: 2, solved: { a: 1 }, missed: { zz: { due: 5, box: 0 } } }, patches: { x: 2 } }))
let S: typeof import('../src/store.ts'), P: typeof import('../src/practice.ts'), D: typeof import('../src/data.ts')
beforeAll(async () => { [S, P, D] = await Promise.all([import('../src/store.ts'), import('../src/practice.ts'), import('../src/data.ts')]) })
let migrated: ReturnType<typeof S.get>
beforeEach(() => { migrated ??= S.get(); S.eraseAll() })
const pick = (name: string, side: 'w' | 'b') => ({ name, side, line: walk(NAMED.find(n => n.name === name)!.line).moves.join(' ') })

test('old progress is kept and old misses become cards', () => {
  expect(migrated.shots).toMatchObject({ rating: 910, streak: 2, solved: { a: 1 } })
  expect(migrated.shots).not.toHaveProperty('missed')
  expect(migrated.patches).toEqual({ x: 2 })
  expect(Object.keys(migrated.cards)).toEqual(['p:zz'])
})
test('every named opening gives lines that end with your move, with one answer per position', async () => {
  const book = P.bookOf([...await D.loadOpenings(), ...await D.loadLines()])
  const short: string[] = []
  for (const n of NAMED) for (const side of ['b', 'w'] as const) for (const depth of [7, 20]) {
    const p = pick(n.name, side)
    const lines = P.repertoire(book, p, depth)
    expect(lines.length, n.name + side).toBeGreaterThan(0)
    if (lines[0].moves.length <= p.line.split(' ').length) short.push(`${n.name} ${side} ${depth}`)
    expect(lines[0].from).toBe(0)
    const mine = new Map<string, string>()
    for (const l of lines) {
      const ps = linePlies(l.moves)
      expect(ps.length).toBe(l.moves.length + 1)
      expect(ps.at(-1)!.side).toBe(-P.sideOf(side))
      ps.slice(0, -1).forEach((x, i) => {
        if (i < l.from || x.side !== P.sideOf(side)) return
        const k = key(x.b, x.side)
        expect(mine.get(k) ?? l.moves[i]).toBe(l.moves[i])
        mine.set(k, l.moves[i])
      })
    }
  }
  expect(short).toEqual([])
})
test('a day mixes what is due with the new ones that are left', async () => {
  S.setPlan({ level: 'club', topics: ['shots', 'traps', 'openings', 'endings'], openings: [pick('Fife', 'b')], fresh: 10 })
  expect(S.get().shots.rating).toBe(1100)
  S.plantCard('g:x', 'a|b')
  expect(P.due(S.get())).toEqual([])
  S.update(s => ({ ...s, cards: { 'g:x': { ...s.cards['g:x'], due: 0 } } }))
  const l = await P.session()
  expect(l).toHaveLength(11)
  expect(new Set(l.map(i => i.key.split(':')[0]))).toEqual(new Set(['g', 'o', '?shots', '?traps', '?endings']))
  S.tally(true)
  expect(P.freshLeft(S.get())).toBe(9)
})
test('new shots fit the topic and the level', async () => {
  for (const k of ['?shots', '?traps']) { const s = (await P.freshShot(k, new Set()))!; expect(!!s.opening).toBe(k === '?traps'); expect(Math.abs(s.rating - 700)).toBeLessThan(200) }
})
test('a clean shot makes a card in practice only, a miss always does', () => {
  S.shotDone('a', 700, 'clean', false)
  expect(S.get().cards).toEqual({})
  S.shotDone('b', 700, 'clean', true, true); S.shotDone('c', 700, 'miss', false)
  expect(P.countShots(S.get().cards, true).learning).toBe(1)
  const back = S.exportAll()
  S.eraseAll()
  expect(S.importAll(back)).toBe(true)
  expect(Object.keys(S.get().cards)).toEqual(['p:b', 'p:c'])
})
