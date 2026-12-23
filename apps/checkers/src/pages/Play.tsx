import { useEffect, useMemo, useRef, useState } from 'react'
import { loadOpenings } from '../data.ts'
import { LEVELS, look, reply, think } from '../game/ask.ts'
import { openingOf } from '../game/book.ts'
import { read, shotName, word } from '../game/ideas.ts'
import type { Idea } from '../game/ideas.ts'
import { linePlies } from '../game/line.ts'
import { count, legalMoves, short, startBoard } from '../game/rules.ts'
import type { Move, Side } from '../game/rules.ts'
import { go } from '../router.tsx'
import { tap } from '../sound.ts'
import { saveGame, setting, useStore } from '../store.ts'
import type { Coach } from '../store.ts'
import { useGame } from '../useGame.ts'
import { Board } from '../ui/Board.tsx'
import type { Marks } from '../ui/Board.tsx'
import { Button, Choice, Moves, Table, plural } from '../ui/bits.tsx'

const START = startBoard()
const COACH: { id: Coach; name: string; title: string }[] = [
  { id: 'off', name: 'Nothing', title: 'Play on your own' }, { id: 'nudge', name: 'A nudge', title: 'Tells you something is there' },
  { id: 'ideas', name: 'Ideas', title: 'Names what it sees' }, { id: 'answer', name: 'The answer', title: 'Shows the best move' },
]
export const WHY: Record<string, string> = {
  'no pieces': 'Every button is gone.', 'no moves': 'No legal move is left.', repetition: 'The same position came up three times.',
  'forty quiet moves': 'Forty moves each without a capture or a button moving.', resigned: 'By resignation.', time: 'On time.', agreed: 'Agreed.', 'called off': 'Called off before it began.', 'time, not enough pieces': 'Time ran out, but there was no way left to win.',
}

export function Play() {
  const { settings } = useStore()
  const [you, setYou] = useState<Side>(1)
  const [level, setLevel] = useState(LEVELS.find(l => l.id === settings.level) ?? LEVELS[1])
  const [on, setOn] = useState(false)
  const [start, setStart] = useState<'free' | 'drawn'>('free')
  const g = useGame(START)
  const [resigned, setResigned] = useState(false)
  const [best, setBest] = useState<Move | null>(null)
  const [seen, setSeen] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [endNote, setEndNote] = useState('')
  const turn = useRef(0)
  const over = resigned ? { winner: -you as Side, why: 'resigned' } : g.over
  const mine = on && !over && g.now.side === you

  useEffect(() => {
    if (!on || over || g.now.side === you) return
    const mark = ++turn.current
    const t0 = performance.now()
    reply(g.now.b, g.now.side, level).then(m => {
      setTimeout(() => { if (m && mark === turn.current) { tap(m.caps.length ? 'jump' : 'step'); g.add(m) } }, Math.max(0, 550 - (performance.now() - t0)))
    })
    return () => { turn.current++ }
  }, [on, g.now, over, you, level])

  useEffect(() => {
    setBest(null); setSeen(null); setEndNote('')
    if (!mine) return
    let stale = false
    if (settings.coach === 'answer') think(g.now.b, you, { depth: 13, ms: 900 }).then(r => { if (!stale && r.lines[0]) setBest(r.lines[0].move) })
    if (settings.coach !== 'off' && g.now.b.filter(Boolean).length <= 4) look([[g.now.b, you]]).then(r => {
      if (stale || !r || r[0] < 0) return
      setEndNote(r[0] === 0 ? 'Solved: this is a draw with good play.' : r[0] % 2 ? 'Solved: White can win this.'.replace('White', you > 0 ? 'White' : 'Red') : `Solved: you win in ${plural(Math.ceil((r[0] - 1) / 2), 'move')}.`)
    })
    return () => { stale = true }
  }, [g.now, mine, settings.coach, you])

  useEffect(() => {
    if (on && over && !saved && g.text.length > 1) {
      setSaved(saveGame({ moves: g.text, you, foe: level.name, winner: over.winner, why: over.why }))
      tap(over.winner === you ? 'good' : 'bad')
    }
  }, [over, on, saved])

  const reading = useMemo(() => (mine ? read(g.now.b, you) : null), [mine, g.now, you])
  const ideas = useMemo(() => {
    const seen = new Set<string>()
    return (reading?.ideas ?? []).filter(i => { const k = i.id + i.side; if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 4)
  }, [reading])
  const open = ideas.find(i => i.id + i.side === seen)
  const marks: Marks = useMemo(() => {
    if (!mine) return {}
    const lineOf = (line: Move[], first: 'gift' | 'reply') => line.slice(0, 5).map((m, i) => ({ path: m.path, tone: i % 2 ? 'reply' as const : m.caps.length ? 'answer' as const : first }))
    if (settings.coach === 'answer' && best) return { threads: reading?.shot && short(reading.shot.shot.line[0]) === short(best) ? lineOf(reading.shot.shot.line, 'gift') : [{ path: best.path, tone: 'answer' }] }
    if (open?.id === 'shot' && reading?.shot) return { rings: [{ at: reading.shot.shot.line[0].path[0], colour: '#E5A62B' }] }
    if (open?.id === 'shot-threat' && reading?.threat) return { threads: reading.threat.line.slice(0, 3).map((m, i) => ({ path: m.path, tone: i % 2 ? 'plain' as const : 'reply' as const })) }
    if (open) return { rings: open.squares.map(at => ({ at, colour: open.side === you ? '#E5A62B' : '#EBA6B8' })) }
    return {}
  }, [mine, settings.coach, best, open, reading, you])

  const begin = async (side: Side = you) => {
    turn.current++
    let line: Move[] = []
    if (start === 'drawn') try {
      const all = await loadOpenings()
      line = linePlies(all[Math.floor(Math.random() * all.length)].moves).slice(1).map(p => p.move!)
    } catch { /* Offline: a free start is fine. */ }
    setYou(side); setResigned(false); setSaved(null); g.reset(START, 1, line); setOn(true)
  }
  const undo = () => { turn.current++; g.back(g.now.side === you ? 2 : 1) }
  const move = (m: Move) => { tap(m.caps.length ? 'jump' : 'step'); g.add(m) }
  const name = openingOf(g.text)
  const foe = -you as Side
  const heading = over
    ? over.winner === 0 ? 'A draw' : over.winner === you ? 'You won' : `${level.name} won`
    : !on ? 'Play a game'
    : !mine ? `${level.name} is thinking`
    : reading?.shot && settings.coach !== 'off' ? (settings.coach === 'nudge' ? 'There is a shot here' : `${shotName(reading.shot.shot)} is here`)
    : legalMoves(g.now.b, you)[0]?.caps.length ? 'You have to jump' : name && g.text.length < 12 ? name.name : 'Your move'
  return (
    <Table
      above={<><span>{on ? `${level.name}, ${foe > 0 ? 'Red' : 'White'}` : 'White'} <span className="soft">{on ? level.text.toLowerCase() : ''}</span></span><span className="soft">{plural(count(g.now.b, foe).all, 'button')} left</span></>}
      below={<><span>You, {you > 0 ? 'Red' : 'White'}{mine ? ', to move' : ''}</span><span className="soft">{plural(count(g.now.b, you).all, 'button')} left</span></>}
      board={<Board b={g.now.b} flip={you < 0} last={g.now.move} moves={mine ? g.moves : undefined} onMove={move} {...marks} />}>
      <h1>{heading}</h1>
      {!on && <>
        <Choice label="Who sits across" value={level.id} options={LEVELS.map(l => ({ id: l.id, name: l.name, title: l.text }))} onChange={id => { setLevel(LEVELS.find(l => l.id === id)!); setting({ level: id }) }} />
        <p className="soft">{level.text}.</p>
        <Choice label="Your colour" value={you > 0 ? 'r' : 'w'} options={[{ id: 'r', name: 'Red, moves first' }, { id: 'w', name: 'White' }]} onChange={v => setYou(v === 'r' ? 1 : -1)} />
        <Choice label="First three moves" value={start} options={[{ id: 'free', name: 'Free' }, { id: 'drawn', name: 'Drawn by lot from 302' }]} onChange={setStart} />
        <CoachChoice />
        <button className="pill gold" onClick={() => begin()}>Start the game</button>
      </>}
      {on && over && <>
        <p>{WHY[over.why] ?? ''} {over.winner === you ? 'Every game becomes a cloth. Go and see what you wove.' : 'Every game becomes a cloth. The review shows where it turned.'}</p>
        <div className="row">
          {saved && <button className="pill gold" onClick={() => go(`/review/${saved}`)}>See the cloth</button>}
          <button className="pill line" onClick={() => begin(-you as Side)}>Play again, other side</button>
          <button className="link" onClick={() => { setOn(false); g.reset(START) }}>Change opponent</button>
        </div>
      </>}
      {on && !over && <>
        {settings.coach === 'nudge' && mine && <p>{reading?.shot ? `Give ${word(reading.shot.shot.gives)} to take ${word(reading.shot.shot.takes)}. Can you find it?` : reading?.threat ? 'Careful. White has something ready.'.replace('White', foe > 0 ? 'Red' : 'White') : 'Nothing sudden. Keep your rows together and take the centre.'}</p>}
        {(settings.coach === 'ideas' || settings.coach === 'answer') && mine && <>
          {settings.coach === 'answer' && <p className="verdict">{best ? `Best is ${short(best)}.` : 'Working it out.'}</p>}
          {ideas.length ? <ul className="ideas">{ideas.map(i => <IdeaRow key={i.id + i.side} i={i} on={seen === i.id + i.side} pick={() => setSeen(seen === i.id + i.side ? null : i.id + i.side)} />)}</ul>
            : <p>Nothing special yet. Pick a safe move that keeps your buttons connected.</p>}
          {marks.threads && <div className="legend"><div><i style={{ borderColor: '#EBA6B8' }} />Your gift</div><div><i style={{ borderColor: '#F8F5EE' }} />What the other side must do</div><div><i style={{ borderColor: '#E5A62B' }} />Your answer</div></div>}
        </>}
        {endNote && <p>{endNote}</p>}
        <div className="foot stack">
          <CoachChoice />
          <Moves list={g.text} />
          <div className="row">
            <button className="pill line small" disabled={g.plies.length < (you > 0 ? 2 : 3)} onClick={undo}>Take back</button>
            <button className="pill line small" onClick={() => { turn.current++; setResigned(true) }}>Resign</button>
          </div>
        </div>
      </>}
    </Table>
  )
}
export const IdeaRow = ({ i, on, pick }: { i: Idea; on: boolean; pick(): void }) => (
  <li><button type="button" aria-pressed={on} onClick={pick}>{i.side ? <Button red={i.side > 0} /> : <i />}<b>{i.name}</b><span>{i.text}</span></button></li>
)
export function CoachChoice() {
  const { settings } = useStore()
  return <Choice label="How much should the coach say?" value={settings.coach} options={COACH} onChange={coach => setting({ coach })} />
}
