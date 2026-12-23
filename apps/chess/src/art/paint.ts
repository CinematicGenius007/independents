/** All the pictures: pieces, the shapes moves leave behind, boards and paintings. Everything is SVG text on an 800 by 800 field. */
import { Chess } from 'chess.js'
import type { T } from '../game/grid.ts'

export const COLOUR: Record<T, string> = { r: '#2B35B8', b: '#0E7F69', n: '#F08BB2', q: '#EF5034', k: '#F5B82E', p: '#6DB6E3' }
export const INK = '#17161F'
const LIGHT = '#F4F0FA'
const DARK = '#CDBFE9'
export type XY = [number, number]
/** Middle of a square such as "e4". */
export const xy = (s: string, flip = false): XY => {
  const x = s.charCodeAt(0) - 97
  const y = 8 - +s[1]
  return flip ? [(7 - x) * 100 + 50, (7 - y) * 100 + 50] : [x * 100 + 50, y * 100 + 50]
}
export const squareAt = (x: number, y: number, flip = false) => {
  let c = Math.floor(x / 100)
  let r = Math.floor(y / 100)
  if (c < 0 || c > 7 || r < 0 || r > 7) return ''
  if (flip) { c = 7 - c; r = 7 - r }
  return 'abcdefgh'[c] + (8 - r)
}
const SHAPE: Record<T, string> = {
  p: '<circle cx="50" cy="36" r="14"/><path d="M42 47H58L66 76H34Z"/>',
  r: '<path d="M28 20H38V28H45V20H55V28H62V20H72V42H65L68 76H32L35 42H28Z"/>',
  b: '<path d="M50 14C66 28 70 40 62 52L67 76H33L38 52C30 40 34 28 50 14Z"/>',
  n: '<path d="M34 76C34 60 48 56 47 46L33 53L24 44L38 25L41 14L51 21C68 25 73 44 69 76Z"/>',
  q: '<path d="M22 26L36 42L39 18L50 38L61 18L64 42L78 26L68 76H32Z"/><circle cx="22" cy="24" r="4.5"/><circle cx="39" cy="16" r="4.5"/><circle cx="61" cy="16" r="4.5"/><circle cx="78" cy="24" r="4.5"/>',
  k: '<path d="M46 8H54V15H61V23H54V31H46V23H39V15H46Z"/><path d="M27 42C27 31 42 28 50 37C58 28 73 31 73 42C73 54 66 60 66 76H34C34 60 27 54 27 42Z"/>',
}
/** Shared by every piece on the page. App puts it in the document once. */
export const DEFS = '<clipPath id="half"><rect x="50" y="0" width="50" height="100"/></clipPath>'
/** A piece centred on 0,0 and 104 wide. The base carries the colour of its move. */
export function piece(t: T, white: boolean, plain = false): string {
  const a = white ? '#fff' : '#2E2B3D'
  const b = white ? '#DDD5EE' : INK
  const s = SHAPE[t]
  const eye = white ? INK : '#fff'
  return `<g transform="translate(-52 -51) scale(1.04)"><g fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round">${s}</g><g fill="${a}">${s}</g><g fill="${b}" clip-path="url(#half)">${s}</g>${t === 'n' ? `<circle cx="44" cy="34" r="3" fill="${eye}"/>` : ''}${t === 'b' ? `<path d="M50 26V42M43 34H57" stroke="${eye}" stroke-width="3.5"/>` : ''}<rect x="25" y="78" width="50" height="11" rx="2" fill="${plain ? a : COLOUR[t]}" stroke="${INK}" stroke-width="2.5"/></g>`
}
export const placed = (t: T, white: boolean, [x, y]: XY, size = 104) => `<g transform="translate(${x} ${y}) scale(${size / 104})">${piece(t, white)}</g>`

export interface MarkStyle { c?: string; k?: number; op?: number; dash?: boolean }
/** The shape a move leaves behind. It is drawn the way the piece travels. */
export function mark(t: T, [x1, y1]: XY, [x2, y2]: XY, { c = COLOUR[t], k = 1, op = 1, dash }: MarkStyle = {}): string {
  const dx = x2 - x1
  const dy = y2 - y1
  const l = Math.hypot(dx, dy) || 1
  const nx = -dy / l
  const ny = dx / l
  const g = (s: string) => `<g opacity="${op}">${s}</g>`
  const poly = (...p: XY[]) => `<path d="M${p.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L')}Z" fill="${c}"/>`
  if (dash) return g(`<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${14 * k}" stroke-dasharray="2 26" stroke-linecap="round" fill="none"/>`)
  if (t === 'r') { const w = 21 * k; return g(poly([x1 + nx * w, y1 + ny * w], [x2 + nx * w, y2 + ny * w], [x2 - nx * w, y2 - ny * w], [x1 - nx * w, y1 - ny * w])) }
  if (t === 'b') return g(`<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${28 * k}" stroke-linecap="round"/>`)
  if (t === 'q') { const w = 38 * k; return g(`${poly([x1, y1], [x2 + nx * w, y2 + ny * w], [x2 - nx * w, y2 - ny * w])}<circle cx="${x2}" cy="${y2}" r="${w}" fill="${c}"/>`) }
  if (t === 'n') {
    const v = Math.abs(dy) > Math.abs(dx)
    const sx = Math.sign(dx)
    const sy = Math.sign(dy)
    const r = 60
    const d = v ? `M${x1} ${y1}V${y2 - sy * r}Q${x1} ${y2} ${x1 + sx * r} ${y2}H${x2}` : `M${x1} ${y1}H${x2 - sx * r}Q${x2} ${y1} ${x2} ${y1 + sy * r}V${y2}`
    return g(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${24 * k}" stroke-linecap="round"/>`)
  }
  if (t === 'k') return g(`<circle cx="${x2}" cy="${y2}" r="${36 * k}" fill="none" stroke="${c}" stroke-width="${16 * k}"/>`)
  return g(`<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${9 * k}"/><path d="M${x2 - 26 * k} ${y2}A${26 * k} ${26 * k} 0 0 1 ${x2 + 26 * k} ${y2}Z" fill="${c}" transform="rotate(${dy > 0 ? 180 : 0} ${x2} ${y2})"/>`)
}

interface Ground { bg: string; swap: Partial<Record<T, string>> }
/** Flat colours to paint on. A piece whose own colour would sink into the ground gets another one. */
export const GROUNDS: Ground[] = [
  { bg: '#2B35B8', swap: { r: '#C3B1E6', b: '#6DB6E3', p: '#fff' } },
  { bg: '#F6D3DD', swap: { n: INK } },
  { bg: '#0E7F69', swap: { b: '#C3B1E6', r: '#BFE3D3' } },
  { bg: '#F4F0FA', swap: {} },
  { bg: '#F5B82E', swap: { k: '#fff', n: INK, p: '#fff' } },
  { bg: '#BFE0F3', swap: { p: '#fff', n: INK } },
  { bg: '#EF5034', swap: { q: '#fff', b: INK, n: '#F6D3DD' } },
  { bg: '#17161F', swap: { r: '#C3B1E6', b: '#2FA88D' } },
]
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }
interface Walker { t: T; mine: boolean; path: string[]; ply: number[]; dead: number }
/** Follows every piece from its first square to its last. */
function walkers(moves: string[], hero: 'w' | 'b', start?: string) {
  const g = new Chess(start)
  const at = new Map<string, Walker>()
  const all: Walker[] = []
  for (const row of g.board()) for (const p of row) if (p) {
    const o: Walker = { t: p.type as T, mine: p.color === hero, path: [p.square], ply: [0], dead: Infinity }
    at.set(p.square, o)
    all.push(o)
  }
  moves.forEach((m, i) => {
    const v = g.move(m)
    const go = (from: string, to: string) => {
      const o = at.get(from)!
      at.delete(from)
      at.set(to, o)
      o.path.push(to)
      o.ply.push(i + 1)
      return o
    }
    if (v.captured) {
      const q = v.isEnPassant() ? v.to[0] + v.from[1] : v.to
      at.get(q)!.dead = i + 1
      at.delete(q)
    }
    const o = go(v.from, v.to)
    if (v.promotion) o.t = v.promotion as T
    if (v.isKingsideCastle()) go('h' + v.to[1], 'f' + v.to[1])
    if (v.isQueensideCastle()) go('a' + v.to[1], 'd' + v.to[1])
  })
  return all
}
/** The corners of a journey. A knight turns once in every jump; points on a straight run are dropped. */
function corners(t: T, path: string[], flip: boolean): XY[] {
  const all: XY[] = []
  path.forEach((q, i) => {
    const c = xy(q, flip)
    const a = i ? xy(path[i - 1], flip) : c
    if (i && t === 'n') all.push(Math.abs(c[1] - a[1]) > Math.abs(c[0] - a[0]) ? [a[0], c[1]] : [c[0], a[1]])
    all.push(c)
  })
  return all.filter((p, i) => {
    const a = all[i - 1]
    const c = all[i + 1]
    if (!a || !c) return true
    const [ux, uy, vx, vy] = [p[0] - a[0], p[1] - a[1], c[0] - p[0], c[1] - p[1]]
    return ux * vy !== uy * vx || ux * vx + uy * vy < 0
  })
}
/** One line through the corners, every turn rounded the same way. */
function track(p: XY[]): string {
  let d = `M${p[0].join(' ')}`
  for (let i = 1; i < p.length; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]]
    if (!c) { d += `L${b.join(' ')}`; break }
    const u = Math.hypot(b[0] - a[0], b[1] - a[1])
    const v = Math.hypot(c[0] - b[0], c[1] - b[1])
    const r = Math.min(50, u / 2, v / 2)
    const near = (q: XY, l: number) => `${(b[0] + ((q[0] - b[0]) / l) * r).toFixed(1)} ${(b[1] + ((q[1] - b[1]) / l) * r).toFixed(1)}`
    d += `L${near(a, u)}Q${b.join(' ')} ${near(c, v)}`
  }
  return d
}
/** Half-square steps along a journey, to measure how much two of them share. */
function trail(p: XY[]): string[] {
  const s: string[] = []
  for (let i = 1; i < p.length; i++) {
    const n = Math.max(Math.abs(p[i][0] - p[i - 1][0]), Math.abs(p[i][1] - p[i - 1][1])) / 50
    for (let j = 0; j < n; j++) s.push([p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * (j + 0.5)) / n, p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * (j + 0.5)) / n].join())
  }
  return s
}
/** The last leg of a journey: at most five moves, and it never runs back along itself or returns to a square. */
function leg(o: Walker): Walker {
  let i = o.path.length - 1
  const clean = (path: string[]) => { const s = trail(corners(o.t, path, false)); return new Set(path).size === path.length && new Set(s).size === s.length }
  while (i > 0 && o.path.length - i < 6 && clean(o.path.slice(i - 1))) i--
  return { ...o, path: o.path.slice(i), ply: o.ply.slice(i) }
}
/** How far a point is from a journey. */
function gap([x, y]: XY, p: XY[]): number {
  let best = Infinity
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1]
    const [dx, dy] = [p[i][0] - ax, p[i][1] - ay]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy))
  }
  return best
}
/**
 * A game as one picture: a flat ground, a disc where the other king ends, and the last journeys of the three
 * pieces that did the most for `hero`. One line weight throughout. `n` stops the picture after that many moves.
 */
export function painting(moves: string[], { hero = 'w', ground, n = 999, start }: { hero?: 'w' | 'b'; ground?: number; n?: number; start?: string } = {}): string {
  const G = GROUNDS[(ground ?? hash(moves.slice(0, 40).join(' '))) % GROUNDS.length]
  const flip = hero === 'b'
  const tint = (t: T) => G.swap[t] ?? COLOUR[t]
  const all = walkers(moves, hero, start)
  // Chosen from the whole game, so a replay draws towards the finished picture.
  const pool = all.filter(o => o.mine && o.t !== 'k' && o.path.length > 1).map(o => {
    const l = leg(o)
    const last = o.ply[o.ply.length - 1]
    const steps = new Set(trail(corners(l.t, l.path, flip)))
    const worth = (last === moves.length ? 40 : 0) + (last / moves.length) * 8 + l.path.length + Math.min(steps.size, 16) * 0.8 + (o.dead === Infinity ? 3 : 0) - (o.t === 'p' ? 14 : 0)
    return { l, worth, steps }
  })
  const picked: typeof pool = []
  while (picked.length < 3 && pool.length) {
    const score = (o: (typeof pool)[number]) => o.worth - 6 * [...o.steps].filter(s => picked.some(p => p.steps.has(s))).length - (picked.some(p => p.l.t === o.l.t) ? 3 : 0)
    pool.sort((a, b) => score(b) - score(a))
    picked.push(pool.shift()!)
  }
  const other = all.find(o => !o.mine && o.t === 'k')!
  const [kx, ky] = xy(other.path[other.ply.filter(p => p <= n).length - 1], flip)
  let lines = ''
  let ends = ''
  const drawn = picked.reverse().map(({ l }) => ({ l, p: corners(l.t, l.path.slice(0, l.ply.filter(p => p <= n).length), flip) })).filter(o => o.p.length > 1)
  drawn.forEach(({ l, p }, i) => {
    const c = tint(l.t)
    // A start that lies under a later line would poke out beside it, so it steps back into the open.
    const long = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1])
    const under = long > 120 && drawn.slice(i + 1).some(o => gap(p[0], o.p) < 40)
    const d = track(under ? [[p[0][0] + ((p[1][0] - p[0][0]) / long) * 60, p[0][1] + ((p[1][1] - p[0][1]) / long) * 60], ...p.slice(1)] : p)
    const [x, y] = p[p.length - 1]
    // The wider line underneath is the ground showing through, so crossings read as over and under.
    lines += `<g fill="none" stroke-linejoin="round"><path d="${d}" stroke="${G.bg}" stroke-width="58"/><path d="${d}" stroke="${c}" stroke-width="34" stroke-linecap="round"/></g>`
    if (l.dead > n || l.dead === Infinity) ends += `<circle cx="${x}" cy="${y}" r="54" fill="${G.bg}"/><circle cx="${x}" cy="${y}" r="42" fill="${c}"/><circle cx="${x}" cy="${y}" r="15" fill="${G.bg}"/>`
  })
  return `<rect width="800" height="800" fill="${G.bg}"/><circle cx="${kx}" cy="${ky}" r="150" fill="${tint('k')}"/>${lines}${ends}`
}
/** Squares, with coordinates when asked. */
export function ground(flip = false, coords = false, tint: Record<string, string> = {}): string {
  let s = ''
  for (let i = 0; i < 64; i++) s += `<rect x="${(i & 7) * 100}" y="${(i >> 3) * 100}" width="100" height="100" fill="${((i >> 3) + i) % 2 ? DARK : LIGHT}"/>`
  for (const [q, c] of Object.entries(tint)) { const [x, y] = xy(q, flip); s += `<rect x="${x - 50}" y="${y - 50}" width="100" height="100" fill="${c}"/>` }
  if (coords) for (let i = 0; i < 8; i++) {
    const f = 'abcdefgh'[flip ? 7 - i : i]
    const r = flip ? i + 1 : 8 - i
    s += `<text x="${i * 100 + 92}" y="793" text-anchor="end">${f}</text><text x="7" y="${i * 100 + 22}">${r}</text>`
  }
  return s
}
export function still(fen: string, flip = false, under = ''): string {
  let s = ground(flip) + under
  fen.split(' ')[0].split('/').forEach((row, y) => {
    let x = 0
    for (const ch of row) {
      if (+ch) { x += +ch; continue }
      const t = ch.toLowerCase() as T
      const [a, b] = xy('abcdefgh'[x] + (8 - y), flip)
      s += `<g transform="translate(${a} ${b})">${piece(t, ch !== t)}</g>`
      x++
    }
  })
  return s
}
/** One piece and its move, as a poster. 400 by 500. */
export function plate(t: T): string {
  const bg: Record<T, string> = { r: '#E4E6FB', b: '#D5EDE4', n: '#FCE3EC', q: '#FDDDD6', k: '#FDEFC9', p: '#DDEFFA' }
  const M: Record<T, string> = {
    r: mark('r', [200, 30], [200, 470], { k: 1.5 }) + mark('r', [20, 330], [380, 330], { k: 1.5 }),
    b: mark('b', [40, 170], [340, 470], { k: 1.7 }) + mark('b', [360, 170], [60, 470], { k: 1.7 }),
    n: mark('n', [200, 330], [330, 70], { k: 2 }) + mark('n', [200, 330], [70, 70], { k: 2, op: 0.45 }),
    q: mark('q', [200, 330], [200, 80], { k: 1.3 }) + mark('q', [200, 330], [345, 185], { k: 0.9 }) + mark('q', [200, 330], [55, 185], { k: 0.9 }) + mark('q', [200, 330], [355, 395], { k: 0.7 }) + mark('q', [200, 330], [45, 395], { k: 0.7 }),
    k: '<circle cx="200" cy="320" r="150" fill="#F5B82E"/><circle cx="200" cy="320" r="108" fill="#FDEFC9"/>',
    p: mark('p', [200, 330], [200, 120], { k: 3 }),
  }
  return `<rect width="400" height="500" fill="${bg[t]}"/>${M[t]}${placed(t, true, [200, 322], 150)}`
}
