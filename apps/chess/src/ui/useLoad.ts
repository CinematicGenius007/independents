import { useCallback, useEffect, useState } from 'react'
/** A data file: its value, whether it failed, and a way to try again. */
export function useLoad<V>(f: () => Promise<V>): [V | null, boolean, () => void] {
  const [v, setV] = useState<V | null>(null)
  const [bad, setBad] = useState(false)
  const load = useCallback(() => { setBad(false); f().then(x => setV(() => x), () => setBad(true)) }, [f])
  useEffect(load, [load])
  return [v, bad, load]
}
