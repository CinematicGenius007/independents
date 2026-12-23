import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { stage, when } from '../cards.ts'
import type { How, Pick, Plan } from '../cards.ts'
import { loadExplorer, loadOpenings, nextMoves, openingName } from '../data.ts'
import type { Puzzle } from '../data.ts'
import { search } from '../engine.ts'
import { ENDINGS } from '../game/endings.ts'
import type { Ending } from '../game/endings.ts'
import { START, epd, plies, say, turnOf } from '../game/line.ts'
import { LEVELS, TOPICS } from '../plan.ts'
import type { Topic } from '../plan.ts'
import { count, countKind, countPuzzles, due, freshLeft, freshPuzzle, lessonStep, linesFor, nextDue, readNote, session, sideOf } from '../practice.ts'
import type { Item, Line, Tally } from '../practice.ts'
import { Link } from '../router.tsx'
import { cardDone, dropCard, endingDone, get, likelyLevel, setPlan, tally, useStore } from '../store.ts'
import { sync } from '../sync.ts'
import { Board } from '../ui/Board.tsx'
import { Choice, Moves, Table, calm, plural } from '../ui/bits.tsx'
import { puzzleById, record } from '../ui/pick.ts'
import { useLoad } from '../ui/useLoad.ts'
import { usePlayOut } from '../ui/usePlayOut.ts'
import { usePuzzle } from '../ui/usePuzzle.ts'
import { useRecall } from '../ui/useRecall.ts'
import type { Drill } from '../ui/useRecall.ts'
import { useTell } from '../ui/useTell.ts'
import { FAMOUS } from './Openings.tsx'

export function Practice() {
  const { plan } = useStore()
  const [edit, setEdit] = useState(false)
  const [items, setItems] = useState<Item[] | null>(null)
  const [state, setState] = useState<'' | 'load' | 'bad'>('')
  const start = (more = 0) => { setState('load'); session(more).then(l => { setState(''); setEdit(false); setItems(l); window.scrollTo(0, 0) }, () => setState('bad')) }
  if (items?.length) return <Run items={items} leave={() => { setItems(null); window.scrollTo(0, 0) }} />
  if (!plan || edit) return <Setup busy={state === 'load'} bad={state === 'bad'} first={!plan} done={() => (plan ? setEdit(false) : start())} />
  return <Overview state={state} start={start} edit={() => setEdit(true)} plan={plan} />
}

/* Setting up */
function Setup({ first, busy, bad, done }: { first: boolean; busy: boolean; bad: boolean; done(): void }) {
  const store = useStore()
  const was = useRef(store.plan).current
  const [level, setLevel] = useState(was?.level ?? likelyLevel())
  const [topics, setTopics] = useState<Topic[]>(was?.topics ?? ['tactics', 'patterns'])
  const [openings, setOpenings] = useState<Pick[]>(was?.openings ?? [])
  const [fresh, setFresh] = useState(was?.fresh ?? 5)
  const [o, failed, again] = useLoad(loadOpenings)
  const waiting = due(store).length
  const famous = useMemo(() => FAMOUS.flatMap(n => { const l = o?.lines.find(r => r[1] === n); return l ? [{ name: n, line: l[2], side: sideOf(n) } as Pick] : [] }), [o])
  const chips = [...famous, ...openings.filter(p => !famous.some(f => f.name === p.name && f.side === p.side))]
  const has = (p: Pick) => openings.some(x => x.name === p.name && x.side === p.side)
  const flip = <V,>(l: V[], v: V) => (l.includes(v) ? l.filter(x => x !== v) : [...l, v])
  const empty = topics.includes('openings') && !openings.length
  return (
    <main className="plain">
      <div className="lead"><h1>{first ? 'What do you want to learn?' : 'Change what you learn'}</h1><p>Every day you get a few new positions, and the ones you have met come back. What you miss returns tomorrow. What you know waits longer each time, until you have it for good.</p></div>
      {first && waiting > 0 && <p className="soft">{plural(waiting, 'position')} from what you have done here {waiting === 1 ? 'is' : 'are'} already waiting.</p>}
      <div className="stack" style={{ gap: 10 }}><Choice label="Where you start" value={level} options={LEVELS} onChange={setLevel} /><p className="soft">{LEVELS.find(l => l.id === level)!.text} Puzzles begin at {LEVELS.find(l => l.id === level)!.rating} and follow you from there.{level === 'new' ? <> Do the <Link to="/room/board">first lessons</Link> too. What you play in them comes back here.</> : ''}</p></div>
      <fieldset className="picks"><legend>What to work on</legend><div>{TOPICS.map(t => <button key={t.id} type="button" aria-pressed={topics.includes(t.id)} style={{ '--c': t.colour } as React.CSSProperties} onClick={() => setTopics(TOPICS.map(x => x.id).filter(x => flip(topics, t.id).includes(x)))}><b>{t.name}</b>{t.text}</button>)}</div></fieldset>
      {topics.includes('openings') && <div className="stack" style={{ gap: 10 }}><h3>Which openings</h3>
        {failed ? <p className="notice">The openings did not load. <button className="link" onClick={again}>Try again</button></p> : <div className="row">{chips.map(p => <button key={p.name + p.side} type="button" className="chip" aria-pressed={has(p)} onClick={() => setOpenings(has(p) ? openings.filter(x => !(x.name === p.name && x.side === p.side)) : [...openings, p])}>{p.name}, {p.side === 'w' ? 'White' : 'Black'}</button>)}</div>}
        <p className="soft">Two or three are plenty. To learn any of the 3,865 others, find it under <Link to="/openings">Openings</Link> and tap Learn it.</p></div>}
      <Choice label="New ones each day" value={String(fresh)} options={[{ id: '5', name: '5' }, { id: '10', name: '10' }, { id: '15', name: '15' }]} onChange={v => setFresh(+v)} />
      {bad && <p className="notice" role="status">The positions did not load. Check your connection and try again.</p>}
      <div className="row"><button className="btn" disabled={busy || !topics.length || empty} onClick={() => { setPlan({ level, topics, openings, fresh }); done() }}>{busy ? 'Getting them ready' : first ? 'Start practising' : 'Save'}</button>{!first && <button className="btn mist" onClick={done}>Leave it as it was</button>}<span className="soft" role="status">{!topics.length ? 'Pick at least one thing.' : empty ? 'Pick an opening, or turn openings off.' : ''}</span></div>
    </main>
  )
}

/* The page between sessions */
function Overview({ state, start, edit, plan }: { state: string; start(more?: number): void; edit(): void; plan: Plan<Topic> }) {
  const store = useStore()
  const back = due(store).length
  const left = freshLeft(store)
  const next = nextDue(store)
  const [lines, setLines] = useState<{ pick: Pick; lines: Line[] }[]>([])
  useEffect(() => { let stale = false; if (plan.topics.includes('openings')) linesFor(plan).then(l => { if (!stale) setLines(l) }, () => {}); return () => { stale = true } }, [plan])
  const { cards } = store
  const c = (t: Topic) => TOPICS.find(x => x.id === t)!.colour
  const rows: { name: string; to?: string; t: Tally; c: string }[] = [
    ...plan.topics.flatMap(t => t === 'openings' ? lines.map(l => ({ name: `${l.pick.name}, ${l.pick.side === 'w' ? 'White' : 'Black'}`, t: count(cards, l.lines.map(x => x.key)), c: c(t) }))
      : [{ name: TOPICS.find(x => x.id === t)!.name, t: t === 'endings' ? count(cards, ENDINGS.map(e => `e:${e.id}`)) : countPuzzles(cards, t === 'patterns'), c: c(t) }]),
    ...([['l', 'From the lessons', '#0E7F69'], ['g', 'Your own mistakes', '#EF5034']] as const).map(([k, name, c]) => ({ name, t: countKind(cards, k), c })).filter(r => r.t.mastered + r.t.learning + r.t.left! > 0),
  ]
  const busy = state === 'load'
  return (
    <main className="plain">
      <div className="lead"><h1>{back + left ? 'Today' : 'Done for today'}</h1>
        <p>{back + left ? [back ? `${plural(back, 'position')} came back` : '', left ? `${left} new` : ''].filter(Boolean).join(', ') + '.' : next ? `The next ones come back ${when(next)}.` : 'Nothing is waiting.'}</p></div>
      {state === 'bad' && <p className="notice" role="status">The positions did not load. Check your connection and try again.</p>}
      <div className="row">{back + left > 0 ? <button className="btn" disabled={busy} onClick={() => start()}>{busy ? 'Getting them ready' : 'Start'}</button> : plan.topics.length > 0 && <button className="btn" disabled={busy} onClick={() => start(5)}>{busy ? 'Getting them ready' : '5 more new ones'}</button>}<button className="btn mist" onClick={edit}>Change what I learn</button></div>
      <section className="stack" style={{ width: '100%' }}><h2>What you know</h2>
        <ul className="known">{rows.map(r => <li key={r.name}><b>{r.name}</b><Meter {...r} /><span className="soft">{[r.t.mastered && `${r.t.mastered} mastered`, r.t.learning && `${r.t.learning} learning`, r.t.left && `${r.t.left} new`].filter(Boolean).join(', ') || 'Not started'}</span></li>)}</ul>
        <p className="soft">Mastered means you can leave it for three weeks and still know it. Black is mastered, colour is learning.</p></section>
      {!sync.on && <p className="soft">This is saved in this browser only. <Link to="/account">Keep it on all your devices</Link></p>}
    </main>
  )
}
function Meter({ t, c }: { t: Tally; c: string }) {
  const all = Math.max(1, t.mastered + t.learning + (t.left ?? 0))
  return <span className="meter" aria-hidden="true"><i style={{ width: `${(100 * t.mastered) / all}%`, background: 'var(--ink)' }} /><i style={{ width: `${(100 * t.learning) / all}%`, background: c }} /></span>
}

/* A session */
interface Frame { top: ReactNode; said: string; done(how: How, key?: string): void; next(): void; leave(): void }
function Run({ items, leave }: { items: Item[]; leave(): void }) {
  const [list, setList] = useState(items)
  const [at, setAt] = useState(0)
  const [said, setSaid] = useState('')
  const [right, setRight] = useState(0)
  const used = useRef(new Set<string>())
  const item = list[at]
  if (!item) {
    const next = nextDue(get())
    return <main className="plain"><div className="lead"><h1>That is it for today</h1><p>You got {right} of {items.length} right without help. {next ? `The next ones come back ${when(next)}.` : ''}</p></div><div className="row"><button className="btn" ref={calm} onClick={leave}>See what you know</button><Link className="btn mist" to="/play">Play a game</Link></div></main>
  }
  const repeat = at >= items.length
  const f: Frame = {
    top: <><p className="soft">{repeat ? 'Once more, the ones you missed' : `Practice, ${at + 1} of ${items.length}`}</p><div className="through" aria-hidden="true"><i style={{ width: `${(100 * at) / list.length}%` }} /></div></>,
    said, leave,
    // The first answer counts. After a miss it comes round again until it is right.
    done: (how, key = item.key) => {
      const c = get().cards[key]
      if (!repeat) { tally(item.fresh); if (how === 'clean') setRight(n => n + 1) }
      if (how === 'miss') setList(l => [...l, { ...item, key, x: c?.x ?? item.x, fresh: false }])
      setSaid(how === 'miss' ? 'It comes round again before you finish, and tomorrow.' : c ? `${stage(c) === 'mastered' ? 'Mastered. ' : ''}It comes back ${when(c.due)}.` : '')
    },
    next: () => { setSaid(''); setAt(at + 1); window.scrollTo(0, 0) },
  }
  const One = { p: PuzzleCard, '?': PuzzleCard, o: OpeningCard, e: EndingCard, l: LessonCard, g: GameCard }[item.key[0]]
  return One ? <One key={at} item={item} f={f} used={used.current} /> : null
}
interface CardProps { item: Item; f: Frame; used: Set<string> }
function Foot({ over, f, children }: { over: boolean; f: Frame; children?: ReactNode }) {
  return <>
    <p className="soft">{f.said}</p>
    <div className="row">{over ? <button className="btn" ref={calm} onClick={f.next}>Next</button> : children}</div>
    <p className="foot"><button className="link" onClick={f.leave}>Stop here for today</button></p>
  </>
}

function PuzzleCard({ item, f, used }: CardProps) {
  const [p, setP] = useState<Puzzle | null>(null)
  const [bad, setBad] = useState(false)
  const load = () => {
    setBad(false)
    ;(item.key[0] === '?' ? freshPuzzle(item.key, used) : puzzleById(item.key.slice(2), item.x!)).then(x => {
      if (x) { used.add(x.id); return setP(x) }
      // The puzzle is no longer in the set.
      if (item.key[0] === 'p') dropCard(item.key)
      f.next()
    }, () => setBad(true))
  }
  useEffect(load, [])
  const g = usePuzzle(p, (x, how) => { record(x, how, true); f.done(how, `p:${x.id}`) })
  const over = g.state === 'won' || g.state === 'shown'
  const you = g.you === 'w' ? 'White' : 'Black'
  const best = p && over ? plies(p.line, p.fen).slice(2).map(x => x.move!.san) : []
  return (
    <Table above={<><span>{g.you === 'w' ? 'Black' : 'White'}</span><span className="soft">{p ? `Difficulty ${p.rating}` : ''}</span></>} below={<span>You, {you}</span>}
      board={<Board fen={g.fen || START} last={g.last} flip={g.you === 'b'} moves={g.moves} onMove={g.onMove} {...g.marks} />}>
      {f.top}
      <h1>{bad ? 'The puzzle did not load' : g.state === 'won' ? g.names[0] ?? 'That is it' : g.state === 'shown' ? 'This was the way' : p ? `${you} to play and win` : 'Finding a puzzle'}</h1>
      {bad && <><p>Check your connection.</p><button className="btn" onClick={load}>Try again</button></>}
      <p className="verdict" role="status">{g.note || (over ? best.join('  ') : p && !bad ? item.fresh ? 'A new one. Find the best move, then keep going until the end.' : 'You have met this one before.' : '')}</p>
      <Foot over={over} f={f}><button className="btn" disabled={!p} onClick={g.hint}>Hint</button><button className="btn mist" disabled={!p} onClick={g.show}>Show the answer</button></Foot>
    </Table>
  )
}

function Recall({ d, tone, title, text, task, done, item, f, list }: { d: Drill; tone: 'sky' | 'mist' | 'pink'; title: string; text?: string; task: string; done: string; list?: boolean } & Omit<CardProps, 'used'>) {
  const g = useRecall(d, how => { cardDone(item.key, how, item.x); f.done(how) })
  const you = d.side === 'w' ? 'White' : 'Black'
  return (
    <Table tone={tone} above={<span>{d.side === 'w' ? 'Black' : 'White'}</span>} below={<span>You, {you}</span>} board={<Board fen={g.fen} last={g.last} flip={d.side === 'b'} moves={g.moves} onMove={g.onMove} {...g.marks} />}>
      {f.top}
      <h1>{title}</h1>
      {text && <p>{text}</p>}
      {!g.over && <p className="task">{g.show ? 'New to you. Follow the drawn moves once.' : task}</p>}
      {list && <Moves list={g.over ? g.back : g.sans} />}
      <p className="verdict" role="status">{g.over ? g.note || done : g.note}</p>
      <Foot over={g.over} f={f}>{!g.show && <button className="btn" disabled={!g.mine} onClick={g.hint}>Hint</button>}</Foot>
    </Table>
  )
}
function OpeningCard({ item, f }: CardProps) {
  const [, side, ...rest] = item.key.split(':')
  const moves = rest.join(':').split(' ')
  const { from, name } = readNote(item.x)
  const [title, setTitle] = useState(name)
  useEffect(() => { loadOpenings().then(o => setTitle(openingName(o, plies(moves).map(p => p.fen)) || name), () => {}) }, [])
  const d = useMemo<Drill>(() => ({
    moves, from, side: side as 'w' | 'b', teach: item.fresh,
    // A move the book also knows is not a mistake, only another line.
    judge: async (fen, u) => { const m = plies([u], fen)[1]?.move; return nextMoves((await loadExplorer()).at[epd(fen)]).some(r => r.san === m?.san) ? 'also' : 'no' },
  }), [item])
  return <Recall d={d} tone="sky" title={title} item={item} f={f} list task={`You are ${side === 'w' ? 'White' : 'Black'}. Play your moves from memory.`} done="That is the line." />
}
function LessonCard({ item, f }: CardProps) {
  const s = lessonStep(item.key)!
  const d = useMemo<Drill>(() => {
    const p = plies(s.after?.split(' ') ?? [], s.fen ?? START)
    const fen = p[p.length - 1].fen
    return { start: fen, moves: s.line.split(' '), from: 0, side: turnOf(fen), or: s.or, hint: s.hint }
  }, [s])
  return <Recall d={d} tone="mist" title={s.h} text={s.text} item={item} f={f} task={s.task} done={s.done} />
}
function GameCard({ item, f }: CardProps) {
  const [fen, best, did] = item.x!.split('|')
  const d = useMemo<Drill>(() => ({
    start: fen, moves: [best], from: 0, side: turnOf(fen),
    judge: async (at, u) => {
      const [a, b] = [await search(at, { ms: 500 }).result, await search(plies([u], at)[1].fen, { ms: 500 }).result]
      return !a[0] || !b[0] ? 'also' : a[0].score + b[0].score < 40 ? 'good' : 'no'
    },
  }), [fen, best])
  return <Recall d={d} tone="pink" title="From your own game" item={item} f={f} text={`You played ${did} here, and it cost you.`} task="Find a better move." done={`${say(fen, [best])[0]} was the move.`} />
}

const GOAL = { mate: 'Win by checkmate', promote: 'Make a queen that survives', draw: 'Hold for twenty moves' }
function EndingCard(p: CardProps) {
  const e = ENDINGS.find(x => `e:${x.id}` === p.item.key)!
  return <PlayEnding e={e} f={p.f} />
}
function PlayEnding({ e, f }: { e: Ending; f: Frame }) {
  const g = usePlayOut(e.fen, e.goal)
  const [how, setHow] = useState(false)
  const tell = useTell(e, (x, h) => { cardDone(`e:${x.id}`, h); f.done(h) })
  useEffect(() => { if (g.won) { endingDone(e.id); tell.finish() } else if (g.lost) tell.miss() }, [g.won, g.lost])
  return (
    <Table tone="yellow" above={<span>The engine</span>} below={<span>You, {g.you === 'w' ? 'White' : 'Black'}</span>} board={<Board fen={g.fen} last={g.last} flip={g.you === 'b'} moves={g.moves} onMove={g.onMove} />}>
      {f.top}
      <h1>{e.name}</h1>
      <p className="task">{GOAL[e.goal]}.</p>
      {how || g.won ? <p>{e.how}</p> : <button className="link" onClick={() => { setHow(true); tell.hint() }}>Tell me how</button>}
      <p className="verdict" role="status">{g.won ? 'Done.' : g.lost ? `${g.why} Try again, or go on.` : g.stuck ? 'The engine could not load. Check your connection and start over.' : e.goal === 'draw' && g.started ? `${plural(g.left, 'more move', 'more moves')} to hold.` : ''}</p>
      <Foot over={g.won} f={f}><button className="btn" disabled={!g.started} onClick={() => { tell.miss(); g.again() }}>Start over</button>{g.lost ? <button className="btn mist" onClick={f.next}>Go on</button> : <button className="btn mist" disabled={!g.started} onClick={() => { tell.hint(); g.back() }}>Take back</button>}</Foot>
    </Table>
  )
}
