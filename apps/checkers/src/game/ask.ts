import type { SearchResult } from './engine.ts'
import type { Board, Side } from './rules.ts'

let worker: Worker | null = null
let n = 0
const waiting = new Map<number, (r: never) => void>()
function post<T>(q: object): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = e => { waiting.get(e.data.id)?.(e.data.r as never); waiting.delete(e.data.id) }
  }
  const id = ++n
  return new Promise<T>(r => { waiting.set(id, r as never); worker!.postMessage({ ...q, id }) })
}
export const think = (b: Board, side: Side, o: { depth?: number; ms?: number; all?: boolean; tables?: boolean } = {}) =>
  post<SearchResult>({ t: 'think', b, side, ...o })
/** Exact results for small endings: 0 draw, even a win and odd a loss for the side to move, -1 unknown. */
export const look = (list: [Board, Side][]) => post<number[] | null>({ t: 'look', list })
export const sample = (pieces: [number, number, number, number], count: number, min: number, max: number) =>
  post<{ b: Board; plies: number }[]>({ t: 'sample', pieces, n: count, min, max })

export interface Level { id: string; name: string; text: string; depth: number; ms?: number; slack: number; slip: number; tables: boolean }
export const LEVELS: Level[] = [
  { id: 'thimble', name: 'Thimble', text: 'Just learned the rules', depth: 1, slack: 60, slip: 0.45, tables: false },
  { id: 'bobbin', name: 'Bobbin', text: 'Looks 2 moves ahead', depth: 2, slack: 25, slip: 0.18, tables: false },
  { id: 'tailor', name: 'Tailor', text: 'Looks 4 moves ahead', depth: 4, slack: 14, slip: 0.05, tables: false },
  { id: 'weaver', name: 'Weaver', text: 'Looks 7 moves ahead', depth: 7, slack: 6, slip: 0, tables: false },
  { id: 'loom', name: 'Loom', text: 'Looks 11 ahead and knows every small ending', depth: 11, slack: 2, slip: 0, tables: true },
  { id: 'master', name: 'The Master', text: 'Full strength, thinks for 2 seconds', depth: 40, ms: 2000, slack: 0, slip: 0, tables: true },
]
export async function reply(b: Board, side: Side, level: Level) {
  const r = await think(b, side, { depth: level.depth, ms: level.ms ?? 1500, all: level.slack > 0, tables: level.tables })
  const best = r.lines[0]
  if (!best) return null
  if (Math.random() < level.slip) return r.lines[Math.floor(Math.random() * r.lines.length)].move
  const near = level.slack ? r.lines.filter(l => l.score >= best.score - level.slack) : [best]
  return near[Math.floor(Math.random() * near.length)].move
}
