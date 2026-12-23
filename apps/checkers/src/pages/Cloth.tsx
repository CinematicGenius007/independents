import { openingOf } from '../game/book.ts'
import { Link } from '../router.tsx'
import { useStore } from '../store.ts'
import { Tartan, plural } from '../ui/bits.tsx'

export function Cloth() {
  const { games } = useStore()
  return (
    <main className="plain">
      <h1>{games.length ? 'What you wove' : 'Nothing woven yet'}</h1>
      <p>{games.length ? 'Red\u2019s moves are the stripes going down, White\u2019s go across. A capture is a mustard stripe, and bigger jumps are wider. No two games look the same.' : 'Finish a game and its moves become a cloth. Red\u2019s moves are the stripes going down, White\u2019s go across.'}</p>
      {!games.length && <Link className="pill" to="/play">Play a game</Link>}
      <ul className="tiles">{games.map(g => (
        <li key={g.id}><Link to={`/review/${g.id}`}><Tartan moves={g.moves} /><b>{g.winner === 0 ? 'Draw with' : g.winner === g.you ? 'Beat' : 'Lost to'} {g.foe}</b>
          <i>{openingOf(g.moves)?.name ?? 'Free start'}, {plural(Math.ceil(g.moves.length / 2), 'move')}, {new Date(g.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</i></Link></li>
      ))}</ul>
    </main>
  )
}
