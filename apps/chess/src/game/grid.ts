/** A small board made for asking questions about it. Squares are 0 (a1) to 63 (h8). */
export type T = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export type C = 'w' | 'b'
export interface P { t: T; c: C }
export type Grid = (P | null)[]
export const VALUE: Record<T, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
export const NAME: Record<T, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const file = (s: number) => s & 7
export const rank = (s: number) => s >> 3
export const sq = (f: number, r: number) => (f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f)
export const name = (s: number) => 'abcdefgh'[s & 7] + ((s >> 3) + 1)
export const at = (n: string) => (n.charCodeAt(0) - 97) + (+n[1] - 1) * 8
export const other = (c: C): C => (c === 'w' ? 'b' : 'w')
export const word = (c: C) => (c === 'w' ? 'White' : 'Black')
export const light = (s: number) => (file(s) + rank(s)) % 2 === 1
export const dist = (a: number, b: number) => Math.max(Math.abs(file(a) - file(b)), Math.abs(rank(a) - rank(b)))
export const grid = (fen: string): Grid => {
  const g: Grid = Array(64).fill(null)
  fen.split(' ')[0].split('/').forEach((row, y) => {
    let f = 0
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') f += +ch
      else { const t = ch.toLowerCase() as T; g[sq(f++, 7 - y)] = { t, c: ch === t ? 'b' : 'w' } }
    }
  })
  return g
}
export const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
export const LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const ALL = [...DIAG, ...LINE]
const HOP = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
export const dirs = (t: T) => (t === 'b' ? DIAG : t === 'r' ? LINE : t === 'q' ? ALL : [])
/** Every square a piece bears on, its own pieces included. */
export function reach(g: Grid, s: number, through?: number): number[] {
  const p = g[s]
  if (!p) return []
  const f = file(s)
  const r = rank(s)
  const out: number[] = []
  if (p.t === 'p') { const d = p.c === 'w' ? 1 : -1; for (const x of [-1, 1]) { const q = sq(f + x, r + d); if (q >= 0) out.push(q) } return out }
  if (p.t === 'n' || p.t === 'k') { for (const [x, y] of p.t === 'n' ? HOP : ALL) { const q = sq(f + x, r + y); if (q >= 0) out.push(q) } return out }
  for (const [x, y] of dirs(p.t)) for (let i = 1; ; i++) {
    const q = sq(f + x * i, r + y * i)
    if (q < 0) break
    out.push(q)
    if (g[q] && q !== through) break
  }
  return out
}
export const find = (g: Grid, c?: C, t?: T) => { const out: number[] = []; g.forEach((p, s) => { if (p && (!c || p.c === c) && (!t || p.t === t)) out.push(s) }); return out }
export const king = (g: Grid, c: C) => g.findIndex(p => p?.t === 'k' && p.c === c)
/** Who bears on a square. `through` is a square that lines pass over, for x-rays. */
export const hits = (g: Grid, s: number, c: C, through?: number) => find(g, c).filter(a => a !== s && reach(g, a, through).includes(s))
export const between = (a: number, b: number): number[] | null => {
  const dx = file(b) - file(a)
  const dy = rank(b) - rank(a)
  if (a === b || (dx && dy && Math.abs(dx) !== Math.abs(dy))) return null
  const n = Math.max(Math.abs(dx), Math.abs(dy))
  return Array.from({ length: n - 1 }, (_, i) => sq(file(a) + Math.sign(dx) * (i + 1), rank(a) + Math.sign(dy) * (i + 1)))
}
/** What the side wins by capturing on a square, if both sides trade there with their cheapest piece. */
export function trade(g: Grid, s: number, by: C): number {
  const v = g[s]
  if (!v) return 0
  const a = hits(g, s, by).sort((x, y) => VALUE[g[x]!.t] - VALUE[g[y]!.t])[0]
  if (a === undefined) return 0
  const n = g.slice()
  n[s] = n[a]; n[a] = null
  if (g[a]!.t === 'k' && hits(n, s, other(by)).length) return 0
  return Math.max(0, VALUE[v.t] - trade(n, s, other(by)))
}
export const ring = (s: number) => ALL.map(([x, y]) => sq(file(s) + x, rank(s) + y)).filter(q => q >= 0)
