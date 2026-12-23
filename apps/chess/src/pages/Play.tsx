import { useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { loadOpenings, openingName } from '../data.ts'
import { LEVELS, answer, verdict } from '../engine.ts'
import { VALUE, find, grid } from '../game/grid.ts'
import { START, fromUci, plies, turnOf } from '../game/line.ts'
import { moment, moments } from '../game/moments.ts'
import { go } from '../router.tsx'
import { tap } from '../sound.ts'
import { saveGame, setting, useStore } from '../store.ts'
import type { Coach } from '../store.ts'
import { useGame } from '../useGame.ts'
import { Board } from '../ui/Board.tsx'
import { Choice, Moves, Table } from '../ui/bits.tsx'
import { useSights } from '../ui/Sights.tsx'
import { useEngine } from '../ui/useEngine.ts'
import { useLoad } from '../ui/useLoad.ts'

const COACH: { id: Coach; name: string; title: string }[] = [
  { id: 'off', name: 'Nothing', title: 'Play on your own' }, { id: 'nudge', name: 'A nudge', title: 'Tells you something is there' },
  { id: 'ideas', name: 'Ideas', title: 'Names what it sees' }, { id: 'answer', name: 'The answer', title: 'Shows the best move' },
]
export const WHY: Record<string, string> = {
  checkmate: 'By checkmate.', stalemate: 'Stalemate: no legal move, and no check.', 'not enough pieces': 'Nobody has enough left to give mate.', repetition: 'The same position came up three times.',
  'fifty quiet moves': 'Fifty moves each without a capture or a pawn move.', resigned: 'By resignation.', time: 'On time.', agreed: 'Agreed.', 'called off': 'Called off before it began.', 'time, not enough pieces': 'Time ran out, but there was no way left to win.',
}
const sideName = (c: 'w' | 'b') => (c === 'w' ? 'White' : 'Black')
/** How many points of material a side is ahead by. */
const ahead = (fen: string, c: 'w' | 'b') => { const g = grid(fen); return find(g).reduce((a, s) => a + (g[s]!.t === 'k' ? 0 : VALUE[g[s]!.t] * (g[s]!.c === c ? 1 : -1)), 0) }
export const lead = (fen: string, c: 'w' | 'b') => { const n = ahead(fen, c); return n > 0 ? `${n} ahead` : '' }

export function Play() {
  const from = useMemo(() => { const f = new URLSearchParams(location.search).get('fen'); try { return f ? new Chess(f).fen() : null } catch { return null } }, [])
  const { settings } = useStore()
  const [side, setSide] = useState<'w' | 'b' | 'x'>(from ? turnOf(from) : 'w')
  const [you, setYou] = useState<'w' | 'b'>(from ? turnOf(from) : 'w')
  const [level, setLevel] = useState(LEVELS.find(l => l.id === settings.level) ?? LEVELS[1])
  const [on, setOn] = useState(false)
  const [stuck, setStuck] = useState(false)
  const [start, setStart] = useState<'free' | 'drawn'>('free')
  const g = useGame(from ?? START)
  const [resigned, setResigned] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)
  const [book] = useLoad(loadOpenings)
  const [tries, setTries] = useState(0)
  const over = resigned ? { winner: (you === 'w' ? 'b' : 'w') as 'w' | 'b', why: 'resigned' } : g.over
  const mine = on && !over && g.turn === you
  const fen = g.now.fen

  useEffect(() => {
    if (!on || over || g.turn === you) return
    const t0 = performance.now()
    let stale = false
    const s = answer(fen, level)
    s.result.then(l => setTimeout(() => {
      if (stale) return
      const m = l[0]?.moves[0]
      if (!m) return setStuck(true)
      tap(grid(fen)[(m.charCodeAt(2) - 97) + (+m[3] - 1) * 8] ? 'jump' : 'step'); g.add(m)
    }, Math.max(0, 600 - (performance.now() - t0))))
    return () => { stale = true; s.stop() }
  }, [on, fen, over, you, level, tries])
  useEffect(() => {
    if (on && over && !saved && g.text.length > 1) {
      setSaved(saveGame({ moves: g.text, you, foe: level.name, winner: over.winner, why: over.why, ...(g.plies[0].fen !== START ? { start: g.plies[0].fen } : {}) }))
      tap(over.winner === you ? 'good' : 'bad')
    }
  }, [over, on, saved])

  const eye = useSights(fen, mine && settings.coach !== 'off', 4)
  const best = useEngine(fen, mine && settings.coach === 'answer', { pv: 1, ms: 900 })[0]
  const top = best && fromUci(best.moves[0])
  const strokes = settings.coach === 'answer' && top ? [{ t: grid(fen)[(top.from.charCodeAt(0) - 97) + (+top.from[1] - 1) * 8]!.t, from: top.from, to: top.to }] : undefined
  const name = useMemo(() => (g.plies[0].fen === START ? openingName(book, g.plies.map(p => p.fen)) : ''), [book, g.plies])
  const begin = async (want = side) => {
    const c = want === 'x' ? (Math.random() < 0.5 ? 'w' : 'b') : want
    let line: string[] = []
    if (start === 'drawn' && !from) try {
      const { lines } = await loadOpenings()
      const fit = lines.filter(l => { const n = l[2].split(' ').length; return n > 3 && n < 11 })
      line = fit[Math.floor(Math.random() * fit.length)][2].split(' ')
    } catch { /* Offline: a free start is fine. */ }
    setYou(c); setResigned(false); setSaved(null); setStuck(false); g.reset(from ?? START, line); setOn(true)
  }
  const nudge = () => {
    const t = eye.all.filter(x => x.kind === 'tactics' && x.weight >= 60)
    const own = t.find(x => x.side === you)
    const foe = t.find(x => x.side !== you)
    return own ? 'There is something here. Look at checks and captures before anything else.' : foe ? 'Careful. The other side is up to something.' : g.text.length < 16 ? 'Nothing sudden. Bring out a piece you have not moved yet.' : 'Nothing sudden. Find your worst piece and give it a better square.'
  }
  const heading = over ? over.winner === null ? 'A draw' : over.winner === you ? 'You won' : `${level.name} won`
    : !on ? from ? 'Play from this position' : 'Play a game' : stuck ? 'The engine did not load' : !mine ? `${level.name} is thinking` : new Chess(fen).inCheck() ? 'You are in check' : 'Your move'
  const foe = you === 'w' ? 'b' : 'w'
  const names = settings.coach === 'ideas' || settings.coach === 'answer'
  const seen = useMemo(() => moments(g.plies.slice(1).map(p => p.move), names), [g.plies, names])
  return (
    <Table
      above={<><span>{on ? `${level.name}, ${sideName(foe)}` : sideName(foe)}</span><span className="soft">{lead(fen, foe)}</span></>}
      below={<><span>You, {sideName(you)}{mine ? ', to move' : ''}</span><span className="soft">{lead(fen, you)}</span></>}
      board={<Board fen={fen} flip={you === 'b'} last={g.now.move} say={moment(g.now.move, names)} moves={mine ? g.moves : undefined} onMove={u => { tap(g.moves.find(m => m.to === u.slice(2, 4))?.captured ? 'jump' : 'step'); g.add(u) }} strokes={eye.marks.strokes ?? strokes} rings={eye.marks.rings} />}>
      <h1>{heading}</h1>
      {on && name && <p className="soft">{name}</p>}
      {stuck && <><p>It needs one download of about 2 MB. Check your connection.</p><button className="btn" onClick={() => location.reload()}>Reload</button></>}
      {!on && <>
        <Choice label="Who sits across" value={level.id} options={LEVELS.map(l => ({ id: l.id, name: l.name, title: l.text }))} onChange={id => { setLevel(LEVELS.find(l => l.id === id)!); setting({ level: id }) }} />
        <p className="soft">{level.text}.{level.elo ? ` About ${level.elo}.` : ''}</p>
        <Choice label="You play" value={side} options={[{ id: 'w', name: 'White' }, { id: 'b', name: 'Black' }, { id: 'x', name: 'Either' }]} onChange={v => { setSide(v); if (v !== 'x') setYou(v) }} />
        {!from && <Choice label="First moves" value={start} options={[{ id: 'free', name: 'Free' }, { id: 'drawn', name: 'A surprise opening' }]} onChange={setStart} />}
        <CoachChoice />
        <button className="btn" onClick={() => begin()}>Start the game</button>
      </>}
      {on && over && <>
        <p>{WHY[over.why] ?? ''} Every game becomes a painting. The review shows where it turned.</p>
        <div className="row">{saved && <button className="btn" onClick={() => go(`/review/${saved}`)}>See the painting</button>}<button className="btn mist" onClick={() => begin(foe)}>Play again, other side</button><button className="link" onClick={() => { setOn(false); g.reset(from ?? START) }}>Change opponent</button></div>
      </>}
      {on && !over && !stuck && <>
        {mine && settings.coach === 'nudge' && <p>{nudge()}</p>}
        {mine && settings.coach === 'answer' && <p className="verdict">{best ? `${plies([best.moves[0]], fen)[1]?.move?.san}. ${verdict(best.score)}.` : 'Working it out.'}</p>}
        {mine && (settings.coach === 'ideas' || settings.coach === 'answer') && (eye.all.length ? eye.list : <p>Nothing special yet. Bring out a piece and look after your king.</p>)}
        <div className="foot stack">
          <CoachChoice />
          <Moves list={g.text} seen={seen} black={turnOf(g.plies[0].fen) === 'b'} />
          <div className="row"><button className="btn mist small" disabled={g.plies.length < (g.turn === you ? 3 : 2)} onClick={() => { g.back(g.turn === you ? 2 : 1); setTries(tries + 1) }}>Take back</button><button className="btn mist small" onClick={() => setResigned(true)}>Resign</button></div>
        </div>
      </>}
    </Table>
  )
}
export function CoachChoice() {
  const { settings } = useStore()
  return <Choice label="How much should the coach say?" value={settings.coach} options={COACH} onChange={coach => setting({ coach })} />
}
