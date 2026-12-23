import { useEffect, useState } from 'react'
import { ENDINGS, GROUPS } from '../game/endings.ts'
import type { Ending } from '../game/endings.ts'
import { Link } from '../router.tsx'
import { cardDone, endingDone, useStore } from '../store.ts'
import { Board } from '../ui/Board.tsx'
import { Mini, Table, plural } from '../ui/bits.tsx'
import { usePlayOut } from '../ui/usePlayOut.ts'
import { useTell } from '../ui/useTell.ts'

const GOAL = { mate: 'Win by checkmate', promote: 'Make a queen that survives', draw: 'Hold for twenty moves' }
export function Endings({ id }: { id: string }) {
  const { endings } = useStore()
  const e = ENDINGS.find(x => x.id === id)
  if (e) return <One e={e} />
  return (
    <main className="plain">
      <div className="lead"><h1>Endings to know by heart</h1><p>You play them out against the engine at full strength. {Object.keys(endings).length ? `You have beaten ${Object.keys(endings).length} of ${ENDINGS.length}.` : ''}</p></div>
      {GROUPS.map(g => <section key={g} className="stack"><h2>{g}</h2><ul className="cards">{ENDINGS.filter(x => x.group === g).map(x => (
        <li key={x.id}><Link to={`/endings/${x.id}`}><Mini fen={x.fen} flip={x.fen.includes(' b ')} /><b>{x.name}</b><i>{GOAL[x.goal]}. {endings[x.id] ? 'Done' : ''}</i></Link></li>))}</ul></section>)}
      <div className="box"><p>There are thousands more from real games among the puzzles.</p><div className="row"><Link className="btn mist small" to="/puzzles/rookEndgame">Rook endings</Link><Link className="btn mist small" to="/puzzles/pawnEndgame">Pawn endings</Link><Link className="btn mist small" to="/puzzles/queenEndgame">Queen endings</Link></div></div>
    </main>
  )
}
function One({ e }: { e: Ending }) {
  const g = usePlayOut(e.fen, e.goal)
  const [how, setHow] = useState(false)
  const tell = useTell(e, (x, h) => cardDone(`e:${x.id}`, h))
  useEffect(() => { if (g.won) { endingDone(e.id); tell.finish() } else if (g.lost) tell.miss() }, [g.won, g.lost, e.id])
  const next = ENDINGS[ENDINGS.indexOf(e) + 1]
  const you = g.you === 'w' ? 'White' : 'Black'
  return (
    <Table tone="yellow" above={<span>The engine</span>} below={<span>You, {you}</span>} board={<Board fen={g.fen} last={g.last} flip={g.you === 'b'} moves={g.moves} onMove={g.onMove} />}>
      <p className="soft"><Link to="/endings">All endings</Link>, {e.group.toLowerCase()}</p>
      <h1>{e.name}</h1>
      <p className="task">{GOAL[e.goal]}.</p>
      {how || g.won ? <p>{e.how}</p> : <button className="link" onClick={() => { setHow(true); tell.hint() }}>Tell me how</button>}
      <p className="verdict" role="status">{g.won ? e.goal === 'draw' ? 'Held. That is half a point saved.' : 'Done.' : g.lost ? `${g.why} Try again.` : g.stuck ? 'The engine could not load. Check your connection and start over.' : e.goal === 'draw' && g.started ? `${plural(g.left, 'more move', 'more moves')} to hold.` : ''}</p>
      <div className="foot row">{g.won && next ? <Link className="btn" to={`/endings/${next.id}`}>Next: {next.name}</Link> : <button className="btn" disabled={!g.started} onClick={() => { tell.miss(); g.again() }}>Start over</button>}
        {g.won ? <button className="btn mist" onClick={g.again}>Again</button> : <button className="btn mist" disabled={!g.started} onClick={() => { tell.hint(); g.back() }}>Take back</button>}<Link className="btn mist" to={`/study?fen=${encodeURIComponent(e.fen)}`}>Study it</Link></div>
    </Table>
  )
}
