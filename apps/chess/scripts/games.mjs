/**
 * Reads PGN collections of real master games. Writes one partial per file:
 * the opening tree (position, move, results).
 * Usage: node scripts/games.mjs part file.pgn out.json, then node scripts/games.mjs merge public/data parts...
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'

const [mode, ...rest] = process.argv.slice(2)
const PLIES = 24
const epd = c => c.fen().split(' ').slice(0, 4).join(' ')
if (mode === 'part') {
  const text = readFileSync(rest[0], 'latin1').replace(/\r/g, '')
  const seen = new Map()
  const games = []
  for (const g of text.split(/\n(?=\[Event )/)) {
    const tag = n => g.match(new RegExp(`\\[${n} "([^"]*)"`))?.[1].trim() ?? ''
    const moves = g.slice(g.lastIndexOf(']\n') + 1).replace(/\{[^}]*\}|\d+\.+|\$\d+|1-0|0-1|1\/2-1\/2|\*/g, ' ').trim().split(/\s+/)
    const res = { '1-0': 0, '1/2-1/2': 1, '0-1': 2 }[tag('Result')]
    if (res === undefined || moves.length < 10) continue
    games.push([tag('White'), tag('Black'), tag('Date').slice(0, 4), tag('Event'), res, moves.join(' ')])
  }
  for (const g of games) {
    const moves = g[5].split(' ')
    const c = new Chess()
    try {
      const id = g[5].slice(0, 160) + g[2]
      const keys = []
      for (const m of moves.slice(0, PLIES)) { const k = epd(c); keys.push([k, c.move(m).san]) }
      seen.set(id, [keys, g[4]])
    } catch { /* A broken record: leave it out. */ }
  }
  writeFileSync(rest[1], JSON.stringify({ games: [...seen].map(([id, [k, r]]) => [id, r, k]) }))
  console.log(rest[0].split('/').pop(), games.length)
} else {
  const [out, ...parts] = rest
  const tree = new Map()
  const done = new Set()
  let n = 0
  for (const p of parts) {
    const d = JSON.parse(readFileSync(p, 'utf8'))
    for (const [id, r, keys] of d.games) {
      if (done.has(id)) continue
      done.add(id); n++
      for (const [k, m] of keys) {
        let t = tree.get(k)
        if (!t) tree.set(k, t = {})
        ;(t[m] ??= [0, 0, 0])[r]++
      }
    }
  }
  const keep = {}
  let k = 0
  for (const [key, t] of tree) {
    const all = Object.values(t).reduce((a, v) => a + v[0] + v[1] + v[2], 0)
    if (all < 8) continue
    keep[key] = Object.entries(t).map(([m, v]) => [m, ...v]).filter(v => v[1] + v[2] + v[3] > 1).sort((a, b) => b[1] + b[2] + b[3] - a[1] - a[2] - a[3]).map(v => v.join(' ')).join(',')
    k++
  }
  writeFileSync(`${out}/explorer.json`, JSON.stringify({ games: n, at: keep }))
  console.log({ games: n, positions: k })
}
