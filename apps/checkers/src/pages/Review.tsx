import { useEffect, useMemo, useState } from 'react'
import { think } from '../game/ask.ts'
import { openingOf } from '../game/book.ts'
import { shotName } from '../game/ideas.ts'
import { linePlies } from '../game/line.ts'
import { key, legalMoves, long, short } from '../game/rules.ts'
import type { Move, Side } from '../game/rules.ts'
import { findShot } from '../game/shots.ts'
import { Link, go } from '../router.tsx'
import { dropGame, plantCard, useStore } from '../store.ts'
import { Board } from '../ui/Board.tsx'
import type { Marks } from '../ui/Board.tsx'
import { Moves, Stepper, Tartan, plural } from '../ui/bits.tsx'

interface Judged { ply: number; side: Side; best: Move; score: number; lost: number; only: number }
const cap = (n: number) => Math.max(-900, Math.min(900, n))

export function Review({ id }: { id: string }) {
  const { games, cards } = useStore()
  const game = games.find(g => g.id === id)
  const plies = useMemo(() => linePlies(game?.moves ?? []), [game])
  const [at, setAt] = useState(0)
  const [done, setDone] = useState(false)
  const [seen, setSeen] = useState<Judged[]>([])
  useEffect(() => {
    let stale = false
    ;(async () => {
      const all: Judged[] = []
      for (let i = 0; i + 1 < plies.length && !stale; i++) {
        const p = plies[i]
        const did = long(plies[i + 1].move!)
        if (legalMoves(p.b, p.side).length < 2) continue
        const r = await think(p.b, p.side, { depth: 8, ms: 160, all: true })
        const mine = r.lines.find(l => long(l.move) === did)
        if (!mine) continue
        const top = cap(r.lines[0].score)
        all.push({ ply: i, side: p.side, best: r.lines[0].move, score: top * p.side, lost: top - cap(mine.score), only: long(r.lines[0].move) === did && r.lines[1] ? top - cap(r.lines[1].score) : 0 })
        if (all.length % 4 === 0 && !stale) setSeen([...all])
      }
      if (stale) return
      setSeen([...all]); setDone(true)
      // The two worst mistakes come back in practice, unless the game was already decided.
      all.filter(j => { const top = j.score * j.side; return j.side === game?.you && j.lost > 40 && top > -300 && top - j.lost < 300 }).sort((a, b) => b.lost - a.lost).slice(0, 2)
        .forEach(j => { const k = key(plies[j.ply].b, j.side); plantCard(`g:${k}`, `${long(j.best)}|${long(plies[j.ply + 1].move!)}`) })
    })()
    return () => { stale = true }
  }, [plies])
  if (!game) return <main className="plain"><h1>This cloth is not on this device</h1><p>Games are kept in the browser you played them in.</p><Link className="pill" to="/cloth">See my cloth</Link></main>
  const yours = seen.filter(j => j.side === game.you)
  const slip = [...yours].sort((a, b) => b.lost - a.lost)[0]
  const gem = [...yours].filter(j => j.lost === 0).sort((a, b) => b.only - a.only)[0]
  const clean = yours.length ? Math.round((100 * yours.filter(j => j.lost <= 12).length) / yours.length) : 0
  const now = plies[at]
  const here = seen.find(j => j.ply === at)
  const shotMissed = slip && findShot(plies[slip.ply].b, game.you)
  const marks: Marks = here && at + 1 < plies.length ? { threads: [{ path: here.best.path, tone: 'answer' }, ...(here.lost > 12 ? [{ path: plies[at + 1].move!.path, tone: 'gift' as const }] : [])] } : {}
  const title = game.winner === 0 ? 'A draw' : game.winner === game.you ? 'You won' : `${game.foe} won`
  const scores = seen.map(j => j.score)
  return (
    <main style={{ flex: 1, background: 'var(--linen)' }}>
      <div className="cloth-hero"><Tartan moves={game.moves} w={1440} h={560} scale={1.15} title="Your game as a cloth" />
        <div className="tag"><h1>You wove this</h1><p>{title} against {game.foe} in {plural(Math.ceil(game.moves.length / 2), 'move')}. {openingOf(game.moves) ? `The opening was the ${openingOf(game.moves)!.name}.` : ''}</p></div>
      </div>
      <div className="three">
        <section className="stack"><h2>Reading the cloth</h2>
          <p>Red goes down, White goes across. Mustard marks a capture, and a wide stripe is a big jump.</p>
          {scores.length > 2 && <Thread scores={scores} pick={i => setAt(seen[i].ply)} />}
          <p>{done ? `${clean}% of your free choices were as good as the engine\u2019s.` : 'The engine is reading your game.'}</p>
        </section>
        <section className="stack"><h2>The best stitch</h2>
          {gem && gem.only > 25 ? <><p>Move {Math.floor(gem.ply / 2) + 1}, {short(plies[gem.ply + 1].move!)}. Every other move was clearly worse, and you found it.</p><button className="pill line small" onClick={() => setAt(gem.ply)}>Show me</button></> : <p>{done ? 'No single move decided this one. You had several good choices most of the time.' : 'Looking.'}</p>}
        </section>
        <section className="stack"><h2>The loose thread</h2>
          {slip && slip.lost > 25 ? <><p>Move {Math.floor(slip.ply / 2) + 1}. You played {short(plies[slip.ply + 1].move!)}, and {short(slip.best)} was better{shotMissed ? `. It starts a shot: ${shotName(shotMissed).toLowerCase()}` : ''}.{cards[`g:${key(plies[slip.ply].b, slip.side)}`] ? ' The position comes back in your practice.' : ''}</p><button className="pill small" onClick={() => setAt(slip.ply)}>Show me</button></> : <p>{done ? 'Nothing came undone. That is a clean game.' : 'Looking.'}</p>}
        </section>
      </div>
      <div className="three" style={{ gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', paddingTop: 0 }} data-two>
        <div className="stack"><div style={{ width: '100%', maxWidth: 600 }}><Board b={now.b} flip={game.you < 0} last={now.move} {...marks} /></div><Stepper at={at} n={plies.length - 1} set={setAt} /></div>
        <div className="stack"><h2>{at ? `After ${long(plies[at].move!)}` : 'The start'}</h2>
          <p>{here ? (here.lost > 12 ? `Best was ${short(here.best)}, in yellow. The move played is in pink.` : `${short(here.best)} is best here.`) : at + 1 < plies.length ? 'Only one legal move.' : 'The end.'}</p>
          <Moves list={game.moves} at={at} onPick={setAt} />
          <div className="row"><button className="pill line small" onClick={() => { dropGame(id); go('/cloth') }}>Fold it away for good</button><Link className="link" to="/play">Play another</Link></div>
        </div>
      </div>
    </main>
  )
}
/** Who was ahead, move by move, as a line of stitching. */
function Thread({ scores, pick }: { scores: number[]; pick(i: number): void }) {
  const w = 400
  const x = (i: number) => (i / (scores.length - 1)) * w
  const y = (v: number) => 60 - 52 * Math.tanh(v / 160)
  return (
    <svg viewBox="0 0 400 120" style={{ width: '100%', cursor: 'pointer' }} role="img" aria-label="Who was ahead. Up is Red, down is White."
      onClick={e => { const r = e.currentTarget.getBoundingClientRect(); pick(Math.round(((e.clientX - r.left) / r.width) * (scores.length - 1))) }}>
      <path d={`M0 60H${w}`} stroke="#1C2547" strokeOpacity=".3" strokeWidth="2" strokeDasharray="4 7" />
      <path d={scores.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} fill="none" stroke="#B4232E" strokeWidth="5" strokeDasharray="12 8" strokeLinecap="round" strokeLinejoin="round" />
      <text x="0" y="14" fontSize="14" fill="#4C587A">Red ahead</text><text x="0" y="116" fontSize="14" fill="#4C587A">White ahead</text>
    </svg>
  )
}
