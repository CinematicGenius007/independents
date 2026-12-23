import { useEffect, useState } from 'react'
import { search } from '../engine.ts'
import type { Line } from '../engine.ts'
import { turnOf } from '../game/line.ts'

/** Lines for a position, updated while the engine looks deeper. Scores are turned to White's side. */
export function useEngine(fen: string, on: boolean, { pv = 3, ms = 1500 } = {}): Line[] {
  const [s, set] = useState<{ fen: string; lines: Line[] }>({ fen: '', lines: [] })
  useEffect(() => {
    if (!on) return
    const k = turnOf(fen) === 'w' ? 1 : -1
    let live = true
    const put = (l: Line[]) => { if (live && l.length) set({ fen, lines: l.map(x => ({ ...x, score: x.score * k })) }) }
    const q = search(fen, { pv, ms, tick: put })
    q.result.then(put)
    return () => { live = false; q.stop() }
  }, [fen, on, pv, ms])
  return on && s.fen === fen ? s.lines : []
}
