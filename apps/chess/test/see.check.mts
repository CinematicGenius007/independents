/** How often our tactic names agree with the Lichess puzzle tags. Run: node test/see.check.mts */
import { readdirSync, readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { motifs, see, type Motif } from '../src/game/see.ts'
import { NAMES } from '../src/game/names.ts'
const dir = 'public/data/puzzles'
const { themes } = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8')) as { themes: string[] }
const pair: Record<string, Motif> = { fork: 'fork', pin: 'pin', skewer: 'skewer', discoveredAttack: 'discovered-attack', discoveredCheck: 'discovered-check', doubleCheck: 'double-check', promotion: 'promotion', sacrifice: 'sacrifice', enPassant: 'en-passant' }
const s: Record<string, number[]> = {}
const seen: Record<string, number> = {}
let n = 0, slow = 0
const ex: Record<string, string[]> = {}
for (const f of readdirSync(dir).filter(f => f !== 'index.json')) {
  const rows = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as [string, string, string, number, number[]][]
  for (const [id, fen, moves, , t] of rows.slice(0, 9)) {
    const c = new Chess(fen)
    const got = new Set<Motif>()
    moves.split(' ').forEach((m, i) => { if (i % 2) motifs(c.fen(), m).forEach(x => got.add(x)); c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }) })
    const want = new Set(t.map(i => themes[i]))
    for (const [k, v] of Object.entries(pair)) { const r = (s[k] ??= [0, 0, 0]); if (want.has(k)) { r[got.has(v) ? 0 : 2]++; if (!got.has(v)) (ex[k] ??= []).push(id + ' ' + fen + ' ' + moves) } else if (got.has(v)) r[1]++ }
    const t0 = performance.now()
    for (const x of see(c.isGameOver() ? fen : c.fen())) seen[x.id] = (seen[x.id] ?? 0) + 1
    slow = Math.max(slow, performance.now() - t0); n++
  }
}
console.log(n, 'puzzles; slowest reading', slow.toFixed(0), 'ms')
for (const [k, [ok, extra, lost]] of Object.entries(s)) console.log(k.padEnd(18), 'both', ok, 'only us', extra, 'only them', lost, process.argv[2] ? '\n   ' + ex[k]?.slice(0, 2).join('\n   ') : '')
console.log('never seen:', Object.keys(NAMES).filter(k => !seen[k]).join(' '))
console.log(Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / n).toFixed(2)}`).join(', '))
