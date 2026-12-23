import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import type { How } from '../cards.ts'
import { legal, plies, turnOf, uci } from '../game/line.ts'
import { tap } from '../sound.ts'
import type { Marks, Step } from './Board.tsx'
import { useTell } from './useTell.ts'

/** Moves to play from memory. The other side answers by itself. */
export interface Drill {
  start?: string
  moves: string[]
  /** Moves that are played before it is your turn to remember. */
  from: number
  side: 'w' | 'b'
  /** Show the moves once first. */
  teach?: boolean
  /** Other first moves that also count. */
  or?: string[]
  hint?: string
  /** Asked about a move that is not in the line: as good as it, known but another way, or wrong. */
  judge?(fen: string, u: string): Promise<'good' | 'also' | 'no'>
}
const BLUE = '#2B35B8'
export function useRecall(d: Drill, onDone: (how: How) => void) {
  const all = useMemo(() => plies(d.moves, d.start), [d])
  const [k, setK] = useState(0)
  const [show, setShow] = useState(!!d.teach)
  const [over, setOver] = useState(false)
  const [note, setNote] = useState('')
  const [help, setHelp] = useState(0)
  /** A move being looked at, or the good move that was found instead of the stored one. */
  const [other, setOther] = useState<{ fen: string; move: Step } | null>(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const tell = useTell(d, (_, how) => onDone(how))
  const end = all.length - 1
  const now = all[k]
  const mine = !over && !other && k < end && k >= d.from && turnOf(now.fen) === d.side
  const want = mine ? all[k + 1].move! : null
  const finish = () => { setOver(true); setHelp(0); tell.finish(); setTimeout(() => tap('good'), 250) }
  useEffect(() => {
    if (over || other || mine) return
    if (k >= end) {
      if (!show) { finish(); return }
      const t = setTimeout(() => { setShow(false); setK(0); setNote('Now the same moves from memory.') }, 900)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => { tap(all[k + 1].move!.captured ? 'jump' : 'step'); setK(k + 1) }, k < d.from ? 260 : 600)
    return () => clearTimeout(t)
  }, [k, over, other, mine, show, end])
  const moves = useMemo(() => (mine ? legal(now.fen) : undefined), [mine, now])
  const step = () => { tap(want!.captured ? 'jump' : 'step'); setNote(''); setHelp(0); setK(k + 1) }
  const onMove = async (u: string) => {
    if (!want) return
    if (u === uci(want)) return step()
    const m = moves!.find(x => uci(x) === u)!
    if (show) { tap('bad'); return setNote('Follow the drawn move this time.') }
    const mate = new Chess(m.after).isCheckmate()
    const good = mate || (k === d.from && d.or?.includes(m.san))
    const after = { fen: m.after, move: m }
    if (good) { setOther(after); return finish() }
    let v: 'good' | 'also' | 'no' = 'no'
    if (d.judge) {
      setOther(after); setNote('Looking at your move.')
      v = await d.judge(now.fen, u).catch(() => 'also' as const)
      if (!alive.current) return
      if (v === 'good') { setNote(`${m.san} is just as good.`); return finish() }
      setOther(null)
    }
    tap('bad')
    if (v === 'also') return setNote(`${m.san} can be played, but this line goes another way. Try again.`)
    tell.miss(); setHelp(1)
    setNote(`${m.san} is not it. The ringed piece moves.`)
  }
  const hint = () => {
    if (!want) return
    tell.hint()
    if (help) { setHelp(2); setNote(`${want.san}.`) } else { setHelp(1); setNote(d.hint ?? 'The ringed piece moves.') }
  }
  const marks: Marks = !want ? {} : { rings: help ? [{ at: want.from, c: BLUE }] : [], strokes: show || help > 1 ? [{ t: want.piece, from: want.from, to: want.to }] : [] }
  const shown = other ?? { fen: now.fen, move: now.move }
  return { fen: shown.fen, last: shown.move, moves, onMove, marks, note, over, show, hint, mine, sans: all.slice(1, k + 1).map(p => p.move!.san), back: all.slice(1).map(p => p.move!.san) }
}
