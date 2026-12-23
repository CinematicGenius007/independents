/** Compares our mate names with the tags people and scripts gave the Lichess puzzles. Run: node test/mates.check.mts */
import { readdirSync, readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { MATES, mateNames } from '../src/game/mates.ts'
const dir = 'public/data/puzzles'
const { themes } = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8')) as { themes: string[] }
const ours = new Set(MATES.map(m => m.id))
const s: Record<string, [number, number, number]> = {}
const miss: Record<string, string[]> = {}
for (const f of readdirSync(dir)) {
  if (!/Mate-|mateIn/.test(f) || f === 'index.json') continue
  for (const [, fen, moves, , t] of JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as [string, string, string, number, number[]][]) {
    const c = new Chess(fen)
    for (const m of moves.split(' ')) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
    if (!c.isCheckmate()) continue
    const got = new Set(mateNames(c.fen()).map(m => m.id))
    const want = new Set(t.map(i => themes[i]).filter(x => /Mate$/.test(x)))
    for (const id of new Set([...got, ...want])) if (ours.has(id) && themes.includes(id)) {
      const r = (s[id] ??= [0, 0, 0])
      r[got.has(id) ? (want.has(id) ? 0 : 1) : 2]++
      if (!got.has(id)) (miss[id] ??= []).push(c.fen())
      else if (!want.has(id)) (miss['+' + id] ??= []).push(c.fen())
    }
  }
}
for (const [id, [ok, extra, lost]] of Object.entries(s).sort()) console.log(id.padEnd(20), 'both', ok, 'only us', extra, 'only them', lost, process.argv[2] ? [miss[id]?.[0], miss['+' + id]?.[0]].join(' | ') : '')
