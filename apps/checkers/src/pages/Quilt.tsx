import { LESSONS } from '../game/lessons.ts'
import { Link } from '../router.tsx'
import { useStore } from '../store.ts'
import { Patch, plural } from '../ui/bits.tsx'

export function QuiltPage() {
  const { patches } = useStore()
  const done = LESSONS.filter(l => (patches[l.id] ?? 0) >= l.steps.length).length
  const next = LESSONS.find(l => (patches[l.id] ?? 0) < l.steps.length)
  return (
    <main className="plain">
      <div className="split">
        <div className="stack">
          <h1>{done === 12 ? 'Your quilt is whole' : 'Your quilt so far'}</h1>
          <p>{done ? `${plural(done, 'patch is', 'patches are')} sewn. ` : 'Twelve patches, from the first step to solved endings. '}Go in order, or open any patch that looks interesting. Nothing is locked.</p>
          {next && <Link className="pill" to={`/lesson/${next.id}`}>{Object.keys(patches).length ? 'Keep sewing' : 'Start with the board'}</Link>}
          <p className="soft">Know the rules already? Begin at Two for one, or go straight to <Link to="/shots">Shots</Link>.</p>
        </div>
        <ol className="patches">{LESSONS.map((l, i) => {
          const n = Math.min(patches[l.id] ?? 0, l.steps.length)
          const full = n === l.steps.length
          return (
            <li key={l.id}><Link to={`/lesson/${l.id}`}>
              <span className={`art ${full ? 'sewn' : n ? 'part' : 'none'}`}>
                <span style={n && !full ? { display: 'block', clipPath: `inset(0 ${100 - (100 * n) / l.steps.length}% 0 0)` } : undefined}><Patch i={i} /></span>
              </span>
              <b>{l.name}</b><i>{full ? 'Sewn' : n ? `${n} of ${l.steps.length} seams` : 'Not started'}</i>
            </Link></li>
          )
        })}</ol>
      </div>
    </main>
  )
}
