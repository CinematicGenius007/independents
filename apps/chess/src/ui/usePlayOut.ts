import { useEffect, useRef, useState } from 'react'
import { search } from '../engine.ts'
import { HOLD } from '../game/endings.ts'
import { turnOf } from '../game/line.ts'
import { tap } from '../sound.ts'
import { useGame } from '../useGame.ts'

const queens = (fen: string, c: 'w' | 'b') => [...fen.split(' ')[0]].filter(x => x === (c === 'w' ? 'Q' : 'q')).length
/** Plays a taught position against the full engine until its goal is reached or lost. */
export function usePlayOut(start: string, goal: 'mate' | 'promote' | 'draw') {
  const g = useGame(start)
  const [stuck, setStuck] = useState(false)
  const you = turnOf(start)
  const foe = you === 'w' ? 'b' : 'w'
  const fen = g.now.fen
  const mine = g.turn === you
  const yours = Math.floor(g.plies.length / 2)
  const theyQueened = queens(fen, foe) > queens(start, foe) && (queens(fen, you) <= queens(start, you) || goal !== 'draw')
  const noPawns = !fen.split(' ')[0].includes(you === 'w' ? 'P' : 'p') && !queens(fen, you)
  const won = goal === 'draw' ? (!!g.over && g.over.winner === null) || g.over?.winner === you || (yours >= HOLD && mine && !g.over)
    : g.over?.winner === you || (goal === 'promote' && mine && !g.over && queens(fen, you) > 0 && !queens(fen, foe))
  const lost = !won && (!!g.over || (mine && theyQueened) || (goal === 'promote' && mine && noPawns))
  const live = !won && !lost
  useEffect(() => {
    if (!live || mine) return
    const t0 = performance.now()
    let stale = false
    const s = search(fen, { ms: 400 })
    s.result.then(l => setTimeout(() => {
      if (stale) return
      const m = l[0]?.moves[0]
      if (!m) return setStuck(true)
      tap('step'); g.add(m)
    }, Math.max(0, 500 - (performance.now() - t0))))
    return () => { stale = true; s.stop() }
  }, [fen, live, mine])
  const heard = useRef(false)
  useEffect(() => { if (live) heard.current = false; else if (!heard.current) { heard.current = true; tap(won ? 'good' : 'bad') } }, [live, won])
  const why = !lost ? '' : g.over?.why === 'stalemate' ? 'Stalemate. Always leave a move or give check.' : g.over && g.over.winner === null ? `A draw by ${g.over.why === 'repetition' ? 'repetition' : g.over.why}.` : g.over ? 'That was checkmate.' : theyQueened ? 'The other pawn got there first.' : 'The pawn is gone.'
  return {
    fen, last: g.now.move, moves: live && mine ? g.moves : undefined, you, won, lost, why, stuck, left: goal === 'draw' ? Math.max(0, HOLD - yours) : 0,
    text: g.text, started: g.plies.length > 1,
    onMove: (u: string) => { tap('step'); g.add(u) }, again: () => { setStuck(false); g.reset(start) }, back: () => g.back(mine ? 2 : 1),
  }
}
