/** Solves every ending of four pieces or fewer, working backward from the finish. */
import { writeFileSync } from 'node:fs'
import { JUMP, STEP, legalMoves } from '../src/game/rules.ts'
import { CH, SLICES, TABLE_SIZE, tableIndex, type Slice } from '../src/game/tables.ts'

const T = new Uint8Array(TABLE_SIZE)
console.log('positions', TABLE_SIZE)
const unrank = (i: number, k: number, off: number, out: number[]) => {
  for (let j = k; j > 0; j--) {
    let n = j - 1
    while (CH[n + 1][j] <= i) n++
    i -= CH[n][j]
    out.push(n + off + 1)
  }
}
const bd = new Int8Array(33) as unknown as number[]
function setup(s: Slice, i: number): number[] | null {
  const nd = CH[32][s.d], nc = CH[28][s.c], nb = CH[32][s.b]
  const id = i % nd; i = (i - id) / nd
  const ic = i % nc; i = (i - ic) / nc
  const ib = i % nb; const ia = (i - ib) / nb
  const A: number[] = [], B: number[] = [], C: number[] = [], D: number[] = []
  unrank(ia, s.a, 0, A); unrank(ib, s.b, 0, B); unrank(ic, s.c, 4, C); unrank(id, s.d, 0, D)
  const at: number[] = []
  const put = (xs: number[], p: number) => { for (const x of xs) { if (bd[x]) return false; bd[x] = p; at.push(x) } return true }
  if (put(A, 1) && put(B, 2) && put(C, -1) && put(D, -2)) return at
  for (const x of at) bd[x] = 0
  return null
}
/** Table indexes reached by each legal move of Red. */
function children(at: number[]): number[] {
  const out: number[] = []
  let jump = false
  for (const s of at) if (bd[s] > 0) for (let d = 0; d < (bd[s] === 2 ? 4 : 2); d++) {
    const m = STEP[s][d], t = JUMP[s][d]
    if (t && bd[m] < 0 && !bd[t]) jump = true
  }
  if (jump) {
    for (const m of legalMoves(bd, 1)) {
      const f = m.path[0], t = m.path[m.path.length - 1], p = bd[f]
      const took = m.caps.map(c => bd[c])
      bd[f] = 0; m.caps.forEach(c => (bd[c] = 0)); bd[t] = p === 1 && t > 28 ? 2 : p
      let left = false
      for (const x of at) if (bd[x] < 0) left = true
      out.push(left ? tableIndex(bd, -1) : -2)
      bd[t] = 0; m.caps.forEach((c, i) => (bd[c] = took[i])); bd[f] = p
    }
    return out
  }
  for (const s of at) {
    const p = bd[s]
    if (p <= 0) continue
    for (let d = 0; d < (p === 2 ? 4 : 2); d++) {
      const t = STEP[s][d]
      if (!t || bd[t]) continue
      bd[s] = 0; bd[t] = p === 1 && t > 28 ? 2 : p
      out.push(tableIndex(bd, -1))
      bd[t] = 0; bd[s] = p
    }
  }
  return out
}
const done = new Set<Slice>()
let valid = 0
for (const s0 of SLICES) {
  if (done.has(s0)) continue
  const twin = SLICES.find(x => x.a === s0.c && x.b === s0.d && x.c === s0.a && x.d === s0.b)!
  const pair = s0 === twin ? [s0] : [s0, twin]
  // Child lists are stored once, then each pass only reads bytes.
  const pos: number[] = [], start: number[] = []
  let kids = new Int32Array(1 << 20), n = 0
  for (const s of pair) {
    done.add(s)
    for (let i = 0; i < s.size; i++) {
      const at = setup(s, i)
      if (!at) continue
      valid++
      const ch = children(at)
      for (const x of at) bd[x] = 0
      const me = s.offset + i
      if (!ch.length) { T[me] = 1; continue }
      if (ch.includes(-2)) { T[me] = 2; continue }
      if (n + ch.length > kids.length) { const k = new Int32Array(kids.length * 2); k.set(kids); kids = k }
      pos.push(me); start.push(n)
      for (const c of ch) kids[n++] = c
    }
  }
  start.push(n)
  let live = Int32Array.from(pos.keys())
  // Pass d fixes positions that end in exactly d plies.
  let idle = 0
  let deepest = 0
  for (let k = 0; k < n; k++) if (T[kids[k]] > deepest) deepest = T[kids[k]]
  for (let d = 1; d < 254; d++) {
    const keep = new Int32Array(live.length); let kn = 0
    const set: number[] = []
    for (const p of live) {
      const a = start[p], z = start[p + 1]
      let hit = false
      if (d % 2) { for (let k = a; k < z; k++) if (T[kids[k]] === d) { hit = true; break } }
      else {
        let mx = 0; hit = true
        for (let k = a; k < z; k++) { const v = T[kids[k]]; if (!v || v % 2) { hit = false; break } if (v > mx) mx = v }
        if (hit && mx !== d) hit = false
      }
      if (hit) set.push(pos[p]); else keep[kn++] = p
    }
    for (const i of set) T[i] = d + 1
    live = keep.subarray(0, kn)
    // Lines that convert into a solved slice can surface as late as its deepest entry.
    idle = set.length ? 0 : idle + 1
    if (idle > 2 && d > deepest + 2) break
  }
  console.log(s0.a, s0.b, 'v', s0.c, s0.d, 'draws', live.length)
}
let win = 0, loss = 0, max = 0
for (const v of T) { if (!v) continue; if (v % 2) loss++; else win++; if (v > max) max = v }
console.log(JSON.stringify({ valid, win, loss, draw: valid - win - loss, longest: max - 1 }))
writeFileSync(new URL('../public/data/endings.bin', import.meta.url), T)
