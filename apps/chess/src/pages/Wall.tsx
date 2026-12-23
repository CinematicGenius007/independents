import { ENDINGS } from '../game/endings.ts'
import { LESSONS } from '../game/lessons.ts'
import { Link } from '../router.tsx'
import { useStore } from '../store.ts'
import { Painting, plural } from '../ui/bits.tsx'

export function Wall() {
  const s = useStore()
  const done = LESSONS.filter(l => (s.lessons[l.id] ?? 0) >= l.steps.length).length
  return (
    <main className="plain">
      <div className="lead"><h1>{s.games.length ? 'My wall' : 'An empty wall'}</h1><p>{s.games.length ? 'Each line follows one of your pieces to where it ended. The disc is the other king.' : 'Finish a game and it hangs here as a painting. Each line follows one of your pieces, and the disc is the other king.'}</p></div>
      {!s.games.length && <Link className="btn" to="/play">Play a game</Link>}
      <div className="numbers"><span><b>{done}</b>of {LESSONS.length} lessons</span><span><b>{Object.keys(s.puzzles.solved).length.toLocaleString('en')}</b>puzzles solved</span><span><b>{s.puzzles.rating}</b>puzzle level</span><span><b>{Object.keys(s.endings).length}</b>of {ENDINGS.length} endings</span></div>
      <ul className="cards big-cards">{s.games.map(g => <li key={g.id}><Link to={`/review/${g.id}`}><Painting moves={g.moves} hero={g.you} start={g.start} /><b>{g.winner === null ? 'Draw with' : g.winner === g.you ? 'Beat' : 'Lost to'} {g.foe}</b><i>{plural(Math.ceil(g.moves.length / 2), 'move')}, {new Date(g.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</i></Link></li>)}</ul>
    </main>
  )
}
