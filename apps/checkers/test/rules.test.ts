import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { NAMED, openingOf, walk } from '../src/game/book.ts'
import { read } from '../src/game/ideas.ts'
import { linePlies } from '../src/game/line.ts'
import { legalMoves, play, startBoard, type Board, type Side } from '../src/game/rules.ts'

const count = (b: Board, side: Side, d: number): number =>
  d === 0 ? 1 : legalMoves(b, side).reduce((n, m) => n + count(play(b, m), -side as Side, d - 1), 0)

test('move counts match the published numbers for English draughts', () => {
  expect([1, 2, 3, 4, 5, 6, 7].map(d => count(startBoard(), 1, d))).toEqual([7, 49, 302, 1469, 7361, 36768, 179740])
})
test('every named opening is a legal line and is recognised', () => {
  for (const n of NAMED) expect(openingOf(walk(n.line).moves)?.name).toBe(n.name)
})
test('every model game is legal, and the coach can read every position in a sample', () => {
  const rows = JSON.parse(readFileSync('public/data/openings.json', 'utf8')) as [string, number, string, number][]
  expect(rows.length).toBe(302)
  rows.forEach((r, i) => {
    const moves = r[2].split(' ')
    const plies = linePlies(moves)
    expect(plies.length).toBe(moves.length + 1)
    if (i % 25 === 0) for (const p of plies) for (const x of read(p.b, p.side).ideas) expect(x.name.length && x.text.length).toBeTruthy()
  })
})
