import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { button, digits, felt, ring, squareAt, thread, xy } from '../art/cloth.ts'
import type { Tone } from '../art/cloth.ts'
import type { Board as Position, Move } from '../game/rules.ts'
import { useStore } from '../store.ts'

export interface Marks {
  threads?: { path: number[]; tone: Tone }[]
  rings?: { at: number; colour: string }[]
  tint?: Record<number, string>
  digits?: { at: number; v: number; colour: string }[]
}
interface Props extends Marks {
  b: Position
  flip?: boolean
  /** The move that led here. It is played as an animation. */
  last?: Move | null
  /** Legal moves for the person at the board. Leave out to lock it. */
  moves?: Move[]
  onMove?(m: Move): void
  onSquare?(n: number): void
  label?: string
  small?: boolean
}
const Art = memo(({ s }: { s: string }) => <g dangerouslySetInnerHTML={{ __html: s }} />)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function Board({ b, flip = false, last, moves, onMove, onSquare, threads, rings, tint, digits: nums, label, small }: Props) {
  const showNumbers = useStore().settings.numbers && !small
  const [partial, setPartial] = useState<number[]>([])
  const [focus, setFocus] = useState(0)
  const [drag, setDrag] = useState<{ from: number; x: number; y: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const pieces = useRef(new Map<number, SVGGElement>())
  const before = useRef(b)
  const dropped = useRef(false)
  const [ghosts, setGhosts] = useState<{ at: number; p: number }[]>([])
  const live = moves?.length ? moves : null

  useEffect(() => setPartial([]), [b, moves])
  useLayoutEffect(() => {
    const old = before.current
    before.current = b
    if (old === b || !last) return
    const end = last.path[last.path.length - 1]
    if (!old[last.path[0]] || !b[end] || dropped.current || still()) { dropped.current = false; return }
    const el = pieces.current.get(end)
    const [ex, ey] = xy(end, flip)
    const time = Math.min(900, 170 + 150 * (last.path.length - 1))
    el?.animate(last.path.map(n => { const [x, y] = xy(n, flip); return { transform: `translate(${x - ex}px, ${y - ey}px)` } }), { duration: time, easing: last.path.length > 2 ? 'linear' : 'ease-in-out' })
    if (last.caps.length) {
      setGhosts(last.caps.filter(n => old[n]).map(at => ({ at, p: old[at] })))
      const t = setTimeout(() => setGhosts([]), time)
      return () => { clearTimeout(t); setGhosts([]) }
    }
  }, [b, last, flip])

  const ground = useMemo(() => felt(tint, flip, small ? 'felt-s' : 'felt'), [tint, flip, small])
  const over = useMemo(() =>
    (rings ?? []).map(r => ring(r.at, r.colour, flip)).join('') + (threads ?? []).map(t => thread(t.path, t.tone, flip)).join(''), [rings, threads, flip])
  const numerals = useMemo(() => (nums ?? []).map(d => { const [x, y] = xy(d.at, flip); return digits(d.v, x, y, d.colour) }).join(''), [nums, flip])

  const fits = live?.filter(m => partial.every((n, i) => m.path[i] === n)) ?? []
  const next = partial.length ? [...new Set(fits.map(m => m.path[partial.length]))] : []
  const starts = new Set(live?.map(m => m.path[0]))
  const press = (n: number): boolean => {
    if (!n) return false
    onSquare?.(n)
    if (!live) return false
    if (partial.length) {
      if (next.includes(n)) {
        const path = [...partial, n]
        const done = fits.find(m => m.path.length === path.length && path.every((x, i) => m.path[i] === x))
        if (done) { setPartial([]); onMove?.(done) } else setPartial(path)
        return true
      }
      const ends = fits.filter(m => m.path[m.path.length - 1] === n)
      if (ends.length === 1) { setPartial([]); onMove?.(ends[0]); return true }
    }
    setPartial(starts.has(n) ? [n] : [])
    return false
  }
  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * 800, ((e.clientY - r.top) / r.height) * 800] as const
  }
  const down = (e: PointerEvent) => {
    if (e.button || (!live && !onSquare)) return
    const [x, y] = at(e)
    const n = squareAt(x, y, flip)
    press(n)
    if (starts.has(n)) {
      setDrag({ from: n, x, y })
      box.current!.setPointerCapture(e.pointerId)
    }
  }
  const move = (e: PointerEvent) => {
    if (!drag) return
    const [x, y] = at(e)
    setDrag({ ...drag, x, y })
  }
  const up = (e: PointerEvent) => {
    if (!drag) return
    const [x, y] = at(e)
    setDrag(null)
    const n = squareAt(x, y, flip)
    if (n && n !== drag.from) { dropped.current = true; if (!press(n)) dropped.current = false }
  }
  const keys = (e: KeyboardEvent, n: number) => {
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
    if (e.key === 'Escape') setPartial([])
    if (!d) return
    e.preventDefault()
    const [x, y] = xy(n, flip)
    // Green squares sit on every other column. Left and right stay in the row; up and down
    // slide one column over and back again, so the focus never drifts across the board.
    const side = Math.floor(x / 100) % 2 ? -100 : 100
    const to = d[0] ? squareAt(x + d[0] * 200, y, flip) : squareAt(x + side, y + d[1] * 100, flip)
    if (to) { setFocus(to); box.current!.querySelector<HTMLElement>(`[data-sq="${to}"]`)?.focus() }
  }
  const held = partial.length ? partial[0] : 0
  const lifted = partial.length > 1 ? partial[partial.length - 1] : 0
  const order = Array.from({ length: 32 }, (_, i) => i + 1)
  const tabStop = focus || [...starts][0] || 1
  const usable = !!(live || onSquare)
  return (
    <div ref={box} className={`board${usable ? ' usable' : ''}`} role="group" aria-label={label ?? 'Checkers board'}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
      <svg viewBox="0 0 800 800" aria-hidden="true">
        <Art s={ground} />
        {showNumbers && <g className="nums">{order.map(n => { const [x, y] = xy(n, flip); return <text key={n} x={x - 44} y={y - 30}>{n}</text> })}</g>}
        {last && !small && <g fill="#fff" opacity=".1">{[last.path[0], last.path[last.path.length - 1]].map(n => { const [x, y] = xy(n, flip); return <rect key={n} x={x - 50} y={y - 50} width="100" height="100" /> })}</g>}
        <Art s={numerals} />
        {ghosts.map(g => { const [x, y] = xy(g.at, flip); return <g key={`g${g.at}`} className="ghost" transform={`translate(${x} ${y})`} dangerouslySetInnerHTML={{ __html: button(g.p > 0, Math.abs(g.p) === 2) }} /> })}
        {order.filter(n => b[n]).map(n => {
          const [x, y] = xy(lifted && n === held ? lifted : n, flip)
          const dragging = drag?.from === n && partial[0] === n
          return (
            <g key={n} transform={dragging ? `translate(${drag.x} ${drag.y - 6}) scale(1.06)` : `translate(${x} ${y})`} className={held === n ? 'held' : undefined}>
              <g ref={el => { if (el) pieces.current.set(n, el); else pieces.current.delete(n) }}><Art s={button(b[n] > 0, Math.abs(b[n]) === 2)} /></g>
              {held === n && <circle r="46" fill="none" stroke="#E5A62B" strokeWidth="6" strokeDasharray="12 9" strokeLinecap="round" />}
            </g>
          )
        })}
        {next.map(n => { const [x, y] = xy(n, flip); return <circle key={`n${n}`} cx={x} cy={y} r="15" fill="#E5A62B" stroke="#0B1A16" strokeOpacity=".25" strokeWidth="4" /> })}
        <Art s={over} />
      </svg>
      {usable && order.map(n => {
        const [x, y] = xy(n, flip)
        const p = b[n]
        return <button key={n} type="button" data-sq={n} tabIndex={n === tabStop ? 0 : -1} style={{ left: `${x / 8 - 6.25}%`, top: `${y / 8 - 6.25}%` }}
          aria-label={`Square ${n}, ${p ? `${p > 0 ? 'red' : 'white'} ${Math.abs(p) === 2 ? 'king' : 'button'}` : 'empty'}${next.includes(n) ? ', can move here' : ''}`}
          onFocus={() => setFocus(n)} onKeyDown={e => keys(e, n)} onClick={() => press(n)} />
      })}
    </div>
  )
}
