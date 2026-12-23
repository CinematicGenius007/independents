import { useCallback, useEffect, useRef, useState } from 'react'
import { THEMES, loadIndex, themeName } from '../data.ts'
import { when } from '../cards.ts'
import type { Puzzle } from '../data.ts'
import { START, plies } from '../game/line.ts'
import { due as waiting } from '../practice.ts'
import { Link } from '../router.tsx'
import { dailyDone, get, useStore } from '../store.ts'
import { Board } from '../ui/Board.tsx'
import { calm, Table, plural } from '../ui/bits.tsx'
import { dailyPuzzle, nextPuzzle, record, today } from '../ui/pick.ts'
import { useLoad } from '../ui/useLoad.ts'
import { usePuzzle } from '../ui/usePuzzle.ts'

export function Puzzles({ theme }: { theme: string }) { return theme ? <Solve theme={theme} /> : <All /> }
function All() {
  const store = useStore()
  const { puzzles: p } = store
  const [index, failed, again] = useLoad(loadIndex)
  const count = (t: string) => Object.values(index?.counts[t] ?? {}).reduce((a, b) => a + b, 0)
  const solved = Object.keys(p.solved).length
  const due = waiting(store).length
  const weak = Object.entries(p.themes).filter(([, [, n]]) => n >= 5).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0]
  return (
    <main className="plain">
      <div className="lead"><h1>79,166 puzzles</h1><p>Every one happened in a real game. They run from 400 to 3,000, and the app picks the ones just above your level.</p></div>
      <div className="row"><Link className="btn" to="/puzzles/mix">Puzzles at my level</Link><Link className="btn mist" to="/puzzles/daily">{p.daily === today() ? 'Today’s puzzle, done' : 'Today’s puzzle'}</Link>{due > 0 && <Link className="btn mist" to="/practice">Practice, {due} waiting</Link>}</div>
      <div className="numbers"><span><b>{p.rating}</b>your level</span><span><b>{solved.toLocaleString('en')}</b>solved</span><span><b>{p.best}</b>best run</span></div>
      {weak && weak[1][0] / weak[1][1] < 0.7 && <div className="box"><p><b>{themeName(weak[0])}</b> gives you the most trouble. You got {weak[1][0]} of {weak[1][1]}.</p><Link className="btn mist small" to={`/puzzles/${weak[0]}`}>Work on it</Link></div>}
      {failed && <p className="notice">The list did not load. <button className="link" onClick={again}>Try again</button></p>}
      {THEMES.map(g => <section key={g.name} className="stack"><h2>{g.name}</h2><ul className="themes">{g.ids.map(t => { const s = p.themes[t]; return <li key={t}><Link to={`/puzzles/${t}`}>{themeName(t)}<span>{s ? `${Math.round((100 * s[0]) / s[1])}% right, ` : ''}{index ? count(t).toLocaleString('en') : ''}</span></Link></li> })}</ul></section>)}
    </main>
  )
}
function Solve({ theme }: { theme: string }) {
  const { puzzles: h, cards } = useStore()
  const [p, setP] = useState<Puzzle | null>(null)
  const [state, setState] = useState<'load' | 'ok' | 'none' | 'bad'>('load')
  const used = useRef(new Set<string>())
  const kind = theme === 'daily' ? 'Today’s puzzle' : theme === 'mix' ? 'At your level' : themeName(theme)
  const load = useCallback(() => {
    setState('load')
    const q = theme === 'daily' ? dailyPuzzle() : nextPuzzle(theme === 'mix' ? '' : theme, get().puzzles.rating + 40, used.current)
    q.then(x => { if (x) { used.current.add(x.id); setP({ ...x }); setState('ok') } else setState('none') }, () => setState('bad'))
  }, [theme, p])
  useEffect(load, [])
  const g = usePuzzle(p, (x, how) => { record(x, how); if (theme === 'daily') dailyDone(today()) })
  const over = g.state === 'won' || g.state === 'shown'
  const you = g.you === 'w' ? 'White' : 'Black'
  const best = p && over ? plies(p.line, p.fen).slice(2).map(x => x.move!.san) : []
  return (
    <Table above={<><span>{g.you === 'w' ? 'Black' : 'White'}</span><span className="soft">{p ? `Difficulty ${p.rating}` : ''}</span></>} below={<><span>You, {you}</span><span className="soft">Your level {h.rating}</span></>}
      board={<Board fen={g.fen || START} last={g.last} flip={g.you === 'b'} moves={g.moves} onMove={g.onMove} {...g.marks} />}>
      <p className="soft"><Link to="/puzzles">All puzzles</Link>, {kind.toLowerCase()}</p>
      <h1>{state === 'bad' ? 'The puzzles did not load' : state === 'none' ? 'Nothing left here' : g.state === 'won' ? g.names[0] ?? 'That is it' : g.state === 'shown' ? 'This was the way' : p ? `${you} to play and win` : 'Finding a puzzle'}</h1>
      {state === 'bad' && <><p>Check your connection.</p><button className="btn" onClick={load}>Try again</button></>}
      {state === 'none' && <><p>You have solved everything near your level in this set.</p><Link className="btn" to="/puzzles">Pick another set</Link></>}
      {state !== 'bad' && state !== 'none' && <>
        <p className="verdict" role="status">{g.note || (over ? best.join('  ') : p?.themes.some(t => t === 'defensiveMove') ? 'One move holds. The rest lose.' : 'Find the best move, then keep going until the end.')}</p>
        {over && p && <><div className="row">{[...new Set([...g.names.slice(1), ...p.themes.filter(t => THEMES.some(x => x.ids.includes(t))).map(themeName)])].slice(0, 6).map(t => <span className="chip" key={t}>{t}</span>)}</div>
          <p className="soft">{cards[`p:${p.id}`] ? `This one comes back ${when(cards[`p:${p.id}`].due)}, under Practice.` : h.streak > 1 ? `${h.streak} in a row.` : ''}</p></>}
        <div className="row">{over
          ? <>{theme === 'daily' ? <Link className="btn" to="/puzzles/mix">More at my level</Link> : <button className="btn" ref={calm} onClick={load}>Next puzzle</button>}<button className="btn mist" onClick={g.again}>Look again</button>{p && <Link className="btn mist" to={`/study?fen=${encodeURIComponent(p.fen)}&m=${p.line.join(',')}`}>Study it</Link>}</>
          : <><button className="btn" disabled={!p} onClick={g.hint}>Hint</button><button className="btn mist" disabled={!p} onClick={g.show}>Show the answer</button></>}</div>
        <p className="soft foot">{plural(Object.keys(h.solved).length, 'puzzle')} solved. {h.best > 1 ? `Best run ${h.best}.` : ''}</p>
      </>}
    </Table>
  )
}
