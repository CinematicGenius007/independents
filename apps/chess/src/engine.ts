/** Stockfish in a worker, with one search at a time. */
export interface Line { score: number; mate: number | null; moves: string[]; depth: number }
interface Job { fen: string; opts: Opts; done(l: Line[]): void; lines: Line[]; stopped: boolean }
export interface Opts { ms?: number; depth?: number; pv?: number; elo?: number; tick?(l: Line[]): void }

let worker: Worker | null = null
let failed = false
let current: Job | null = null
const queue: Job[] = []
const say = (s: string) => worker!.postMessage(s)
let strength = 0

function start() {
  if (worker || failed) return
  try { worker = new Worker('/engine/stockfish-19-lite-single.js') } catch { failed = true; return }
  worker.onerror = () => {
    failed = true
    worker = null
    for (const j of [current, ...queue]) j?.done([])
    current = null
    queue.length = 0
  }
  worker.onmessage = e => read(String(e.data))
  say('uci')
  say('setoption name Hash value 32')
}
function read(l: string) {
  const j = current
  if (!j) return
  if (l.startsWith('info ')) {
    const m = l.match(/ depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+)(?! (?:upper|lower)bound).*? pv (.+)/)
    if (!m) return
    const n = +m[4]
    j.lines[+m[2] - 1] = { depth: +m[1], mate: m[3] === 'mate' ? n : null, score: m[3] === 'mate' ? Math.sign(n || -1) * (10_000 - Math.abs(n)) : n, moves: m[5].trim().split(' ') }
    if (!j.stopped) j.opts.tick?.(j.lines.filter(Boolean))
  } else if (l.startsWith('bestmove')) {
    current = null
    const best = l.split(' ')[1]
    const lines = j.lines.filter(Boolean)
    // With limited strength the move the engine picks is not always its first line.
    if (j.opts.elo && best !== lines[0]?.moves[0]) lines.unshift({ depth: 0, mate: null, score: lines[0]?.score ?? 0, moves: [best] })
    j.done(lines)
    next()
  }
}
function next() {
  if (current || !queue.length) return
  const j = current = queue.shift()!
  if (j.stopped) { current = null; j.done([]); return next() }
  const elo = j.opts.elo ?? 0
  if (elo !== strength) { say(`setoption name UCI_LimitStrength value ${!!elo}`); if (elo) say(`setoption name UCI_Elo value ${elo}`); strength = elo }
  say(`setoption name MultiPV value ${j.opts.pv ?? 1}`)
  say(`position fen ${j.fen}`)
  say(`go${j.opts.depth ? ` depth ${j.opts.depth}` : ''}${j.opts.ms ? ` movetime ${j.opts.ms}` : ''}`)
}
export interface Search { result: Promise<Line[]>; stop(): void }
/** Scores are for the side to move, in hundredths of a pawn. An empty answer means it was stopped or could not run. */
export function search(fen: string, opts: Opts): Search {
  start()
  let done!: (l: Line[]) => void
  const result = new Promise<Line[]>(r => { done = r })
  if (failed) { done([]); return { result, stop() {} } }
  const j: Job = { fen, opts, done, lines: [], stopped: false }
  queue.push(j)
  next()
  return { result: result.then(l => (j.stopped ? [] : l)), stop() { if (j.stopped) return; j.stopped = true; if (current === j) say('stop') } }
}
export const engineFailed = () => failed

export interface Level { id: string; name: string; text: string; elo: number }
export const LEVELS: Level[] = [
  { id: 'sketch', name: 'Sketch', text: 'Knows the rules. Leaves pieces around', elo: 400 },
  { id: 'charcoal', name: 'Charcoal', text: 'Sees one move ahead', elo: 800 },
  { id: 'watercolour', name: 'Watercolour', text: 'A casual player with good days', elo: 1100 },
  { id: 'gouache', name: 'Gouache', text: 'Steady club player', elo: 1400 },
  { id: 'tempera', name: 'Tempera', text: 'Strong club player', elo: 1700 },
  { id: 'oil', name: 'Oil', text: 'Expert', elo: 2100 },
  { id: 'fresco', name: 'Fresco', text: 'Master', elo: 2500 },
  { id: 'masterpiece', name: 'Masterpiece', text: 'Everything the engine has', elo: 0 },
]
const HUMAN: Record<string, { depth: number; heat: number; slip: number }> = { sketch: { depth: 2, heat: 190, slip: 0.2 }, charcoal: { depth: 4, heat: 95, slip: 0.08 }, watercolour: { depth: 6, heat: 48, slip: 0.03 } }
/** One move from the opponent. Weak levels choose among many moves, so their mistakes look like a person's. */
export function answer(fen: string, l: Level): Search {
  const h = HUMAN[l.id]
  if (!h) return search(fen, l.elo ? { ms: 500, elo: l.elo } : { ms: 1200 })
  const s = search(fen, { depth: h.depth, pv: 24 })
  return { stop: s.stop, result: s.result.then(ls => {
    if (!ls.length) return ls
    const top = Math.min(1500, ls[0].score)
    const heat = Math.random() < h.slip ? h.heat * 3 : h.heat
    const w = ls.map(x => Math.exp((Math.max(-1500, x.score) - top) / heat))
    let r = Math.random() * w.reduce((a, b) => a + b, 0)
    return [ls[Math.max(0, w.findIndex(x => (r -= x) <= 0))]]
  }) }
}
/** A score in words. `v` is for White. */
export const verdict = (v: number) => {
  const a = Math.abs(v)
  if (a > 9000) return `${v > 0 ? 'White' : 'Black'} mates in ${10_000 - a}`
  return a < 40 ? 'About equal' : `${v > 0 ? 'White' : 'Black'} is ${a < 100 ? 'a little better' : a < 250 ? 'better' : 'winning'}`
}
