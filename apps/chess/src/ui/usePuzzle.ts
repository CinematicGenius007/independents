import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import type { Move } from 'chess.js'
import type { How } from '../cards.ts'
import type { Puzzle } from '../data.ts'
import { fromUci, legal, turnOf, uci } from '../game/line.ts'
import { mateNames } from '../game/mates.ts'
import { MOTIF, motifs } from '../game/see.ts'
import { tap } from '../sound.ts'
import type { Marks } from './Board.tsx'
import { useTell } from './useTell.ts'

const play = (fen: string, u: string): Move => new Chess(fen).move(fromUci(u))
/** Plays one puzzle with the person. The other side's first move is shown, then it is their turn. */
export function usePuzzle(p: Puzzle | null, onDone: (p: Puzzle, how: How) => void) {
  const [fen, setFen] = useState('')
  const [last, setLast] = useState<Move | null>(null)
  const [ply, setPly] = useState(0)
  const [state, setState] = useState<'wait' | 'try' | 'won' | 'shown'>('wait')
  const [note, setNote] = useState('')
  const [marks, setMarks] = useState<Marks>({})
  const timers = useRef<number[]>([])
  const tell = useTell(p, (x, how) => { if (x) onDone(x, how) })
  const later = useCallback((f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }, [])
  const start = useCallback(() => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    if (!p) { setFen(''); return }
    setFen(p.fen); setLast(null); setPly(0); setState('wait'); setNote(''); setMarks({})
    later(() => { const m = play(p.fen, p.line[0]); setFen(m.after); setLast(m); setPly(1); setState('try'); tap(m.captured ? 'jump' : 'step') }, 600)
  }, [p, later])
  useEffect(() => { start(); return () => timers.current.forEach(clearTimeout) }, [start])

  const you = p ? (turnOf(p.fen) === 'w' ? 'b' : 'w') : 'w'
  const mine = state === 'try' && !!fen && turnOf(fen) === you
  const moves = useMemo(() => (mine ? legal(fen) : undefined), [fen, mine])
  const names = useMemo(() => {
    if (!p || (state !== 'won' && state !== 'shown')) return []
    let f = play(p.fen, p.line[0]).after
    const out = motifs(f, p.line[1]).filter(m => m !== 'quiet' && m !== 'mate').map(m => MOTIF[m])
    for (const u of p.line.slice(1)) f = play(f, u).after
    if (new Chess(f).isCheckmate()) out.unshift(...mateNames(f).slice(0, 1).map(m => m.name))
    return [...new Set(out)].slice(0, 4)
  }, [p, state])
  const finish = () => {
    setState('won'); setNote('')
    later(() => tap('good'), 250)
    tell.finish()
  }
  const onMove = (u: string) => {
    if (!p) return
    const m = play(fen, u)
    if (u !== p.line[ply] && !new Chess(m.after).isCheckmate()) {
      tell.miss(); tap('bad')
      setNote(`${m.san} is not it. Look for checks, captures and threats.`)
      setMarks({ rings: [{ at: m.to, c: '#EF5034' }] })
      return
    }
    setMarks({}); setNote(''); setFen(m.after); setLast(m); tap(m.captured ? 'jump' : 'step')
    if (u !== p.line[ply] || ply + 1 >= p.line.length) return finish()
    setPly(ply + 2)
    later(() => { const r = play(m.after, p.line[ply + 1]); setFen(r.after); setLast(r); tap(r.captured ? 'jump' : 'step') }, 500)
  }
  const hint = () => {
    if (!p || !mine) return
    tell.hint()
    const m = play(fen, p.line[ply])
    const known = marks.rings?.[0]?.at === m.from
    setNote(known ? `It goes to ${m.to}.` : 'Start with the ringed piece.')
    setMarks({ rings: [{ at: m.from, c: '#2B35B8' }], strokes: known ? [{ t: m.piece, from: m.from, to: m.to }] : undefined })
  }
  const show = () => {
    if (!p) return
    tell.miss()
    timers.current.forEach(clearTimeout)
    let f = play(p.fen, p.line[0]).after
    setFen(f); setLast(null); setMarks({}); setNote(''); setState('shown')
    p.line.slice(1).forEach((u, i) => later(() => { const m = play(f, u); f = m.after; setFen(f); setLast(m); tap(m.captured ? 'jump' : 'step') }, 400 + i * 800))
  }
  return { fen, last, moves, onMove, state, note, marks, hint, show, names, you: you as 'w' | 'b', again: start, answer: p?.line.map(uciText) ?? [] }
}
const uciText = (u: string) => uci(fromUci(u))
