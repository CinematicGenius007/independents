import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { Chess } from 'chess.js'
import { COLOUR, ground, mark, piece, squareAt, xy } from '../art/paint.ts'
import type { MarkStyle } from '../art/paint.ts'
import { NAME, at as index, file, grid, name, rank, sq } from '../game/grid.ts'
import type { T } from '../game/grid.ts'
import type { Moment } from '../game/moments.ts'
import { useStore } from '../store.ts'

/** Only what the board needs from a move. A full move from chess.js fits. */
export interface Step { from: string; to: string; promotion?: string; captured?: string }
export interface Stroke extends MarkStyle { t: T; from: string; to: string }
export interface Marks { strokes?: Stroke[]; rings?: { at: string; c: string }[]; tint?: Record<string, string>; goals?: string[] }
interface Props extends Marks {
  fen: string
  flip?: boolean
  /** The move that led here. It is played as an animation. */
  last?: Step | null
  /** Legal moves for the person at the board. Leave out to lock it. */
  moves?: Step[]
  onMove?(uci: string): void
  onSquare?(s: string): void
  label?: string
  /** What was worth noticing in the last move. Shown next to it for a moment. */
  say?: Moment | null
}
const Art = memo(({ s }: { s: string }) => <g dangerouslySetInnerHTML={{ __html: s }} />)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** The king that is in check and the pieces that give it. Lessons show boards without kings, which are never in check. */
function checked(fen: string): { king: string; by: string[]; mate: boolean } | null {
  try {
    const c = new Chess(fen)
    if (!c.inCheck()) return null
    const king = c.findPiece({ type: 'k', color: c.turn() })[0]
    return { king, by: c.attackers(king, c.turn() === 'w' ? 'b' : 'w'), mate: c.isCheckmate() }
  } catch { return null }
}
const RED = '#EF5034'
const ALL = Array.from({ length: 64 }, (_, i) => name(i))
/** For long-range pieces only the last square of each direction gets a stroke. */
function ends(from: string, to: string[]): string[] {
  const far = new Map<string, string>()
  const a = index(from)
  for (const t of to) {
    const b = index(t)
    const dx = file(b) - file(a)
    const dy = rank(b) - rank(a)
    const k = dx && dy && Math.abs(dx) !== Math.abs(dy) ? t : `${Math.sign(dx)},${Math.sign(dy)}`
    const was = far.get(k)
    if (!was || Math.max(Math.abs(dx), Math.abs(dy)) > Math.max(Math.abs(file(index(was)) - file(a)), Math.abs(rank(index(was)) - rank(a)))) far.set(k, t)
  }
  return [...far.values()]
}

export function Board({ fen, flip = false, last, moves, onMove, onSquare, strokes, rings, tint, goals, label, say }: Props) {
  const { settings } = useStore()
  const g = useMemo(() => grid(fen), [fen])
  const check = useMemo(() => checked(fen), [fen])
  const [held, setHeld] = useState('')
  const [ask, setAsk] = useState<{ from: string; to: string } | null>(null)
  const [focus, setFocus] = useState('')
  const [drag, setDrag] = useState<{ from: string; x: number; y: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const pieces = useRef(new Map<string, SVGGElement>())
  const before = useRef(g)
  const dropped = useRef(false)
  const wasHeld = useRef(false)
  const [ghost, setGhost] = useState<{ at: string; t: T; w: boolean } | null>(null)
  const live = moves?.length ? moves : null

  useEffect(() => { setHeld(''); setAsk(null) }, [fen, moves])
  useLayoutEffect(() => {
    const old = before.current
    before.current = g
    if (old === g || !last || !old[index(last.from)] || !g[index(last.to)]) return
    const skip = dropped.current || still()
    dropped.current = false
    const slide = (from: string, to: string) => {
      const [x, y] = xy(from, flip)
      const [a, b] = xy(to, flip)
      pieces.current.get(to)?.animate([{ transform: `translate(${x - a}px, ${y - b}px)` }, { transform: 'none' }], { duration: 200, easing: 'ease-in-out' })
    }
    if (!skip) slide(last.from, last.to)
    if (g[index(last.to)]!.t === 'k' && Math.abs(file(index(last.from)) - file(index(last.to))) === 2 && !still()) {
      const r = last.to[1]
      if (last.to[0] === 'g') slide('h' + r, 'f' + r); else slide('a' + r, 'd' + r)
    }
    const p = old[index(last.to)]
    if (p && !skip) {
      setGhost({ at: last.to, t: p.t, w: p.c === 'w' })
      const t = setTimeout(() => setGhost(null), 220)
      return () => { clearTimeout(t); setGhost(null) }
    }
  }, [g, last, flip])

  const floor = useMemo(() => ground(flip, settings.coords, { ...(last ? { [last.from]: '#F9E3A9', [last.to]: '#F9E3A9' } : {}), ...(check ? { [check.king]: RED } : {}), ...tint }), [flip, settings.coords, last, tint, check])
  const under = useMemo(() => (strokes ?? []).map(({ t, from, to, ...s }) => mark(t, xy(from, flip), xy(to, flip), { op: 0.92, ...s })).join(''), [strokes, flip])
  const threat = useMemo(() => (check?.by ?? []).map(s => mark(g[index(s)]!.t, xy(s, flip), xy(check!.king, flip), { c: RED, k: 0.6, op: 0.9 })).join(''), [check, g, flip])
  const targets = useMemo(() => [...new Set(live?.filter(m => m.from === held).map(m => m.to))], [live, held])
  const shapes = useMemo(() => {
    const p = held ? g[index(held)] : null
    if (!p || !settings.shapes) return ''
    return `<g opacity=".5">${ends(held, targets).map(t => mark(p.t, xy(held, flip), xy(t, flip), { k: 0.8 })).join('')}</g>`
  }, [held, targets, g, flip, settings.shapes])
  const starts = new Set(live?.map(m => m.from))

  const press = (s: string): boolean => {
    if (!s) return false
    onSquare?.(s)
    if (!live) return false
    if (held && targets.includes(s)) {
      const fits = live.filter(m => m.from === held && m.to === s)
      if (fits.length > 1) { setAsk({ from: held, to: s }); return true }
      setHeld('')
      onMove?.(held + s + (fits[0].promotion ?? ''))
      return true
    }
    setHeld(starts.has(s) && s !== held ? s : '')
    return false
  }
  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * 800, ((e.clientY - r.top) / r.height) * 800] as const
  }
  const down = (e: PointerEvent) => {
    if (e.button || ask || (!live && !onSquare)) return
    const [x, y] = at(e)
    const s = squareAt(x, y, flip)
    wasHeld.current = held === s
    if (starts.has(s) && !(held && targets.includes(s))) {
      onSquare?.(s)
      setHeld(s)
      setDrag({ from: s, x, y })
      box.current!.setPointerCapture(e.pointerId)
    } else press(s)
  }
  const move = (e: PointerEvent) => { if (drag) { const [x, y] = at(e); setDrag({ ...drag, x, y }) } }
  const up = (e: PointerEvent) => {
    if (!drag) return
    const [x, y] = at(e)
    setDrag(null)
    const s = squareAt(x, y, flip)
    if (s === drag.from) { if (wasHeld.current) setHeld('') } else if (targets.includes(s)) { dropped.current = true; press(s) }
  }
  const keys = (e: KeyboardEvent, s: string) => {
    const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
    if (e.key === 'Escape') { setHeld(''); setAsk(null) }
    if (!d) return
    e.preventDefault()
    const k = flip ? -1 : 1
    const n = sq(file(index(s)) + d[0] * k, rank(index(s)) + d[1] * k)
    if (n >= 0) box.current!.querySelector<HTMLElement>(`[data-sq="${name(n)}"]`)?.focus()
  }
  const usable = !!(live || onSquare)
  const tabStop = focus || [...starts][0] || 'e2'
  return (
    <div ref={box} className={`board${usable ? ' usable' : ''}`} role="group" aria-label={label ?? 'Chess board'}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
      <svg viewBox="0 0 800 800" aria-hidden="true">
        <Art s={floor} /><Art s={threat} /><Art s={under} /><Art s={shapes} />
        {goals?.map(s => { const [x, y] = xy(s, flip); return <path key={s} d={`M${x} ${y - 26}L${x + 26} ${y}L${x} ${y + 26}L${x - 26} ${y}Z`} fill="#F5B82E" stroke="#17161F" strokeWidth="4" /> })}
        {held && <rect x={xy(held, flip)[0] - 47} y={xy(held, flip)[1] - 47} width="94" height="94" fill="none" stroke="#17161F" strokeWidth="6" />}
        {ghost && <g className="ghost" transform={`translate(${xy(ghost.at, flip).join(' ')})`} dangerouslySetInnerHTML={{ __html: piece(ghost.t, ghost.w, !settings.bases) }} />}
        {ALL.map((s, i) => {
          const p = g[i]
          if (!p) return null
          const [x, y] = xy(s, flip)
          const lifted = drag?.from === s
          return (
            <g key={s} transform={lifted ? `translate(${drag.x} ${drag.y - 8}) scale(1.1)` : `translate(${x} ${y})`} style={lifted ? { filter: 'drop-shadow(0 12px 8px rgb(23 22 31 / .3))' } : undefined}>
              <g ref={el => { if (el) pieces.current.set(s, el); else pieces.current.delete(s) }}><Art s={piece(p.t, p.c === 'w', !settings.bases)} /></g>
            </g>
          )
        })}
        {rings?.map(r => { const [x, y] = xy(r.at, flip); return <rect key={r.at + r.c} x={x - 46} y={y - 46} width="92" height="92" fill="none" stroke={r.c} strokeWidth="8" /> })}
        {targets.map(s => { const [x, y] = xy(s, flip); return g[index(s)] ? <path key={s} d={`M${x - 46} ${y - 26}V${y - 46}H${x - 26}M${x + 26} ${y - 46}H${x + 46}V${y - 26}M${x + 46} ${y + 26}V${y + 46}H${x + 26}M${x - 26} ${y + 46}H${x - 46}V${y + 26}`} fill="none" stroke={COLOUR.q} strokeWidth="8" /> : <circle key={s} cx={x} cy={y} r="13" fill="#17161F" stroke="#fff" strokeWidth="5" /> })}
        {say && last && <Sticker key={fen} say={say} at={xy(last.to, flip)} king={check && xy(check.king, flip)} stay={!!check?.mate} />}
      </svg>
      {(say || check) && <p className="sr" role="status">{[say?.name, check && !check.mate ? `The king on ${check.king} is in check` : ''].filter(Boolean).join('. ')}</p>}
      {usable && ALL.map((s, i) => {
        const [x, y] = xy(s, flip)
        const p = g[i]
        return <button key={s} type="button" data-sq={s} tabIndex={s === tabStop ? 0 : -1} style={{ left: `${x / 8 - 6.25}%`, top: `${y / 8 - 6.25}%` }}
          aria-label={`${s}, ${p ? `${p.c === 'w' ? 'white' : 'black'} ${NAME[p.t]}` : 'empty'}${check?.king === s ? ', in check' : ''}${targets.includes(s) ? ', can move here' : ''}`}
          onFocus={() => setFocus(s)} onKeyDown={e => keys(e, s)} onClick={() => press(s)} />
      })}
      {ask && <div className="promote" role="dialog" aria-label="Promote to" onPointerDown={e => e.stopPropagation()}>
        {(['q', 'n', 'r', 'b'] as T[]).map((t, i) => <button key={t} type="button" autoFocus={!i} aria-label={NAME[t]} onClick={() => { const u = ask.from + ask.to + t; setAsk(null); setHeld(''); onMove?.(u) }}>
          <svg viewBox="-52 -52 104 104" aria-hidden="true" dangerouslySetInnerHTML={{ __html: piece(t, g[index(ask.from)]?.c === 'w') }} /></button>)}
      </div>}
    </div>
  )
}
/** A small label beside the square a piece landed on. It fades so that it never hides the board for long. */
function Sticker({ say, at: [x, y], king, stay }: { say: Moment; at: readonly [number, number]; king: readonly [number, number] | null; stay: boolean }) {
  const [gone, setGone] = useState(false)
  useEffect(() => { if (stay) return; const t = setTimeout(() => setGone(true), 2400); return () => clearTimeout(t) }, [stay])
  if (gone) return null
  const w = say.name.length * 17 + 64
  // Above the piece if there is room, and never over the king in check.
  const spots = [-108, 54].filter(d => y + d > 0 && y + d < 746).flatMap(d => [x - w / 2, x + 50, x - 50 - w].map(l => [Math.min(Math.max(l, 6), 794 - w), y + d]))
  const [left, top] = spots.find(([l, t]) => !king || l > king[0] + 46 || l + w < king[0] - 46 || t > king[1] + 46 || t + 54 < king[1] - 46) ?? spots[0]
  return <g className={stay ? 'sticker stay' : 'sticker'}><rect x={left} y={top} width={w} height="54" rx="6" fill="#17161F" /><rect x={left + 14} y={top + 17} width="20" height="20" fill={say.c} /><text x={left + 46} y={top + 38} textLength={w - 64} lengthAdjust="spacingAndGlyphs">{say.name}</text></g>
}
