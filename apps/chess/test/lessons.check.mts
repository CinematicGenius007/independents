/** Asks Stockfish about every taught move and every ending. Run: node test/lessons.check.mts [ms] */
import { spawn } from 'node:child_process'
import readline from 'node:readline'
import { Chess } from 'chess.js'
import { ENDINGS } from '../src/game/endings.ts'
import { LESSONS } from '../src/game/lessons.ts'
import { START, plies } from '../src/game/line.ts'

const ms = +(process.argv[2] ?? 150)
function engine() {
const p = spawn('node', [new URL('../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url).pathname])
p.on('exit', c => { if (c) { console.log('the engine stopped, probably on an impossible position'); process.exit(1) } })
let heard: (l: string) => void = () => {}
readline.createInterface({ input: p.stdout }).on('line', l => heard(l))
const tell = (s: string) => p.stdin.write(s + '\n')
/** Score for the side to move, and the best move. */
const ask = (fen: string, t = ms) => new Promise<[number, string]>(done => {
  let v = 0
  heard = l => {
    const m = l.match(/score (cp|mate) (-?\d+)/)
    if (m) v = m[1] === 'cp' ? +m[2] : (+m[2] > 0 ? 10000 : -10000) - +m[2]
    if (l.startsWith('bestmove')) done([v, l.split(' ')[1]])
  }
  tell('position fen ' + fen); tell('go movetime ' + t)
})
tell('uci')
return { ask, quit: () => p.kill() }
}
let bad = 0
const say = (s: string) => { bad++; console.log(s) }
const jobs: ((ask: ReturnType<typeof engine>['ask']) => Promise<void>)[] = []
for (const l of LESSONS) for (const [i, s] of l.steps.entries()) if (s.t === 'move') jobs.push(async ask => {
  const from = plies(s.after?.split(' ') ?? [], s.fen ?? START).at(-1)!.fen
  const all = plies(s.line.split(' '), from)
  for (let k = 0; k < all.length - 1; k += 2) {
    const [best, move] = await ask(all[k].fen)
    const c = new Chess(all[k + 1].fen)
    const got = c.isCheckmate() ? 10000 : c.isGameOver() ? 0 : -(await ask(all[k + 1].fen))[0]
    if (Math.min(best, 500) - Math.min(got, 500) > (s.book ? 60 : 80)) say(`${l.id} ${i + 1} ${all[k + 1].move?.san}: ${got} but ${move} is ${best}`)
  }
})
const games = [...ENDINGS, ...LESSONS.flatMap(l => l.steps.flatMap((s, i) => s.t === 'play' ? [{ ...s, id: `${l.id} ${i + 1}` }] : []))]
for (const e of games) jobs.push(async ask => {
  const [v, m] = await ask(e.fen, ms * 8)
  // Known wins that take longer than a short search can see.
  const slow = ['bishop-knight', 'queen-rook', 'two-bishops'].includes(e.id)
  if (e.goal === 'draw' ? Math.abs(v) > 130 : v < (slow ? 100 : 300)) say(`${e.id}: ${e.goal} but ${v} ${m}`)
})
await Promise.all([0, 1, 2, 3].map(async () => {
  const e = engine()
  while (jobs.length) await jobs.shift()!(e.ask)
  e.quit()
}))
console.log(bad ? `${bad} to look at` : 'all good')
