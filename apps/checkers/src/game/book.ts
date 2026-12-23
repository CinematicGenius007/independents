/**
 * Opening names. The seven first moves carry the names printed on modern
 * ballot sheets. The longer lines are from Hoyle's Games Modernized (1909).
 */
import { key, long, parseMove, play, startBoard } from './rules.ts'
import type { Side } from './rules.ts'

export interface Named { name: string; line: string; note: string }
export const NAMED: Named[] = [
  { name: 'Edinburgh', line: '9-13', note: 'The move to the side. It gives up the centre, so it is the weakest first move.' },
  { name: 'Double Corner', line: '9-14', note: 'Steps out of the double corner toward the middle.' },
  { name: 'Denny', line: '10-14', note: 'Opens the centre from the inside and leaves a hole behind.' },
  { name: 'Kelso', line: '10-15', note: 'Goes straight to the middle and leaves a gap in the second row.' },
  { name: 'Old Faithful', line: '11-15', note: 'The oldest favourite. It takes the centre and keeps the rows neat.' },
  { name: 'Bristol', line: '11-16', note: 'Heads for the single corner side and often swaps early.' },
  { name: 'Dundee', line: '12-16', note: 'Brings a side button inward and leaves the edge open.' },
  { name: 'Ayrshire Lassie', line: '11-15 24-20 8-11 28-24', note: 'White builds up on the edge while Red fills the centre.' },
  { name: 'Bristol proper', line: '11-16 24-20 16-19', note: 'Named for the players of that city, who had helped the champion Andrew Anderson.' },
  { name: 'Cross', line: '11-15 23-18', note: 'The second move is played across the direction of the first.' },
  { name: 'Defiance', line: '11-15 23-19 9-14 27-23', note: 'It defies the Fife, which is where Red was heading.' },
  { name: 'Dyke', line: '11-15 22-17 15-19', note: 'Red drives a button into 19 on the second move.' },
  { name: 'Fife', line: '11-15 23-19 9-14 22-17 5-9', note: 'Wyllie, who came from Fifeshire, played it against Anderson in 1847.' },
  { name: 'Glasgow', line: '11-15 23-19 8-11 22-17 11-16', note: 'Sinclair of Glasgow played it against Anderson in 1828.' },
  { name: 'Laird and Lady', line: '11-15 23-19 8-11 22-17 9-13', note: 'The favourite of Laird and Lady Cather of Cambusnethan.' },
  { name: 'Maid of the Mill', line: '11-15 22-17 8-11 17-13 15-18', note: "Named for a miller's daughter who played it very well." },
  { name: 'Old Fourteenth', line: '11-15 23-19 8-11 22-17 4-8', note: "It was game fourteen in Joshua Sturge's guide of 1800." },
  { name: 'Second Double Corner', line: '11-15 24-19', note: "White's first move leaves one double corner for the other." },
  { name: 'Single Corner', line: '11-15 22-18', note: 'Both first moves run from one single corner toward the other.' },
  { name: 'Souter', line: '11-15 23-19 9-14 22-17 6-9', note: 'The favourite of an old Paisley shoemaker. Souter is Scots for shoemaker.' },
  { name: 'Whilter', line: '11-15 23-19 9-14 22-17 7-11', note: 'A Scots word for an overturning, or a change that causes confusion.' },
  { name: "Will o' the Wisp", line: '11-15 23-19 9-13', note: 'Red slips to the side on the second move.' },
]
/** Every position a line passes through, so move order does not matter. */
export function walk(line: string | string[]): { keys: string[]; moves: string[] } {
  let b = startBoard()
  let side: Side = 1
  const keys = [key(b, side)]
  const moves: string[] = []
  for (const t of typeof line === 'string' ? line.split(' ').filter(Boolean) : line) {
    const m = parseMove(b, side, t)
    if (!m) break
    moves.push(long(m))
    b = play(b, m)
    side = -side as Side
    keys.push(key(b, side))
  }
  return { keys, moves }
}
const BY_KEY = new Map(NAMED.map(n => [walk(n.line).keys.at(-1)!, n]))
export const nameAt = (k: string) => BY_KEY.get(k) ?? null
/** The deepest named opening a game went through. */
export function openingOf(moves: string[]): Named | null {
  let hit: Named | null = null
  for (const k of walk(moves.slice(0, 12)).keys) hit = BY_KEY.get(k) ?? hit
  return hit
}
