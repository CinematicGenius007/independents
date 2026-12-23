/** Finds a real position for every pattern the coach can name. Usage: node scripts/guide.mjs shard shards out.json, then node scripts/guide.mjs merge public/data/guide.json parts... */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { mateNames, MATES } from '../src/game/mates.ts'
import { NAMES } from '../src/game/names.ts'
import { see } from '../src/game/see.ts'

/** Positions from the endgame books, for patterns that are rare in real games. */
export const BOOK = {
  lucena: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', philidor: '4k3/7R/r7/3KP3/8/8/8/8 w - - 0 1', vancura: '6k1/R7/P4r2/8/8/8/6K1/8 b - - 0 1',
  'wrong-bishop': '7k/8/5K2/7P/6B1/8/8/8 w - - 0 1', 'rook-minor': '4k3/4b3/8/4K3/8/8/8/R7 w - - 0 1', 'queen-rook': '8/8/8/3K4/8/1Q6/1r6/k7 w - - 0 1',
  'mate-queen': '4k3/8/4K3/8/8/8/8/Q7 w - - 0 1', 'mate-rook': '4k3/8/4K3/8/8/8/8/7R w - - 0 1', 'mate-bishops': '4k3/8/4K3/8/8/8/8/2B2B2 w - - 0 1',
  'mate-bishop-knight': '4k3/8/4K3/8/8/8/8/2B3N1 w - - 0 1', 'two-knights-draw': '4k3/8/4K3/8/8/8/8/1N4N1 w - - 0 1', 'key-squares': '4k3/8/4K3/8/4P3/8/8/8 w - - 0 1',
  square: '8/8/4k3/P7/8/8/8/6K1 b - - 0 1', runaway: '8/8/6k1/P7/8/8/8/6K1 w - - 0 1', 'queen-pawn': '8/8/8/8/3Q4/6K1/2p5/1k6 w - - 0 1',
  greek: 'rnbq1rk1/pppnbppp/4p3/3pP3/3P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 1', 'distant-opposition': '4k3/8/8/8/4K3/4P3/8/8 b - - 0 1', opposition: '4k3/8/4K3/4P3/8/8/8/8 b - - 0 1',
  hedgehog: 'r1r3k1/1bqnbppp/pp1ppn2/8/2P1P3/1PN1BN2/P2QBPPP/R2R2K1 w - - 0 1', scheveningen: 'rnbqkb1r/1p3ppp/p2ppn2/8/3NP3/2N1B3/PPP2PPP/R2QKB1R w KQkq - 0 1', stonewall: 'rnbq1rk1/pp4pp/2pbpn2/3p1p2/2PP4/5NP1/PP2PPBP/RNBQ1RK1 w - - 0 1',
  'alekhine-gun': '2r1r1k1/1q3ppp/p3p3/1p1pP3/3P4/P1R3P1/1PR2P1P/2Q3K1 w - - 0 1', windmill: 'r4r1k/pb3pRp/1p2p3/8/8/1P2B3/PB3P1P/6K1 w - - 0 1',
  fool: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', scholar: 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4',
  legal: 'rn1q1bnr/ppp1kB1p/3p2p1/3NN3/4P3/8/PPPP1PPP/R1BbK2R b KQ - 2 7',
}
const [mode, ...rest] = process.argv.slice(2)
if (mode === 'merge') {
  const [out, ...parts] = rest
  const all = parts.map(p => JSON.parse(readFileSync(p, 'utf8')))
  const g = {}
  for (const id of [...Object.keys(NAMES), ...MATES.map(m => m.id)]) {
    g[id] = all.flatMap(p => p[id] ?? []).sort((a, b) => a[2] - b[2]).slice(0, 4).map(x => x.slice(0, 2))
    if (BOOK[id]) g[id].unshift([BOOK[id], ''])
    g[id] = g[id].slice(0, 4)
    if (!g[id].length) console.log('no example:', id)
  }
  writeFileSync(out, JSON.stringify(g))
} else {
  const [shard, of] = [+mode, +rest[0]]
  const found = {}
  const keep = (id, fen, from, rank) => { const l = (found[id] ??= []); if (l.some(x => x[1] === from)) return; l.push([fen, from, rank]); l.sort((a, b) => a[2] - b[2]); l.length = Math.min(l.length, 4) }
  const nice = n => n.replace(/\s*\(.*?\)/, '').split(',')[0]
  const { famous, mates } = JSON.parse(readFileSync('public/data/masters.json', 'utf8'))
  const games = [...famous.map(f => [f[2], f[3], f[4], f[7]]), ...mates.slice().reverse().map(m => [m[0], m[1], m[2], m[5]])]
  const t0 = Date.now()
  games.forEach(([w, b, y, san], i) => {
    if (i % of !== shard || Date.now() - t0 > 45000) return
    const c = new Chess()
    const from = `${nice(w)} against ${nice(b)}, ${y}`
    san.split(' ').forEach((m, p) => {
      c.move(m)
      if (p > 7 && p % 4 === i % 4 && !c.isGameOver()) see(c.fen()).forEach((s, k) => { if (s.kind !== 'endings' || k < 6) keep(s.id, c.fen(), from, k + (i < 26 ? 0 : 1)) })
    })
    if (c.isCheckmate()) mateNames(c.fen(), san.split(' ').length).forEach((m, k) => keep(m.id, c.fen(), from, k))
  })
  // Puzzles fill the gaps: rare mates and endings.
  const files = readdirSync('public/data/puzzles').filter(f => /Mate-|Ending|Endgame/i.test(f))
  files.forEach((f, i) => {
    if (i % of !== shard) return
    for (const [id, fen, moves] of JSON.parse(readFileSync(`public/data/puzzles/${f}`, 'utf8')).slice(0, 12)) {
      const c = new Chess(fen)
      for (const m of moves.split(' ')) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
      const from = `Lichess puzzle ${id}`
      if (c.isCheckmate()) mateNames(c.fen()).forEach((m, k) => keep(m.id, c.fen(), from, k + 5))
      else see(c.fen()).forEach((s, k) => keep(s.id, c.fen(), from, k + 5))
    }
  })
  writeFileSync(rest[1], JSON.stringify(found))
}
