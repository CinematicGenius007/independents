import { mark, placed } from '../art/paint.ts'
import type { XY } from '../art/paint.ts'
import { loadGuide, loadIndex, themeName } from '../data.ts'
import { ROOMS } from '../game/lessons.ts'
import type { Lesson } from '../game/lessons.ts'
import { START, plies } from '../game/line.ts'
import { Link } from '../router.tsx'
import { useStore } from '../store.ts'
import { Mini, Svg, plural } from '../ui/bits.tsx'
import { useLoad } from '../ui/useLoad.ts'

/** Where each room lies on the plan: column, width, row, door. The path runs like a snake. */
const PLAN: Record<string, [col: number, span: number, row: number, door: string]> = {
  board: [1, 3, 1, 'e'], lines: [4, 3, 1, 'e'], knight: [7, 2, 1, 'e'], royals: [9, 4, 1, 's'],
  mate: [9, 4, 2, 'w'], forks: [7, 2, 2, 'w'], pins: [4, 3, 2, 'w'], openings: [1, 3, 2, 's'],
  structures: [1, 3, 3, 'e'], endings: [4, 3, 3, 'e'], calculation: [7, 3, 3, 'e'], attack: [10, 3, 3, ''],
}
const m = (t: Parameters<typeof mark>[0], a: XY, b: XY, k = 1, op = 1) => mark(t, a, b, { k, op })
/** A small still life in each room, 300 by 200, standing on the lower right corner. */
const ART: Record<string, string> = {
  board: m('p', [215, 200], [215, 60], 1.5) + placed('p', true, [215, 146], 92),
  lines: m('r', [300, 128], [60, 128]) + m('b', [120, 200], [300, 20]) + placed('b', true, [192, 128], 88),
  knight: m('n', [120, 176], [240, 36], 1.3) + placed('n', true, [226, 132], 100),
  royals: '<circle cx="250" cy="150" r="78" fill="#F5B82E"/>' + m('q', [130, 190], [40, 70], 0.7) + placed('q', true, [140, 142], 92) + placed('k', true, [246, 142], 92),
  mate: '<circle cx="236" cy="120" r="84" fill="#F5B82E"/>' + m('r', [20, 60], [236, 60]) + m('q', [70, 200], [210, 128], 0.7) + placed('k', false, [238, 122], 92),
  forks: m('n', [150, 170], [84, 40], 0.9) + m('n', [150, 170], [256, 60], 0.9) + placed('n', true, [168, 144], 92),
  pins: m('b', [40, 200], [260, 20], 1.1) + placed('n', false, [150, 110], 82) + placed('q', false, [246, 40], 82),
  openings: m('p', [130, 200], [130, 90], 1.2) + m('n', [240, 200], [180, 70]) + placed('p', true, [130, 110], 78) + placed('n', true, [236, 144], 88),
  structures: [[60, 60], [118, 108], [176, 156], [234, 108]].map(([x, y]) => m('p', [x, 200], [x, y]) + placed('p', true, [x, y + 10], 70)).join(''),
  endings: '<circle cx="214" cy="120" r="76" fill="#F5B82E"/>' + m('p', [110, 200], [110, 50], 1.2) + placed('p', true, [110, 112], 78) + placed('k', true, [216, 124], 92),
  calculation: m('r', [30, 164], [280, 164]) + m('b', [90, 190], [230, 50]) + m('q', [270, 180], [160, 60], 0.8) + m('n', [110, 150], [40, 40], 0.8),
  attack: m('q', [60, 190], [180, 60]) + m('b', [280, 190], [140, 50]) + m('r', [226, 200], [226, 20]) + placed('r', true, [226, 144], 88),
}
const finished = (l: Lesson, d: Record<string, number>) => (d[l.id] ?? 0) >= l.steps.length

export function Rooms() {
  const { lessons } = useStore()
  const here = ROOMS.find(r => r.lessons.some(l => !finished(l, lessons)))?.id
  const steps = ROOMS.reduce((a, r) => a + r.lessons.reduce((b, l) => b + l.steps.length, 0), 0)
  return (
    <main className="plain">
      <div className="lead"><h1>Walk from beginner to advanced</h1><p>Twelve rooms, {steps} steps, and a wall of puzzles in each. Go through in order or walk straight into the one you need.</p></div>
      <nav className="plan" aria-label="Floor plan">{ROOMS.map(r => {
        const [col, span, row, door] = PLAN[r.id]
        const done = r.lessons.filter(l => finished(l, lessons)).length
        return (
          <Link key={r.id} to={`/room/${r.id}`} data-tone={r.tone} className={door ? `door ${door}` : ''} style={{ gridColumn: `${col} / span ${span}`, gridRow: row }}>
            <h3>{r.name}</h3><span className="soft">{r.line}</span>
            {r.id === here ? <span className="here">You are here</span> : done === r.lessons.length ? <span className="here done">Finished</span> : done > 0 && <span className="here done">{done} of {r.lessons.length}</span>}
            <Svg className="roomart" w={300} h={200} fit="xMaxYMax meet" s={ART[r.id]} />
          </Link>
        )
      })}</nav>
      <div className="row"><Link className="btn" to="/puzzles/daily">Today’s puzzle</Link><Link className="btn mist" to="/puzzles/mix">Puzzles at my level</Link><Link className="btn mist" to="/endings">Practise endings</Link></div>
    </main>
  )
}
/** The position that stands for a lesson: its first one that is not just the starting position. */
function face(l: Lesson, guide: Record<string, [string, string][]> | null): string | null {
  for (const s of l.steps) {
    if ('fen' in s && s.fen && s.fen !== START) return s.fen
    if (s.t === 'move' && !s.fen) { const p = plies([...(s.after?.split(' ') ?? []), ...s.line.split(' ')]); return p[p.length - 1].fen }
    if (s.t === 'spot' && guide) return guide[s.id][0][0]
  }
  return null
}
export function Room({ id }: { id: string }) {
  const { lessons, puzzles } = useStore()
  const [index] = useLoad(loadIndex)
  const [guide] = useLoad(loadGuide)
  const r = ROOMS.find(x => x.id === id)
  if (!r) return <main className="plain"><h1>There is no such room</h1><Link className="btn" to="/rooms">See the floor plan</Link></main>
  const i = ROOMS.indexOf(r)
  const count = (t: string) => Object.values(index?.counts[t] ?? {}).reduce((a, b) => a + b, 0)
  return (
    <main className="plain">
      <div className="lead"><h1>{r.name}</h1><p>{r.line}.</p></div>
      <ul className="cards">{r.lessons.map(l => {
        const n = Math.min(lessons[l.id] ?? 0, l.steps.length)
        const f = face(l, guide)
        return <li key={l.id}><Link to={`/lesson/${l.id}`}>{f ? <Mini fen={f} /> : <div className="painting" data-tone={r.tone} style={{ background: 'var(--panel)' }}><Svg w={300} h={200} fit="xMidYMid meet" s={ART[r.id]} /></div>}
          <b>{l.name}</b><i>{l.line}. {n === l.steps.length ? 'Finished' : n ? `Step ${n + 1} of ${l.steps.length}` : plural(l.steps.length, 'step')}</i></Link></li>
      })}</ul>
      <section className="stack"><h2>Practise what this room teaches</h2>
        <ul className="themes">{r.themes.map(t => { const s = puzzles.themes[t]; return <li key={t}><Link to={`/puzzles/${t}`}>{themeName(t)}<span>{s ? `${Math.round((100 * s[0]) / s[1])}% right, ` : ''}{index ? count(t).toLocaleString('en') : ''}</span></Link></li> })}</ul>
      </section>
      <div className="row">{i > 0 && <Link className="btn mist" to={`/room/${ROOMS[i - 1].id}`}>Back to {ROOMS[i - 1].name}</Link>}{i < ROOMS.length - 1 && <Link className="btn mist" to={`/room/${ROOMS[i + 1].id}`}>On to {ROOMS[i + 1].name}</Link>}</div>
    </main>
  )
}
