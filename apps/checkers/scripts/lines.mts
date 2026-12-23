/** Model lines for the named openings that none of the 302 drawn starts reach. Writes public/data/lines.json. Run: node scripts/lines.mts */
import { readFileSync, writeFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { NAMED, walk } from '../src/game/book.ts'
import { Engine } from '../src/game/engine.ts'
import { linePlies } from '../src/game/line.ts'
import { long, play } from '../src/game/rules.ts'
import type { Board, Side } from '../src/game/rules.ts'

const games = (JSON.parse(readFileSync('public/data/openings.json', 'utf8')) as [string, number, string, number][]).map(r => r[2].split(' '))
const seen = new Set(games.flatMap(g => { const k = walk(g.slice(0, 24)).keys; return k.slice(0, -1) }))
const missing = NAMED.filter(n => { const k = walk(n.line).keys; return !seen.has(k[k.length - 1]) })
if (isMainThread) {
  const parts = await Promise.all(missing.map((_, i) => new Promise<[string, number][]>((ok, no) => new Worker(new URL(import.meta.url), { workerData: i }).on('message', ok).on('error', no))))
  writeFileSync('public/data/lines.json', JSON.stringify(parts.flat()))
  console.log(missing.map((n, i) => `${n.name} ${parts[i].length}`).join(', '))
} else {
  const engine = new Engine()
  const out: [string, number][] = []
  const n = missing[workerData as number]
  const base = linePlies(walk(n.line).moves)
  const last = base[base.length - 1]
  const run = (b: Board, side: Side, moves: string[], score: number) => {
    if (moves.length >= 21) return void out.push([moves.join(' '), score])
    // The first four half moves branch, so both sides meet more than one reply.
    const wide = moves.length < base.length + 3
    const { lines } = engine.think(b, side, { depth: 9, ms: 400, all: wide })
    if (!lines.length) return void out.push([moves.join(' '), score])
    for (const l of wide ? lines.filter(x => x.score >= lines[0].score - 14).slice(0, 2) : lines.slice(0, 1)) run(play(b, l.move), -side as Side, [...moves, long(l.move)], l.score * side)
  }
  run(last.b, last.side, base.slice(1).map(p => long(p.move!)), 0)
  parentPort!.postMessage(out)
}
