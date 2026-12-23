/** Names a checkmate from the shape of the final position. */
import { between, dist, file, grid, hits, king, name, other, rank, reach, ring, type C, type Grid, type T } from './grid.ts'

export interface MatePattern { id: string; name: string; text: string }
export const MATES: MatePattern[] = [
  { id: 'fool', name: 'Fool\u2019s mate', text: 'The fastest mate there is. Two loose pawn moves open the diagonal to the king.' },
  { id: 'scholar', name: 'Scholar\u2019s mate', text: 'Queen and bishop meet on the square only the king protects, next to it.' },
  { id: 'legal', name: 'L\u00e9gal\u2019s mate', text: 'The queen is left to be taken, and minor pieces give mate in the middle.' },
  { id: 'smotheredMate', name: 'Smothered mate', text: 'A knight gives check, and the king is walled in by its own pieces.' },
  { id: 'suffocationMate', name: 'Suffocation mate', text: 'A knight gives check while a bishop takes the way out.' },
  { id: 'arabianMate', name: 'Arabian mate', text: 'A rook next to the cornered king, held up by a knight that also covers the way out.' },
  { id: 'hookMate', name: 'Hook mate', text: 'Rook, knight and pawn hold each other like links in a hook.' },
  { id: 'vukovicMate', name: 'Vukovi\u0107 mate', text: 'A protected rook stands in front of a king on the edge, and a knight covers both sides.' },
  { id: 'anastasiaMate', name: 'Anastasia\u2019s mate', text: 'A knight shuts the king\u2019s way in, and a rook or queen checks along the edge.' },
  { id: 'cornerMate', name: 'Corner mate', text: 'A rook holds the next file and a knight checks the king in the corner.' },
  { id: 'bodenMate', name: 'Boden\u2019s mate', text: 'Two bishops cross their diagonals around the king.' },
  { id: 'doubleBishopMate', name: 'Double bishop mate', text: 'Two bishops side by side sweep neighbouring diagonals.' },
  { id: 'blackburneMate', name: 'Blackburne\u2019s mate', text: 'Two bishops and a knight, each holding squares around a castled king.' },
  { id: 'balestraMate', name: 'Balestra mate', text: 'A bishop gives check and the queen covers every way out.' },
  { id: 'pillsburysMate', name: 'Pillsbury\u2019s mate', text: 'A rook checks on the open file beside the corner, and a bishop covers the corner.' },
  { id: 'morphysMate', name: 'Morphy\u2019s mate', text: 'A bishop checks the cornered king while a rook holds the file next to it.' },
  { id: 'operaMate', name: 'Opera mate', text: 'A rook lands beside the king on the back row, protected by a bishop.' },
  { id: 'andersenMate', name: 'Anderssen\u2019s mate', text: 'A rook or queen lands in the corner, held up by a pawn or bishop on the diagonal.' },
  { id: 'dovetailMate', name: 'Dovetail mate', text: 'The queen stands diagonally next to the king, and its own pieces fill the last two squares.' },
  { id: 'swallowstailMate', name: 'Swallow\u2019s tail mate', text: 'The queen stands right in front of the king, whose own pieces block both squares behind.' },
  { id: 'epauletteMate', name: 'Epaulette mate', text: 'The king\u2019s own pieces stand on both shoulders, and the queen checks from the front.' },
  { id: 'blindSwineMate', name: 'Blind swine mate', text: 'Two rooks side by side on the seventh row eat everything around the king.' },
  { id: 'killBoxMate', name: 'Kill box mate', text: 'A rook next to the king and a queen two steps behind it make a box.' },
  { id: 'triangleMate', name: 'Triangle mate', text: 'Queen and rook stand in a triangle with the king.' },
  { id: 'lolli', name: 'Lolli\u2019s mate', text: 'A pawn on the sixth row lets the queen land next to the castled king.' },
  { id: 'damiano', name: 'Damiano\u2019s mate', text: 'A pawn holds the queen up beside the castled king.' },
  { id: 'greco', name: 'Greco\u2019s mate', text: 'A bishop covers the way out, and a rook or queen checks down the edge file.' },
  { id: 'backRankMate', name: 'Back rank mate', text: 'The king\u2019s own pawns lock it in, and a rook or queen checks along the back row.' },
  { id: 'ladder', name: 'Ladder mate', text: 'Two heavy pieces take one row each and push the king to the edge.' },
  { id: 'pawn', name: 'David and Goliath', text: 'The smallest piece gives mate.' },
  { id: 'two-knights', name: 'Knights\u2019 mate', text: 'Two knights share the work.' },
  { id: 'bishop-knight', name: 'Bishop and knight mate', text: 'The hardest basic mate: bishop, knight and king drive the lone king to a corner.' },
  { id: 'box', name: 'King and rook mate', text: 'The kings stand face to face, and the rook checks from the side.' },
  { id: 'kiss', name: 'Kiss of death', text: 'A protected queen lands right next to the king.' },
  { id: 'queen', name: 'Queen mate', text: 'The queen gives check and covers most of the squares by itself.' },
  { id: 'rook', name: 'Rook mate', text: 'A rook gives the last check along an open line.' },
  { id: 'minor', name: 'Minor piece mate', text: 'A bishop or knight gives the last check.' },
]
const byId = new Map(MATES.map(m => [m.id, m]))

/** Every named shape the final position fits, best name first. Pass the number of half moves for the opening traps. */
export function mateNames(fen: string, plies = 999): MatePattern[] {
  const g = grid(fen)
  const c = fen.split(' ')[1] as C
  return shapes(g, c, plies).map(i => byId.get(i)!)
}
function shapes(g: Grid, c: C, plies: number): string[] {
  const k = king(g, c)
  const e = other(c)
  const out: string[] = []
  const add = (id: string, ok: boolean) => { if (ok) out.push(id) }
  const checks = hits(g, k, e)
  if (!checks.length) return out
  const kf = file(k)
  const kr = rank(k)
  const edgeF = kf === 0 || kf === 7
  const edgeR = kr === 0 || kr === 7
  const corner = edgeF && edgeR
  const home = kr === (c === 'w' ? 0 : 7)
  const up = c === 'w' ? 1 : -1
  const t = (s: number): T => g[s]!.t
  const near = ring(k)
  const own = near.filter(s => g[s]?.c === c)
  const open = near.filter(s => g[s]?.c !== c)
  // Squares around the king, looked at as if the king were not there.
  const bare = g.slice()
  bare[k] = null
  const covers = (s: number, q: number) => s !== q && reach(bare, s).includes(q)
  const guards = (s: number) => hits(g, s, e)
  const one = checks[0]
  const by = t(one)
  const has = (p: T) => g.map((x, s) => (x?.c === e && x.t === p ? s : -1)).filter(s => s >= 0)
  const straight = (s: number) => file(s) === kf || rank(s) === kr
  const heavy = (s: number) => t(s) === 'r' || (t(s) === 'q' && straight(s))
  const rook = checks.find(s => t(s) === 'r')
  const nb = (dx: number, dy: number) => { const f = kf + dx, r = kr + dy; return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f }
  const mineAt = (s: number) => s >= 0 && g[s]?.c === c

  add('fool', plies <= 6 && by === 'q')
  add('scholar', plies <= 24 && by === 'q' && name(one)[0] === 'f' && dist(one, k) === 1 && guards(one).some(s => t(s) === 'b') && kr === (c === 'w' ? 0 : 7) && kf === 4)
  add('legal', plies <= 40 && by === 'n' && has('n').length === 2 && has('b').some(s => near.some(q => covers(s, q))) && !home)

  if (checks.some(s => t(s) === 'n')) {
    const n = checks.find(s => t(s) === 'n')!
    add('smotheredMate', own.length === near.length)
    add('cornerMate', corner && has('r').concat(has('q')).some(r => file(r) !== kf && Math.abs(file(r) - kf) === 1 && open.some(q => covers(r, q))) && own.length > 0 && own.length < near.length)
    add('suffocationMate', own.length < near.length && open.every(q => has('b').some(b => covers(b, q)) || covers(n, q)))
  }
  if (rook !== undefined && dist(rook, k) === 1) {
    const kn = guards(rook).filter(s => t(s) === 'n')
    add('arabianMate', corner && kn.length > 0)
    add('hookMate', !corner && kn.some(n => guards(n).some(s => t(s) === 'p')))
    add('vukovicMate', !corner && (edgeF || edgeR) && has('n').some(n => !covers(n, rook) && Math.max(0, open.filter(q => covers(n, q)).length) >= 2 && guards(rook).length > 0 && (file(n) === kf || rank(n) === kr)))
    add('operaMate', home && rank(rook) === kr && guards(rook).some(s => t(s) === 'b'))
    add('killBoxMate', has('q').some(q => dist(q, k) === 2 && covers(q, rook) && (file(q) - file(rook)) * (rank(q) - rank(rook)) !== 0 && dist(q, rook) === 2))
  }
  add('triangleMate', ['q', 'r'].includes(by) && has('q').some(q => dist(q, k) === 1 && has('r').some(r => dist(r, k) === 1 && dist(q, r) === 2 && (file(q) === file(r) || rank(q) === rank(r)))))
  const edgeHeavy = checks.find(s => heavy(s) && ((edgeF && file(s) === kf) || (edgeR && rank(s) === kr)))
  if (edgeHeavy !== undefined && !corner) {
    const alongFile = edgeF && file(edgeHeavy) === kf
    const inner = alongFile ? nb(kf === 0 ? 1 : -1, 0) : nb(0, kr === 0 ? 1 : -1)
    const a = alongFile ? [nb(kf === 0 ? 1 : -1, 1), nb(kf === 0 ? 1 : -1, -1)] : [nb(1, kr === 0 ? 1 : -1), nb(-1, kr === 0 ? 1 : -1)]
    add('anastasiaMate', mineAt(inner) && has('n').some(n => a.every(q => q < 0 || covers(n, q))))
  }
  if (checks.some(s => t(s) === 'b')) {
    const b = checks.find(s => t(s) === 'b')!
    const mates = has('b').filter(s => s !== b)
    const dir = (s: number, q: number) => Math.sign(file(q) - file(s)) * Math.sign(rank(q) - rank(s))
    for (const o of mates) {
      const q = open.find(q => covers(o, q))
      if (q === undefined) continue
      const crossed = dir(b, k) !== dir(o, q)
      add('blackburneMate', has('n').some(n => open.some(q => covers(n, q))) && dist(b, k) === 1)
      add(crossed ? 'bodenMate' : 'doubleBishopMate', open.every(q => covers(o, q) || covers(b, q)))
    }
    add('balestraMate', !mates.length && has('q').some(q => open.every(s => covers(q, s) || covers(b, s))) && open.some(s => has('q').some(q => covers(q, s))))
    add('morphysMate', corner && has('r').some(r => Math.abs(file(r) - kf) === 1 && open.some(q => covers(r, q))) && own.length > 0)
  }
  if (rook !== undefined) {
    add('pillsburysMate', !corner && (kf === 1 || kf === 6) && file(rook) === kf && has('b').some(b => covers(b, nb(kf === 1 ? -1 : 1, 0))) && own.length > 0)
    const mate = has('r').find(r => r !== rook && rank(r) === rank(rook))
    add('blindSwineMate', mate !== undefined && home && rank(rook) === kr + up && Math.abs(file(mate) - file(rook)) === 1)
  }
  if (by === 'q') {
    const dx = file(one) - kf
    const dy = rank(one) - kr
    if (dist(one, k) === 1) {
      if (dx && dy) add('dovetailMate', !edgeF && !edgeR && mineAt(nb(-dx, 0)) !== undefined && [nb(-dx, 0), nb(0, -dy)].every(s => mineAt(s)) && guards(one).length > 0)
      else {
        const back = dx ? [nb(-dx, 1), nb(-dx, -1)] : [nb(1, -dy), nb(-1, -dy)]
        add('swallowstailMate', back.every(mineAt) && guards(one).length > 0)
      }
      add('lolli', home && kf === 6 && file(one) === 6 && guards(one).some(s => t(s) === 'p' && file(s) !== 6))
      add('damiano', home && file(one) === 7 && kf === 6 && guards(one).some(s => t(s) === 'p'))
    }
  }
  if ((by === 'q' || by === 'r') && straight(one)) {
    const side = rank(one) === kr ? [nb(0, 1), nb(0, -1)] : [nb(1, 0), nb(-1, 0)]
    add('epauletteMate', side.every(mineAt))
  }
  if (edgeHeavy !== undefined && home && rank(edgeHeavy) === kr) {
    const front = [nb(-1, up), nb(0, up), nb(1, up)].filter(s => s >= 0)
    add('backRankMate', front.some(mineAt) && front.filter(s => !mineAt(s)).length <= 1 && (dist(edgeHeavy, k) > 1 || front.every(mineAt)))
    add('andersenMate', dist(edgeHeavy, k) === 1 && (file(edgeHeavy) === 7 || file(edgeHeavy) === 0) && guards(edgeHeavy).some(s => 'pb'.includes(t(s))))
  }
  add('greco', corner && checks.some(s => heavy(s) && file(s) === kf) && has('b').some(b => near.some(q => rank(q) === kr && covers(b, q))) && own.length > 0)
  if (checks.some(heavy)) {
    const h = checks.find(heavy)!
    const line = rank(h) === kr ? edgeR && kr : -1
    add('ladder', (line !== -1 && line !== false && [...has('r'), ...has('q')].some(s => s !== h && rank(s) === kr + (kr === 0 ? 1 : -1) && !own.length)) || (edgeF && file(h) === kf && !own.length && [...has('r'), ...has('q')].some(s => s !== h && Math.abs(file(s) - kf) === 1)))
    const ek = king(g, e)
    add('box', t(h) === 'r' && (edgeF || edgeR) && dist(ek, k) === 2 && between(ek, k) !== null && (file(ek) === kf || rank(ek) === kr) && !own.length)
  }
  add('pawn', checks.some(s => t(s) === 'p'))
  add('two-knights', by === 'n' && has('n').length >= 2 && open.some(q => has('n').some(n => n !== one && covers(n, q))))
  add('bishop-knight', has('n').length === 1 && has('b').length === 1 && !has('p').length && !has('r').length && !has('q').length && own.length === 0)
  add('kiss', by === 'q' && dist(one, k) === 1 && guards(one).length > 0)
  if (!out.length) add(by === 'q' ? 'queen' : by === 'r' ? 'rook' : 'minor', true)
  // The rare, specific names come first in the list above.
  return [...new Set(out)].sort((a, b) => MATES.findIndex(m => m.id === a) - MATES.findIndex(m => m.id === b))
}
