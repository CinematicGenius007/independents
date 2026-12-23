/**
 * English draughts rules.
 *
 * Squares are numbered 1 to 32 as in every checkers book. Red (+1) starts on
 * 1 to 12, moves toward 32 and plays first. White (-1) starts on 21 to 32.
 * A board is 33 numbers (index 0 unused): 0 empty, 1 man, 2 king, sign = side.
 */
export type Side = 1 | -1
export type Board = number[]
export interface Move {
  path: number[]
  caps: number[]
}

export const rc = (s: number): [number, number] => {
  const r = (s - 1) >> 2
  const i = (s - 1) & 3
  return [r, r % 2 ? i * 2 : i * 2 + 1]
}
export const sq = (r: number, c: number): number =>
  r < 0 || r > 7 || c < 0 || c > 7 || (r + c) % 2 === 0 ? 0 : r * 4 + (c >> 1) + 1

export const startBoard = (): Board => {
  const b = Array<number>(33).fill(0)
  for (let i = 1; i <= 12; i++) b[i] = 1
  for (let i = 21; i <= 32; i++) b[i] = -1
  return b
}
export const emptyBoard = (): Board => Array<number>(33).fill(0)

/** Directions 0,1 go toward 32 (Red forward); 2,3 go toward 1 (White forward). */
const DIRS = [[1, -1], [1, 1], [-1, -1], [-1, 1]] as const
export const STEP: number[][] = []
export const JUMP: number[][] = []
for (let s = 0; s <= 32; s++) {
  const [r, c] = s ? rc(s) : [-9, -9]
  STEP[s] = DIRS.map(d => (s ? sq(r + d[0], c + d[1]) : 0))
  JUMP[s] = DIRS.map(d => (s ? sq(r + 2 * d[0], c + 2 * d[1]) : 0))
}
const dirsFor = (p: number): readonly number[] =>
  p === 1 ? [0, 1] : p === -1 ? [2, 3] : [0, 1, 2, 3]

export function legalMoves(b: Board, side: Side): Move[] {
  const jumps: Move[] = []
  for (let s = 1; s <= 32; s++) if (b[s] * side > 0) jumpsFrom(b, s, side, jumps)
  if (jumps.length) return jumps
  const out: Move[] = []
  for (let s = 1; s <= 32; s++) {
    if (b[s] * side <= 0) continue
    for (const d of dirsFor(b[s])) {
      const t = STEP[s][d]
      if (t && !b[t]) out.push({ path: [s, t], caps: [] })
    }
  }
  return out
}

function jumpsFrom(b: Board, from: number, side: Side, out: Move[]) {
  const p = b[from]
  const dirs = dirsFor(p)
  const walk = (at: number, path: number[], caps: number[]) => {
    let more = false
    for (const d of dirs) {
      const mid = STEP[at][d]
      const to = JUMP[at][d]
      if (!mid || !to || b[mid] * side >= 0 || caps.includes(mid)) continue
      if (b[to] !== 0 && to !== from) continue
      more = true
      // A man that reaches the far row is crowned and its turn ends there.
      const crowns = Math.abs(p) === 1 && (side > 0 ? to > 28 : to < 5)
      if (crowns) out.push({ path: [...path, to], caps: [...caps, mid] })
      else walk(to, [...path, to], [...caps, mid])
    }
    if (!more && caps.length) out.push({ path, caps })
  }
  walk(from, [from], [])
}

export function play(b: Board, m: Move): Board {
  const n = b.slice()
  const from = m.path[0]
  const to = m.path[m.path.length - 1]
  const p = n[from]
  n[from] = 0
  for (const c of m.caps) n[c] = 0
  n[to] = p === 1 && to > 28 ? 2 : p === -1 && to < 5 ? -2 : p
  return n
}

export const from = (m: Move) => m.path[0]
export const to = (m: Move) => m.path[m.path.length - 1]
/** Short notation: 11-15, or 6x31 for a jump. */
export const short = (m: Move) => `${from(m)}${m.caps.length ? 'x' : '-'}${to(m)}`
/** Full notation, with every landing square of a jump. */
export const long = (m: Move) => m.path.join(m.caps.length ? 'x' : '-')

/** Reads short or full notation. Returns null when it is not a legal move. */
export function parseMove(b: Board, side: Side, text: string): Move | null {
  const n = text.trim().split(/[-x]/).map(Number)
  const all = legalMoves(b, side)
  const full = all.find(m => m.path.length === n.length && m.path.every((x, i) => x === n[i]))
  if (full) return full
  return all.find(m => from(m) === n[0] && to(m) === n[n.length - 1]) ?? null
}

export const key = (b: Board, side: Side): string => {
  let s = side > 0 ? 'r' : 'w'
  for (let i = 1; i <= 32; i++) s += '.rRwW'[b[i] > 0 ? b[i] : b[i] < 0 ? 2 - b[i] : 0]
  return s
}
export const fromKey = (k: string): { board: Board; side: Side } => {
  const board = emptyBoard()
  for (let i = 1; i <= 32; i++) board[i] = ({ '.': 0, r: 1, R: 2, w: -1, W: -2 } as Record<string, number>)[k[i]] ?? 0
  return { board, side: k[0] === 'w' ? -1 : 1 }
}

/** The same position seen from the other side. */
export const flip = (b: Board): Board => {
  const n = emptyBoard()
  for (let i = 1; i <= 32; i++) n[33 - i] = b[i] ? -b[i] : 0
  return n
}
export const count = (b: Board, side: Side) => {
  let men = 0
  let kings = 0
  for (let i = 1; i <= 32; i++) {
    if (b[i] === side) men++
    else if (b[i] === 2 * side) kings++
  }
  return { men, kings, all: men + kings }
}

export interface Outcome {
  winner: Side | 0
  why: 'no pieces' | 'no moves' | 'repetition' | 'forty quiet moves'
}
/** keys: every position so far, latest last. quiet: plies since a capture or a man moved. */
export function outcome(b: Board, side: Side, keys: string[], quiet: number): Outcome | null {
  if (!legalMoves(b, side).length)
    return { winner: -side as Side, why: count(b, side).all ? 'no moves' : 'no pieces' }
  const last = keys[keys.length - 1]
  if (last && keys.filter(k => k === last).length >= 3) return { winner: 0, why: 'repetition' }
  if (quiet >= 80) return { winner: 0, why: 'forty quiet moves' }
  return null
}
