/** Client for the match server: private tables, quick match, reconnecting. */
import { useCallback, useEffect, useRef, useState } from 'react'

export interface TableState {
  t: 'state'
  code: string
  moves: string[]
  seats: ({ name: string; on: boolean } | null)[]
  you: 0 | 1 | -1
  clock: { base: number; inc: number } | null
  left: [number, number]
  running: boolean
  offer: 0 | 1 | null
  over: { winner: 0 | 1 | null; why: string } | null
  again: [boolean, boolean]
  round: number
  watching: number
  /** When this state arrived, for the local clock. */
  at: number
}
export const CLOCKS = [
  { id: 'none', name: 'No clock' },
  { id: '3+2', name: '3 min + 2 s' },
  { id: '10+0', name: '10 min' },
  { id: '15+10', name: '15 min + 10 s' },
]

const random = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x.toString(16).padStart(2, '0')).join('')
function player(): string[] {
  const k = 'match:player'
  try {
    const old = localStorage.getItem(k)
    if (old && /^[a-f0-9]+\.[a-f0-9]+$/.test(old)) return old.split('.')
    const made = `${random(9)}.${random(18)}`
    localStorage.setItem(k, made)
    return made.split('.')
  } catch {
    return (memory ??= [random(9), random(18)])
  }
}
let memory: string[] | undefined

export function matchClient(base: string) {
  const ws = (path: string) => new WebSocket(base.replace(/^http/, 'ws') + path, ['match', ...player()])

  async function create(clock: string, side: 'first' | 'second' | 'random', name: string): Promise<string> {
    const r = await fetch(`${base}/v1/tables`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Player': player().join('.') },
      body: JSON.stringify({ clock, side, name }),
    }).catch(() => null)
    if (!r) throw new Error('Could not reach the server. Check your connection and try again.')
    const j = (await r.json().catch(() => ({}))) as { code?: string; error?: string }
    if (!j.code) throw new Error(j.error ?? 'Could not open a game. Try again.')
    return j.code
  }

  function findOpponent(clock: string, name: string, on: { paired(code: string): void; failed(why: string): void }): () => void {
    const s = ws(`/v1/lobby?clock=${encodeURIComponent(clock)}&name=${encodeURIComponent(name)}`)
    let done = false
    const beat = setInterval(() => s.readyState === 1 && s.send('ping'), 25_000)
    const end = () => { done = true; clearInterval(beat) }
    s.onmessage = e => {
      if (e.data === 'pong') return
      const m = JSON.parse(e.data)
      if (m.t === 'paired') { end(); on.paired(m.code) }
      if (m.t === 'busy') { end(); on.failed('The server has opened all the games it can today.') }
    }
    s.onclose = () => { if (!done) { end(); on.failed('Lost the connection while waiting. Try again.') } }
    return () => { end(); s.close() }
  }

  function useTable(code: string, name: string, watch: boolean) {
    const [state, setState] = useState<TableState | null>(null)
    const [problem, setProblem] = useState<string | null>(null)
    const [note, setNote] = useState<{ why: string; at: number } | null>(null)
    const [said, setSaid] = useState<{ from: 0 | 1; i: number; at: number } | null>(null)
    const [online, setOnline] = useState(false)
    const sock = useRef<WebSocket | null>(null)
    const nameRef = useRef(name)
    nameRef.current = name
    useEffect(() => {
      let stop = false
      let tries = 0
      let timer = 0
      let seen = 0
      const open = () => {
        const s = ws(`/v1/tables/${code}?name=${encodeURIComponent(nameRef.current)}${watch ? '&watch=1' : ''}`)
        sock.current = s
        s.onopen = () => { tries = 0; seen = Date.now(); setOnline(true) }
        s.onmessage = e => {
          seen = Date.now()
          if (e.data === 'pong') return
          const m = JSON.parse(e.data)
          if (m.t === 'state') setState({ ...m, at: performance.now() })
          else if (m.t === 'no') setNote({ why: m.why, at: Date.now() })
          else if (m.t === 'say') setSaid({ from: m.from, i: m.i, at: Date.now() })
        }
        s.onclose = async e => {
          setOnline(false)
          if (stop) return
          if (e.code === 4000) return setProblem('This game is open in another tab.')
          if (e.code === 4001) return setProblem('This game was closed after a long time without a move.')
          if (tries++ === 0) {
            const r = await fetch(`${base}/v1/tables/${code}`).catch(() => null)
            if (stop) return
            if (r?.status === 404) return setProblem('There is no game with this code. It may have expired.')
          }
          timer = window.setTimeout(open, Math.min(15_000, 500 * 2 ** tries))
        }
      }
      setState(null)
      setProblem(null)
      open()
      const beat = setInterval(() => {
        const s = sock.current
        if (s?.readyState !== 1) return
        if (Date.now() - seen > 60_000) s.close()
        else s.send('ping')
      }, 25_000)
      return () => { stop = true; clearInterval(beat); clearTimeout(timer); sock.current?.close() }
    }, [code, watch])
    const send = useCallback((m: object) => {
      if (sock.current?.readyState === 1) sock.current.send(JSON.stringify(m))
      else setNote({ why: 'You are offline. Reconnecting.', at: Date.now() })
    }, [])
    return { state, problem, note, said, online, send }
  }
  return { create, findOpponent, useTable }
}

/** Milliseconds left for each side, ticking while the clock runs. */
export function useClock(s: TableState | null): [number, number] | null {
  const [, tick] = useState(0)
  const on = !!s?.running && !s.over
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => tick(n => n + 1), 200)
    return () => clearInterval(t)
  }, [on])
  if (!s?.clock) return null
  const left: [number, number] = [...s.left]
  if (on) left[s.moves.length % 2] = Math.max(0, left[s.moves.length % 2] - (performance.now() - s.at))
  return left
}
export const clockText = (ms: number) => {
  const t = Math.ceil(Math.max(0, ms) / 1000)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}
