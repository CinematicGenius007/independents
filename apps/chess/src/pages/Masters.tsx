import { useEffect, useMemo, useState } from 'react'
import { painting } from '../art/paint.ts'
import { loadMasters, person } from '../data.ts'
import type { MasterGame } from '../data.ts'
import { plies } from '../game/line.ts'
import { MATES } from '../game/mates.ts'
import { moment, moments } from '../game/moments.ts'
import { motifs } from '../game/see.ts'
import type { Motif } from '../game/see.ts'
import { Link } from '../router.tsx'
import { tap } from '../sound.ts'
import { Board } from '../ui/Board.tsx'
import { Moves, Painting, Stepper, Table, plural, savePicture } from '../ui/bits.tsx'
import { useLoad } from '../ui/useLoad.ts'

const PER = 24
const heroOf = (g: MasterGame) => (g.result === -1 ? 'b' : 'w') as 'w' | 'b'
/** The Opera, Immortal and Evergreen games keep the grounds they were designed with. */
const groundOf = (i: number) => ({ 0: 1, 1: 2, 2: 0 } as Record<number, number>)[i]
export function Masters({ id }: { id: string }) {
  const [m, failed, again] = useLoad(loadMasters)
  if (failed) return <main className="plain"><h1>The games did not load</h1><p>Check your connection.</p><button className="btn" onClick={again}>Try again</button></main>
  if (!m) return <main className="plain" aria-busy="true"><h1>Hanging the paintings</h1></main>
  const g = id ? (id[0] === 'm' ? m.mates[+id.slice(1)] : m.famous[+id]) : null
  if (g) return <Replay key={id} id={id} g={g} ground={id[0] === 'm' ? undefined : groundOf(+id)} />
  return <Gallery famous={m.famous} mates={m.mates} />
}
function Gallery({ famous, mates }: { famous: MasterGame[]; mates: MasterGame[] }) {
  const [kind, setKind] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const names = useMemo(() => { const n = new Map<string, number>(); for (const g of mates) n.set(g.mate!, (n.get(g.mate!) ?? 0) + 1); return [...n].map(([id, c]) => ({ id, c, name: MATES.find(m => m.id === id)?.name ?? id })).sort((a, b) => b.c - a.c) }, [mates])
  const list = useMemo(() => mates.map((g, i) => ({ g, i })).filter(({ g }) => (!kind || g.mate === kind) && (!q || `${person(g.white)} ${person(g.black)} ${g.year} ${g.event}`.toLowerCase().includes(q.toLowerCase()))), [mates, kind, q])
  return (
    <main className="plain">
      <div className="lead"><h1>The masters</h1><p>Every painting is one real game. Each line follows one of the winner’s pieces to where it ended. The disc is the other king.</p></div>
      <ul className="cards big-cards">{famous.map((g, i) => <li key={g.title}><Link to={`/masters/${i}`}><Painting moves={g.moves} hero={heroOf(g)} ground={groundOf(i)} title={`${g.title} as a painting`} /><b>{g.title}</b><i>{person(g.white)} against {person(g.black)}, {g.year}</i></Link></li>)}</ul>
      <section className="stack" style={{ marginTop: 28 }}><h2>{mates.length.toLocaleString('en')} more that ended in mate</h2>
        <div className="row" style={{ alignItems: 'end', gap: 18 }}>
          <label className="field" style={{ width: 300 }}>Kind of mate<select value={kind} onChange={e => { setKind(e.target.value); setPage(1) }}><option value="">All</option>{names.map(n => <option key={n.id} value={n.id}>{n.name}, {n.c}</option>)}</select></label>
          <label className="field" style={{ width: 300 }}>Player, place or year<input type="search" value={q} onChange={e => { setQ(e.target.value); setPage(1) }} placeholder="Tal" /></label>
        </div>
        <p className="soft" role="status">{plural(list.length, 'game')}</p>
        <ul className="cards">{list.slice(0, page * PER).map(({ g, i }) => <li key={i}><Link to={`/masters/m${i}`}><Painting moves={g.moves} hero={heroOf(g)} /><b>{person(g.white)} against {person(g.black)}</b><i>{MATES.find(m => m.id === g.mate)?.name}, {g.year}</i></Link></li>)}</ul>
        {list.length > page * PER && <button className="btn mist" onClick={() => setPage(page + 1)}>Show {Math.min(PER, list.length - page * PER)} more</button>}
      </section>
    </main>
  )
}
const WORTH: Partial<Record<Motif, string>> = { mate: 'Checkmate.', 'double-check': 'Double check.', 'discovered-check': 'A discovered check.', 'discovered-attack': 'It opens a line behind it.', fork: 'A fork.', pin: 'A pin.', skewer: 'A skewer.', sacrifice: 'A sacrifice.', promotion: 'A new piece.', removes: 'It takes a defender.', castles: 'The king goes to safety.' }
function Replay({ id, g, ground }: { id: string; g: MasterGame; ground?: number }) {
  const [at, setAt] = useState(0)
  const [auto, setAuto] = useState(false)
  const all = useMemo(() => plies(g.moves), [g])
  const hero = heroOf(g)
  const n = all.length - 1
  useEffect(() => {
    if (!auto) return
    if (at >= n) return setAuto(false)
    const t = setTimeout(() => { tap(all[at + 1].move!.captured ? 'jump' : 'step'); setAt(at + 1) }, 900)
    return () => clearTimeout(t)
  }, [auto, at, n, all])
  const now = all[at]
  const says = useMemo(() => (at ? motifs(all[at - 1].fen, now.move!.san).map(m => WORTH[m]).filter(Boolean).slice(0, 2).join(' ') : ''), [at, all, now])
  const seen = useMemo(() => moments(all.slice(1).map(p => p.move), true), [all])
  const mate = MATES.find(m => m.id === g.mate)
  const link = `/study?master=${id}&at=${at}`
  return (
    <Table above={<span>{person(hero === 'w' ? g.black : g.white)}</span>} below={<><span>{person(hero === 'w' ? g.white : g.black)}</span><span className="soft">{g.result === 0 ? 'Draw' : 'Won'}</span></>} board={<Board fen={now.fen} last={now.move} say={moment(now.move, true)} flip={hero === 'b'} />}>
      <p className="soft"><Link to="/masters">All games</Link></p>
      <h1>{g.note ? g.title : `${person(g.white).split(' ').pop()} against ${person(g.black).split(' ').pop()}`}</h1>
      <p>{g.note || (mate ? `${mate.name}. ${mate.text}` : '')} <span className="soft">{person(g.white)} against {person(g.black)}, {g.event ? `${g.event}, ` : ''}{g.year}.</span></p>
      <div style={{ width: '100%', maxWidth: 380 }}><Painting moves={g.moves} hero={hero} ground={ground} n={at || (auto ? 0 : undefined)} title="The game as a painting, up to this move" /></div>
      <p className="verdict" role="status">{at ? `${now.move!.san}. ${says}` : ''}</p>
      <Stepper at={at} n={n} set={v => { setAuto(false); setAt(v) }} />
      <div className="row"><button className="btn" onClick={() => { if (!auto && at >= n) setAt(0); setAuto(!auto) }}>{auto ? 'Pause' : 'Play it through'}</button><Link className="btn mist" to={link}>Study it</Link><button className="btn mist" onClick={() => savePicture(painting(g.moves, { hero, ground }), g.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}>Save the painting</button></div>
      <Moves list={g.moves} seen={seen} at={at} onPick={v => { setAuto(false); setAt(v) }} />
    </Table>
  )
}
