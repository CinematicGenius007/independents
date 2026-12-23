/** Everything Hopstitch draws: buttons, threads, felt, quilt blocks and tartans. All of it is SVG text. */
import { long, parseMove, play, rc, startBoard } from '../game/rules.ts'
import type { Side } from '../game/rules.ts'

export const C = {
  navy: '#1C2547', red: '#B4232E', green: '#16513F', mustard: '#E5A62B', pink: '#EBA6B8',
  chambray: '#DDE6EE', linen: '#F8F5EE', sky: '#8FB4D3', muted: '#4C587A',
}
let uid = 0
export const newId = () => `h${++uid}`

export const weave = (id: string) =>
  `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="scale(.55)"><path d="M0 1.5H3M3 4.5H6" stroke="#fff" stroke-opacity=".13" stroke-width="1.4"/><path d="M4.5 0V3M1.5 3V6" stroke="#000" stroke-opacity=".1" stroke-width="1.4"/></pattern>`

/** Centre of a square on the 800 by 800 board. Red sits at the bottom unless flipped. */
export const xy = (n: number, flip = false): [number, number] => {
  const [r, c] = rc(n)
  return flip ? [c * 100 + 50, r * 100 + 50] : [(7 - c) * 100 + 50, (7 - r) * 100 + 50]
}
export const squareAt = (x: number, y: number, flip = false): number => {
  let c = Math.floor(x / 100)
  let r = Math.floor(y / 100)
  if (c < 0 || c > 7 || r < 0 || r > 7) return 0
  if (!flip) { c = 7 - c; r = 7 - r }
  return (r + c) % 2 ? r * 4 + (c >> 1) + 1 : 0
}

export function button(red: boolean, king: boolean): string {
  const f = red ? C.red : C.linen
  const edge = red ? '#8E1822' : '#DDD6C6'
  const shine = red ? '#CF4550' : '#fff'
  const thread = red ? C.pink : C.navy
  const disc = (dy: number) =>
    `<g transform="translate(0 ${dy})"><circle r="39" fill="${edge}" cy="4"/><circle r="39" fill="${f}"/><circle r="30" fill="none" stroke="${edge}" stroke-width="4"/><path d="M-27 -17A32 32 0 0 1 -4 -34" stroke="${shine}" stroke-width="4" fill="none" stroke-linecap="round"/></g>`
  const top = king
    ? `<g transform="translate(0 -13)" stroke="${C.mustard}" stroke-width="6" stroke-linecap="round"><path d="M0 -18V18M-18 0H18M-13 -13L13 13M13 -13L-13 13"/></g>`
    : `<g stroke="${thread}" stroke-width="5" stroke-linecap="round"><path d="M-9 -9L9 9M9 -9L-9 9"/></g>` +
      [[-9, -9], [9, 9], [9, -9], [-9, 9]].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="${red ? '#5E0F16' : '#9A917C'}"/>`).join('')
  return `<circle cx="4" cy="10" r="39" fill="#0B1A16" opacity=".32"/>${disc(0)}${king ? disc(-13) : ''}${top}`
}

/** The felt: squares, weave and quilting lines. */
export function felt(tint: Record<number, string> = {}, flip = false, id = 'felt'): string {
  let s = `<defs>${weave(id)}</defs><rect width="800" height="800" fill="#CBDCE6"/>`
  for (let n = 1; n <= 32; n++) {
    const [x, y] = xy(n, flip)
    s += `<rect x="${x - 50}" y="${y - 50}" width="100" height="100" fill="${tint[n] ?? C.green}"/>`
  }
  s += `<rect width="800" height="800" fill="url(#${id})"/><g fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-dasharray="7 8" stroke-linecap="round">`
  for (let i = 1; i < 8; i++) s += `<path d="M4 ${i * 100 - 5}H796M${i * 100 - 5} 4V796"/>`
  return s + '</g>'
}

export type Tone = 'gift' | 'reply' | 'answer' | 'plain'
export const TONES: Record<Tone, string> = { gift: C.pink, reply: C.linen, answer: C.mustard, plain: C.sky }
export function thread(path: number[], tone: Tone, flip = false, width = 9): string {
  const p = path.map(n => xy(n, flip))
  let s = ''
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]]
    const d = `M${a}Q${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2 - 70} ${b}`
    s += `<path d="${d}" transform="translate(3 7)" stroke="#0B1A16" stroke-opacity=".35" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-dasharray="26 15"/><path class="thread" d="${d}" stroke="${TONES[tone]}" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-dasharray="26 15"/>`
  }
  const [x, y] = p[p.length - 1]
  return s + `<circle cx="${x}" cy="${y}" r="7" fill="${TONES[tone]}"/>`
}
export const ring = (n: number, colour: string, flip = false, r = 45) => {
  const [x, y] = xy(n, flip)
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${colour}" stroke-width="7" stroke-dasharray="13 9" stroke-linecap="round"/>`
}

/** Numbers sewn with running stitch, used on the endings map. */
export function digits(v: number, x: number, y: number, colour: string): string {
  const S = ['M0 0H14V26H0Z', 'M7 0V26', 'M0 0H14V13H0V26H14', 'M0 0H14V26H0M2 13H14', 'M0 0V14H14M14 0V26', 'M14 0H0V13H14V26H0', 'M14 0H0V26H14V13H0', 'M0 0H14V26', 'M0 0H14V26H0ZM0 13H14', 'M14 13H0V0H14V26H0']
  const d = String(v).split('')
  const w = d.length * 24 - 10
  return d.map((k, i) => `<path transform="translate(${x - w / 2 + i * 24} ${y - 13})" d="${S[+k]}" fill="none" stroke="${colour}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`).join('')
}

/* Quilt blocks, drawn on a 120 by 120 grid. */
const T = (p: string, f: string) => `<path d="M${p}Z" fill="${f}"/>`
const R = (x: number, y: number, w: number, h: number, f: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const M = C.mustard
const BLOCKS: Record<string, (a: string, b: string) => string> = {
  nine: (a, b) => range(9).map(i => R((i % 3) * 40, Math.floor(i / 3) * 40, 40, 40, i % 2 ? b : a)).join(''),
  geese: (a, b) => R(0, 0, 120, 120, b) + range(2).map(x => range(4).map(y => T(`${x * 60} ${y * 30 + 30}L${x * 60 + 30} ${y * 30}L${x * 60 + 60} ${y * 30 + 30}`, (x + y) % 2 ? a : M)).join('')).join(''),
  cabin: (a, b) => {
    let s = R(0, 0, 120, 120, a)
    for (let i = 0; i < 4; i++) {
      const o = i * 13
      const z = 120 - 2 * o
      s += R(o, o, z, 13, i % 2 ? b : a) + R(o, o, 13, z, i % 2 ? a : C.linen) + R(o, 107 - o, z, 13, i % 2 ? C.linen : b) + R(107 - o, o, 13, z, i % 2 ? b : a)
    }
    return s + R(52, 52, 16, 16, C.red)
  },
  pin: (a, b) => R(0, 0, 120, 120, b) + T('0 0L60 0L60 60', a) + T('120 0L120 60L60 60', a) + T('120 120L60 120L60 60', a) + T('0 120L0 60L60 60', a),
  hour: (a, b) => R(0, 0, 120, 120, b) + T('0 0L120 0L60 60', a) + T('0 120L120 120L60 60', a),
  star: (a, b) => R(0, 0, 120, 120, b) + R(40, 40, 40, 40, M) + ['40 0L80 0L60 20', '40 40L80 40L60 20', '40 120L80 120L60 100', '40 80L80 80L60 100', '0 40L0 80L20 60', '40 40L40 80L20 60', '120 40L120 80L100 60', '80 40L80 80L100 60'].map(p => T(p, a)).join(''),
  churn: (a, b) => R(0, 0, 120, 120, b) + T('0 0L40 0L0 40', a) + T('120 0L80 0L120 40', a) + T('0 120L40 120L0 80', a) + T('120 120L80 120L120 80', a) + R(40, 20, 40, 20, a) + R(40, 80, 40, 20, a) + R(20, 40, 20, 40, a) + R(80, 40, 20, 40, a),
  cross: (a, b) => R(0, 0, 120, 120, b) + R(45, 0, 30, 120, a) + R(0, 45, 120, 30, a) + R(45, 45, 30, 30, M),
  diam: (a, b) => R(0, 0, 120, 120, a) + T('60 0L120 60L60 120L0 60', b) + T('60 30L90 60L60 90L30 60', M),
  stairs: (a, b) => R(0, 0, 120, 120, b) + range(4).map(i => R(i * 30, 90 - i * 30, 30, 30 + i * 30, a)).join(''),
  saw: (a, b) => R(0, 0, 120, 120, b) + range(4).map(i => T(`${i * 30} 30L${i * 30 + 30} 0L${i * 30 + 30} 30`, a) + T(`${i * 30} 120L${i * 30 + 30} 90L${i * 30 + 30} 120`, a)).join('') + R(0, 45, 120, 30, M),
  crown: (a, b) => R(0, 0, 120, 120, b) + T('15 90L15 35L40 60L60 20L80 60L105 35L105 90', M) + R(15, 96, 90, 10, a),
}
export const PATCH_ART: [string, string, string][] = [
  ['nine', C.red, C.linen], ['geese', C.navy, C.linen], ['pin', C.green, C.pink], ['crown', C.red, C.navy],
  ['cabin', C.green, C.navy], ['hour', C.red, C.sky], ['stairs', C.navy, C.pink], ['star', C.red, C.linen],
  ['churn', C.green, C.linen], ['diam', C.navy, C.pink], ['saw', C.red, C.sky], ['cross', C.green, C.linen],
]
export function patch(i: number): string {
  const [k, a, b] = PATCH_ART[i]
  const id = newId()
  return `<defs>${weave(id)}</defs>${BLOCKS[k](a, b)}<rect width="120" height="120" fill="url(#${id})"/><path d="M6 6H114V114H6Z" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="5 5" stroke-linecap="round"/>`
}
export function quilt(cols: number, rows: number, from = 0, step = 7): string {
  const id = newId()
  let s = `<defs>${weave(id)}</defs>`
  for (let i = 0; i < cols * rows; i++) {
    const x = i % cols
    const y = Math.floor(i / cols)
    const [k, a, b] = PATCH_ART[(from + x * 5 + y * step) % 12]
    s += `<g transform="translate(${x * 120} ${y * 120}) rotate(${((x + y) % 4) * 90} 60 60)">${BLOCKS[k](a, b)}</g>`
  }
  s += `<rect width="${cols * 120}" height="${rows * 120}" fill="url(#${id})"/><g stroke="#fff" stroke-opacity=".55" stroke-width="1.2" stroke-dasharray="5 6" stroke-linecap="round">`
  for (let i = 0; i < cols * 3; i++) s += `<path d="M${i * 40 + 20} 0V${rows * 120}"/>`
  for (let i = 0; i < rows * 3; i++) s += `<path d="M0 ${i * 40 + 20}H${cols * 120}"/>`
  return s + '</g>'
}

/* Tartan. Red's moves are the stripes going down, White's the stripes going across. */
export const PALETTES: string[][] = [
  [C.green, C.navy, C.mustard, C.red], [C.navy, C.green, C.mustard, C.red], [C.red, C.navy, C.mustard, C.green],
  [C.sky, C.navy, C.linen, C.red], [C.pink, C.red, C.linen, C.navy], [C.green, C.mustard, C.linen, C.navy], [C.mustard, C.red, C.linen, C.navy],
]
/** A game's colours come from its first move, so every Bristol looks like family. */
export const paletteFor = (moves: string[]): string[] => {
  const i = ['11-15', '9-14', '11-16', '10-15', '12-16', '10-14', '9-13'].indexOf(moves[0])
  return PALETTES[i < 0 ? 0 : i]
}
type Stripe = [number, string]
function sett(moves: string[], pal: string[]): [Stripe[], Stripe[]] {
  let b = startBoard()
  let side: Side = 1
  const W: Stripe[] = []
  const F: Stripe[] = []
  const few = moves.length < 8
  moves.forEach((t, i) => {
    const m = parseMove(b, side, t)
    if (!m) throw new Error(`not legal: ${t}`)
    const to = m.path[m.path.length - 1]
    const w = m.caps.length ? 22 * m.caps.length : [26, 7, 14, 38][(to - 1) & 3]
    const c = few ? pal[[0, 1, 3, 0, 1, 2][i % 6]] : m.caps.length ? pal[2] : pal[[0, 1, 0, 3][((to - 1) >> 2) & 3]]
    ;(side > 0 ? W : F).push([w, c])
    b = play(b, m)
    side = -side as Side
  })
  return [W, F]
}
export function tartan(moves: string[], w: number, h: number, scale = 1, pal = paletteFor(moves)): string {
  const id = newId()
  let [W, F] = sett(moves, pal)
  if (!W.length) W = [[26, pal[0]], [8, pal[1]]]
  if (F.length < W.length - 1 || F.length < 2) F = W
  if (moves.length < 8) F = W = [...W, ...F, [6, pal[2]]]
  const lay = (a: Stripe[], len: number) => {
    const m = [...a, ...a.slice(0, -1).reverse().slice(0, -1)]
    const out: [number, number, string][] = []
    for (let p = 0, i = 0; p < len; i++) {
      const [q, c] = m[i % m.length]
      out.push([p, q * scale, c])
      p += q * scale
    }
    return out
  }
  let s = `<defs><pattern id="${id}p" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#000"/><path d="M-1.5 1.5L1.5 -1.5M0 6L6 0M4.5 7.5L7.5 4.5" stroke="#fff" stroke-width="2.2"/></pattern><mask id="${id}m"><rect width="${w}" height="${h}" fill="url(#${id}p)"/></mask></defs><rect width="${w}" height="${h}" fill="${pal[0]}"/>`
  for (const [p, q, c] of lay(W, w)) s += `<rect x="${p.toFixed(1)}" width="${(q + 0.5).toFixed(1)}" height="${h}" fill="${c}"/>`
  s += `<g mask="url(#${id}m)">`
  for (const [p, q, c] of lay(F, h)) s += `<rect y="${p.toFixed(1)}" width="${w}" height="${(q + 0.5).toFixed(1)}" fill="${c}"/>`
  return s + '</g>'
}
export const fullText = (moves: { path: number[]; caps: number[] }[]) => moves.map(long)
