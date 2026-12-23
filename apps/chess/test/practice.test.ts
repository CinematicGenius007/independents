import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import type { Pick } from '../src/cards.ts'

const box = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) })
vi.stubGlobal('window', { addEventListener() {} })
vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(`../public${u}`, import.meta.url), 'utf8')) }))
box.set('masterstroke:v1', JSON.stringify({ v: 1, puzzles: { rating: 1190, streak: 2, solved: { a: 1 }, missed: { '00sHx': { due: 5, box: 2, shard: 'fork-12' } } }, lessons: { board: 2 } }))

let S: typeof import('../src/store.ts'), P: typeof import('../src/practice.ts'), D: typeof import('../src/data.ts'), L: typeof import('../src/game/line.ts')
beforeAll(async () => { [S, P, D, L] = await Promise.all([import('../src/store.ts'), import('../src/practice.ts'), import('../src/data.ts'), import('../src/game/line.ts')]) })
let migrated: ReturnType<typeof S.get>
beforeEach(() => { migrated ??= S.get(); S.eraseAll() })
const all = async () => (await D.loadOpenings()).lines
const pick = async (name: string, side: 'w' | 'b'): Promise<Pick> => ({ name, side, line: (await all()).find(l => l[1] === name)![2] })
const plan = (p: Partial<Parameters<typeof S.setPlan>[0]> = {}) => S.setPlan({ level: 'casual', topics: [], openings: [], fresh: 6, ...p })

test('old progress is kept and old misses become cards', () => {
  expect(migrated.puzzles).toMatchObject({ rating: 1190, streak: 2, solved: { a: 1 } })
  expect(migrated.puzzles).not.toHaveProperty('missed')
  expect(migrated.lessons).toEqual({ board: 2 })
  expect(Object.keys(migrated.cards)).toEqual(['p:00sHx'])
})
test('a line of an opening ends with your move, and each position has one answer', async () => {
  const book = (await D.loadExplorer()).at
  for (const [name, side] of [['Italian Game', 'w'], ['Sicilian Defense', 'b'], ['Italian Game', 'b']] as const) {
    const lines = P.repertoire(book, await pick(name, side), 12)
    expect(lines.length).toBeGreaterThan(2)
    expect(lines[0].from).toBe(0)
    const mine = new Map<string, string>()
    for (const l of lines) {
      const p = L.plies(l.moves)
      expect(p.length).toBe(l.moves.length + 1)
      expect(L.turnOf(p[p.length - 1].fen)).not.toBe(side)
      p.slice(0, -1).forEach((x, i) => {
        if (i < l.from || L.turnOf(x.fen) !== side) return
        const k = L.epd(x.fen)
        expect(mine.get(k) ?? l.moves[i]).toBe(l.moves[i])
        mine.set(k, l.moves[i])
      })
    }
  }
})
test('a line the book ends on can still be learned, from either side', async () => {
  const book = (await D.loadExplorer()).at
  const line = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e6 O-O Nbd7'
  expect(D.nextMoves(book[L.epd(L.plies(line.split(' ')).at(-1)!.fen)])).toHaveLength(0)
  expect(P.repertoire(book, { name: 'x', line, side: 'b' }, 12).map(l => l.moves.join(' '))).toEqual([line])
  expect(P.repertoire(book, { name: 'x', line, side: 'w' }, 12).map(l => l.moves.join(' '))).toEqual([line.slice(0, -5)])
})
test('a day mixes what is due with the new ones that are left', async () => {
  plan({ topics: ['openings', 'endings', 'tactics', 'patterns'], openings: [await pick('Italian Game', 'w')] })
  S.plantCard('g:x', 'fen|a|b')
  expect(P.due(S.get())).toEqual([])
  S.update(s => ({ ...s, cards: { 'g:x': { ...s.cards['g:x'], due: 0 } } }))
  const l = await P.session()
  expect(l).toHaveLength(7)
  expect(l.filter(i => !i.fresh).map(i => i.key)).toEqual(['g:x'])
  expect(new Set(l.map(i => i.key[0]))).toEqual(new Set(['o', 'e', '?', 'g']))
  S.tally(true); S.tally(true)
  expect(P.freshLeft(S.get())).toBe(4)
})
test('openings rest when they leave the plan, mistakes do not', async () => {
  const p = await pick('Italian Game', 'w')
  S.learnOpening(p)
  const [{ lines }] = await P.linesFor(S.get().plan!)
  S.plantCard(lines[0].key, P.lineNote(lines[0], p)); S.plantCard('g:x', 'fen|a|b')
  const later = Date.now() + 2 * 86_400_000
  expect(P.due(S.get(), later)).toHaveLength(2)
  plan({ topics: ['tactics'] })
  expect(P.due(S.get(), later).map(i => i.key)).toEqual(['g:x'])
})
test('a clean puzzle makes a card in practice only, a miss always does', () => {
  S.puzzleDone('a', 800, 'clean', 'fork-8', ['fork'])
  expect(S.get().cards).toEqual({})
  S.puzzleDone('b', 800, 'clean', 'fork-8', ['fork'], true)
  S.puzzleDone('c', 800, 'miss', 'fork-8', ['fork'])
  expect(Object.keys(S.get().cards)).toEqual(['p:b', 'p:c'])
  const back = S.exportAll()
  S.eraseAll()
  expect(S.importAll(back)).toBe(true)
  expect(Object.keys(S.get().cards)).toEqual(['p:b', 'p:c'])
})
test('new puzzles fit the topic', async () => {
  plan({ topics: ['patterns'] })
  for (const k of ['?tactics', '?patterns']) for (let i = 0; i < 5; i++) {
    const p = (await P.freshPuzzle(k, new Set()))!
    expect(P.isPattern(p.shard)).toBe(k === '?patterns')
    expect(Math.abs(p.rating - 800)).toBeLessThan(350)
  }
})
test('every lesson move can be found again', async () => {
  const { LESSONS } = await import('../src/game/lessons.ts')
  let n = 0
  for (const l of LESSONS) l.steps.forEach((s, i) => { if (s.t === 'move') { n++; expect(P.lessonStep(`l:${l.id}:${i}`)).toBe(s) } })
  expect(n).toBeGreaterThan(10)
})
