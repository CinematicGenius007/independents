/** Mines shots from fast self-play on every core. Each one is checked by a deeper search. */
import { writeFileSync, readFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Engine, WIN } from '../src/game/engine.ts'
import { count, flip, key, legalMoves, long, play, startBoard, type Board, type Move, type Side } from '../src/game/rules.ts'
import { findShot } from '../src/game/shots.ts'
import { makeProbe } from '../src/game/tables.ts'

const SECONDS = Number(process.argv[2] ?? 50)
interface Row { k: string; l: string; g: number; t: number; b: number; w: number; c: number; d: number; o?: string }
if (isMainThread) {
  const all = new Map<string, Row>()
  let games = 0, seen = 0
  await Promise.all(Array.from({ length: 8 }, (_, id) => new Promise<void>((ok, bad) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { id, seconds: SECONDS } })
    w.on('message', m => { games += m.games; seen += m.seen; for (const r of m.rows) if (!all.has(r.k)) all.set(r.k, r) })
    w.on('error', bad); w.on('exit', () => ok())
  })))
  const rows = [...all.values()].sort((a, b) => a.d - b.d)
  const by: Record<string, number> = {}
  for (const r of rows) by[`${r.g} for ${r.t}`] = (by[`${r.g} for ${r.t}`] ?? 0) + 1
  console.log({ games, seen, shots: rows.length, traps: rows.filter(r => r.o).length })
  console.log(Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 24).map(x => x.join(': ')).join(', '))
  writeFileSync(process.argv[3], JSON.stringify(rows))
} else {
  let s = (workerData.id + 1) * 7919 + Date.now() % 1e6
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const probe = makeProbe(readFileSync(new URL('../public/data/endings.bin', import.meta.url)))
  const e = new Engine(), check = new Engine()
  const end = Date.now() + workerData.seconds * 1000
  const rows: Row[] = []
  const had = new Set<string>()
  let games = 0, seen = 0
  while (Date.now() < end) {
    games++
    let b: Board = startBoard(), side: Side = 1
    const moves: string[] = []
    for (let ply = 0; ply < 110 && Date.now() < end; ply++) {
      const ms = legalMoves(b, side)
      if (!ms.length) break
      seen++
      // Look at every blunder the other side could make here, not only the one it plays.
      if (ply > 4 && !ms[0].caps.length) for (const slip of ms) {
        const nb = play(b, slip), ns = -side as Side
        const nm = legalMoves(nb, ns)
        if (nm.length < 3) continue
        const shot = findShot(nb, ns)
        if (!shot || shot.takes < 2) continue
        const at = ns > 0 ? nb : flip(nb)
        const k = key(at, 1)
        const turn = (m: Move) => long(ns > 0 ? m : { path: m.path.map(q => 33 - q), caps: m.caps })
        const l = shot.line.map(turn).join(' ')
        // One shot per pattern per game keeps the collection varied.
        if (had.has(k) || had.has(games + l)) continue
        had.add(k); had.add(games + l)
        const [x, y] = check.think(nb, ns, { depth: 6, all: true, probe }).lines
        if (!y || long(x.move) !== long(shot.line[0]) || x.score - y.score < 70 || x.score < 40) continue
        const sound = check.think(nb, ns, { depth: 12, ms: 120, probe }).lines[0]
        if (long(sound.move) !== long(shot.line[0]) || sound.score < 60) continue
        const mine = shot.line.filter((_, i) => i % 2 === 0).length
        const d = Math.round(500 + mine * 170 + shot.gives * 190 + nm.length * 14 + (count(nb, 1).all + count(nb, -1).all) * 9 - (shot.big > 2 ? 60 : 0) + (shot.gain < 2 ? 60 : 0))
        rows.push({ k, l, g: shot.gives, t: shot.takes, b: shot.big, w: sound.score > WIN - 300 ? 1 : 0, c: shot.kings ? 1 : 0, d, ...(ply <= 16 ? { o: [...moves, long(slip)].join(' ') } : {}) })
      }
      let m: Move
      if (ms.length === 1) m = ms[0]
      else {
        const L = e.think(b, side, { depth: 2, all: true, probe }).lines
        const slack = ply < 6 ? 60 : rnd() < 0.12 ? 110 : 16
        const ok = L.filter(q => q.score >= L[0].score - slack)
        m = ok[Math.floor(rnd() * ok.length)].move
      }
      moves.push(long(m))
      b = play(b, m); side = -side as Side
    }
  }
  parentPort!.postMessage({ rows, games, seen })
}
