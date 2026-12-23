import { useEffect, useMemo, useRef, useState } from 'react'
import { loadShots } from '../data.ts'
import type { ShotRow } from '../data.ts'
import { LEVELS, reply } from '../game/ask.ts'
import { LESSONS, lessonIndex } from '../game/lessons.ts'
import type { Step } from '../game/lessons.ts'
import { legalMoves, long, parseMove, play, short } from '../game/rules.ts'
import type { Move, Side } from '../game/rules.ts'
import { Link, go } from '../router.tsx'
import { tap } from '../sound.ts'
import { cardDone, finishStep, get, shotDone } from '../store.ts'
import { useGame } from '../useGame.ts'
import { Board } from '../ui/Board.tsx'
import type { Marks } from '../ui/Board.tsx'
import { useShot } from '../ui/Shot.tsx'
import { Patch, Table } from '../ui/bits.tsx'
import { useTell } from '../ui/useTell.ts'

export function Lesson({ id }: { id: string }) {
  const i = lessonIndex(id)
  const l = LESSONS[i]
  const [at, setAt] = useState(() => { const n = get().patches[id] ?? 0; return l && n < l.steps.length ? n : 0 })
  if (!l) return <main className="plain"><h1>There is no patch with that name</h1><Link className="pill" to="/quilt">See the quilt</Link></main>
  if (at >= l.steps.length) return <Sewn i={i} again={() => setAt(0)} />
  const next = () => { finishStep(id, at + 1); setAt(at + 1); window.scrollTo(0, 0) }
  return <StepView key={at} card={`l:${id}:${at}`} name={l.name} s={l.steps[at]} n={at} of={l.steps.length} next={next} back={at ? () => setAt(at - 1) : undefined} />
}
function Sewn({ i, again }: { i: number; again(): void }) {
  const next = LESSONS[i + 1]
  return (
    <main className="plain"><div className="split">
      <div style={{ width: '100%', maxWidth: 380 }}><Patch i={i} /></div>
      <div className="stack"><h1>{LESSONS[i].name} is sewn</h1><p>{next ? `Next is ${next.name}. ${next.line}` : 'That was the last patch.'}</p>
        <div className="row">{next && <button className="pill" onClick={() => go(`/lesson/${next.id}`)}>Start {next.name}</button>}<Link className="pill line" to="/quilt">See the quilt</Link></div>
        <button className="link" onClick={again}>Do this patch again</button></div>
    </div></main>
  )
}
interface Frame { card: string; name: string; n: number; of: number; next(): void; back?(): void }
function StepView({ s, ...f }: Frame & { s: Step }) {
  if (s.t === 'play') return <PlayStep s={s} {...f} />
  if (s.t === 'drill') return <DrillStep s={s} {...f} />
  return <BoardStep s={s} {...f} />
}
function Top({ name, n, of, h }: Frame & { h: string }) {
  return <><p className="soft">{name}, step {n + 1} of {of}</p><div className="progress" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} className={i <= n ? 'on' : ''} />)}</div><h1>{h}</h1></>
}
const Foot = ({ ok, next, back, children }: { ok: boolean; next(): void; back?(): void; children?: React.ReactNode }) => (
  <div className="foot row">{ok ? <button className="pill" autoFocus onClick={next}>Next</button> : children}{back && <button className="pill line" onClick={back}>Back</button>}{!ok && <button className="link" onClick={next}>Skip</button>}</div>
)

function BoardStep({ s, ...f }: Frame & { s: Exclude<Step, { t: 'play' | 'drill' }> }) {
  const [b, setB] = useState(s.b)
  const [last, setLast] = useState<Move | null>(null)
  const [ply, setPly] = useState(0)
  const [ok, setOk] = useState(s.t === 'read')
  const [note, setNote] = useState('')
  const [hits, setHits] = useState<number[]>([])
  const [rings, setRings] = useState<number[]>(s.rings ?? [])
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const line = s.t === 'move' ? s.line.split(' ') : []
  const yours = s.t !== 'read' && s.t !== 'pick' && !ok && (s.t !== 'move' || ply % 2 === 0)
  const moves = useMemo(() => (yours ? legalMoves(b, 1) : undefined), [b, yours])
  const tell = useTell(s, (_, how) => { if (s.t === 'move') cardDone(f.card, how) })
  const win = (text: string) => { setOk(true); setNote(text); setRings([]); tell.finish(); setTimeout(() => tap('good'), 250) }
  const no = (text: string) => { tap('bad'); setNote(text); setB(b.slice()) }
  const make = (m: Move) => { setB(play(b, m)); setLast(m); tap(m.caps.length ? 'jump' : 'step') }
  const onMove = (m: Move) => {
    setNote('')
    if (s.t === 'walk') {
      make(m)
      const end = m.path[m.path.length - 1]
      if (end === s.to) win(s.done)
      else if (!legalMoves(play(b, m), 1).length || end >= s.to) { setNote('It went past, and it cannot come back. Start again.'); timer.current = window.setTimeout(() => { setB(s.b.slice()); setLast(null) }, 1100) }
      return
    }
    if (s.t === 'safe') {
      if (legalMoves(play(b, m), -1).some(x => x.caps.length)) return no(`After ${short(m)} White can jump. ${s.hint}`)
      make(m)
      return win(s.done)
    }
    if (s.t !== 'move') return
    if (long(m) !== line[ply]) {
      if (!ply && s.or?.includes(long(m))) { make(m); return win(s.done) }
      tell.miss()
      return no(`${short(m)} is legal, but not the one. ${s.hint}`)
    }
    make(m)
    if (ply + 1 >= line.length) return win(s.done)
    setPly(ply + 1)
    const n = play(b, m)
    timer.current = window.setTimeout(() => {
      const r = parseMove(n, -1, line[ply + 1])!
      setB(play(n, r)); setLast(r); setPly(ply + 2); tap(r.caps.length ? 'jump' : 'step')
    }, 750)
  }
  const onSquare = (n: number) => {
    if (s.t !== 'pick' || ok) return
    if (!s.squares.includes(n)) { tap('bad'); return setNote(`That is ${n}. ${s.hint}`) }
    if (hits.includes(n)) return
    const all = [...hits, n]
    setHits(all); setNote(''); tap('step')
    if (all.length === s.squares.length) win(s.done)
  }
  const marks: Marks = {
    threads: s.threads,
    rings: [...rings, ...hits, ...(s.t === 'walk' && !ok ? [s.to] : [])].map(at => ({ at, colour: '#E5A62B' })),
  }
  return (
    <Table tone="linen" board={<Board b={b} last={last} moves={moves} onMove={onMove} onSquare={s.t === 'pick' ? onSquare : undefined} {...marks} />}>
      <Top {...f} h={s.h} />
      <p>{s.text}</p>
      {s.t !== 'read' && !ok && <p className="task">{s.task}</p>}
      <p className="verdict" role="status">{note}</p>
      <Foot ok={ok} next={f.next} back={f.back}>{'hint' in s && <button className="pill" onClick={() => { tell.hint(); setNote(s.hint); if (s.t === 'move') { const m = parseMove(b, 1, line[ply]); if (m) setRings([m.path[0]]) } }}>Hint</button>}</Foot>
    </Table>
  )
}

function PlayStep({ s, ...f }: Frame & { s: Extract<Step, { t: 'play' }> }) {
  const g = useGame(s.b)
  const level = LEVELS.find(l => l.id === s.level)!
  const crowned = s.goal === 'crown' && g.now.b.some(p => p === 2)
  const lost = !crowned && (g.over ? g.over.winner !== 1 : s.goal === 'crown' && g.now.b.some(p => p === -2))
  const ok = crowned || g.over?.winner === 1
  useEffect(() => {
    if (g.now.side > 0 || g.over || ok || lost) return
    let stale = false
    const t = setTimeout(() => reply(g.now.b, -1 as Side, level).then(m => { if (m && !stale) { tap(m.caps.length ? 'jump' : 'step'); g.add(m) } }), 450)
    return () => { stale = true; clearTimeout(t) }
  }, [g.now, g.over, ok, lost])
  useEffect(() => { if (ok) tap('good') }, [ok])
  return (
    <Table tone="linen" board={<Board b={g.now.b} last={g.now.move} moves={ok || lost || g.now.side < 0 ? undefined : g.moves} onMove={m => { tap(m.caps.length ? 'jump' : 'step'); g.add(m) }} />}>
      <Top {...f} h={s.h} />
      <p>{s.text}</p>
      {!ok && <p className="task">{s.task}</p>}
      <p className="verdict" role="status">{ok ? s.done : lost ? (g.over?.winner === 0 ? 'That is a draw. Try another way in.' : s.goal === 'crown' && !g.over ? 'White got there first. Try again.' : 'White won this one. Try again.') : ''}</p>
      <Foot ok={ok} next={f.next} back={f.back}><button className="pill" disabled={g.plies.length < 2} onClick={() => g.reset(s.b)}>Start over</button><button className="pill line" disabled={g.plies.length < 3} onClick={() => g.back(g.now.side > 0 ? 2 : 1)}>Take back</button></Foot>
    </Table>
  )
}

function DrillStep({ s, ...f }: Frame & { s: Extract<Step, { t: 'drill' }> }) {
  const [rows, setRows] = useState<ShotRow[] | null>(null)
  const [i, setI] = useState(0)
  const [failed, setFailed] = useState(false)
  const load = () => {
    setFailed(false)
    loadShots().then(all => {
      const w = s.want
      const h = get().shots.solved
      const fit = all.filter(r => (!w.gives || r.gives === w.gives) && (!w.takes || r.takes === w.takes) && (!w.min || r.rating >= w.min) && (!w.max || r.rating <= w.max) && (!w.trap || r.opening) && (!w.crowns || r.crowns))
      const fresh = fit.filter(r => !h[r.id])
      const from = fresh.length >= s.n ? fresh : fit
      // One from each slice of the range, so the set climbs.
      setRows(Array.from({ length: s.n }, (_, k) => from[Math.floor(((k + Math.random()) / s.n) * from.length)]))
    }, () => setFailed(true))
  }
  useEffect(load, [])
  const g = useShot(rows?.[i] ?? null, (r, how) => shotDone(r.id, r.rating, how, !!r.opening))
  const end = i === s.n - 1 && g.state !== 'try'
  return (
    <Table tone="linen" board={<Board b={g.ready ? g.b : s.b} last={g.last} moves={g.moves} onMove={g.onMove} {...g.marks} />}>
      <Top {...f} h={s.h} />
      <p>{s.text}</p>
      <p className="task">{s.task}</p>
      <p className="soft">Position {i + 1} of {s.n}</p>
      <p className="verdict" role="status">{failed ? 'The positions did not load. Check your connection.' : g.note || (g.state === 'won' ? 'That is the shot.' : '')}</p>
      <Foot ok={end} next={f.next} back={f.back}>{failed ? <button className="pill" onClick={load}>Try again</button> : g.state === 'try' ? <><button className="pill" disabled={!rows} onClick={g.hint}>Hint</button><button className="pill line" disabled={!rows} onClick={g.show}>Show me</button></> : <button className="pill" autoFocus onClick={() => setI(i + 1)}>Next position</button>}</Foot>
    </Table>
  )
}
