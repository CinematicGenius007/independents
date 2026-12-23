import { useEffect, useMemo, useRef, useState } from 'react'
import { loadOpenings, openingName } from '../data.ts'
import { legal, plies as walk, turnOf } from '../game/line.ts'
import { moment, moments } from '../game/moments.ts'
import { CLOCKS, clockText, useClock } from '../net.ts'
import { Link, go } from '../router.tsx'
import { server } from '../server.ts'
import { tap } from '../sound.ts'
import { saveGame, setName, useStore } from '../store.ts'
import { Board } from '../ui/Board.tsx'
import { Choice, Moves, Plate, Table } from '../ui/bits.tsx'
import { useLoad } from '../ui/useLoad.ts'
import { WHY, lead } from './Play.tsx'

export const SAY = ['Good luck', 'Nice move', 'Well played', 'Let me think', 'Oops', 'Thank you']

export function Friend() {
  const { name } = useStore()
  const [clock, setClock] = useState('none')
  const [side, setSide] = useState<'first' | 'second' | 'random'>('random')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])
  const create = async () => {
    setBusy(true); setError('')
    try { go(`/t/${await server.create(clock, side, name)}`) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  const find = () => {
    setError(''); setWaiting(true)
    stop.current = server.findOpponent(clock === 'none' ? '10+0' : clock, name, {
      paired: c => go(`/t/${c}`), failed: why => { setWaiting(false); setError(why) },
    })
  }
  const clean = code.toUpperCase().replace(/^.*\/T\//, '').replace(/[^A-Z0-9]/g, '')
  return (
    <main className="plain">
      <div className="split">
        <div className="stack">
          <h1>Play a friend</h1>
          <p>Open a table and send the link. No account, no download. If someone drops out, the game waits for them.</p>
          <div style={{ width: '100%', maxWidth: 340 }}><Plate t="n" /></div>
        </div>
        <div className="stack" style={{ gap: 28 }}>
          <label className="field">Your name<input value={name} maxLength={24} onChange={e => setName(e.target.value)} placeholder="Shown to the other player" autoComplete="nickname" /></label>
          <Choice label="Clock" value={clock} options={CLOCKS} onChange={setClock} />
          <Choice label="You play" value={side} options={[{ id: 'random', name: 'Either' }, { id: 'first', name: 'White' }, { id: 'second', name: 'Black' }]} onChange={setSide} />
          <div className="row"><button className="btn" disabled={busy || waiting} onClick={create}>{busy ? 'Opening' : 'Open a table'}</button>
            {waiting ? <button className="btn mist" onClick={() => { stop.current?.(); setWaiting(false) }}>Waiting for someone. Stop</button> : <button className="btn mist" onClick={find}>Find anyone</button>}</div>
          {waiting && <p className="soft">This works best when others are around. You can leave this page open.</p>}
          {error && <p className="notice" role="alert">{error}</p>}
          <form className="stack" onSubmit={e => { e.preventDefault(); if (clean.length === 8) go(`/t/${clean}`) }}>
            <label className="field">Have a code or a link?<input value={code} onChange={e => setCode(e.target.value)} placeholder="8 letters" autoCapitalize="characters" spellCheck={false} /></label>
            <button className="btn mist small" disabled={clean.length !== 8}>Sit down</button>
          </form>
        </div>
      </div>
    </main>
  )
}

export function OnlineTable({ code }: { code: string }) {
  const { name } = useStore()
  const [watch, setWatch] = useState(false)
  const { state: s, problem, note, said, online, send } = server.useTable(code, name, watch)
  const left = useClock(s)
  const [mine, setMine] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [sure, setSure] = useState(false)
  const kept = useRef('')
  const list = useMemo(() => (s ? (mine ? [...s.moves, mine] : s.moves) : []), [s, mine])
  const plies = useMemo(() => walk(list), [list])
  const now = plies[plies.length - 1]
  const you: 'w' | 'b' = s?.you === 1 ? 'b' : 'w'
  const [book] = useLoad(loadOpenings)
  const [painting, setKept] = useState('')
  const seated = !!s && s.you >= 0
  const full = !!s?.seats[0] && !!s.seats[1]
  const turn = seated && full && !s.over && !mine && turnOf(now.fen) === you
  const moves = useMemo(() => (turn ? legal(now.fen) : undefined), [turn, now])
  useEffect(() => setMine(null), [s?.moves.length, note?.at])
  useEffect(() => { if (s?.moves.length) tap(plies[plies.length - 1].move?.captured ? 'jump' : 'step') }, [s?.moves.length])
  useEffect(() => {
    if (!s?.over || s.you < 0 || s.moves.length < 2 || kept.current === `${s.code}${s.round}`) return
    kept.current = `${s.code}${s.round}`
    setKept(saveGame({ moves: plies.slice(1).map(p => p.move!.san), you, foe: s.seats[1 - s.you]?.name || 'A friend', winner: s.over.winner === null ? null : s.over.winner ? 'b' : 'w', why: s.over.why }))
  }, [s?.over])
  if (problem) return <main className="plain"><h1>This table is not available</h1><p>{problem}</p><Link className="btn" to="/friend">Open a new table</Link></main>
  if (!s) return <main className="plain" aria-busy="true"><h1>Finding the table</h1><p>{online ? '' : 'Connecting to the server.'}</p></main>
  const title = (i: 0 | 1) => {
    const p = s.seats[i]
    return <><span>{p ? (i === s.you ? 'You' : p.name || 'Guest') : 'Empty seat'}, {i ? 'Black' : 'White'} <span className="soft">{p && !p.on ? 'away' : lead(now.fen, i ? 'b' : 'w')}</span></span>{left && <span className={`clock${left[i] < 20_000 ? ' low' : ''}`}>{clockText(left[i])}</span>}</>
  }
  const low = (s.you === 1 ? 1 : 0) as 0 | 1
  const other = (1 - low) as 0 | 1
  const link = `${location.origin}/t/${s.code}`
  const share = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Masterstroke', text: 'Play chess with me', url: link })
      else { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000) }
    } catch { /* They closed the share sheet. */ }
  }
  const won = s.over && s.over.winner !== null && s.over.winner === s.you
  return (
    <Table above={title(other)} below={title(low)}
      board={<Board fen={now.fen} flip={you === 'b'} last={now.move} say={moment(now.move, false)} moves={moves} onMove={m => { setMine(m); send({ t: 'move', m, n: s.moves.length }) }} />}>
      <h1>{s.over ? (s.over.winner === null ? (s.over.why === 'called off' ? 'Called off' : 'A draw') : seated ? (won ? 'You won' : 'You lost') : `${s.over.winner ? 'Black' : 'White'} won`) : !full ? 'Waiting for the other player' : !seated ? 'You are watching' : turn ? now.move?.san.endsWith('+') ? 'You are in check' : 'Your move' : 'Their move'}</h1>
      {!online && <p className="notice" role="status">Connection lost. Trying again.</p>}
      {note && Date.now() - note.at < 6000 && <p className="notice" role="status">{note.why}</p>}
      {!full && !s.over && <><p>Send this link. The game starts when they open it.</p><p className="code">{s.code}</p><button className="btn" onClick={share}>{copied ? 'Copied' : 'Send the link'}</button></>}
      {s.over && <><p>{WHY[s.over.why] ?? s.over.why}</p>{seated && <div className="row"><button className="btn" disabled={s.again[s.you as 0 | 1]} onClick={() => send({ t: 'again' })}>{s.again[s.you as 0 | 1] ? 'Waiting for their answer' : s.again[1 - s.you] ? 'They want a rematch. Play' : 'Rematch, sides swapped'}</button><Link className="btn mist" to={painting ? `/review/${painting}` : '/wall'}>See the painting</Link></div>}</>}
      {said && Date.now() - said.at < 8000 && <p className="verdict" role="status">{said.from === s.you ? 'You' : s.seats[said.from]?.name || 'They'}: {SAY[said.i]}</p>}
      {s.offer !== null && !s.over && seated && s.offer !== s.you && <div className="stack"><p>They offer a draw.</p><div className="row"><button className="btn small" onClick={() => send({ t: 'draw' })}>Accept</button><button className="btn mist small" onClick={() => send({ t: 'no' })}>Play on</button></div></div>}
      {s.offer === s.you && !s.over && seated && <p>You offered a draw.</p>}
      <div className="foot stack">
        {openingName(book, plies.map(p => p.fen)) && <p className="soft">{openingName(book, plies.map(p => p.fen))}</p>}
        <Moves list={plies.slice(1).map(p => p.move!.san)} seen={moments(plies.slice(1).map(p => p.move), false)} />
        {seated && full && <div className="row">{SAY.map((t, i) => <button key={t} className="chip" onClick={() => send({ t: 'say', i })}>{t}</button>)}</div>}
        {seated && full && !s.over && <div className="row"><button className="btn mist small" disabled={s.offer === s.you} onClick={() => send({ t: 'draw' })}>Offer a draw</button>
          <button className="btn mist small" onClick={() => { if (sure) send({ t: 'resign' }); else { setSure(true); setTimeout(() => setSure(false), 3000) } }}>{sure ? 'Tap again to resign' : 'Resign'}</button></div>}
        {!seated && !watch && full && <button className="link" onClick={() => setWatch(true)}>Keep watching</button>}
        {s.watching > 0 && <p className="soft">{s.watching} watching</p>}
      </div>
    </Table>
  )
}
