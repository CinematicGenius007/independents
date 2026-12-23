/** Reads a position the way a coach would: named shapes, threats, and who holds the move. */
import { STEP, count, flip, key, legalMoves, play, rc } from './rules.ts'
import type { Board, Side } from './rules.ts'
import { findShot } from './shots.ts'
import type { Shot } from './shots.ts'
import { nameAt } from './book.ts'

export interface Idea {
  id: string
  name: string
  text: string
  squares: number[]
  /** Whose idea it is, or 0 when it belongs to the whole position. */
  side: Side | 0
  weight: number
}
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
export const word = (n: number) => NUM[n] ?? String(n)
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
export const shotName = (s: { gives: number; takes: number }) => `${cap(word(s.takes))} for ${word(s.gives)}`

/**
 * The move: with buttons facing each other, whoever has it gets the last safe
 * step. Count every button standing in your own system of rows. Odd means yours.
 */
export function hasTheMove(b: Board, toMove: Side): Side {
  let n = 0
  for (let s = 1; s <= 32; s++) if (b[s] && ((s - 1) >> 2) % 2 === (toMove > 0 ? 0 : 1)) n++
  return (n % 2 ? toMove : -toMove) as Side
}
export const systemSquares = (side: Side) =>
  Array.from({ length: 32 }, (_, i) => i + 1).filter(s => ((s - 1) >> 2) % 2 === (side > 0 ? 0 : 1))

const EDGE = [4, 5, 12, 13, 20, 21, 28, 29]
const CENTRE = [14, 15, 18, 19]

/** Shapes for Red. White's are found by turning the board around. */
function shapes(b: Board, toMove: boolean): Omit<Idea, 'side'>[] {
  const out: Omit<Idea, 'side'>[] = []
  const add = (id: string, name: string, text: string, squares: number[], weight: number) => out.push({ id, name, text, squares, weight })
  const me = count(b, 1)
  const foe = count(b, -1)
  const men: number[] = []
  const kings: number[] = []
  for (let s = 1; s <= 32; s++) { if (b[s] === 1) men.push(s); else if (b[s] === 2) kings.push(s) }
  const home = men.filter(s => s < 5)
  const at = (...q: number[]) => q.every(s => b[s] === 1)
  if (foe.men) {
    if (home.length === 4) add('full-row', 'Full back row', 'All four home buttons are in place. No king gets in, but they are not helping in front.', home, 2)
    else if (at(1, 3) && !b[2] && !b[4]) add('bridge', 'The bridge', 'Two buttons on 1 and 3 guard the whole back row. The other two are free to play.', [1, 3], 5)
    else if (at(2, 3, 7)) add('triangle', 'The triangle', 'Buttons on 2, 3 and 7 hold each other up and close the middle of the back row.', [2, 3, 7], 4)
    else if (home.length === 0 && me.men > 1) add('open-row', 'Open back row', 'Nobody is home, so the other side can get a king.', [1, 2, 3, 4], 5)
  }
  if (b[28] === 1 && b[32]) add('dog-hole', 'Stuck in the dog hole', 'The button on 28 cannot move while 32 is filled.', [28], 4)
  const centre = CENTRE.filter(s => b[s] > 0)
  if (centre.length - CENTRE.filter(s => b[s] < 0).length >= 2) add('centre', 'Holds the centre', 'More buttons in the middle means more ways to go.', centre, 3)
  const edge = men.filter(s => EDGE.includes(s) && s > 4)
  if (edge.length >= 3) add('edge', 'Too many on the edge', 'A side button is safe, but it has only one way to go.', edge, 2)
  for (const s of men) {
    const [r, c] = rc(s)
    if (r < 4 || foe.kings) continue
    let clear = true
    for (let t = 1; t <= 32; t++) if (b[t] && t !== s) {
      const [r2, c2] = rc(t)
      if (r2 > r && Math.abs(c2 - c) <= r2 - r + 1) clear = false
    }
    if (clear) add('runaway', 'Runaway', 'Nothing can stop this button from becoming a king.', [s], 7)
  }
  if (men.some(s => s > 24 && s < 29 && [0, 1].some(d => STEP[s][d] && !b[STEP[s][d]])))
    add('crowning', 'One step from a crown', 'This button gets a king next turn.', men.filter(s => s > 24 && s < 29 && [0, 1].some(d => STEP[s][d] && !b[STEP[s][d]])), 5)
  // Chains of three or more on one diagonal protect each other.
  for (const s of men) for (const d of [0, 1]) {
    const run = [s]
    if (b[STEP[s][d + 2] || 0] === 1 && STEP[s][3 - d] && b[STEP[s][3 - d]] === 1) continue
    let t = STEP[s][d]
    while (t && b[t] === 1) { run.push(t); t = STEP[t][d] }
    const back = STEP[s][3 - d]
    if (run.length >= 4 && !(back && b[back] === 1)) add('chain', 'A chain', `${cap(word(run.length))} in a row on one diagonal. Each one backs up the next.`, run, 2)
  }
  // What this side could jump if it were its turn.
  const jumps = legalMoves(b, 1).filter(m => m.caps.length)
  if (jumps.length && !toMove) {
    const byKing = new Map<number, Set<number>>()
    for (const m of jumps) byKing.set(m.path[0], (byKing.get(m.path[0]) ?? new Set()).add(m.caps[0]))
    const breeches = [...byKing].find(([s, t]) => t.size >= 2 && b[s] === 2)
    if (breeches) add('breeches', 'The breeches', 'The king stands between two buttons and hits both. Only one can be saved.', [breeches[0], ...breeches[1]], 8)
    else add('threat', 'A threat', 'If nothing changes, this jump comes next.', [jumps[0].path[0], ...jumps[0].caps], 5)
  }
  const stuck = men.filter(s => [0, 1].every(d => !STEP[s][d] || b[STEP[s][d]]) && !jumps.some(m => m.path[0] === s) && s > 4)
  if (stuck.length >= 3) add('cramp', 'Cramped', 'These buttons are behind each other and cannot move.', stuck, 3)
  for (let s = 1; s <= 32; s++) if (b[s] > 0) {
    const held = [0, 1].map(d => STEP[s][d]).filter(t => t && b[t] === -1 && [2, 3].every(d => { const q = STEP[t][d]; return !q || b[q] }))
    if (held.length === 2) add('hold', 'One holds two', 'A single button keeps two others from moving.', [s, ...held], 5)
  }
  const penned = kings.filter(s => {
    const own = legalMoves(b, 1).filter(m => m.path[0] === s && !m.caps.length)
    return !jumps.some(m => m.path[0] === s) && own.every(m => legalMoves(play(b, m), -1).some(x => x.caps.length))
  })
  if (penned.length && !jumps.length) add('penned', 'A trapped king', 'Every square this king can reach gets it taken.', penned, 5)
  if (me.all <= 3 && foe.all <= 4 && kings.some(s => s === 1 || s === 5 || s === 28 || s === 32))
    add('double-corner', 'Safe in the double corner', 'A king can step between these two squares for a long time.', kings.filter(s => [1, 5, 28, 32].includes(s)), 4)
  if (me.all - foe.all >= 1) add('ahead', `${cap(word(me.all - foe.all))} button${me.all - foe.all > 1 ? 's' : ''} ahead`, 'Even swaps help the side that is ahead.', [], me.all - foe.all + 2)
  if (me.kings > foe.kings && foe.kings === 0 && kings.length) add('only-king', 'The only king', 'It can attack from behind, where the other side cannot look.', kings, 5)
  if (toMove) {
    const ms = legalMoves(b, 1)
    if (ms.length === 1) add('forced', 'Only one legal move', ms[0].caps.length ? 'Jumping is not optional.' : 'There is nothing else to play.', [ms[0].path[0]], 6)
    else if (ms.length && ms.length <= 3 && me.all > 3 && !ms[0].caps.length) add('smothered', 'Running out of moves', `Only ${word(ms.length)} legal moves are left. A side with none loses.`, ms.map(m => m.path[0]), 5)
  }
  return out
}

export interface Reading {
  ideas: Idea[]
  shot: { side: Side; shot: Shot } | null
  threat: Shot | null
  move: Side
}
export function read(b: Board, side: Side): Reading {
  const ideas: Idea[] = [
    ...shapes(b, side > 0).map(i => ({ ...i, side: 1 as Side })),
    ...shapes(flip(b), side < 0).map(i => ({ ...i, squares: i.squares.map(s => 33 - s), text: i.text.replace(/\bon 1 and 3\b/, 'on 32 and 30').replace('on 2, 3 and 7', 'on 31, 30 and 26').replace('on 28', 'on 5').replace('while 32', 'while 1'), side: -1 as Side })),
  ]
  const shot = findShot(b, side)
  const jumping = legalMoves(b, side).some(m => m.caps.length)
  const threat = jumping ? null : findShot(b, -side as Side)
  if (shot) ideas.push({ id: 'shot', name: shotName(shot), text: `Give ${word(shot.gives)}, take ${word(shot.takes)}. Every reply is forced.`, squares: shot.line[0].path, side, weight: 10 })
  if (threat) ideas.push({ id: 'shot-threat', name: `Danger: ${shotName(threat).toLowerCase()}`, text: 'The other side has a shot ready. Break it up first.', squares: threat.line[0].path, side: -side as Side, weight: 9 })
  const all = count(b, 1).all + count(b, -1).all
  const move = hasTheMove(b, side)
  if (all <= 10) ideas.push({ id: 'the-move', name: `${move > 0 ? 'Red' : 'White'} has the move`, text: 'In a face-off, the other side runs out of safe steps first.', squares: [], side: move, weight: 4 })
  const named = nameAt(key(b, side))
  if (named) ideas.push({ id: 'opening', name: named.name, text: named.note, squares: [], side: 0, weight: 6 })
  ideas.sort((a, b) => b.weight - a.weight)
  return { ideas, shot: shot ? { side, shot } : null, threat, move }
}
