import { useCallback, useEffect, useMemo, useState } from 'react'
import { when } from '../cards.ts'
import { loadShots } from '../data.ts'
import type { ShotRow } from '../data.ts'
import { openingOf } from '../game/book.ts'
import { shotName, word } from '../game/ideas.ts'
import { due as waiting, nearShot } from '../practice.ts'
import { Link } from '../router.tsx'
import { shotDone, useStore } from '../store.ts'
import { Board } from '../ui/Board.tsx'
import { useShot } from '../ui/Shot.tsx'
import { Choice, Moves, Table, plural } from '../ui/bits.tsx'

type Set = 'you' | '1-2' | '1-3' | '2-3' | '2-4' | 'three' | 'trap' | 'crown'
const SETS: { id: Set; name: string; fits(s: ShotRow): boolean }[] = [
  { id: 'you', name: 'At my level', fits: () => true },
  { id: '1-2', name: 'Two for one', fits: s => s.gives === 1 && s.takes === 2 },
  { id: '1-3', name: 'Three for one', fits: s => s.gives === 1 && s.takes >= 3 },
  { id: '2-3', name: 'Three for two', fits: s => s.gives === 2 && s.takes === 3 },
  { id: '2-4', name: 'Four for two', fits: s => s.gives === 2 && s.takes >= 4 },
  { id: 'three', name: 'Three gifts or more', fits: s => s.gives >= 3 },
  { id: 'trap', name: 'Opening traps', fits: s => !!s.opening },
  { id: 'crown', name: 'Ends in a king', fits: s => s.crowns },
]
const pick = (all: ShotRow[], set: Set, not?: string) => nearShot(all, s => s.id !== not && SETS.find(x => x.id === set)!.fits(s))

export function Shots() {
  const store = useStore()
  const [all, setAll] = useState<ShotRow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [set, setSet] = useState<Set>('you')
  const [row, setRow] = useState<ShotRow | null>(null)
  const load = useCallback(() => { setFailed(false); loadShots().then(a => { setAll(a); setRow(pick(a, 'you')) }, () => setFailed(true)) }, [])
  useEffect(load, [load])
  const g = useShot(row, (r, how) => shotDone(r.id, r.rating, how, !!r.opening))
  const due = waiting(store).length
  const card = row && store.cards[`p:${row.id}`]
  const solved = Object.keys(store.shots.solved).length
  const named = useMemo(() => (row?.opening ? openingOf(row.opening) : null), [row])
  const next = (s: Set = set) => { setSet(s); if (all) setRow(pick(all, s, row?.id)) }
  return (
    <Table
      above={<><span>White</span><span className="soft">{row ? `Difficulty ${row.rating}` : ''}</span></>}
      below={<><span>You, Red, to move</span><span className="soft">Your level {store.shots.rating}</span></>}
      board={<Board b={g.ready ? g.b : EMPTY} last={g.last} moves={g.moves} onMove={g.onMove} {...g.marks} />}>
      <h1>{!row ? (failed ? 'The shots did not load' : all ? 'That set is finished' : 'Finding a shot') : g.state === 'won' ? shotName(row) : 'Red to move and win a button or more'}</h1>
      {failed && <><p>Check your connection.</p><button className="pill gold" onClick={load}>Try again</button></>}
      {all && !row && <p>You have solved every position in it. Pick another set.</p>}
      {row && <>
        <p className="verdict" role="status">{g.note || (g.state === 'won' ? `Give ${word(row.gives)}, take ${word(row.takes)}.${row.wins ? ' It wins the game too.' : ''}` : 'White must jump whenever it can. Use that.')}</p>
        {g.state !== 'try' && row.opening && <div className="stack">
          <p>{named ? `This comes out of the ${named.name}. ` : ''}{row.opening.length % 2 ? 'In the game it was White who had the shot. The board is turned so you always play Red.' : 'This is how the game got here.'}</p>
          <Moves list={row.opening} />
        </div>}
        {g.state !== 'try' && card && <p className="soft">This one comes back {when(card.due)}, under Practice.</p>}
        <div className="row">
          {g.state === 'try'
            ? <><button className="pill gold" onClick={g.hint}>Hint</button><button className="pill line" onClick={g.show}>Show the shot</button></>
            : <><button className="pill gold" autoFocus onClick={() => next()}>Next shot</button><button className="pill line" onClick={g.again}>Look again</button></>}
        </div>
      </>}
      <div className="foot stack">
        <Choice label="What to practise" value={set} options={SETS} onChange={next} />
        <p className="soft">{plural(solved, 'shot')} solved of {(all?.length ?? 12301).toLocaleString('en')}. {store.shots.streak > 1 ? `${store.shots.streak} in a row.` : store.shots.best > 1 ? `Best run ${store.shots.best}.` : ''} {due > 0 && <Link to="/practice">Practice, {due} waiting</Link>}</p>
      </div>
    </Table>
  )
}
const EMPTY = Array<number>(33).fill(0)
