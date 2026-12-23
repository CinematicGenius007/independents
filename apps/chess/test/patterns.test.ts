import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { MATES, mateNames } from '../src/game/mates.ts'
import { NAMES } from '../src/game/names.ts'
import { motifs, see } from '../src/game/see.ts'

const guide = JSON.parse(readFileSync('public/data/guide.json', 'utf8')) as Record<string, [string, string][]>
describe('the field guide shows what it says', () => {
  for (const id of Object.keys(NAMES)) it(id, () => {
    expect(guide[id].length).toBeGreaterThan(0)
    for (const [fen] of guide[id]) { new Chess(fen); expect(see(fen).map(s => s.id), fen).toContain(id) }
  })
  for (const m of MATES) it(`mate: ${m.name}`, () => {
    expect(guide[m.id].length).toBeGreaterThan(0)
    for (const [fen, from] of guide[m.id]) { expect(new Chess(fen).isCheckmate(), fen).toBe(true); expect(mateNames(fen, from ? 30 : 6).map(x => x.id), fen).toContain(m.id) }
  })
})

describe('what a move does', () => {
  it('reads every move of the famous games, written either way', () => {
    const { famous } = JSON.parse(readFileSync('public/data/masters.json', 'utf8'))
    for (const g of famous.slice(0, 6)) {
      const c = new Chess()
      for (const san of g[7].split(' ')) {
        const fen = c.fen()
        const m = c.move(san)
        expect(motifs(fen, san)).toEqual(motifs(fen, m.from + m.to + (m.promotion ?? '')))
      }
    }
  })
})
