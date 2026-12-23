import { useEffect, useMemo, useState } from 'react'
import { loadOpenings } from '../data.ts'
import type { OpeningRow } from '../data.ts'
import { think } from '../game/ask.ts'
import { NAMED, nameAt, openingOf, walk } from '../game/book.ts'
import { linePlies } from '../game/line.ts'
import { key, legalMoves, long, play, short } from '../game/rules.ts'
import type { Side } from '../game/rules.ts'
import { Link } from '../router.tsx'
import { tap } from '../sound.ts'
import { learnOpening, useStore } from '../store.ts'
import { Board } from '../ui/Board.tsx'
import { Moves, Stepper, Table, plural } from '../ui/bits.tsx'

const verdict = (v: number) => Math.abs(v) < 12 ? 'Even' : `${v > 0 ? 'Red' : 'White'} ${Math.abs(v) < 40 ? 'is a little better' : Math.abs(v) < 90 ? 'is better' : 'is much better'}`
const RESULT = { 1: 'Red won', [-1]: 'White won', 0: 'Drawn' } as Record<number, string>

export function Openings() {
  const [rows, setRows] = useState<OpeningRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [line, setLine] = useState<string[]>([])
  const [model, setModel] = useState<OpeningRow | null>(null)
  const [at, setAt] = useState(0)
  const [score, setScore] = useState<number | null>(null)
  const load = () => { setFailed(false); loadOpenings().then(setRows, () => setFailed(true)) }
  useEffect(load, [])
  /** Position to the games that reach it, whatever the move order. */
  const index = useMemo(() => {
    const m = new Map<string, OpeningRow[]>()
    for (const r of rows ?? []) for (const k of new Set(walk(r.game.slice(0, 24)).keys)) { const l = m.get(k); if (l) l.push(r); else m.set(k, [r]) }
    return m
  }, [rows])
  const plies = useMemo(() => linePlies(model ? model.game : line), [model, line])
  const now = plies[model ? Math.min(at, plies.length - 1) : plies.length - 1]
  const games = index.get(key(now.b, now.side)) ?? []
  useEffect(() => {
    let stale = false
    setScore(null)
    if (legalMoves(now.b, now.side).length) think(now.b, now.side, { depth: 12, ms: 700 }).then(r => { if (!stale && r.lines[0]) setScore(r.lines[0].score * now.side) })
    return () => { stale = true }
  }, [now])
  const nexts = useMemo(() => legalMoves(now.b, now.side).map(m => {
    const b = play(now.b, m)
    const k = key(b, -now.side as Side)
    const g = index.get(k) ?? []
    return { m, name: nameAt(k)?.name, n: g.length, avg: g.length ? g.reduce((a, r) => a + r.score, 0) / g.length : 0 }
  }).sort((a, b) => b.n - a.n || (b.avg - a.avg) * now.side), [now, index])
  const step = (t: string) => { tap(t.includes('x') ? 'jump' : 'step'); setLine([...line, t]) }
  const { plan } = useStore()
  const named = openingOf(model ? model.game.slice(0, at) : line)
  const learns = (side: 'w' | 'b') => !!plan?.topics.includes('openings') && plan.openings.some(p => p.name === named?.name && p.side === side)
  return (
    <Table tone="linen" above={<><span>White</span><span className="soft">{score === null ? '' : verdict(score)}</span></>} below={<><span>Red</span><span className="soft">{now.side > 0 ? 'Red' : 'White'} to move</span></>}
      board={<Board b={now.b} last={now.move} moves={model ? undefined : legalMoves(now.b, now.side)} onMove={m => step(long(m))} />}>
      <h1>{named ? named.name : 'Openings'}</h1>
      <p>{named ? named.note : 'Three moves are drawn by lot in serious events. These are 302 of those starts, with a verdict and a full game for each. Play a move on the board or pick one below.'}</p>
      {failed && <><p>The openings did not load.</p><button className="pill" onClick={load}>Try again</button></>}
      {model ? <>
        <p className="task">Model game, {RESULT[model.result].toLowerCase()}</p>
        <Stepper at={at} n={plies.length - 1} set={setAt} />
        <Moves list={model.game} at={at} onPick={setAt} />
        <p className="soft">The Hopstitch engine played both sides. It is a guide to good plans, not a record of a real match.</p>
        <button className="pill" onClick={() => { setLine(model.game.slice(0, at)); setModel(null) }}>Explore from here</button>
      </> : <>
        <Moves list={line} at={line.length} onPick={n => setLine(line.slice(0, n))} />
        <div className="row"><button className="pill line small" disabled={!line.length} onClick={() => setLine(line.slice(0, -1))}>Back</button><button className="pill line small" disabled={!line.length} onClick={() => setLine([])}>From the start</button></div>
        {named && <div className="row">{(['b', 'w'] as const).map(s => learns(s) ? <Link key={s} className="pill line small" to="/practice">In your practice as {s === 'b' ? 'Red' : 'White'}</Link> : <button key={s} className="pill small" onClick={() => learnOpening({ name: named.name, line: line.join(' '), side: s })}>Learn it as {s === 'b' ? 'Red' : 'White'}</button>)}</div>}
        <ul className="nexts" aria-label="Next moves">{nexts.map(x => (
          <li key={long(x.m)}><button onClick={() => step(long(x.m))}><b>{short(x.m)}</b><span>{x.name ?? ''}{x.name && x.n ? ', ' : ''}<span className="soft">{x.n ? plural(x.n, 'game') : x.name ? '' : 'not in the book'}</span></span>
            {x.n > 0 && <span className="scale" role="img" aria-label={verdict(x.avg)} title={verdict(x.avg)}><i style={{ width: `${50 + 50 * Math.tanh(x.avg / 60)}%` }} /></span>}</button></li>
        ))}</ul>
        {games.length > 0 && line.length > 0 && <div className="stack" style={{ width: '100%' }}><h3>Model games from here</h3><div className="row">{games.slice(0, 12).map(g => <button key={g.moves.join()} className="chip" onClick={() => { setModel(g); setAt(line.length) }}>{g.moves.join('  ')}</button>)}</div></div>}
        {!line.length && <div className="stack"><h3>Named openings</h3><div className="row">{NAMED.map(n => <button key={n.name} className="chip" onClick={() => setLine(walk(n.line).moves)}>{n.name}</button>)}</div></div>}
      </>}
    </Table>
  )
}
