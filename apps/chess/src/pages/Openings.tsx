import { useMemo, useState } from 'react'
import { loadExplorer, loadOpenings, nextMoves, openingName } from '../data.ts'
import { verdict } from '../engine.ts'
import { epd, legal, plies, turnOf } from '../game/line.ts'
import { Link } from '../router.tsx'
import { learnOpening, useStore } from '../store.ts'
import { tap } from '../sound.ts'
import { Board } from '../ui/Board.tsx'
import { Moves, Table, plural } from '../ui/bits.tsx'
import { useEngine } from '../ui/useEngine.ts'
import { useLoad } from '../ui/useLoad.ts'

export const FAMOUS = ['Italian Game', 'Ruy Lopez', 'Scotch Game', 'Sicilian Defense', 'French Defense', 'Caro-Kann Defense', 'Queen\'s Gambit', 'King\'s Indian Defense', 'Nimzo-Indian Defense', 'English Opening', 'London System', 'King\'s Gambit', 'Evans Gambit', 'Grünfeld Defense', 'Dutch Defense', 'Scandinavian Defense']
export function Openings() {
  const [x, bad1, again1] = useLoad(loadExplorer)
  const [o, bad2, again2] = useLoad(loadOpenings)
  const [line, setLine] = useState<string[]>([])
  const [flip, setFlip] = useState(false)
  const [q, setQ] = useState('')
  const all = useMemo(() => plies(line), [line])
  const now = all[all.length - 1]
  const best = useEngine(now.fen, line.length > 0, { pv: 1, ms: 700 })[0]
  const rows = useMemo(() => nextMoves(x?.at[epd(now.fen)]), [x, now])
  const total = rows.reduce((a, r) => a + r.n, 0)
  const name = openingName(o, all.map(p => p.fen))
  const moves = useMemo(() => legal(now.fen), [now])
  const step = (san: string) => { tap(san.includes('x') ? 'jump' : 'step'); setLine([...line, san]) }
  const nameOf = (san: string) => { const f = moves.find(m => m.san === san)?.after; const n = f && o?.at[epd(f)]; return n === undefined || !o || !f ? '' : o.lines[n as number]?.[1] ?? '' }
  const found = useMemo(() => {
    const w = q.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/)
    return o && q.trim().length > 1 ? o.lines.filter(l => { const t = `${l[1]} ${l[0]}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return w.every(k => t.includes(k)) }).sort((a, b) => a[2].length - b[2].length).slice(0, 40) : []
  }, [o, q])
  const open = (l: string) => { setLine(l.split(' ')); setQ(''); window.scrollTo(0, 0) }
  const { plan } = useStore()
  const learns = (side: 'w' | 'b') => !!plan?.topics.includes('openings') && plan.openings.some(p => p.name === name && p.side === side)
  const code = o?.lines.find(l => l[1] === name)?.[0]
  return (
    <Table above={<><span>{flip ? 'White' : 'Black'}</span><span className="soft">{best ? verdict(best.score) : ''}</span></>} below={<><span>{flip ? 'Black' : 'White'}</span><button className="link" onClick={() => setFlip(!flip)}>Turn the board</button></>}
      board={<Board fen={now.fen} last={now.move} flip={flip} moves={moves} onMove={u => step(moves.find(m => m.from + m.to + (m.promotion ?? '') === u)!.san)} />}>
      <h1>{name || 'Openings'}</h1>
      <p>{name ? `${code ? `Code ${code}. ` : ''}${total ? `${plural(total, 'game')} in the book from here.` : 'The book ends here, but the engine does not.'}` : 'What strong players do in the first moves, counted from 53,493 games. Play a move on the board, pick one below, or search 3,865 names.'}</p>
      {(bad1 || bad2) && <p className="notice">The book did not load. <button className="link" onClick={() => { again1(); again2() }}>Try again</button></p>}
      <label className="field">Find an opening<input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Najdorf, Marshall, Fried Liver" /></label>
      {found.length > 0 && <ul className="themes" style={{ columns: 1, maxHeight: 380, overflowY: 'auto' }}>{found.map(l => <li key={l[1] + l[2]}><button onClick={() => open(l[2])}>{l[1]}<span>{l[0]}</span></button></li>)}</ul>}
      {q.trim().length > 1 && !found.length && o && <p className="soft">No opening has that name. Try part of it.</p>}
      {!q && <>
        {line.length > 0 && <><Moves list={line} at={line.length} onPick={n => setLine(line.slice(0, n))} />
          <div className="row"><button className="btn mist small" onClick={() => setLine(line.slice(0, -1))}>Back</button><button className="btn mist small" onClick={() => setLine([])}>From the start</button><Link className="btn mist small" to={`/play?fen=${encodeURIComponent(now.fen)}`}>Play from here</Link><Link className="btn mist small" to={`/study?m=${all.slice(1).map(p => p.move!.from + p.move!.to + (p.move!.promotion ?? '')).join(',')}`}>Study it</Link></div>
          {name && (rows.length > 0 || line.length > 1) && <div className="row">{(['w', 'b'] as const).map(s => learns(s) ? <Link key={s} className="btn mist small" to="/practice">In your practice as {s === 'w' ? 'White' : 'Black'}</Link> : <button key={s} className="btn small" onClick={() => learnOpening({ name, line: line.join(' '), side: s })}>Learn it as {s === 'w' ? 'White' : 'Black'}</button>)}</div>}</>}
        {rows.length > 0 && <ul className="nexts" aria-label={`What ${turnOf(now.fen) === 'w' ? 'White' : 'Black'} plays here`}>{rows.slice(0, 14).map(r => (
          <li key={r.san}><button onClick={() => step(r.san)}><b>{r.san}</b><span className="soft">{r.n.toLocaleString('en')}</span>
            <span className="wdl" role="img" aria-label={`White won ${Math.round((100 * r.w) / r.n)}%, drawn ${Math.round((100 * r.d) / r.n)}%, Black won ${Math.round((100 * r.l) / r.n)}%`} title={`White ${Math.round((100 * r.w) / r.n)}%, draw ${Math.round((100 * r.d) / r.n)}%, Black ${Math.round((100 * r.l) / r.n)}%`}><i style={{ width: `${(100 * r.w) / r.n}%` }} /><i style={{ width: `${(100 * r.d) / r.n}%` }} /><i style={{ width: `${(100 * r.l) / r.n}%` }} /></span>
            <span>{nameOf(r.san)}</span></button></li>))}</ul>}
        {rows.length > 0 && <p className="soft">In each bar: White won, draw, Black won.</p>}
        {!rows.length && best && <p className="verdict">The engine likes {plies([best.moves[0]], now.fen)[1]?.move?.san}.</p>}
        {!line.length && o && <div className="stack"><h3>Start with a famous one</h3><div className="row">{FAMOUS.map(n => { const l = o.lines.find(r => r[1] === n); return l && <button key={n} className="chip" onClick={() => open(l[2])}>{n}</button> })}</div></div>}
      </>}
    </Table>
  )
}
