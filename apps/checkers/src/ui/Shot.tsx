import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { How } from '../cards.ts'
import { shotBoard } from '../data.ts'
import type { ShotRow } from '../data.ts'
import { legalMoves, long, play, short } from '../game/rules.ts'
import type { Board as Position, Move, Side } from '../game/rules.ts'
import { follow } from '../game/shots.ts'
import { tap } from '../sound.ts'
import type { Marks } from './Board.tsx'
import { useTell } from './useTell.ts'

/** Plays one shot with the person. Any line that wins as much is accepted, not only the stored one. */
export function useShot(row: ShotRow | null, onDone: (row: ShotRow, how: How) => void) {
  const [b, setB] = useState<Position>([])
  const [side, setSide] = useState<Side>(1)
  const [last, setLast] = useState<Move | null>(null)
  const [state, setState] = useState<'try' | 'won' | 'shown'>('try')
  const [note, setNote] = useState('')
  const [marks, setMarks] = useState<Marks>({})
  const target = useRef(0)
  const timers = useRef<number[]>([])
  const tell = useTell(row, (r, how) => { if (r) onDone(r, how) })
  const later = useCallback((f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }, [])
  const start = useCallback(() => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    if (!row) return
    const p = shotBoard(row)
    target.current = follow(p, 1, 1).value
    setB(p); setSide(1); setLast(null); setState('try'); setNote(''); setMarks({})
  }, [row])
  useEffect(() => { start(); return () => timers.current.forEach(clearTimeout) }, [start])

  const moves = useMemo(() => (b.length && side === 1 && state === 'try' ? legalMoves(b, 1) : []), [b, side, state])
  const onMove = (m: Move) => {
    if (!row) return
    const n = play(b, m)
    const f = follow(n, -1, 1)
    if (f.value < target.current || (!m.caps.length && !f.line.length)) {
      tell.miss()
      tap('bad')
      setNote(`${short(m)} is legal, but it does not win as much. Look again.`)
      setMarks({ rings: [{ at: m.path[0], colour: '#EBA6B8' }] })
      setB(b.slice())
      return
    }
    setMarks({}); setNote(''); setB(n); setLast(m)
    tap(m.caps.length ? 'jump' : 'step')
    if (!f.line.length) return finish()
    setSide(-1)
    later(() => {
      const r = f.line[0]
      const after = play(n, r)
      tap('jump'); setB(after); setLast(r)
      if (f.line.length === 1) finish()
      else setSide(1)
    }, 650)
  }
  const finish = () => {
    setState('won')
    later(() => tap('good'), 300)
    tell.finish()
  }
  const hint = () => {
    if (!row) return
    const m = follow(b, 1, 1).line[0]
    if (!m) return
    tell.hint()
    setNote('Start with the ringed button.')
    setMarks({ rings: [{ at: m.path[0], colour: '#E5A62B' }] })
  }
  const show = () => {
    if (!row) return
    tell.miss()
    start()
    setState('shown')
    let p = shotBoard(row)
    const line = follow(p, 1, 1).line
    line.forEach((m, i) => later(() => {
      p = play(p, m)
      setB(p); setLast(m); tap(m.caps.length ? 'jump' : 'step')
    }, 500 + i * 900))
    setNote(line.map(long).join('  '))
  }
  return { b, last, moves, onMove, state, note, marks, hint, show, again: start, ready: b.length > 0 }
}
