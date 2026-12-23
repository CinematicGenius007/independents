/// <reference lib="webworker" />
import { Engine } from './engine.ts'
import type { Probe } from './engine.ts'
import type { Board, Side } from './rules.ts'
import { makeProbe, TABLE_SIZE } from './tables.ts'

const engine = new Engine()
let probe: Probe | undefined
let table: Uint8Array | undefined
const ready = fetch('/data/endings.bin')
  .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('no endings'))))
  .then(a => { if (a.byteLength === TABLE_SIZE) { table = new Uint8Array(a); probe = makeProbe(table) } })
  .catch(() => {})

export type Ask =
  | { id: number; t: 'think'; b: Board; side: Side; depth?: number; ms?: number; all?: boolean; tables?: boolean }
  | { id: number; t: 'look'; list: [Board, Side][] }
  | { id: number; t: 'sample'; pieces: [number, number, number, number]; n: number; min: number; max: number }

self.onmessage = async (e: MessageEvent<Ask>) => {
  const q = e.data
  if (q.t === 'think') {
    if (q.b.filter(Boolean).length < 9) await ready
    postMessage({ id: q.id, r: engine.think(q.b, q.side, { depth: q.depth, ms: q.ms, all: q.all, probe: q.tables === false ? undefined : probe }) })
    return
  }
  await ready
  if (q.t === 'look') return postMessage({ id: q.id, r: probe ? q.list.map(([b, s]) => probe!(b, s)) : null })
  // Positions Red wins, with how long it takes between min and max plies.
  const out: { b: Board; plies: number }[] = []
  const [rm, rk, wm, wk] = q.pieces
  for (let i = 0; probe && i < 60_000 && out.length < q.n; i++) {
    const b: Board = Array(33).fill(0)
    const put = (n: number, p: number, lo: number, hi: number) => {
      while (n > 0) { const s = lo + Math.floor(Math.random() * (hi - lo + 1)); if (!b[s]) { b[s] = p; n-- } }
    }
    put(rm, 1, 1, 28); put(rk, 2, 1, 32); put(wm, -1, 5, 32); put(wk, -2, 1, 32)
    const v = probe(b, 1)
    if (v > 0 && v % 2 === 0 && v - 1 >= q.min && v - 1 <= q.max) out.push({ b, plies: v - 1 })
  }
  postMessage({ id: q.id, r: out })
}
