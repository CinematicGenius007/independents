import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Engine } from '../src/game/engine.ts'
import { LESSONS } from '../src/game/lessons.ts'
import { legalMoves, long, parseMove, play } from '../src/game/rules.ts'
import type { Side } from '../src/game/rules.ts'
import { makeProbe } from '../src/game/tables.ts'

const probe = makeProbe(new Uint8Array(readFileSync('public/data/endings.bin')))
const shots = JSON.parse(readFileSync('public/data/shots.json', 'utf8')) as [string, string, number, number, number, number, string?][]
const engine = new Engine()

describe.each(LESSONS)('$name', l => {
  it.each(l.steps.map((s, i) => [i + 1, s] as const))('step %i', (_, s) => {
    if (s.t === 'move') {
      let b = s.b
      let side: Side = 1
      const line = s.line.split(' ')
      expect(line.length % 2).toBe(1)
      for (const t of line) {
        const m = parseMove(b, side, t)
        expect(m && long(m)).toBe(t)
        b = play(b, m!)
        side = -side as Side
      }
      for (const t of s.or ?? []) expect(parseMove(s.b, 1, t)).toBeTruthy()
      if (s.best) expect(long(engine.think(s.b, 1, { depth: 11, ms: 2000, probe }).lines[0].move)).toBe(line[0])
    }
    if (s.t === 'safe') {
      const ok = legalMoves(s.b, 1).filter(m => !legalMoves(play(s.b, m), -1).some(x => x.caps.length))
      expect(ok.length).toBeGreaterThan(0)
      expect(ok.length).toBeLessThan(legalMoves(s.b, 1).length)
    }
    if (s.t === 'pick') expect(s.squares.length).toBeGreaterThan(0)
    if (s.t === 'play' && s.goal === 'win' && s.b.filter(Boolean).length <= 4) {
      const v = probe(s.b, 1)
      expect(v).toBeGreaterThan(0)
      expect(v % 2).toBe(0)
    }
    if (s.t === 'drill') {
      const w = s.want
      const n = shots.filter(r => (!w.gives || r[2] === w.gives) && (!w.takes || r[3] === w.takes) && (!w.min || r[4] >= w.min) && (!w.max || r[4] <= w.max) && (!w.trap || r[6]) && (!w.crowns || r[5] & 2)).length
      expect(n).toBeGreaterThan(s.n * 10)
    }
  })
})
