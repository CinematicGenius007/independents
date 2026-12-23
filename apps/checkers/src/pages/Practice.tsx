import { useEffect, useRef, useState, useMemo } from 'react'
import type { ReactNode } from 'react'
import { stage, when } from '../cards.ts'
import type { How, Pick, Plan } from '../cards.ts'
import { loadShots } from '../data.ts'
import type { ShotRow } from '../data.ts'
import { LEVELS as FOES, look, reply, think } from '../game/ask.ts'
import { NAMED, openingOf, walk } from '../game/book.ts'
import { shotName, word } from '../game/ideas.ts'
import { fromKey, key, long } from '../game/rules.ts'
import type { Board as Position, Move, Side } from '../game/rules.ts'
import { LEVELS, TOPICS } from '../plan.ts'
import type { Topic } from '../plan.ts'
import { count, countKind, countShots, due, endingBoard, endingName, freshEnding, freshLeft, freshShot, lessonStep, linesFor, nextDue, readNote, session, sideOf } from '../practice.ts'
import type { Item, Line, Tally } from '../practice.ts'
import { Link } from '../router.tsx'
import { tap } from '../sound.ts'
import { cardDone, dropCard, get, likelyLevel, setPlan, shotDone, tally, useStore } from '../store.ts'
import { useGame } from '../useGame.ts'
import { sync } from '../sync.ts'
import { Board } from '../ui/Board.tsx'
import { useShot } from '../ui/Shot.tsx'
import { Choice, Moves, Table, plural } from '../ui/bits.tsx'
import { useRecall } from '../ui/useRecall.ts'
import type { Drill } from '../ui/useRecall.ts'
import { useTell } from '../ui/useTell.ts'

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
  const [topics, setTopics] = useState<Topic[]>(was?.topics ?? ['shots', 'endings'])
  const [openings, setOpenings] = useState<Pick[]>(was?.openings ?? [])
  const [fresh, setFresh] = useState(was?.fresh ?? 5)
  const [as, setAs] = useState<'b' | 'w'>('b')
  const waiting = due(store).length
  const famous = NAMED.flatMap(n => (['b', 'w'] as const).map(side => ({ name: n.name, line: walk(n.line).moves.join(' '), side } as Pick)))
  const chips = [...famous, ...openings.filter(p => !famous.some(f => f.name === p.name && f.side === p.side))]
  const has = (p: Pick) => openings.some(x => x.name === p.name && x.side === p.side)
  const flip = <V,>(l: V[], v: V) => (l.includes(v) ? l.filter(x => x !== v) : [...l, v])
  const empty = topics.includes('openings') && !openings.length
  return (
    <main className="plain">
      <div className="lead"><h1>{first ? 'What do you want to learn?' : 'Change what you learn'}</h1><p>Every day you get a few new positions, and the ones you have met come back. What you miss returns tomorrow. What you know waits longer each time, until it is sewn in for good.</p></div>
      {first && waiting > 0 && <p className="soft">{plural(waiting, 'position')} from what you have done here {waiting === 1 ? 'is' : 'are'} already waiting.</p>}
      <div className="stack" style={{ gap: 10 }}><Choice label="Where you start" value={level} options={LEVELS} onChange={setLevel} /><p className="soft">{LEVELS.find(l => l.id === level)!.text} Shots begin at {LEVELS.find(l => l.id === level)!.rating} and follow you from there.{level === 'new' ? <> Do the <Link to="/quilt">first patches</Link> too. What you play in them comes back here.</> : ''}</p></div>
      <fieldset className="picks"><legend>What to work on</legend><div>{TOPICS.map(t => <button key={t.id} type="button" aria-pressed={topics.includes(t.id)} style={{ '--c': t.colour } as React.CSSProperties} onClick={() => setTopics(TOPICS.map(x => x.id).filter(x => flip(topics, t.id).includes(x)))}><b>{t.name}</b>{t.text}</button>)}</div></fieldset>
      {topics.includes('openings') && <div className="stack" style={{ gap: 10 }}><h3>Which openings</h3>
        <Choice label="Play them as" value={as} options={(['b', 'w'] as const).map(s => { const n = openings.filter(p => p.side === s).length; return { id: s, name: `${s === 'b' ? 'Red' : 'White'}${n ? ` (${n})` : ''}` } })} onChange={setAs} />
        <div className="row">{chips.filter(p => p.side === as).map(p => <button key={p.name} type="button" className="chip" aria-pressed={has(p)} onClick={() => setOpenings(has(p) ? openings.filter(x => !(x.name === p.name && x.side === p.side)) : [...openings, p])}>{p.name}</button>)}</div>
        <p className="soft">Two or three are plenty. You can look at each of them under <Link to="/openings">Openings</Link> first.</p></div>}
      <Choice label="New ones each day" value={String(fresh)} options={[{ id: '5', name: '5' }, { id: '10', name: '10' }, { id: '15', name: '15' }]} onChange={v => setFresh(+v)} />
      {bad && <p className="notice" role="status">The positions did not load. Check your connection and try again.</p>}
      <div className="row"><button className="pill" disabled={busy || !topics.length || empty} onClick={() => { setPlan({ level, topics, openings, fresh }); done() }}>{busy ? 'Getting them ready' : first ? 'Start practising' : 'Save'}</button>{!first && <button className="pill line" onClick={done}>Leave it as it was</button>}<span className="soft" role="status">{!topics.length ? 'Pick at least one thing.' : empty ? 'Pick an opening, or turn openings off.' : ''}</span></div>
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
    ...plan.topics.flatMap(t => t === 'openings' ? lines.map(l => ({ name: `${l.pick.name}, ${l.pick.side === 'w' ? 'White' : 'Red'}`, t: count(cards, l.lines.map(x => x.key)), c: c(t) }))
      : [{ name: TOPICS.find(x => x.id === t)!.name, t: t === 'endings' ? { ...countKind(cards, 'e'), left: null } : countShots(cards, t === 'traps'), c: c(t) }]),
    ...([['l', 'From the quilt', '#D9C9A3'], ['g', 'Your own mistakes', '#D3566A']] as const).map(([k, name, c]) => ({ name, t: countKind(cards, k), c })).filter(r => r.t.mastered + r.t.learning + r.t.left! > 0),
  ]
  const busy = state === 'load'
  return (
    <main className="plain">
      <div className="lead"><h1>{back + left ? 'Today' : 'Done for today'}</h1>
        <p>{back + left ? [back ? `${plural(back, 'position')} came back` : '', left ? `${left} new` : ''].filter(Boolean).join(', ') + '.' : next ? `The next ones come back ${when(next)}.` : 'Nothing is waiting.'}</p></div>
      {state === 'bad' && <p className="notice" role="status">The positions did not load. Check your connection and try again.</p>}
      <div className="row">{back + left > 0 ? <button className="pill" disabled={busy} onClick={() => start()}>{busy ? 'Getting them ready' : 'Start'}</button> : plan.topics.length > 0 && <button className="pill" disabled={busy} onClick={() => start(5)}>{busy ? 'Getting them ready' : '5 more new ones'}</button>}<button className="pill line" onClick={edit}>Change what I learn</button></div>
      <section className="stack" style={{ width: '100%' }}><h2>What you know</h2>
        <ul className="known">{rows.map(r => <li key={r.name}><b>{r.name}</b><Meter {...r} /><span className="soft">{[r.t.mastered && `${r.t.mastered} mastered`, r.t.learning && `${r.t.learning} learning`, r.t.left && `${r.t.left} new`].filter(Boolean).join(', ') || 'Not started'}</span></li>)}</ul>
        <p className="soft">Mastered means you can leave it for three weeks and still know it. Navy is mastered, colour is learning.</p></section>
      {!sync.on && <p className="soft">This is saved in this browser only. <Link to="/account">Keep it on all your devices</Link></p>}
    </main>
  )
}
function Meter({ t, c }: { t: Tally; c: string }) {
  const all = Math.max(1, t.mastered + t.learning + (t.left ?? 0))
  return <span className="meter" aria-hidden="true"><i style={{ width: `${(100 * t.mastered) / all}%`, background: 'var(--navy)' }} /><i style={{ width: `${(100 * t.learning) / all}%`, background: c }} /></span>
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
    return <main className="plain"><div className="lead"><h1>That is it for today</h1><p>You got {right} of {items.length} right without help. {next ? `The next ones come back ${when(next)}.` : ''}</p></div><div className="row"><button className="pill" autoFocus onClick={leave}>See what you know</button><Link className="pill line" to="/play">Play a game</Link></div></main>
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
  const One = item.key === '?endings' ? EndingCard : { p: ShotCard, '?': ShotCard, o: OpeningCard, e: EndingCard, l: LessonCard, g: GameCard }[item.key[0]]
  return One ? <One key={at} item={item} f={f} used={used.current} /> : null
}
interface CardProps { item: Item; f: Frame; used: Set<string> }
function Foot({ over, f, children }: { over: boolean; f: Frame; children?: ReactNode }) {
  return <>
    <p className="soft">{f.said}</p>
    <div className="row">{over ? <button className="pill" autoFocus onClick={f.next}>Next</button> : children}</div>
    <p className="foot"><button className="link" onClick={f.leave}>Stop here for today</button></p>
  </>
}

function ShotCard({ item, f, used }: CardProps) {
  const [row, setRow] = useState<ShotRow | null>(null)
  const [bad, setBad] = useState(false)
  const load = () => {
    setBad(false)
    ;(item.key[0] === '?' ? freshShot(item.key, used) : loadShots().then(a => a.find(s => `p:${s.id}` === item.key) ?? null)).then(x => {
      if (x) { used.add(x.id); return setRow(x) }
      // The shot is no longer in the set.
      if (item.key[0] === 'p') dropCard(item.key)
      f.next()
    }, () => setBad(true))
  }
  useEffect(load, [])
  const g = useShot(row, (r, how) => { shotDone(r.id, r.rating, how, !!r.opening, true); f.done(how, `p:${r.id}`) })
  const over = g.state !== 'try'
  return (
    <Table above={<><span>White</span><span className="soft">{row ? `Difficulty ${row.rating}` : ''}</span></>} below={<span>You, Red, to move</span>}
      board={<Board b={g.ready ? g.b : EMPTY} last={g.last} moves={g.moves} onMove={g.onMove} {...g.marks} />}>
      {f.top}
      <h1>{bad ? 'The shot did not load' : !row ? 'Finding a shot' : g.state === 'won' ? shotName(row) : g.state === 'shown' ? 'This was the way' : 'Red to move and win a button or more'}</h1>
      {bad && <><p>Check your connection.</p><button className="pill gold" onClick={load}>Try again</button></>}
      <p className="verdict" role="status">{g.note || (g.state === 'won' ? `Give ${word(row!.gives)}, take ${word(row!.takes)}.` : row ? item.fresh ? 'A new one. White must jump whenever it can.' : 'You have met this one before.' : '')}</p>
      <Foot over={over} f={f}><button className="pill gold" disabled={!row} onClick={g.hint}>Hint</button><button className="pill line" disabled={!row} onClick={g.show}>Show the shot</button></Foot>
    </Table>
  )
}

const NAME = { 1: 'Red', [-1]: 'White' } as Record<number, string>
function Recall({ d, tone, title, text, task, done, item, f, list }: { d: Drill; tone: 'linen' | 'chambray'; title: string; text?: string; task: string; done: string; list?: boolean } & Omit<CardProps, 'used'>) {
  const g = useRecall(d, how => { cardDone(item.key, how, item.x); f.done(how) })
  return (
    <Table tone={tone} above={<span>{NAME[-d.side]}</span>} below={<span>You, {NAME[d.side]}</span>} board={<Board b={g.b} last={g.last} flip={d.side < 0} moves={g.moves} onMove={g.onMove} {...g.marks} />}>
      {f.top}
      <h1>{title}</h1>
      {text && <p>{text}</p>}
      {!g.over && <p className="task">{g.show ? 'New to you. Follow the stitched moves once.' : task}</p>}
      {list && <Moves list={g.done} />}
      <p className="verdict" role="status">{g.over ? g.note || done : g.note}</p>
      <Foot over={g.over} f={f}>{!g.show && <button className="pill" disabled={!g.mine} onClick={g.hint}>Hint</button>}</Foot>
    </Table>
  )
}
/** How many points a move gives up against the best one. */
async function lost(b: Position, side: Side, m: Move) {
  const { lines } = await think(b, side, { depth: 9, ms: 1500, all: true })
  const mine = lines.find(l => long(l.move) === long(m))
  return mine ? lines[0].score - mine.score : 0
}
function OpeningCard({ item, f }: CardProps) {
  const [, side, line] = item.key.split(':')
  const { from, name } = readNote(item.x)
  const d = useMemo<Drill>(() => ({
    moves: line.split(' '), from, side: sideOf(side), teach: item.fresh,
    // A sound move is not a mistake, only another line.
    judge: async (b, s, m) => ((await lost(b, s, m)) <= 8 ? 'also' : 'no'),
  }), [item])
  return <Recall d={d} tone="linen" title={openingOf(d.moves)?.name ?? name} item={item} f={f} list task={`You are ${NAME[d.side]}. Play your moves from memory.`} done="That is the line." />
}
function LessonCard({ item, f }: CardProps) {
  const s = lessonStep(item.key)!
  const d = useMemo<Drill>(() => ({ b: s.b, moves: s.line.split(' '), from: 0, side: 1, or: s.or, hint: s.hint }), [s])
  return <Recall d={d} tone="linen" title={s.h} text={s.text} item={item} f={f} task={s.task} done={s.done} />
}
function GameCard({ item, f }: CardProps) {
  const [best, did] = item.x!.split('|')
  const d = useMemo<Drill>(() => {
    const { board: b, side } = fromKey(item.key.slice(2))
    return { b, first: side, moves: [best], from: 0, side, judge: async (at, s, m) => ((await lost(at, s, m)) <= 12 ? 'good' : 'no') }
  }, [item])
  return <Recall d={d} tone="chambray" title="From your own game" item={item} f={f} text={`You played ${did} here, and it cost you.`} task="Find a better move." done={`${best} was the move.`} />
}

function EndingCard({ item, f, used }: CardProps) {
  const [b, setB] = useState<Position | null>(() => (item.key[0] === 'e' ? endingBoard(item.key) : null))
  const [bad, setBad] = useState(false)
  const load = () => { if (b) return; setBad(false); freshEnding(used).then(x => { if (x) { used.add(key(x, 1)); setB(x) } else f.next() }, () => setBad(true)) }
  useEffect(load, [])
  if (b) return <PlayEnding b={b} f={f} />
  return <Table tone="green" board={<Board b={EMPTY} />}>{f.top}<h1>{bad ? 'The endings did not load' : 'Finding an ending'}</h1>{bad && <><p>Check your connection.</p><button className="pill gold" onClick={load}>Try again</button></>}<Foot over={false} f={f} /></Table>
}
function PlayEnding({ b, f }: { b: Position; f: Frame }) {
  const g = useGame(b)
  const [left, setLeft] = useState<number | null>(null)
  const [gone, setGone] = useState(false)
  const k = `e:${key(b, 1)}`
  const tell = useTell(b, (_, how) => { cardDone(k, how); f.done(how, k) })
  const won = g.over?.winner === 1
  const mine = !g.over && !gone && g.now.side > 0
  // After each move of yours the tables say whether the win is still there.
  useEffect(() => {
    let stale = false
    if (g.over) { if (won) { tell.finish(); setTimeout(() => tap('good'), 250) } else { tell.miss(); setGone(true) } return }
    look([[g.now.b, g.now.side]]).then(r => {
      if (stale || !r) return
      const v = r[0]
      const good = v > 0 && (v % 2 === 0) === g.now.side > 0
      if (!good) { tap('bad'); tell.miss(); return setGone(true) }
      if (g.now.side > 0) return setLeft(Math.ceil((v - 1) / 2))
      setTimeout(() => { if (!stale) reply(g.now.b, -1, FOES[4]).then(m => { if (m && !stale) { tap(m.caps.length ? 'jump' : 'step'); g.add(m) } }) }, 450)
    })
    return () => { stale = true }
  }, [g.now, g.over])
  const name = endingName(b)
  return (
    <Table tone="green" above={<span>White, perfect play</span>} below={<><span>You, Red</span><span className="soft">{mine && left ? `Best play wins in ${plural(left, 'move')}` : ''}</span></>}
      board={<Board b={g.now.b} last={g.now.move} moves={mine ? g.moves : undefined} onMove={m => { tap(m.caps.length ? 'jump' : 'step'); g.add(m) }} />}>
      {f.top}
      <h1>{name ?? 'A won ending'}</h1>
      <p className="task">Win it as Red.</p>
      <p>White never makes a mistake, and you are told as soon as the win slips.</p>
      <p className="verdict" role="status">{won ? `Won in ${plural(Math.ceil(g.text.length / 2), 'move')}.` : gone ? `${g.text.length ? `After ${g.text[g.text.length - 1]} the` : 'The'} win is gone. Take it back and look again, or go on.` : ''}</p>
      <Foot over={won} f={f}><button className="pill gold" disabled={g.plies.length < 2 || (!mine && !gone)} onClick={() => { tell.hint(); setGone(false); g.back(g.now.side < 0 ? 1 : 2) }}>Take back</button>{gone && <button className="pill line" onClick={f.next}>Go on</button>}</Foot>
    </Table>
  )
}
const EMPTY = Array<number>(33).fill(0)
