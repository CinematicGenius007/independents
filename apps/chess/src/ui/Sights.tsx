import { useMemo, useState } from 'react'
import { name } from '../game/grid.ts'
import { see } from '../game/see.ts'
import type { Sight } from '../game/see.ts'
import type { Marks } from './Board.tsx'

const C = { tactics: '#EF5034', king: '#F5B82E', pieces: '#2B35B8', pawns: '#6DB6E3', centre: '#0E7F69', endings: '#F08BB2' }
export const colourOf = (x: Sight) => C[x.kind]
/** Rings and lines for something the coach sees. */
export const sightMarks = (x: Sight, c = colourOf(x)): Marks => ({
  rings: x.squares.map(q => ({ at: name(q), c })),
  strokes: x.lines.map(([a, b]) => ({ t: 'b', from: name(a), to: name(b), c, k: 0.6, op: 0.6 })),
})
export const sights = (fen: string): Sight[] => { try { return see(fen) } catch { return [] } }
/** What the coach sees, as a list. Tapping one draws it on the board. */
export function useSights(fen: string, on: boolean, max: number) {
  const [picked, setPicked] = useState({ fen: '', k: '' })
  const all = useMemo(() => {
    if (!on) return []
    const had = new Map<string, number>()
    return sights(fen).filter(x => { const n = (had.get(x.id + x.side) ?? 0) + 1; had.set(x.id + x.side, n); return n === 1 })
  }, [fen, on])
  const [more, setMore] = useState(false)
  const key = (x: Sight) => x.id + x.side
  const open = picked.fen === fen ? all.find(x => key(x) === picked.k) : undefined
  const shown = more ? all : all.slice(0, max)
  const list = <>
    <ul className="ideas">{shown.map(x => (
      <li key={key(x)}><button type="button" aria-pressed={open === x} style={{ '--c': colourOf(x) } as React.CSSProperties} onClick={() => setPicked(open === x ? { fen: '', k: '' } : { fen, k: key(x) })}><b>{x.name}</b><span>{x.text}</span></button></li>
    ))}</ul>
    {all.length > max && <button className="link" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${all.length} things it sees`}</button>}
  </>
  return { all, list, marks: open ? sightMarks(open) : {} as Marks }
}
