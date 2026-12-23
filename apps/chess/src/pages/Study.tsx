import { useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { loadMasters, loadOpenings, openingName } from '../data.ts'
import { engineFailed, verdict } from '../engine.ts'
import { START, legal, plies, say, turnOf, uci } from '../game/line.ts'
import { mateNames } from '../game/mates.ts'
import { moment, moments } from '../game/moments.ts'
import { Link } from '../router.tsx'
import { tap } from '../sound.ts'
import { get, saveGame } from '../store.ts'
import { go } from '../router.tsx'
import { Board } from '../ui/Board.tsx'
import { Choice, Moves, Stepper, Table } from '../ui/bits.tsx'
import { useEngine } from '../ui/useEngine.ts'
import { useLoad } from '../ui/useLoad.ts'
import { useSights } from '../ui/Sights.tsx'

const check = (f: string | null) => { try { return f ? new Chess(f).fen() : null } catch { return null } }
export const points = (v: number) => (Math.abs(v) > 9000 ? `${v > 0 ? '' : '-'}M${10_000 - Math.abs(v)}` : `${v > 0 ? '+' : ''}${(v / 100).toFixed(1)}`)
interface First { root: string; line: string[]; at: number }
/** The address names a game, it does not carry its moves: `game` is one of yours, `master` one from the masters. Older links have the moves in `m`. */
export function Study() {
  const p = useMemo(() => new URLSearchParams(location.search), [])
  const open = (moves: string[], root = START): First => {
    const line = plies(moves, root).slice(1).map(x => x.move!.san)
    return { root, line, at: Math.max(0, Math.min(line.length, +(p.get('at') ?? 0) || 0)) }
  }
  const master = p.get('master')
  if (master) return <FromMasters id={master} open={open} />
  const id = p.get('game')
  const game = id ? get().games.find(g => g.id === id) : undefined
  if (id && !game) return <main className="plain"><h1>This game is not on this device</h1><p>Games are kept in the browser you played them in.</p><Link className="btn" to="/wall">See my wall</Link></main>
  return <Desk first={game ? open(game.moves, game.start) : open(p.get('m')?.split(',').filter(Boolean) ?? [], check(p.get('fen')) ?? START)} />
}
function FromMasters({ id, open }: { id: string; open(moves: string[]): First }) {
  const [m, failed, again] = useLoad(loadMasters)
  if (failed) return <main className="plain"><h1>The game did not load</h1><p>Check your connection.</p><button className="btn" onClick={again}>Try again</button></main>
  if (!m) return <main className="plain" aria-busy="true"><h1>Setting up the board</h1></main>
  const g = id[0] === 'm' ? m.mates[+id.slice(1)] : m.famous[+id]
  return <Desk first={open(g?.moves ?? [])} />
}
function Desk({ first }: { first: First }) {
  const [{ root, line }, setGame] = useState(first)
  const [at, setAt] = useState(first.at)
  const [flip, setFlip] = useState(false)
  const [deep, setDeep] = useState<'on' | 'off'>('on')
  const [paste, setPaste] = useState<string | null>(null)
  const [bad, setBad] = useState('')
  const [o] = useLoad(loadOpenings)
  const all = useMemo(() => plies(line, root), [line, root])
  const now = all[Math.min(at, all.length - 1)]
  const seen = useMemo(() => moments(all.slice(1).map(p => p.move), true), [all])
  const moves = useMemo(() => legal(now.fen), [now])
  const lines = useEngine(now.fen, deep === 'on' && moves.length > 0, { pv: 3, ms: 6000 })
  const eye = useSights(now.fen, true, 6)
  const end = useMemo(() => { const c = new Chess(now.fen); return c.isCheckmate() ? `Checkmate. ${mateNames(now.fen).map(m => m.name).slice(0, 2).join(', ')}` : c.isStalemate() ? 'Stalemate' : c.isInsufficientMaterial() ? 'Nobody can win this' : '' }, [now])
  const name = root === START ? openingName(o, all.slice(0, at + 1).map(p => p.fen)) : ''
  const step = (u: string) => {
    const m = moves.find(x => uci(x) === u)!
    tap(m.captured ? 'jump' : 'step')
    if (line[at] !== m.san) setGame({ root, line: [...line.slice(0, at), m.san], at: 0 })
    setAt(at + 1)
  }
  const load = () => {
    const t = (paste ?? '').trim()
    const f = check(t)
    if (f) { setGame({ root: f, line: [], at: 0 }); setAt(0); setPaste(null); setBad(''); return }
    try {
      const c = new Chess(); c.loadPgn(t)
      const h = c.history()
      if (!h.length) throw 0
      setGame({ root: check(c.getHeaders().FEN ?? null) ?? START, line: h, at: 0 }); setAt(h.length); setPaste(null); setBad('')
    } catch { setBad('That is not a position or a game I can read. Paste a FEN or a PGN.') }
  }
  const review = () => {
    const c = new Chess(all[all.length - 1].fen)
    const w = c.isCheckmate() ? (c.turn() === 'w' ? 'b' : 'w') : null
    go(`/review/${saveGame({ moves: line, you: flip ? 'b' : 'w', foe: 'A pasted game', winner: w, why: w ? 'checkmate' : 'agreed', ...(root !== START ? { start: root } : {}) })}`)
  }
  return (
    <Table above={<><span>{flip ? 'White' : 'Black'}</span><span className="soft">{lines[0] ? `Depth ${lines[0].depth}` : ''}</span></>} below={<><span>{flip ? 'Black' : 'White'}</span><button className="link" onClick={() => setFlip(!flip)}>Turn the board</button></>}
      board={<Board fen={now.fen} last={now.move} say={moment(now.move, true)} flip={flip} moves={moves} onMove={step} strokes={eye.marks.strokes} rings={eye.marks.rings} />}>
      <h1>{end || (lines[0] ? verdict(lines[0].score) : 'Study')}</h1>
      <p>{name || (at || root !== START ? `${turnOf(now.fen) === 'w' ? 'White' : 'Black'} to move.` : 'Move anything. The engine and the coach tell you what they see.')}</p>
      {engineFailed() && <p className="notice">The engine did not load. The coach still works.</p>}
      {lines.length > 0 && <ol className="lines">{lines.map(l => <li key={l.moves[0]}><button onClick={() => step(l.moves[0])}><b>{points(l.score)}</b><span>{say(now.fen, l.moves, 7).join(' ')}</span></button></li>)}</ol>}
      <h3>What the coach sees</h3>
      {eye.all.length ? eye.list : <p className="soft">Nothing worth a name yet.</p>}
      <div className="foot stack">
        {line.length > 0 && <><Stepper at={at} n={line.length} set={setAt} /><Moves list={line} seen={seen} at={at} onPick={setAt} black={turnOf(root) === 'b'} /></>}
        <Choice label="Engine" value={deep} options={[{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }]} onChange={setDeep} />
        <div className="row"><button className="btn mist small" onClick={() => setPaste(paste === null ? '' : null)}>Paste a game or position</button><Link className="btn mist small" to={`/play?fen=${encodeURIComponent(now.fen)}`}>Play from here</Link>{line.length > 9 && <button className="btn mist small" onClick={review}>Paint and review it</button>}<button className="btn mist small" onClick={() => { setGame({ root: START, line: [], at: 0 }); setAt(0) }}>Clear</button></div>
        {paste !== null && <form className="stack" style={{ width: '100%' }} onSubmit={e => { e.preventDefault(); load() }}><label className="field">FEN or PGN<textarea value={paste} onChange={e => setPaste(e.target.value)} spellCheck={false} autoFocus /></label>{bad && <p className="notice" role="alert">{bad}</p>}<button className="btn small">Set it up</button></form>}
      </div>
    </Table>
  )
}
