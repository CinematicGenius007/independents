import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { painting } from '../src/art/paint.ts'

const r = JSON.parse(readFileSync('public/data/masters.json', 'utf8')) as { famous: unknown[][]; mates: unknown[][] }
const games = [...r.famous.map(g => [g[6], g[7]]), ...r.mates.map(g => [g[4], g[5]])] as [number, string][]
const lines = (s: string) => s.match(/stroke-width="34"/g)?.length ?? 0

test('every master game paints cleanly with one to three lines', () => {
  for (const [result, m] of games) {
    const s = painting(m.split(' '), { hero: result === -1 ? 'b' : 'w' })
    expect(s).not.toMatch(/NaN|undefined/)
    expect(lines(s)).toBeGreaterThan(0)
    expect(lines(s)).toBeLessThanOrEqual(3)
  }
}, 60_000)
test('a replay starts empty and an unplayed game still paints', () => {
  expect(lines(painting(games[0][1].split(' '), { n: 0 }))).toBe(0)
  expect(lines(painting([]))).toBe(0)
})
