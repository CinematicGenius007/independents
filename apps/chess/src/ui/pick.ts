/** Choosing puzzles: by level, by theme, by day, and one by its name. */
import { bands, loadIndex, loadShard } from '../data.ts'
import type { Puzzle } from '../data.ts'
import { hash } from '../art/paint.ts'
import { dayName } from '../cards.ts'
import type { How } from '../cards.ts'
import { get, puzzleDone } from '../store.ts'

export const record = (p: Puzzle, how: How, learn = false) => puzzleDone(p.id, p.rating, how, p.shard, p.themes, learn)
const any = <V,>(l: V[]): V | undefined => l[Math.floor(Math.random() * l.length)]
/** A mix weighted to what comes up in real games. */
export const MIX = ['fork', 'pin', 'mateIn1', 'mateIn2', 'mateIn2', 'hangingPiece', 'discoveredAttack', 'skewer', 'deflection', 'attraction', 'sacrifice', 'trappedPiece', 'defensiveMove', 'advancedPawn', 'exposedKing', 'kingsideAttack', 'intermezzo', 'rookEndgame', 'pawnEndgame', 'backRankMate', 'quietMove', 'capturingDefender', 'clearance', 'promotion']
export async function nextPuzzle(theme: string, rating: number, not: Set<string>, range?: [number, number]): Promise<Puzzle | null> {
  const { puzzles: { solved }, cards } = get()
  const t = theme || any(MIX)!
  for (const shard of (await bands(t, rating)).slice(0, 14)) {
    const all = (await loadShard(shard)).filter(p => !not.has(p.id) && (!range || (p.rating >= range[0] - 40 && p.rating <= range[1] + 40)))
    const open = all.filter(p => !solved[p.id] && !cards[`p:${p.id}`])
    const near = open.sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, 12)
    const p = any(near)
    if (p) return p
  }
  if (range) for (const shard of (await bands(t, rating)).slice(0, 4)) { const p = any((await loadShard(shard)).filter(x => !not.has(x.id))); if (p) return p }
  return null
}
export const puzzleById = async (id: string, shard: string): Promise<Puzzle | null> => (await loadShard(shard)).find(p => p.id === id) ?? null
export const today = dayName
/** The same puzzle for everyone on one day. */
export async function dailyPuzzle(day = today()): Promise<Puzzle> {
  const ix = await loadIndex()
  const h = hash(day)
  const t = MIX[h % MIX.length]
  const bs = Object.keys(ix.counts[t]).filter(b => +b >= 10 && +b <= 18 && ix.counts[t][b])
  const list = await loadShard(`${t}-${bs[(h >>> 8) % bs.length]}`)
  return list[(h >>> 12) % list.length]
}
