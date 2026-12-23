/**
 * Exact endings. Every position with four pieces or fewer has one byte:
 * 0 is a draw, otherwise plies to the end plus one. An even byte is a win for
 * the side to move, an odd byte a loss.
 *
 * Only positions with Red to move are stored. White to move is the same
 * position turned around. Tables are split by material: a and b are the
 * mover's men and kings, c and d the other side's.
 */
export const MAX_PIECES = 4
export const CH: number[][] = Array.from({ length: 33 }, (_, n) => {
  const r = [1, 0, 0, 0, 0]
  for (let k = 1; k <= 4; k++) r[k] = k > n ? 0 : Math.round((r[k - 1] * (n - k + 1)) / k)
  return r
})
export interface Slice { a: number; b: number; c: number; d: number; size: number; offset: number }
export const sliceId = (a: number, b: number, c: number, d: number) => a * 125 + b * 25 + c * 5 + d
export const SLICES: Slice[] = []
export const BY_ID: (Slice | undefined)[] = []
let total = 0
for (let n = 2; n <= MAX_PIECES; n++)
  for (let men = 0; men <= n; men++)
    for (let a = 0; a <= men; a++)
      for (let b = 0; a + b < n; b++) {
        const c = men - a
        const d = n - a - b - c
        if (d < 0 || a + b === 0 || c + d === 0) continue
        const size = CH[28][a] * CH[32][b] * CH[28][c] * CH[32][d]
        const s = { a, b, c, d, size, offset: total }
        total += size
        SLICES.push(s)
        BY_ID[sliceId(a, b, c, d)] = s
      }
export const TABLE_SIZE = total

/** Index of a board with `side` to move, or -1 when it has too many pieces. */
export function tableIndex(bd: ArrayLike<number>, side: number): number {
  let a = 0, b = 0, c = 0, d = 0
  let ia = 0, ib = 0, ic = 0, id = 0
  for (let k = 0; k < 32; k++) {
    const p = side > 0 ? bd[k + 1] : -bd[32 - k]
    if (!p) continue
    if (p === 1) ia += CH[k][++a] ?? 0
    else if (p === 2) ib += CH[k][++b] ?? 0
    else if (p === -1) ic += CH[k - 4]?.[++c] ?? 0
    else id += CH[k][++d] ?? 0
    if (a + b + c + d > MAX_PIECES) return -1
  }
  const s = BY_ID[sliceId(a, b, c, d)]
  if (!s) return -1
  return s.offset + ((ia * CH[32][b] + ib) * CH[28][c] + ic) * CH[32][d] + id
}
export const makeProbe = (t: Uint8Array) => (b: ArrayLike<number>, side: number): number => {
  const i = tableIndex(b, side)
  return i < 0 ? -1 : t[i]
}
