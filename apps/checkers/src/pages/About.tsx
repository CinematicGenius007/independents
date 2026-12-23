import { useRef, useState } from 'react'
import { Link } from '../router.tsx'
import { eraseAll, exportAll, importAll, setting, useStore } from '../store.ts'
import { sync } from '../sync.ts'
import { Choice } from '../ui/bits.tsx'

export function About() {
  const { settings } = useStore()
  const [note, setNote] = useState('')
  const [sure, setSure] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const save = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([exportAll()], { type: 'application/json' }))
    a.download = 'hopstitch.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <main className="plain">
      <h1>About Hopstitch</h1>
      <p>Checkers, also called English draughts: 8 by 8, 12 buttons a side, jumping is forced, and a plain button never goes back.</p>
      <div className="numbers">
        <span><b>12,301</b>shots</span><span><b>4,084</b>opening traps</span><span><b>302</b>three move starts</span><span><b>6,408,836</b>solved endings</span><span><b>23</b>shapes the coach knows by name</span>
      </div>
      <h2>Where it all comes from</h2>
      <p>The engine is written for this app and runs in your browser. The endings were solved move by move from the end of the game. The shots come from thousands of games the engine played, keeping every place where a gift wins by force. Opening names and their stories are from Hoyle’s Games Modernized, 1909. When something comes back in practice is worked out by FSRS, an open scheduler that Anki also uses.</p>
      <h2>Settings</h2>
      <Choice label="Square numbers" value={settings.numbers ? 'on' : 'off'} options={[{ id: 'on', name: 'Show' }, { id: 'off', name: 'Hide' }]} onChange={v => setting({ numbers: v === 'on' })} />
      <Choice label="Sound" value={settings.sound ? 'on' : 'off'} options={[{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }]} onChange={v => setting({ sound: v === 'on' })} />
      <h2>Your quilt and games</h2>
      <p>Everything you do is kept in this browser. With <Link to="/account">an account</Link> it is on all your devices. Without one, save a copy to move it. Games with a friend go through our server, which keeps the moves and the names you typed for up to 30 days, then deletes them.</p>
      <div className="row"><button className="pill" onClick={save}>Save a copy</button><button className="pill line" onClick={() => file.current?.click()}>Load a copy</button>
        <button className="link" onClick={() => { if (sure) { eraseAll(); setSure(false); setNote('Everything is erased.') } else setSure(true) }}>{sure ? (sync.on ? 'Tap again to erase it on all your devices' : 'Tap again to erase everything') : 'Erase everything'}</button></div>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) setNote(importAll(await f.text()) ? 'Loaded.' : 'That file is not a Hopstitch copy.'); e.target.value = '' }} />
      {note && <p className="notice" role="status">{note}</p>}
    </main>
  )
}
