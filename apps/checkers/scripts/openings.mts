/** Every legal three-move opening, judged by the engine, each with a model game. */
import { readFileSync, writeFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { Engine } from '../src/game/engine.ts'
import { key, legalMoves, long, outcome, play, startBoard, type Side } from '../src/game/rules.ts'
import { makeProbe } from '../src/game/tables.ts'

if (isMainThread) {
  const lines: string[] = []
  const walk = (b: number[], s: Side, l: string[]) => {
    if (l.length === 3) { lines.push(l.join(' ')); return }
    for (const m of legalMoves(b, s)) walk(play(b, m), -s as Side, [...l, long(m)])
  }
  walk(startBoard(), 1, [])
  const out: unknown[] = []
  let next = 0
  await Promise.all(Array.from({ length: 8 }, () => new Promise<void>((ok, bad) => {
    const w = new Worker(new URL(import.meta.url), { workerData: {} })
    const feed = () => next < lines.length ? w.postMessage(lines[next++]) : (w.terminate(), ok())
    w.on('message', m => { out.push(m); feed() }); w.on('error', bad); feed()
  })))
  ;(out as { l: string }[]).sort((a, b) => lines.indexOf(a.l) - lines.indexOf(b.l))
  writeFileSync(process.argv[2], JSON.stringify(out))
  console.log(out.length, 'openings')
} else {
  const probe = makeProbe(readFileSync(new URL('../public/data/endings.bin', import.meta.url)))
  const e = new Engine()
  parentPort!.on('message', (l: string) => {
    let b = startBoard(), s: Side = 1
    for (const t of l.split(' ')) { b = play(b, legalMoves(b, s).find(m => long(m) === t)!); s = -s as Side }
    const r = e.think(b, s, { ms: 900, probe })
    const game = l.split(' ')
    const keys = [key(b, s)]
    let quiet = 0
    let end = null
    while (game.length < 130 && !(end = outcome(b, s, keys, quiet))) {
      const m = e.think(b, s, { ms: 25, probe }).lines[0].move
      game.push(long(m)); quiet = m.caps.length || Math.abs(b[m.path[0]]) === 1 ? 0 : quiet + 1
      b = play(b, m); s = -s as Side; keys.push(key(b, s))
      if (quiet > 24) break
    }
    parentPort!.postMessage({ l, v: -r.lines[0].score, d: r.depth, g: game.join(' '), r: end ? end.winner : 0 })
  })
}
