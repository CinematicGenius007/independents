import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { at, grid, hits, name, reach } from '../src/game/grid.ts'
import { LESSONS } from '../src/game/lessons.ts'
import { START, plies, turnOf } from '../src/game/line.ts'

const json = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}.json`, import.meta.url), 'utf8'))
const guide = json('guide')
const index = json('puzzles/index')
const masters = json('masters')
describe('lessons', () => {
  it('has unique ids', () => expect(new Set(LESSONS.map(l => l.id)).size).toBe(LESSONS.length))
  for (const l of LESSONS) l.steps.forEach((s, i) => it(`${l.id} ${i + 1}: ${s.h}`, () => {
    if (s.t === 'move') {
      const before = plies(s.after?.split(' ') ?? [], s.fen ?? START)
      expect(before.length - 1).toBe(s.after?.split(' ').length ?? 0)
      const from = before[before.length - 1].fen
      const line = s.line.split(' ')
      expect(plies(line, from).length - 1).toBe(line.length)
      expect(line.length % 2).toBe(1)
      for (const m of s.or ?? []) expect(plies([m], from).length).toBe(2)
      if (s.line.endsWith('#')) expect(new Chess(plies(line, from).at(-1)!.fen).isCheckmate()).toBe(true)
    }
    if (s.t === 'play') { const c = new Chess(s.fen); expect(c.isGameOver()).toBe(false); expect(turnOf(s.fen)).toBe(s.goal === 'draw' ? 'b' : 'w') }
    if (s.t === 'ask') { expect(s.ok).toBeLessThan(s.options.length); expect(s.fen.split(' ').length).toBe(6) }
    if (s.t === 'walk') {
      const g = grid(s.fen)
      const me = g[at(s.from)]!
      const start = JSON.stringify([s.from, [...s.goals].sort()])
      const seen = new Set([start])
      const queue = [{ q: at(s.from), left: s.goals.map(at) }]
      let ok = false
      while (queue.length && !ok) {
        const { q, left } = queue.shift()!
        const h = g.slice(); h[at(s.from)] = null; h[q] = me
        for (const t of reach(h, q)) {
          if (h[t]) continue
          const n = h.slice(); n[q] = null; n[t] = me
          if (s.quiet && hits(n, t, 'b').length) continue
          const rest = left.filter(x => x !== t)
          if (!rest.length) ok = true
          const k = t + ':' + rest.join()
          if (!seen.has(k)) { seen.add(k); queue.push({ q: t, left: rest }) }
        }
      }
      expect(ok, `${s.from} to ${s.goals} via ${name(0)}`).toBe(true)
    }
    if (s.t === 'drill') for (const t of s.themes) {
      const n = Object.entries(index.counts[t] ?? {}).filter(([b]) => +b * 100 < s.max && +b * 100 + 200 > s.min).reduce((a, [, x]) => a + (x as number), 0)
      expect(n, t).toBeGreaterThan(s.n)
    }
    if (s.t === 'spot') expect(guide[s.id].length).toBeGreaterThanOrEqual(s.n)
    if (s.t === 'name') for (const id of s.ids) expect(guide[id], id).toBeTruthy()
    if (s.t === 'guess') {
      const f = masters.famous.find((x: string[]) => x[0] === s.game)
      expect(f, s.game).toBeTruthy()
      expect(s.to).toBeLessThanOrEqual(f[7].split(' ').length)
      expect((s.to - s.from) % 2).toBe(1)
      expect(s.from % 2).toBe(f[6] === 1 ? 0 : 1)
    }
  }))
})
