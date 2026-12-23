import { useEffect, useMemo, useRef, useState } from 'react'
import type { How } from '../cards.ts'
import { linePlies } from '../game/line.ts'
import { legalMoves, long, play, short } from '../game/rules.ts'
import type { Board, Move, Side } from '../game/rules.ts'
import { tap } from '../sound.ts'
import type { Marks } from './Board.tsx'
import { useTell } from './useTell.ts'

/** Moves to play from memory. The other side answers by itself. */
export interface Drill {
  b?: Board
  /** Who moves first in the line. */
  first?: Side
  moves: string[]
  /** Moves that are played before it is your turn to remember. */
  from: number
  side: Side
  /** Show the moves once first. */
  teach?: boolean
  /** Other first moves that also count. */
  or?: string[]
  hint?: string
  /** Asked about a move that is not in the line: as good as it, sound but another way, or wrong. */
  judge?(b: Board, side: Side, m: Move): Promise<'good' | 'also' | 'no'>
}
export function useRecall(d: Drill, onDone: (how: How) => void) {
  const all = useMemo(() => linePlies(d.moves, d.b, d.first), [d])
  const [k, setK] = useState(0)
  const [show, setShow] = useState(!!d.teach)
  const [over, setOver] = useState(false)
  const [note, setNote] = useState('')
  const [help, setHelp] = useState(0)
  /** A move being looked at, or the good move that was found instead of the stored one. */
  const [other, setOther] = useState<{ b: Board; move: Move } | null>(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const tell = useTell(d, (_, how) => onDone(how))
  const end = all.length - 1
  const now = all[k]
  const mine = !over && !other && k < end && k >= d.from && now.side === d.side
  const want = mine ? all[k + 1].move! : null
  const finish = () => { setOver(true); setHelp(0); tell.finish(); setTimeout(() => tap('good'), 250) }
  useEffect(() => {
    if (over || other || mine) return
    if (k >= end) {
      if (!show) { finish(); return }
      const t = setTimeout(() => { setShow(false); setK(0); setNote('Now the same moves from memory.') }, 900)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => { tap(all[k + 1].move!.caps.length ? 'jump' : 'step'); setK(k + 1) }, k < d.from ? 320 : 700)
    return () => clearTimeout(t)
  }, [k, over, other, mine, show, end])
  const moves = useMemo(() => (mine ? legalMoves(now.b, now.side) : undefined), [mine, now])
  const onMove = async (m: Move) => {
    if (!want) return
    if (long(m) === long(want)) { tap(m.caps.length ? 'jump' : 'step'); setNote(''); setHelp(0); return setK(k + 1) }
    if (show) { tap('bad'); return setNote('Follow the stitched move this time.') }
    const after = { b: play(now.b, m), move: m }
    if (k === d.from && d.or?.includes(long(m))) { setOther(after); return finish() }
    let v: 'good' | 'also' | 'no' = 'no'
    if (d.judge) {
      setOther(after); setNote('Looking at your move.')
      v = await d.judge(now.b, now.side, m).catch(() => 'also' as const)
      if (!alive.current) return
      if (v === 'good') { setNote(`${short(m)} is just as good.`); return finish() }
      setOther(null)
    }
    tap('bad')
    if (v === 'also') return setNote(`${short(m)} is sound too, but this line goes another way. Try again.`)
    tell.miss(); setHelp(1)
    setNote(`${short(m)} is not it. The ringed button moves.`)
  }
  const hint = () => {
    if (!want) return
    tell.hint()
    if (help) { setHelp(2); setNote(`${long(want)}.`) } else { setHelp(1); setNote(d.hint ?? 'The ringed button moves.') }
  }
  const marks: Marks = !want ? {} : { rings: help ? [{ at: want.path[0], colour: '#E5A62B' }] : [], threads: show || help > 1 ? [{ path: want.path, tone: 'answer' }] : [] }
  const shown = other ?? now
  return { b: shown.b, last: shown.move, moves, onMove, marks, note, over, show, hint, mine, done: all.slice(1, k + 1).map(p => long(p.move!)) }
}
