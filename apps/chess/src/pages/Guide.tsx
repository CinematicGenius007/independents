import { useMemo, useState } from 'react'
import { loadGuide, themeName } from '../data.ts'
import { MATES, mateNames } from '../game/mates.ts'
import { KINDS, NAMES } from '../game/names.ts'
import type { Id } from '../game/names.ts'
import { turnOf } from '../game/line.ts'
import { Link } from '../router.tsx'
import { Board } from '../ui/Board.tsx'
import { Mini, Table } from '../ui/bits.tsx'
import { colourOf, sightMarks, sights } from '../ui/Sights.tsx'
import { useLoad } from '../ui/useLoad.ts'

const RELATED: Record<string, string> = { fork: 'fork', 'fork-ready': 'fork', 'pin-king': 'pin', 'pin-piece': 'pin', skewer: 'skewer', discovery: 'discoveredAttack', overloaded: 'deflection', hanging: 'hangingPiece', loose: 'hangingPiece', trapped: 'trappedPiece', 'mate-1': 'mateIn1', 'back-rank': 'backRankMate', 'king-attack': 'kingsideAttack', 'open-king': 'exposedKing', uncastled: 'exposedKing', 'weak-f': 'attackingF2F7', passed: 'advancedPawn', 'protected-passed': 'advancedPawn', 'connected-passed': 'advancedPawn', 'near-promotion': 'promotion', greek: 'sacrifice', windmill: 'discoveredCheck', behind: 'rookEndgame', lucena: 'rookEndgame', philidor: 'rookEndgame', opposition: 'pawnEndgame', 'opposite-ending': 'bishopEndgame' }
const KNOWN = new Set(['smotheredMate', 'backRankMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'operaMate', 'dovetailMate', 'hookMate', 'epauletteMate', 'swallowstailMate', 'balestraMate', 'blindSwineMate', 'cornerMate', 'doubleBishopMate', 'killBoxMate', 'morphysMate', 'pillsburysMate', 'triangleMate', 'vukovicMate'])
const ALL = [...KINDS.map(k => ({ name: k.name, ids: (Object.keys(NAMES) as Id[]).filter(i => NAMES[i][0] === k.id).map(i => ({ id: i as string, name: NAMES[i][1] as string, text: NAMES[i][2] as string })) })), { name: 'Checkmates', ids: MATES }]

export function Guide({ id }: { id: string }) {
  const [g, failed, again] = useLoad(loadGuide)
  const [q, setQ] = useState('')
  const flat = ALL.flatMap(k => k.ids.map(x => ({ ...x, kind: k.name })))
  const item = flat.find(x => x.id === id)
  if (item && g?.[id]) return <One key={id} item={item} rows={g[id]} next={flat[(flat.indexOf(item) + 1) % flat.length]} />
  const hit = (x: { name: string; text: string }) => !q || `${x.name} ${x.text}`.toLowerCase().includes(q.toLowerCase())
  return (
    <main className="plain">
      <div className="lead"><h1>Field guide</h1><p>{flat.length} things the coach can see on a board, each with positions from real games. They combine, so a normal middlegame shows ten or more at once.</p></div>
      <label className="field">Look something up<input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="outpost, pin, Carlsbad" /></label>
      {failed && <p className="notice">The positions did not load. <button className="link" onClick={again}>Try again</button></p>}
      {ALL.map(k => { const ids = k.ids.filter(hit); return ids.length > 0 && <section key={k.name} className="stack"><h2>{k.name}</h2><ul className="cards">{ids.map(x => <li key={x.id}><Link to={`/guide/${x.id}`}>{g?.[x.id] ? <Mini fen={g[x.id][0][0]} /> : <div className="painting" />}<b>{x.name}</b><i>{x.text}</i></Link></li>)}</ul></section> })}
      {q && !flat.some(hit) && <p>Nothing in the guide has that name.</p>}
    </main>
  )
}
function One({ item, rows, next }: { item: { id: string; name: string; text: string; kind: string }; rows: [string, string][]; next: { id: string; name: string } }) {
  const [i, setI] = useState(0)
  const [on, setOn] = useState(true)
  const [fen, from] = rows[i]
  const x = useMemo(() => sights(fen).find(s => s.id === item.id), [fen, item.id])
  const others = useMemo(() => [...mateNames(fen).filter(m => m.id !== item.id).map(m => ({ id: m.id, name: m.name })), ...[...new Map(sights(fen).filter(s => s.id !== item.id).map(s => [s.id, s.name])).entries()].map(([id, name]) => ({ id: id as string, name }))].slice(0, 8), [fen, item.id])
  const theme = RELATED[item.id] ?? (KNOWN.has(item.id) ? item.id : '')
  return (
    <Table above={<span className="soft">{from}</span>} below={<><span>{turnOf(fen) === 'w' ? 'White' : 'Black'} to move</span>{x && <button className="link" aria-pressed={on} onClick={() => setOn(!on)}>{on ? 'Hide the marks' : 'Show the marks'}</button>}</>} board={<Board fen={fen} {...(on && x ? sightMarks(x) : {})} />}>
      <p className="soft"><Link to="/guide">Field guide</Link>, {item.kind.toLowerCase()}</p>
      <h1>{item.name}</h1><p>{item.text}</p>
      {x && <div className="box" style={{ borderLeft: `12px solid ${colourOf(x)}` }}><p>{x.text.replace(item.text, '').trim() || 'It is marked on the board.'}</p></div>}
      <div className="row" role="group" aria-label="Examples">{rows.map((_, k) => <button key={k} className="chip" aria-pressed={k === i} onClick={() => setI(k)}>Example {k + 1}</button>)}</div>
      {others.length > 0 && <div className="stack" style={{ gap: 10 }}><h3>Also in this position</h3><div className="row">{others.map(o => <Link key={o.id} className="chip" to={`/guide/${o.id}`}>{o.name}</Link>)}</div></div>}
      <div className="foot row">{theme && <Link className="btn" to={`/puzzles/${theme}`}>Practise {themeName(theme).toLowerCase()}</Link>}<Link className="btn mist" to={`/study?fen=${encodeURIComponent(fen)}`}>Study it</Link><Link className="btn mist" to={`/guide/${next.id}`}>Next: {next.name}</Link></div>
    </Table>
  )
}
