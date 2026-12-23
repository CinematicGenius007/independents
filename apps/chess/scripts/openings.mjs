/** Turns the CC0 opening names from lichess-org/chess-openings into one file. Usage: node scripts/openings.mjs a.tsv ... e.tsv */
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
const lines = []
const at = {}
for (const f of process.argv.slice(2)) for (const row of readFileSync(f, 'utf8').trim().split('\n').slice(1)) {
  const [eco, name, pgn] = row.split('\t')
  const c = new Chess()
  const san = pgn.replace(/\d+\./g, '').trim().split(/\s+/).map(m => c.move(m).san)
  at[c.fen().split(' ').slice(0, 4).join(' ')] = lines.length
  lines.push([eco, name, san.join(' ')])
}
writeFileSync('public/data/openings.json', JSON.stringify({ lines, at }))
console.log(lines.length, 'lines,', Object.keys(at).length, 'positions')
