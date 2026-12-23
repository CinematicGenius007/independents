import { useEffect, useMemo, useState } from 'react'
import { C } from '../art/cloth.ts'
import { LEVELS, look, reply } from '../game/ask.ts'
import { SETS } from '../game/famous.ts'
import { key, legalMoves } from '../game/rules.ts'
import type { Board as Position, Side } from '../game/rules.ts'
import { tap } from '../sound.ts'
import { cardDone } from '../store.ts'
import { useGame } from '../useGame.ts'
import { Board } from '../ui/Board.tsx'
import type { Marks } from '../ui/Board.tsx'
import { Choice, Moves, Table, plural } from '../ui/bits.tsx'
import { useTell } from '../ui/useTell.ts'

const TOOLS: { id: string; name: string; p: number }[] = [{ id: 'rk', name: 'Red king', p: 2 }, { id: 'r', name: 'Red button', p: 1 }, { id: 'wk', name: 'White king', p: -2 }, { id: 'w', name: 'White button', p: -1 }]
/** Code from the tables, seen from Red's side: moves to a Red win, a loss, or no win. */
const colour = (win: boolean, moves: number) => !win ? C.sky : moves <= 4 ? '#F3C658' : moves <= 7 ? C.mustard : moves <= 10 ? C.pink : moves <= 12 ? '#D3566A' : C.red
const NONE = '#7C8A93'

export function Endings() {
  const [b, setB] = useState(SETS[0].b)
  const [hand, setHand] = useState(SETS[0].hand)
  const [side, setSide] = useState<Side>(1)
  const [note, setNote] = useState(SETS[0].note)
  const [map, setMap] = useState<Record<number, number> | null>(null)
  const [here, setHere] = useState<number | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [chase, setChase] = useState<Side | null>(null)
  const g = useGame(b)
  const n = b.filter(Boolean).length
  const p = b[hand]

  useEffect(() => {
    let stale = false
    const base = b.slice()
    base[hand] = 0
    const list: [Position, Side][] = []
    const at: number[] = []
    for (let s = 1; s <= 32; s++) {
      if (base[s] || (p === 1 && s > 28) || (p === -1 && s < 5)) continue
      const c = base.slice()
      c[s] = p
      list.push([c, side]); at.push(s)
    }
    look([...list, [b, side]]).then(r => {
      if (stale) return
      if (!r) return setFailed(true)
      setHere(r[r.length - 1])
      setMap(Object.fromEntries(at.map((s, i) => [s, r[i]])))
    })
    return () => { stale = true }
  }, [b, hand, side, p])

  useEffect(() => {
    if (!chase || g.over || g.now.side === chase) return
    let stale = false
    const t = setTimeout(() => reply(g.now.b, g.now.side, LEVELS[4]).then(m => { if (m && !stale) { tap(m.caps.length ? 'jump' : 'step'); g.add(m) } }), 450)
    return () => { stale = true; clearTimeout(t) }
  }, [chase, g.now, g.over])
  const [live, setLive] = useState<number | null>(null)
  useEffect(() => { if (chase) look([[g.now.b, g.now.side]]).then(r => setLive(r?.[0] ?? null)) }, [chase, g.now])

  // A won ending with Red to move joins the practice pile once you have played it.
  const won = chase === 1 && side > 0 && !!here && here > 0 && here % 2 === 0
  const tell = useTell(chase, (_, how) => { if (won) cardDone(`e:${key(b, 1)}`, how) })
  useEffect(() => {
    if (!won || g.plies.length < 2) return
    if (g.over) { if (g.over.winner === 1) tell.finish(); else tell.miss() } else if (g.now.side < 0) look([[g.now.b, -1]]).then(r => { if (r && r[0] >= 0 && r[0] % 2 === 0) tell.miss() })
  }, [won, g.now, g.over])

  const say = (v: number | null, s: Side) => {
    if (v === null) return 'Reading the tables'
    if (v < 0) return 'This position cannot happen'
    if (v === 0) return 'No win for either side'
    const w = v % 2 === 0 ? s : -s
    return v === 1 ? `${w > 0 ? 'Red' : 'White'} has won` : `${w > 0 ? 'Red' : 'White'} wins in ${plural(Math.ceil((v - 1) / 2), 'move')}`
  }
  const marks: Marks = useMemo(() => {
    if (!map) return {}
    const tint: Record<number, string> = {}
    const digits: NonNullable<Marks['digits']> = []
    for (const [s, v] of Object.entries(map)) {
      const win = (v % 2 === 0) === side > 0
      const moves = Math.ceil((v - 1) / 2)
      if (v < 0) continue
      tint[+s] = v === 0 ? NONE : colour(win, moves)
      if (v > 0 && +s !== hand) digits.push({ at: +s, v: moves, colour: win && moves > 10 ? '#fff' : C.navy })
    }
    return { tint, digits, rings: [{ at: hand, colour: C.navy }] }
  }, [map, hand, side])
  const press = (s: number) => {
    if (adding) {
      const t = TOOLS.find(t => t.id === adding)!
      if (b[s] || n >= 4 || (t.p === 1 && s > 28) || (t.p === -1 && s < 5)) return
      const c = b.slice(); c[s] = t.p; setB(c); setHand(s); setAdding(null)
    } else if (b[s]) setHand(s)
    else if (map && s in map) { const c = b.slice(); c[hand] = 0; c[s] = p; setB(c); setHand(s) }
  }
  const remove = () => { const c = b.slice(); c[hand] = 0; const o = c.findIndex(Boolean); if (o > 0) { setB(c); setHand(o) } }
  const both = b.some(x => x > 0) && b.some(x => x < 0)

  if (chase) return (
    <Table tone="green" above={<span>{chase > 0 ? 'White' : 'Red'}, perfect play</span>} below={<><span>You, {chase > 0 ? 'Red' : 'White'}</span><span className="soft">{g.over ? '' : say(live, g.now.side)}</span></>}
      board={<Board b={g.now.b} flip={chase < 0} last={g.now.move} moves={!g.over && g.now.side === chase ? g.moves : undefined} onMove={m => { tap(m.caps.length ? 'jump' : 'step'); g.add(m) }} />}>
      <h1>{g.over ? (g.over.winner === chase ? 'Caught' : g.over.winner === 0 ? 'It got away' : 'It caught you') : 'The chase'}</h1>
      <p>{g.over ? (g.over.winner === chase ? `That took you ${plural(Math.ceil(g.text.length / 2), 'move')}.` : 'Have another go, or look at the map to see where it slipped.') : 'The other side never makes a mistake. The line under the board tells you after each move whether the win is still there.'}</p>
      <div className="row"><button className="pill gold" onClick={() => { if (g.plies.length > 1) tell.miss(); g.reset(b, side) }}>Start over</button><button className="pill line" disabled={g.plies.length < 3} onClick={() => { tell.hint(); g.back(g.now.side === chase || g.over ? 2 : 1) }}>Take back</button></div>
      <button className="link" onClick={() => setChase(null)}>Back to the map</button>
      <div className="foot"><Moves list={g.text} first={side} /></div>
    </Table>
  )
  return (
    <Table tone="green" board={<Board b={b} onSquare={press} {...marks} />}>
      <h1>{failed ? 'The tables did not load' : both ? say(here, side) : 'Add a piece for each side'}</h1>
      <p>{note || 'Every square shows what happens if the ringed piece stands there.'}</p>
      <Choice label="Famous endings" value={SETS.find(s => key(s.b, 1) === key(b, 1))?.name ?? ''} options={SETS.map(s => ({ id: s.name, name: s.name }))} onChange={v => { const s = SETS.find(s => s.name === v)!; setB(s.b); setHand(s.hand); setSide(s.side); setNote(s.note); setAdding(null) }} />
      <Choice label="To move" value={side > 0 ? 'r' : 'w'} options={[{ id: 'r', name: 'Red' }, { id: 'w', name: 'White' }]} onChange={v => setSide(v === 'r' ? 1 : -1)} />
      <div className="stack" style={{ gap: 8, width: '100%' }}><b>Moves until Red wins</b><div className="swatches">
        {[['#F3C658', '1 to 4'], [C.mustard, '5 to 7'], [C.pink, '8 to 10'], ['#D3566A', '11, 12'], [C.red, '13 up'], [NONE, 'No win'], [C.sky, 'White wins']].map(([c, t]) => <span key={t}><i style={{ background: c }} />{t}</span>)}
      </div></div>
      <div className="row"><button className="pill gold" disabled={!both || !here || !legalMoves(b, side).length} onClick={() => { g.reset(b, side); setChase(1) }}>Start the chase</button><button className="pill line" disabled={!both || !here || !legalMoves(b, side).length} onClick={() => { g.reset(b, side); setChase(-1) }}>Play the other side</button></div>
      <div className="foot stack">
        <p>{adding ? 'Tap an empty square to place it.' : 'Tap a piece to pick it up, then tap where it should stand.'}</p>
        <div className="row">{TOOLS.map(t => <button key={t.id} className="chip" aria-pressed={adding === t.id} disabled={n >= 4} onClick={() => { setAdding(adding === t.id ? null : t.id); setNote('') }}>Add {t.name.toLowerCase()}</button>)}<button className="chip" disabled={n < 2} onClick={() => { remove(); setNote('') }}>Remove the ringed one</button></div>
        <p className="soft">All 6,408,836 positions with four pieces or fewer are solved. Numbers are moves to win with best play.</p>
      </div>
    </Table>
  )
}
