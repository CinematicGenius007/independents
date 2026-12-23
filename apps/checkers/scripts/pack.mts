/** Turns the mined shots and openings into the files the app loads. Usage: pack.mts shots.json openings.json */
import { readFileSync, writeFileSync } from 'node:fs'
import { fromKey, key, legalMoves, parseMove, play } from '../src/game/rules.ts'
import type { Side } from '../src/game/rules.ts'

interface Mined { k: string; l: string; g: number; t: number; w: number; c: number; d: number; o?: string }
const [, , shotsFile, openingsFile] = process.argv
const shots: Mined[] = JSON.parse(readFileSync(shotsFile, 'utf8'))
const seen = new Set<string>()
const good = shots.filter(s => {
  if (seen.has(s.k)) return false
  seen.add(s.k)
  let { board, side } = fromKey(s.k)
  for (const t of s.l.split(' ')) {
    const m = parseMove(board, side, t)
    if (!m) return false
    board = play(board, m)
    side = -side as Side
  }
  return key(board, side).length === 33 && legalMoves(fromKey(s.k).board, 1).length > 1
})
good.sort((a, b) => a.d - b.d)
// Ratings follow the order of difficulty, spread from 500 to 2300.
const rows = good.map((s, i) => [s.k.slice(1), s.l, s.g, s.t, Math.round(500 + 1800 * (i / (good.length - 1)) ** 1.15), s.w | (s.c << 1), ...(s.o ? [s.o] : [])])
writeFileSync('public/data/shots.json', '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]')
const op = JSON.parse(readFileSync(openingsFile, 'utf8')) as { l: string; v: number; d: number; g: string; r: number }[]
writeFileSync('public/data/openings.json', JSON.stringify(op.map(o => [o.l, o.v, o.g, o.r])))
console.log({ shots: rows.length, dropped: shots.length - rows.length, traps: rows.filter(r => r[6]).length, openings: op.length })
