import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { hash } from '../art/paint.ts'
import { loadGuide, loadMasters } from '../data.ts'
import type { MasterGame, Puzzle } from '../data.ts'
import { at, grid, hits, name, reach } from '../game/grid.ts'
import type { Grid } from '../game/grid.ts'
import { LESSONS, lessonAt } from '../game/lessons.ts'
import type { Step } from '../game/lessons.ts'
import { START, legal, number, plies, turnOf, uci } from '../game/line.ts'
import type { Ply } from '../game/line.ts'
import { MATES, mateNames } from '../game/mates.ts'
import { NAMES } from '../game/names.ts'
import { see } from '../game/see.ts'
import { Link, go } from '../router.tsx'
import { tap } from '../sound.ts'
import { cardDone, finishStep, get } from '../store.ts'
import { Board } from '../ui/Board.tsx'
import { sightMarks } from '../ui/Sights.tsx'
import { calm, Plate, Table, plural } from '../ui/bits.tsx'
import type { Tone } from '../ui/bits.tsx'
import { nextPuzzle, record } from '../ui/pick.ts'
import { usePlayOut } from '../ui/usePlayOut.ts'
import { usePuzzle } from '../ui/usePuzzle.ts'
import { useTell } from '../ui/useTell.ts'

const BLUE = '#2B35B8'
const RED = '#EF5034'
const PIECES = ['p', 'r', 'b', 'n', 'q', 'k'] as const

export function Lesson({ id }: { id: string }) {
  const i = lessonAt(id)
  const l = LESSONS[i]
  const [n, setN] = useState(() => { const d = get().lessons[id] ?? 0; return l && d < l.steps.length ? d : 0 })
  if (!l) return <main className="plain"><h1>There is no lesson with that name</h1><Link className="btn" to="/rooms">See the rooms</Link></main>
  if (n >= l.steps.length) return <Done i={i} again={() => setN(0)} />
  const next = () => { finishStep(id, n + 1); setN(n + 1); window.scrollTo(0, 0) }
  return <StepView key={n} s={l.steps[n]} f={{ key: `l:${l.id}:${n}`, name: l.name, room: l.room.id, tone: l.room.tone, n, of: l.steps.length, next, back: n ? () => setN(n - 1) : undefined }} />
}
function Done({ i, again }: { i: number; again(): void }) {
  const l = LESSONS[i]
  const next = LESSONS[i + 1]
  const moved = next && next.room.id !== l.room.id
  return (
    <main className="plain"><div className="split">
      <div style={{ width: '100%', maxWidth: 420 }}><Plate t={PIECES[hash(l.id) % 6]} /></div>
      <div className="stack"><h1>{l.name}, done</h1>
        <p>{!next ? 'That was the last lesson. The puzzles, the masters and the engine do not end.' : moved ? `That finishes ${l.room.name}. The next room is ${next.room.name}: ${next.room.line.toLowerCase()}.` : `Next is ${next.name}: ${next.line.toLowerCase()}.`}</p>
        <div className="row">{next && <button className="btn" onClick={() => go(`/lesson/${next.id}`)}>Start {next.name}</button>}<Link className="btn mist" to={`/room/${l.room.id}`}>Practise in this room</Link></div>
        <button className="link" onClick={again}>Do this lesson again</button></div>
    </div></main>
  )
}
interface Frame { key: string; name: string; room: string; tone: Tone; n: number; of: number; next(): void; back?(): void }
type Is<K extends Step['t']> = Extract<Step, { t: K }>
function StepView({ s, f }: { s: Step; f: Frame }) {
  switch (s.t) {
    case 'read': case 'ask': case 'pick': return <Look s={s} f={f} />
    case 'move': return <Line s={s} f={f} />
    case 'walk': return <Walk s={s} f={f} />
    case 'play': return <PlayStep s={s} f={f} />
    case 'drill': return <Drill s={s} f={f} />
    case 'spot': return <Spot s={s} f={f} />
    case 'name': return <Name s={s} f={f} />
    case 'guess': return <Guess s={s} f={f} />
  }
}
/** The text side of every step. */
function Say({ s, f, task, note, ok, more, children, who }: { s: Step; f: Frame; task?: string; note?: string; ok: boolean; more?: ReactNode; children?: ReactNode; who?: ReactNode }) {
  return <>
    <p className="soft"><Link to={`/room/${f.room}`}>{f.name}</Link>, step {f.n + 1} of {f.of}</p>
    <div className="progress" aria-hidden="true">{Array.from({ length: f.of }, (_, i) => <i key={i} className={i <= f.n ? 'on' : ''} />)}</div>
    <h1>{s.h}</h1><p>{s.text}</p>{who}
    {task && !ok && <p className="task">{task}</p>}
    {children}
    <p className="verdict" role="status">{note}</p>
    <div className="foot row">{ok ? <button className="btn" ref={calm} onClick={f.next}>Next</button> : more}{f.back && <button className="btn mist" onClick={f.back}>Back</button>}{!ok && <button className="link" onClick={f.next}>Skip</button>}</div>
  </>
}

function Look({ s, f }: { s: Is<'read' | 'ask' | 'pick'>; f: Frame }) {
  const [ok, setOk] = useState(s.t === 'read')
  const [note, setNote] = useState('')
  const [hit, setHit] = useState<string[]>([])
  const onSquare = (q: string) => {
    if (s.t !== 'pick' || ok) return
    if (!s.squares.includes(q)) { tap('bad'); return setNote(`That is ${q}. ${s.hint}`) }
    if (hit.includes(q)) return
    const all = [...hit, q]
    setHit(all); setNote(''); tap('step')
    if (all.length === s.squares.length) { setOk(true); setNote(s.done); tap('good') }
  }
  const answer = (i: number) => {
    if (s.t !== 'ask' || ok) return
    if (i === s.ok) { setOk(true); setNote(s.done); tap('good') } else { tap('bad'); setNote('Not that one. Look at the board again.') }
  }
  return (
    <Table tone={f.tone} board={<Board fen={s.fen} strokes={s.strokes} rings={[...(s.rings ?? []).map(q => ({ at: q, c: BLUE })), ...hit.map(q => ({ at: q, c: BLUE }))]} onSquare={s.t === 'pick' ? onSquare : undefined} />}>
      <Say s={s} f={f} ok={ok} note={note} task={s.t === 'pick' ? s.task : s.t === 'ask' ? s.q : undefined}>
        {s.t === 'ask' && <div className="answers">{s.options.map((o, i) => <button key={o} disabled={ok} data-ok={ok && i === s.ok ? '' : undefined} onClick={() => answer(i)}>{o}</button>)}</div>}
      </Say>
    </Table>
  )
}

function Line({ s, f }: { s: Is<'move'>; f: Frame }) {
  const from = useMemo(() => { const p = plies(s.after?.split(' ') ?? [], s.fen ?? START); return p[p.length - 1] }, [s])
  const all = useMemo(() => plies(s.line.split(' '), from.fen), [s, from])
  const you = turnOf(from.fen)
  const [now, setNow] = useState<Ply>(from)
  const [k, setK] = useState(0)
  const [ok, setOk] = useState(false)
  const [note, setNote] = useState('')
  const [ring, setRing] = useState('')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const moves = useMemo(() => (!ok && k % 2 === 0 ? legal(now.fen) : undefined), [ok, k, now])
  const tell = useTell(s, (_, how) => cardDone(f.key, how))
  const win = () => { setOk(true); setNote(s.done); tell.finish(); setTimeout(() => tap('good'), 250) }
  const onMove = (u: string) => {
    const m = moves!.find(x => uci(x) === u)!
    const want = all[k + 1].move!
    if (u !== uci(want)) {
      if (!k && s.or?.includes(m.san)) { setNow({ fen: m.after, move: m }); return win() }
      if (!s.book) tell.miss()
      tap('bad'); setRing('')
      return setNote(s.book ? `${m.san} can be played, but this opening goes another way. ${s.hint}` : `${m.san} is legal, but not the one. ${s.hint}`)
    }
    setNote(''); setRing(''); setNow(all[k + 1]); tap(m.captured ? 'jump' : 'step')
    if (k + 2 >= all.length) return win()
    setK(k + 1)
    timer.current = window.setTimeout(() => { setNow(all[k + 2]); setK(k + 2); tap(all[k + 2].move!.captured ? 'jump' : 'step') }, 650)
  }
  const goes = all.length > 2 ? `Move ${Math.min(Math.floor(k / 2) + 1, all.length / 2)} of ${all.length / 2}` : ''
  return (
    <Table tone={f.tone} board={<Board fen={now.fen} last={now.move} flip={you === 'b'} moves={moves} onMove={onMove} strokes={k ? undefined : s.strokes} rings={ring ? [{ at: ring, c: BLUE }] : (k ? [] : s.rings ?? []).map(q => ({ at: q, c: BLUE }))} />}>
      <Say s={s} f={f} ok={ok} note={note} task={s.task} who={goes && !ok ? <p className="soft">{goes}</p> : undefined}
        more={<button className="btn" onClick={() => { const w = all[k + 1]?.move; if (w && k % 2 === 0) { tell.hint(); if (ring) setNote(`${w.san}.`); else { setNote(s.hint); setRing(w.from) } } }}>Hint</button>} />
    </Table>
  )
}

const toFen = (g: Grid) => {
  let s = ''
  for (let r = 7; r >= 0; r--) {
    let gap = 0
    for (let c = 0; c < 8; c++) { const p = g[r * 8 + c]; if (!p) gap++; else { s += (gap || '') + (p.c === 'w' ? p.t.toUpperCase() : p.t); gap = 0 } }
    s += (gap || '') + (r ? '/' : '')
  }
  return `${s} w - - 0 1`
}
function Walk({ s, f }: { s: Is<'walk'>; f: Frame }) {
  const [fen, setFen] = useState(s.fen)
  const [q, setQ] = useState(s.from)
  const [last, setLast] = useState<{ from: string; to: string } | null>(null)
  const [left, setLeft] = useState(s.goals)
  const [count, setCount] = useState(0)
  const [note, setNote] = useState('')
  const [ring, setRing] = useState<string[]>([])
  const ok = !left.length
  const moves = useMemo(() => { if (ok) return undefined; const g = grid(fen); return reach(g, at(q)).filter(t => !g[t]).map(t => ({ from: q, to: name(t) })) }, [fen, q, ok])
  const onMove = (u: string) => {
    const to = u.slice(2, 4)
    const g = grid(fen)
    g[at(to)] = g[at(q)]; g[at(q)] = null
    const by = s.quiet ? hits(g, at(to), 'b') : []
    if (by.length) { tap('bad'); setRing(by.map(name)); return setNote(`${to} is covered. You would be taken there.`) }
    setRing([]); setFen(toFen(g)); setLast({ from: q, to }); setQ(to); setCount(count + 1)
    const rest = left.filter(x => x !== to)
    setLeft(rest)
    tap(rest.length ? 'step' : 'good')
    setNote(rest.length ? '' : `${s.done} You needed ${plural(count + 1, 'move')}.`)
  }
  return (
    <Table tone={f.tone} board={<Board fen={fen} last={last} moves={moves} onMove={onMove} goals={left} rings={ring.map(r => ({ at: r, c: RED }))} />}>
      <Say s={s} f={f} ok={ok} note={note} task={s.task} more={<button className="btn" disabled={!count} onClick={() => { setFen(s.fen); setQ(s.from); setLast(null); setLeft(s.goals); setCount(0); setNote(''); setRing([]) }}>Start over</button>} />
    </Table>
  )
}

function PlayStep({ s, f }: { s: Is<'play'>; f: Frame }) {
  const g = usePlayOut(s.fen, s.goal)
  return (
    <Table tone={f.tone} board={<Board fen={g.fen} last={g.last} flip={g.you === 'b'} moves={g.moves} onMove={g.onMove} />}>
      <Say s={s} f={f} ok={g.won} task={s.task} note={g.won ? s.done : g.lost ? `${g.why} Try again.` : g.stuck ? 'The engine could not load. Check your connection and start over.' : s.goal === 'draw' && g.started ? `Hold for ${plural(g.left, 'more move', 'more moves')}.` : ''}
        more={<><button className="btn" disabled={!g.started} onClick={g.again}>Start over</button><button className="btn mist" disabled={!g.started} onClick={g.back}>Take back</button></>} />
    </Table>
  )
}

function Drill({ s, f }: { s: Is<'drill'>; f: Frame }) {
  const [p, setP] = useState<Puzzle | null>(null)
  const [i, setI] = useState(0)
  const [failed, setFailed] = useState(false)
  const used = useRef(new Set<string>())
  const load = (k: number) => {
    setFailed(false); setI(k)
    nextPuzzle(s.themes[k % s.themes.length], s.min + ((s.max - s.min) * (k + 0.5)) / s.n, used.current, [s.min, s.max]).then(x => { if (!x) return setFailed(true); used.current.add(x.id); setP(x) }, () => setFailed(true))
  }
  useEffect(() => load(0), [])
  const g = usePuzzle(p, (x, how) => record(x, how))
  const over = g.state === 'won' || g.state === 'shown'
  return (
    <Table tone={f.tone} above={<span className="soft">{p ? `Difficulty ${p.rating}` : ''}</span>} board={<Board fen={g.fen || EMPTY} last={g.last} flip={g.you === 'b'} moves={g.moves} onMove={g.onMove} {...g.marks} />}>
      <Say s={s} f={f} ok={over && i === s.n - 1} task={`Position ${i + 1} of ${s.n}. ${g.you === 'w' ? 'White' : 'Black'} to play.`}
        note={failed ? 'The positions did not load. Check your connection.' : g.note || (g.state === 'won' ? g.names.length ? `Yes. ${g.names[0]}.` : 'Yes, that is it.' : g.state === 'shown' ? 'This is how it goes.' : '')}
        more={failed ? <button className="btn" onClick={() => load(i)}>Try again</button> : over ? <button className="btn" ref={calm} onClick={() => load(i + 1)}>Next position</button> : <><button className="btn" disabled={!p} onClick={g.hint}>Hint</button><button className="btn mist" disabled={!p} onClick={g.show}>Show me</button></>} />
    </Table>
  )
}
const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1'

const shuffle = <V,>(l: V[]) => l.map(v => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(x => x[1])
function Spot({ s, f }: { s: Is<'spot'>; f: Frame }) {
  const [rows, setRows] = useState<[string, string][] | null>(null)
  const [failed, setFailed] = useState(false)
  const [i, setI] = useState(0)
  const [miss, setMiss] = useState<string[]>([])
  const [found, setFound] = useState(false)
  const load = () => { setFailed(false); loadGuide().then(g => setRows(shuffle(g[s.id]).slice(0, s.n)), () => setFailed(true)) }
  useEffect(load, [])
  const row = rows?.[i]
  const sights = useMemo(() => (row ? see(row[0]).filter(x => x.id === s.id) : []), [row, s.id])
  const shown = found || miss.length >= 3
  const onSquare = (q: string) => {
    if (shown || !row) return
    if (sights.some(x => x.squares.includes(at(q)) || x.more?.includes(at(q)))) { tap('good'); return setFound(true) }
    tap('bad'); setMiss([...miss, q])
  }
  const x = sights[0]
  return (
    <Table tone={f.tone} above={<span className="soft">{row?.[1]}</span>} board={<Board fen={row?.[0] ?? EMPTY} onSquare={shown ? undefined : onSquare} {...(shown && x ? sightMarks(x, BLUE) : { rings: miss.map(q => ({ at: q, c: RED })) })} />}>
      <Say s={s} f={f} ok={shown && !!rows && i === rows.length - 1} task={`Position ${i + 1} of ${rows?.length ?? s.n}. Tap the square.`}
        note={failed ? 'The positions did not load. Check your connection.' : shown ? `${found ? 'Yes.' : 'It is ringed now.'} ${x?.text ?? ''}` : miss.length ? `Not there. ${3 - miss.length === 1 ? 'One more try.' : 'Look again.'}` : ''}
        more={failed ? <button className="btn" onClick={load}>Try again</button> : shown ? <button className="btn" ref={calm} onClick={() => { setI(i + 1); setMiss([]); setFound(false) }}>Next position</button> : <button className="btn mist" disabled={!rows} onClick={() => setMiss(['a1', 'a1', 'a1'])}>Show me</button>} />
    </Table>
  )
}

const title = (id: string) => MATES.find(m => m.id === id)?.name ?? NAMES[id as keyof typeof NAMES]?.[1] ?? id
const meaning = (id: string) => MATES.find(m => m.id === id)?.text ?? NAMES[id as keyof typeof NAMES]?.[2] ?? ''
function Name({ s, f }: { s: Is<'name'>; f: Frame }) {
  const [rows, setRows] = useState<{ fen: string; from: string; id: string; options: string[] }[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [i, setI] = useState(0)
  const [wrong, setWrong] = useState<string[]>([])
  const [ok, setOk] = useState(false)
  const load = () => {
    setFailed(false)
    loadGuide().then(g => setRows(shuffle(s.ids).slice(0, s.n).map(id => {
      const [fen, from] = shuffle(g[id])[0]
      const also = new Set<string>([...mateNames(fen).map(m => m.id), ...see(fen).map(x => x.id)])
      return { fen, from, id, options: shuffle([id, ...shuffle(s.ids.filter(x => x !== id && !also.has(x))).slice(0, 3)]) }
    })), () => setFailed(true))
  }
  useEffect(load, [])
  const row = rows?.[i]
  return (
    <Table tone={f.tone} above={<span className="soft">{row?.from}</span>} board={<Board fen={row?.fen ?? EMPTY} />}>
      <Say s={s} f={f} ok={ok && i === rows!.length - 1} task={`Position ${i + 1} of ${rows?.length ?? s.n}. What is it called?`} note={failed ? 'The positions did not load. Check your connection.' : ok ? meaning(row!.id) : wrong.length ? 'Not that one.' : ''}
        more={failed ? <button className="btn" onClick={load}>Try again</button> : ok ? <button className="btn" ref={calm} onClick={() => { setI(i + 1); setOk(false); setWrong([]) }}>Next position</button> : undefined}>
        <div className="answers">{row?.options.map(o => <button key={o} disabled={ok || wrong.includes(o)} data-ok={ok && o === row.id ? '' : undefined} onClick={() => { if (o === row.id) { setOk(true); tap('good') } else { setWrong([...wrong, o]); tap('bad') } }}>{title(o)}</button>)}</div>
      </Say>
    </Table>
  )
}

function Guess({ s, f }: { s: Is<'guess'>; f: Frame }) {
  const [game, setGame] = useState<MasterGame | null>(null)
  const [failed, setFailed] = useState(false)
  const load = () => { setFailed(false); loadMasters().then(m => setGame(m.famous.find(g => g.title === s.game) ?? null), () => setFailed(true)) }
  useEffect(load, [])
  if (!game) return <Table tone={f.tone} board={<Board fen={START} flip={s.from % 2 === 1} />}><Say s={s} f={f} ok={false} note={failed ? 'The game did not load. Check your connection.' : ''} more={failed ? <button className="btn" onClick={load}>Try again</button> : undefined} /></Table>
  return <Guessing s={s} f={f} game={game} />
}
function Guessing({ s, f, game }: { s: Is<'guess'>; f: Frame; game: MasterGame }) {
  const all = useMemo(() => plies(game.moves), [game])
  const you = s.from % 2 ? 'b' : 'w'
  const who = (you === 'w' ? game.white : game.black).split(',')[0]
  const [k, setK] = useState(s.from)
  const [miss, setMiss] = useState(0)
  const [note, setNote] = useState('')
  const [first, setFirst] = useState(0)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const ok = k >= s.to
  const mine = !ok && (k - s.from) % 2 === 0
  const moves = useMemo(() => (mine ? legal(all[k].fen) : undefined), [mine, k, all])
  const total = (s.to - s.from + 1) / 2
  const play = (clean: boolean) => {
    const m = all[k + 1].move!
    setNote(clean ? '' : `${who} played ${m.san}.`); setMiss(0); setK(k + 1); tap(m.captured ? 'jump' : 'step')
    if (clean && !miss) setFirst(n => n + 1)
    if (k + 1 >= s.to) return void setTimeout(() => tap('good'), 250)
    timer.current = window.setTimeout(() => { setK(k + 2); tap(all[k + 2].move!.captured ? 'jump' : 'step') }, 700)
  }
  const onMove = (u: string) => {
    const want = all[k + 1].move!
    if (u === uci(want) || (want.san.endsWith('#') && plies([u], all[k].fen)[1]?.move?.san.endsWith('#'))) return play(true)
    tap('bad'); setMiss(miss + 1)
    const san = plies([u], all[k].fen)[1].move!.san
    setNote(miss ? `${san} is not it either. The ringed piece moves.` : `${san} is not what ${who} chose. Try once more.`)
  }
  const want = all[k + 1]?.move
  return (
    <Table tone={f.tone} above={<span>{(you === 'w' ? game.black : game.white).split(',').reverse().join(' ').trim()}</span>} below={<span>You, as {(you === 'w' ? game.white : game.black).split(',').reverse().join(' ').trim()}</span>}
      board={<Board fen={all[k].fen} last={all[k].move} flip={you === 'b'} moves={moves} onMove={onMove} rings={miss > 1 && want ? [{ at: want.from, c: BLUE }] : undefined} />}>
      <Say s={s} f={f} ok={ok} task={`${number(k)} What do you play?`} note={ok ? `${s.done} You found ${first} of ${total} at the first try.` : note}
        more={<button className="btn" disabled={!mine} onClick={() => play(false)}>Show the move</button>} />
    </Table>
  )
}
