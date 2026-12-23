import { LESSONS } from '../game/lessons.ts'
import { Link } from '../router.tsx'
import { due, freshLeft } from '../practice.ts'
import { useStore } from '../store.ts'
import { Button, Quilt } from '../ui/bits.tsx'

export function Home() {
  const store = useStore()
  const { patches, plan } = store
  const today = plan ? due(store).length + freshLeft(store) : 0
  const next = LESSONS.find(l => (patches[l.id] ?? 0) < l.steps.length)
  const begun = Object.keys(patches).length > 0
  return (
    <main className="home">
      <div className="hero">
        <div>
          <div className="word">Hopstitch</div>
          <h1>Learn checkers stitch by stitch</h1>
          <p>Each lesson sews a patch. Start with how a button moves, finish with endgames the old masters argued over, and keep the quilt.</p>
          <div className="row">
            <Link className="pill" to={next ? `/lesson/${next.id}` : '/quilt'}>{!begun ? 'Sew the first patch' : next ? `Keep sewing: ${next.name}` : 'See your quilt'}</Link>
            {today > 0 && <Link className="pill gold" to="/practice">Today’s practice, {today}</Link>}
            <Link className="pill line" to="/play">Play a game</Link>
          </div>
        </div>
        <div className="pair"><Button /><Button red={false} king /></div>
      </div>
      <nav className="doors" aria-label="Already know how to play?">
        <Link to="/shots"><h3>Shots</h3><span>12,301 positions where a gift wins</span></Link>
        <Link to="/openings"><h3>Openings</h3><span>302 starts, each with a full game</span></Link>
        <Link to="/endings"><h3>Endings</h3><span>6.4 million positions, all solved</span></Link>
        <Link to="/friend"><h3>With a friend</h3><span>Send a link and play live</span></Link>
      </nav>
      <div className="band"><Quilt cols={9} rows={1} /></div>
    </main>
  )
}
