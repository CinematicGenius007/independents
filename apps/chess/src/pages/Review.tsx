import { useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { painting } from '../art/paint.ts'
import { loadOpenings, openingName, themeName } from '../data.ts'
import { search, verdict } from '../engine.ts'
import { epd, number, plies, say, turnOf, uci } from '../game/line.ts'
import { mateNames } from '../game/mates.ts'
import { motifs } from '../game/see.ts'
import type { Motif } from '../game/see.ts'
import { Link, go } from '../router.tsx'
import { dropGame, plantCard, useStore } from '../store.ts'
import { Board } from '../ui/Board.tsx'
import { Moves, Painting, Ribbon, Stepper, plural, savePicture } from '../ui/bits.tsx'
import { useLoad } from '../ui/useLoad.ts'

interface Seen { v: number; best: string[] }
const cap = (n: number) => Math.max(-1000, Math.min(1000, n))
/** Which puzzles train the idea that was missed. */
const DRILL: Partial<Record<Motif, string>> = { mate: 'mateIn1', 'double-check': 'doubleCheck', 'discovered-check': 'discoveredCheck', 'discovered-attack': 'discoveredAttack', fork: 'fork', pin: 'pin', skewer: 'skewer', takes: 'hangingPiece', removes: 'capturingDefender', sacrifice: 'sacrifice', promotion: 'promotion', clears: 'clearance' }
export function Review({ id }: { id: string }) {
  const { games, cards } = useStore()
  const game = games.find(g => g.id === id)
  const all = useMemo(() => plies(game?.moves ?? [], game?.start), [game])
  const [at, setAt] = useState(0)
  const [seen, setSeen] = useState<Seen[]>([])
  const [bad, setBad] = useState(false)
  const [o] = useLoad(loadOpenings)
  useEffect(() => {
    let stale = false
    let stop = () => {}
    ;(async () => {
      const out: Seen[] = []
      for (const p of all) {
        if (stale) return
        const c = new Chess(p.fen)
        const k = turnOf(p.fen) === 'w' ? 1 : -1
        if (c.isCheckmate()) out.push({ v: -k * 10_000, best: [] })
        else if (c.isGameOver()) out.push({ v: 0, best: [] })
        else {
          const s = search(p.fen, { ms: 140 })
          stop = s.stop
          const [l] = await s.result
          if (stale) return
          if (!l) return setBad(true)
          out.push({ v: l.score * k, best: l.moves })
        }
        if (out.length % 5 === 0) setSeen([...out])
      }
      // A quick look finds the likely mistakes. A longer one makes sure of them before anyone is told.
      const cost = (i: number) => (turnOf(all[i].fen) === 'w' ? 1 : -1) * (cap(out[i].v) - cap(out[i + 1].v))
      const doubt = new Set<number>()
      for (const c of ['w', 'b']) all.slice(1).map((_, i) => i).filter(i => turnOf(all[i].fen) === c && cost(i) > 80).sort((a, b) => cost(b) - cost(a)).slice(0, 3).forEach(i => doubt.add(i).add(i + 1))
      setSeen(out.slice(0, -1))
      for (const i of doubt) {
        if (!out[i].best.length) continue
        const s = search(all[i].fen, { ms: 600 })
        stop = s.stop
        const [l] = await s.result
        if (stale) return
        if (l) out[i] = { v: l.score * (turnOf(all[i].fen) === 'w' ? 1 : -1), best: l.moves }
      }
      setSeen([...out])
      // The two worst mistakes come back in practice, unless the game was already decided.
      const you = game?.you ?? 'w'
      const flat = (i: number) => (you === 'w' ? 1 : -1) * cap(out[i].v)
      all.slice(1).map((_, i) => i).filter(i => doubt.has(i) && turnOf(all[i].fen) === you && cost(i) > 100 && out[i].best.length && flat(i) > -400 && flat(i + 1) < 400)
        .sort((a, b) => cost(b) - cost(a)).slice(0, 2).forEach(i => plantCard(`g:${epd(all[i].fen)}`, `${all[i].fen}|${out[i].best[0]}|${all[i + 1].move!.san}`))
    })()
    return () => { stale = true; stop() }
  }, [all])
  if (!game) return <main className="plain"><h1>This painting is not on this device</h1><p>Games are kept in the browser you played them in.</p><Link className="btn" to="/wall">See my wall</Link></main>
  const done = seen.length === all.length
  const lost = seen.slice(1).map((s, i) => (turnOf(all[i].fen) === 'w' ? 1 : -1) * (cap(seen[i].v) - cap(s.v)))
  const by = (i: number) => turnOf(all[i].fen)
  const worst = (c: 'w' | 'b') => lost.map((v, i) => ({ v, i })).filter(x => by(x.i) === c).sort((a, b) => b.v - a.v)[0]
  const slip = worst(game.you)
  const gift = worst(game.you === 'w' ? 'b' : 'w')
  const mine = lost.filter((_, i) => by(i) === game.you)
  const good = mine.length ? Math.round((100 * mine.filter(v => v < 40).length) / mine.length) : 0
  const punish = slip && slip.v > 80 ? seen[slip.i + 1].best[0] : undefined
  const idea = punish ? motifs(all[slip.i + 1].fen, punish).find(m => DRILL[m]) : undefined
  const missed = slip && slip.v > 80 && seen[slip.i].best[0] ? motifs(all[slip.i].fen, seen[slip.i].best[0]).find(m => DRILL[m]) : undefined
  const train = DRILL[(missed ?? idea)!] ?? ''
  const san = (i: number) => `${number(i, turnOf(all[0].fen))} ${all[i + 1].move!.san}`
  const now = all[at]
  const best = seen[at]?.best[0]
  const left = lost[at]
  const took = gift && gift.v > 80 && gift.i + 1 < lost.length ? lost[gift.i + 1] < 60 : false
  const end = all[all.length - 1]
  const name = game.start ? '' : openingName(o, all.map(p => p.fen))
  const notes = Object.fromEntries(lost.flatMap((v, i) => (v > 200 ? [[i, '#EF5034']] : v > 90 ? [[i, '#F5B82E']] : [])))
  const result = game.winner === null ? 'A draw' : game.winner === game.you ? 'You won' : `${game.foe} won`
  const show = (i: number) => { setAt(i); document.getElementById('board')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }) }
  const strokes = best && at < all.length - 1 ? [{ t: new Chess(now.fen).get(best.slice(0, 2) as 'a1')!.type, from: best.slice(0, 2), to: best.slice(2, 4) }] : undefined
  return (
    <main className="plain">
      <div className="after">
        <Painting moves={game.moves} hero={game.you} start={game.start} title="Your game as a painting" />
        <div className="stack">
          <h1>You painted this</h1>
          <p>{result} against {game.foe} in {plural(Math.ceil(game.moves.length / 2), 'move')}.{name ? ` The opening was the ${name}.` : ''}{game.why === 'checkmate' && mateNames(end.fen, all.length)[0] ? ` It ended in ${/^[aeiou]/i.test(mateNames(end.fen, all.length)[0].name) ? 'an' : 'a'} ${mateNames(end.fen, all.length)[0].name.replace(/^The /, '').replace(/^[A-Z](?=[a-z]+ )/, c => c.toLowerCase())}.` : ''}</p>
          <div className="box"><h3>One thing to work on</h3>
            {bad ? <p>The engine did not load, so there is no review. Check your connection and open this page again.</p> : !done ? <p>{seen.length === all.length - 1 ? 'The engine is checking the moves that matter once more.' : `The engine is reading your game, move ${Math.ceil(seen.length / 2)} of ${Math.ceil(all.length / 2)}.`}</p>
              : slip && slip.v > 80 ? <><p>{san(slip.i)} was the move that cost the most. {seen[slip.i].best.length ? `${say(all[slip.i].fen, seen[slip.i].best, 1)[0]} was better.` : ''} {train ? `The idea behind it is called ${themeName(train).toLowerCase()}.` : 'It was a quiet mistake, the kind that is easy to miss.'}{cards[`g:${epd(all[slip.i].fen)}`] ? ' The position comes back in your practice.' : ''}</p><button className="btn mist small" onClick={() => show(slip.i)}>Show me on the board</button></> : <p>No real mistakes. Play a stronger opponent next time.</p>}
          </div>
          {done && <p><b>{good}%</b> of your moves were as good as the engine’s, or very close.</p>}
          <div className="row">{train && <Link className="btn" to={`/puzzles/${train}`}>Practise {themeName(train).toLowerCase()}</Link>}<button className="btn mist" onClick={() => savePicture(painting(game.moves, { hero: game.you, start: game.start }), 'masterstroke')}>Save the painting</button><Link className="btn mist" to="/wall">See my wall</Link></div>
        </div>
      </div>
      {seen.length > 2 && <section className="stack" style={{ gap: 8 }}><h2>Who was ahead</h2><Ribbon scores={seen.map(s => s.v)} at={at} pick={i => setAt(Math.min(i, all.length - 1))} /><p className="soft">Lilac is White’s share, black is Black’s. Tap to jump to a move.</p></section>}
      {done && <div className="trio">
        <section className="stack"><h3>Your slip</h3>{slip && slip.v > 80 ? <><p>{san(slip.i)}. {punish ? `It allowed ${say(all[slip.i + 1].fen, [punish], 1)[0]}.` : ''}</p><button className="btn mist small" onClick={() => show(slip.i)}>Show me</button></> : <p>None worth naming.</p>}</section>
        <section className="stack"><h3>Their slip</h3>{gift && gift.v > 80 ? <><p>{san(gift.i)}. {took ? 'You saw it and made them pay.' : gift.i + 1 < lost.length ? 'You let it go.' : ''}</p><button className="btn mist small" onClick={() => show(gift.i + 1)}>Show me</button></> : <p>They gave you nothing.</p>}</section>
        <section className="stack"><h3>The end</h3><p>{game.why === 'checkmate' ? `${end.move!.san} and mate.` : `${verdict(seen[seen.length - 1].v)} when it stopped.`}</p><button className="btn mist small" onClick={() => show(all.length - 1)}>Show me</button></section>
      </div>}
      <div className="after" id="board">
        <div className="stack"><div style={{ width: '100%', maxWidth: 640 }}><Board fen={now.fen} last={now.move} flip={game.you === 'b'} strokes={strokes} /></div></div>
        <div className="stack"><h2>{at ? `After ${number(at - 1, turnOf(all[0].fen))} ${now.move!.san}` : 'The start'}</h2>
          <p>{seen[at] ? `${verdict(seen[at].v)}.` : ''} {best && at < all.length - 1 ? `Best now is ${say(now.fen, seen[at].best, 1)[0]}, drawn on the board.${left > 90 ? ` The game went ${all[at + 1].move!.san} instead.` : uci(all[at + 1].move!) === best ? ' That is what was played.' : ''}` : ''}</p>
          <Stepper at={at} n={all.length - 1} set={setAt} />
          <Moves list={game.moves} at={at} onPick={setAt} notes={notes} black={turnOf(all[0].fen) === 'b'} />
          <p className="soft">A red line under a move is a big mistake, a yellow one a smaller one.</p>
          <div className="row"><Link className="btn mist small" to={`/study?${game.start ? `fen=${encodeURIComponent(game.start)}&` : ''}m=${all.slice(1).map(p => uci(p.move!)).join(',')}&at=${at}`}>Study from here</Link><button className="link" onClick={() => { dropGame(id); go('/wall') }}>Take it off the wall for good</button></div>
        </div>
      </div>
    </main>
  )
}
