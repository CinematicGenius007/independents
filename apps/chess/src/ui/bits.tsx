import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { COLOUR, mark, painting, piece, plate, still, xy } from '../art/paint.ts'
import type { T } from '../game/grid.ts'
import type { Moment } from '../game/moments.ts'
import { Link, usePath } from '../router.tsx'
import type { Stroke } from './Board.tsx'

export const Svg = memo(({ w, h, s, className, fit = 'xMidYMid slice', title }: { w: number; h: number; s: string; className?: string; fit?: string; title?: string }) => (
  <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio={fit} className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} dangerouslySetInnerHTML={{ __html: s }} />
))
/** A game as a picture. Drawn only once it is near the screen, so a wall of hundreds stays quick. */
export const Painting = memo(({ moves, hero = 'w', ground, n, title, start }: { moves: string[]; hero?: 'w' | 'b'; ground?: number; n?: number; title?: string; start?: string }) => {
  const [near, ref] = useNear<HTMLDivElement>()
  const s = useMemo(() => { if (!near) return ''; try { return painting(moves, { hero, ground, n, start }) } catch { return '' } }, [near, moves, hero, ground, n, start])
  return <div ref={ref} className="painting"><Svg w={800} h={800} s={s} title={title} /></div>
})
export function useNear<E extends Element>() {
  const ref = useRef<E>(null)
  const [near, set] = useState(false)
  useEffect(() => {
    if (near || !ref.current) return
    const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) set(true) }, { rootMargin: '400px' })
    o.observe(ref.current)
    return () => o.disconnect()
  }, [near])
  return [near, ref] as const
}
/** A small board that does not move. */
export const Mini = memo(({ fen, flip, strokes, title }: { fen: string; flip?: boolean; strokes?: Stroke[]; title?: string }) => {
  const [near, ref] = useNear<HTMLDivElement>()
  const s = useMemo(() => (near ? still(fen, flip, strokes?.map(({ t, from, to, ...o }) => mark(t, xy(from, flip), xy(to, flip), o)).join('')) : ''), [near, fen, flip, strokes])
  return <div ref={ref} className="painting"><Svg w={800} h={800} s={s} title={title} /></div>
})
export const Plate = memo(({ t }: { t: T }) => <Svg w={400} h={500} s={plate(t)} />)
export const Man = ({ t, white = true }: { t: T; white?: boolean }) => <svg viewBox="-52 -52 104 104" className="man" aria-hidden="true" dangerouslySetInnerHTML={{ __html: piece(t, white) }} />

const NAV: [string, string][] = [['/rooms', 'Rooms'], ['/practice', 'Practice'], ['/play', 'Play'], ['/puzzles', 'Puzzles'], ['/openings', 'Openings'], ['/endings', 'Endings'], ['/masters', 'Masters'], ['/guide', 'Field guide'], ['/study', 'Study'], ['/friend', 'With a friend'], ['/wall', 'My wall'], ['/about', 'About']]
const HOME: Record<string, string> = { t: '/friend', room: '/rooms', lesson: '/rooms', review: '/wall' }
export function Header() {
  const first = usePath().split('?')[0].split('/')[1]
  const on = HOME[first] ?? `/${first}`
  const nav = useRef<HTMLElement>(null)
  useEffect(() => { const a = nav.current?.querySelector<HTMLElement>('[aria-current]'); if (a) nav.current!.scrollLeft = a.offsetLeft - nav.current!.offsetLeft - 20 }, [on])
  return (
    <header className="top">
      <Link to="/" className="mark">Masterstroke</Link>
      <nav ref={nav} aria-label="Main">{NAV.map(([to, t]) => <Link key={to} to={to} aria-current={on === to ? 'page' : undefined}>{t}</Link>)}</nav>
    </header>
  )
}
export type Tone = 'wall' | 'yellow' | 'blue' | 'pink' | 'red' | 'green' | 'sky' | 'mist'
/** A board beside a panel. Every board screen uses this. */
export function Table({ above, below, board, children, tone = 'wall', first }: { above?: ReactNode; below?: ReactNode; board: ReactNode; children: ReactNode; tone?: Tone; first?: boolean }) {
  return (
    <main className={`table${first ? ' text-first' : ''}`} data-tone={tone}>
      <div className="side-board">
        {above !== undefined && <div className="who">{above}</div>}
        <div className="board-wrap">{board}</div>
        {below !== undefined && <div className="who">{below}</div>}
      </div>
      <section className="panel">{children}</section>
    </main>
  )
}
export function Choice<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: readonly { id: NoInfer<V>; name: string; title?: string }[]; onChange(v: NoInfer<V>): void }) {
  return (
    <fieldset className="choice"><legend>{label}</legend>
      <div>{options.map(o => <button key={o.id} type="button" aria-pressed={o.id === value} title={o.title} onClick={() => onChange(o.id)}>{o.name}</button>)}</div>
    </fieldset>
  )
}
export function Moves({ list, at, onPick, black, notes, seen }: { list: string[]; at?: number; onPick?(ply: number): void; black?: boolean; notes?: Record<number, string>; /** What was worth noticing, by place in the list. */ seen?: Record<number, Moment> }) {
  const off = black ? 1 : 0
  const box = useRef<HTMLOListElement>(null)
  const now = at ?? list.length
  useEffect(() => { const li = box.current?.children[now - 1] as HTMLElement | undefined; if (li && box.current) box.current.scrollTop = li.offsetTop - box.current.offsetTop - 80 }, [now])
  const line = (i: number) => { const c = notes?.[i] ?? seen?.[i]?.c; return c ? { boxShadow: `inset 0 -3px ${c}` } : undefined }
  return (
    <ol className="moves" ref={box}>{list.map((m, i) => (
      <li key={i}>{((i + off) % 2 === 0 || !i) && <span>{Math.floor((i + off) / 2) + 1}{(i + off) % 2 ? '\u2026' : ''}</span>}{onPick
        ? <button type="button" aria-current={at === i + 1 || undefined} style={line(i)} title={seen?.[i]?.name} onClick={() => onPick(i + 1)}>{m}</button>
        : <b style={line(i)} title={seen?.[i]?.name}>{m}</b>}</li>
    ))}</ol>
  )
}
export function Stepper({ at, n, set }: { at: number; n: number; set(v: number): void }) {
  const now = useRef({ at, n, set })
  now.current = { at, n, set }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const { at, n, set } = now.current
      if ((e.target as HTMLElement).closest('input, textarea, select, .board')) return
      if (e.key === 'ArrowRight' && at < n) set(at + 1)
      else if (e.key === 'ArrowLeft' && at) set(at - 1)
      else return
      e.preventDefault()
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])
  return (
    <div className="stepper" role="group" aria-label="Step through the moves">
      <button type="button" onClick={() => set(0)} disabled={!at}>Start</button>
      <button type="button" onClick={() => set(at - 1)} disabled={!at}>Back</button>
      <button type="button" onClick={() => set(at + 1)} disabled={at >= n}>Next</button>
      <button type="button" onClick={() => set(n)} disabled={at >= n}>End</button>
    </div>
  )
}
/** Who was ahead, move by move. `scores` are for White, in hundredths of a pawn. */
export function Ribbon({ scores, at, pick }: { scores: number[]; at?: number; pick?(i: number): void }) {
  const n = Math.max(1, scores.length - 1)
  const x = (i: number) => (i / n) * 800
  const y = (v: number) => 60 - 56 * Math.tanh(v / 450)
  const line = scores.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  return (
    <svg viewBox="0 0 800 120" preserveAspectRatio="none" className="ribbon" role="img" aria-label="Who was ahead. Up is White, down is Black." style={{ cursor: pick ? 'pointer' : undefined }}
      onClick={pick && (e => { const r = e.currentTarget.getBoundingClientRect(); pick(Math.round(((e.clientX - r.left) / r.width) * n)) })}>
      <rect width="800" height="120" fill="#17161F" /><path d={`${line}L800 120L0 120Z`} fill="#C3B1E6" transform="translate(0 0)" />
      <path d="M0 60H800" stroke="#EF5034" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      {at !== undefined && <path d={`M${x(at)} 0V120`} stroke={COLOUR.k} strokeWidth="4" vectorEffect="non-scaling-stroke" />}
    </svg>
  )
}
/** Saves a painting as a PNG. */
export function savePicture(svg: string, name: string) {
  const img = new Image()
  img.onload = () => {
    const c = document.createElement('canvas')
    c.width = c.height = 2400
    c.getContext('2d')!.drawImage(img, 0, 0, 2400, 2400)
    c.toBlob(b => { if (b) download(b, `${name}.png`) })
  }
  img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="2400" height="2400">${svg}</svg>`)}`
}
export function download(b: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(b)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`
/** Puts the focus on the next button without moving the page. */
export const calm = (e: HTMLElement | null) => e?.focus({ preventScroll: true })
