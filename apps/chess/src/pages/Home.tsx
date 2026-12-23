import { painting } from '../art/paint.ts'
import { LESSONS } from '../game/lessons.ts'
import { Link } from '../router.tsx'
import { due, freshLeft } from '../practice.ts'
import { useStore } from '../store.ts'
import { Svg } from '../ui/bits.tsx'

const OPERA = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' ')
const ART = painting(OPERA, { ground: 0 })
const HALLS: [string, string, string, string][] = [
  ['/rooms', 'Rooms', `${LESSONS.length} lessons, first move to masters`, '#F5B82E'],
  ['/puzzles', 'Puzzles', '79,166 from real games', '#EF5034'],
  ['/openings', 'Openings', '3,865 named lines', '#2B35B8'],
  ['/endings', 'Endings', 'Play them against the engine', '#6DB6E3'],
  ['/masters', 'Masters', '1,093 games as paintings', '#F08BB2'],
  ['/guide', 'Field guide', '144 patterns with names', '#0E7F69'],
  ['/study', 'Study', 'Ask about any position', '#C3B1E6'],
  ['/friend', 'With a friend', 'Send a link and play', '#17161F'],
]
export function Home() {
  const store = useStore()
  const { lessons, games, plan } = store
  const today = plan ? due(store).length + freshLeft(store) : 0
  const next = LESSONS.find(l => (lessons[l.id] ?? 0) < l.steps.length)
  const begun = Object.keys(lessons).length > 0
  return (
    <main className="home">
      <div className="art"><Svg w={800} h={800} s={ART} title="The Opera Game drawn as lines. Each line is one piece on its way to checkmate." /></div>
      <div className="text">
        <div className="bar"><Link to="/" className="mark">Masterstroke</Link><nav aria-label="Main"><Link to="/rooms">Rooms</Link><Link to="/practice">Practice</Link><Link to="/play">Play</Link><Link to="/wall">My wall</Link></nav></div>
        <h1>This is a chess game.</h1>
        <p>Each line is one piece on its way to checkmate. Learn how the pieces move, and you will be able to read it, then paint your own.</p>
        <div className="row">
          {begun && next ? <Link className="btn" to={`/lesson/${next.id}`}>Go on with {next.name}</Link> : <Link className="btn" to="/lesson/squares">Start with one piece</Link>}
          {today > 0 ? <Link className="btn mist" to="/practice">Today’s practice, {today}</Link> : <Link className="btn mist" to="/play">{games.length ? 'Play a game' : 'I already play'}</Link>}
        </div>
        <ul className="halls">{HALLS.map(([to, t, s, c]) => <li key={to}><Link to={to}><i style={{ background: c }} /><span><b style={{ color: 'var(--ink)' }}>{t}</b>{s}</span></Link></li>)}</ul>
        <p className="cap"><b>Paul Morphy, The Opera Game, 1858</b><Link to="/masters/2">Replay it move by move</Link></p>
      </div>
    </main>
  )
}
