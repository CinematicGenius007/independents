import { useEffect, useRef } from 'react'
import type { How } from '../cards.ts'
/** Reports how one exercise went, once. A miss is told at once. A hint waits, because a wrong move may still follow. */
export function useTell<T>(what: T, onDone: (what: T, how: How) => void) {
  const now = useRef<{ hinted: boolean; told: boolean }>({ hinted: false, told: false })
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const mine: { hinted: boolean; told: boolean } = { hinted: false, told: false }
    now.current = mine
    return () => { if (mine.hinted && !mine.told) { mine.told = true; done.current(what, 'hint') } }
  }, [what])
  const tell = (how: How) => { if (!now.current.told) { now.current.told = true; done.current(what, how) } }
  return { miss: () => tell('miss'), hint: () => { now.current.hinted = true }, finish: () => tell(now.current.hinted ? 'hint' : 'clean') }
}
