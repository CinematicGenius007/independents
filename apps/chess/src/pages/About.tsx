import { useRef, useState } from 'react'
import { LESSONS } from '../game/lessons.ts'
import { Link } from '../router.tsx'
import { eraseAll, exportAll, importAll, setting, useStore } from '../store.ts'
import { sync } from '../sync.ts'
import { Choice, download } from '../ui/bits.tsx'

export function About() {
  const { settings } = useStore()
  const [note, setNote] = useState('')
  const [sure, setSure] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const flip = (k: 'coords' | 'sound' | 'shapes' | 'bases', label: string) => <Choice label={label} value={settings[k] ? 'on' : 'off'} options={[{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }]} onChange={v => setting({ [k]: v === 'on' })} />
  return (
    <main className="plain">
      <h1>About Masterstroke</h1>
      <p>Chess as something to look at. Every piece has a colour and every move leaves a shape, so a whole game becomes one picture you can learn to read.</p>
      <div className="numbers"><span><b>79,166</b>puzzles</span><span><b>3,865</b>named openings</span><span><b>12,864</b>opening positions</span><span><b>1,093</b>master games</span><span><b>144</b>patterns with names</span><span><b>{LESSONS.length}</b>lessons</span></div>
      <h2>Settings</h2>
      {flip('coords', 'Letters and numbers on the board')}{flip('shapes', 'Move shapes when you pick up a piece')}{flip('bases', 'Coloured bases on the pieces')}{flip('sound', 'Sound')}
      <h2>Your wall and progress</h2>
      <p>Everything you do is kept in this browser. With <Link to="/account">an account</Link> it is on all your devices. Without one, save a copy to move it. Games with a friend go through our server, which keeps the moves and the names you typed for up to 30 days, then deletes them.</p>
      <div className="row"><button className="btn" onClick={() => download(new Blob([exportAll()], { type: 'application/json' }), 'masterstroke.json')}>Save a copy</button><button className="btn mist" onClick={() => file.current?.click()}>Load a copy</button>
        <button className="link" onClick={() => { if (sure) { eraseAll(); setSure(false); setNote('Everything is erased.') } else setSure(true) }}>{sure ? (sync.on ? 'Tap again to erase it on all your devices' : 'Tap again to erase everything') : 'Erase everything'}</button></div>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) setNote(importAll(await f.text()) ? 'Loaded.' : 'That file is not a Masterstroke copy.'); e.target.value = '' }} />
      {note && <p className="notice" role="status">{note}</p>}
      <h2>Where it all comes from</h2>
      <p>The engine is Stockfish 19, unchanged, running in your browser. The puzzles, the opening names and the recent games in the opening book are from the open data that Lichess gives away. The master games are public records. When something comes back in practice is worked out by FSRS, an open scheduler that Anki also uses. The coach, the lessons, the pieces and the paintings are made for this app.</p>
      <p>Masterstroke is free software under the GNU General Public License, version 3, the same licence as Stockfish. You may use, share and change it, as long as you pass on the same rights. <a href="/source.tar.gz" download>Download the source</a>, or get <a href="https://github.com/official-stockfish/Stockfish">Stockfish</a> and <a href="https://github.com/nmrugg/stockfish.js">its browser build</a> from their makers.</p>
    </main>
  )
}
