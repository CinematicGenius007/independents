import { memo, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { button, patch, quilt, tartan, xy } from '../art/cloth.ts'
import type { Board, Side } from '../game/rules.ts'
import { Link, usePath } from '../router.tsx'

export const Svg = memo(({ w, h, s, className, fit = 'xMidYMid slice', title }: { w: number; h: number; s: string; className?: string; fit?: string; title?: string }) => (
  <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio={fit} className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} dangerouslySetInnerHTML={{ __html: s }} />
))
export const Patch = memo(({ i, faded }: { i: number; faded?: boolean }) => {
  const [s] = useState(() => patch(i))
  return <Svg w={120} h={120} s={s} className={faded ? 'faded' : undefined} />
})
export const Quilt = memo(({ cols, rows, from = 0 }: { cols: number; rows: number; from?: number }) => {
  const [s] = useState(() => quilt(cols, rows, from))
  return <Svg w={cols * 120} h={rows * 120} s={s} />
})
export const Tartan = memo(({ moves, w = 400, h = 400, scale = 1.25, title }: { moves: string[]; w?: number; h?: number; scale?: number; title?: string }) => {
  const [s, set] = useState('')
  const k = moves.join(' ')
  useEffect(() => { try { set(tartan(k ? k.split(' ') : [], w, h, scale)) } catch { set('') } }, [k, w, h, scale])
  return <Svg w={w} h={h} s={s} title={title} />
})
export const Button = ({ red = true, king = false }: { red?: boolean; king?: boolean }) =>
  <svg viewBox="0 0 100 106" className="btn-art" aria-hidden="true"><g transform="translate(50 54)" dangerouslySetInnerHTML={{ __html: button(red, king) }} /></svg>

/** A still, small board. Cheap enough to show dozens at once. */
export const Mini = memo(({ b, flip }: { b: Board; flip?: boolean }) => {
  let s = '<rect width="800" height="800" fill="#CBDCE6"/>'
  for (let n = 1; n <= 32; n++) { const [x, y] = xy(n, flip); s += `<rect x="${x - 50}" y="${y - 50}" width="100" height="100" fill="#16513F"/>` }
  for (let n = 1; n <= 32; n++) if (b[n]) { const [x, y] = xy(n, flip); s += `<g transform="translate(${x} ${y})">${button(b[n] > 0, Math.abs(b[n]) === 2)}</g>` }
  return <Svg w={800} h={800} s={s} />
})

const NAV: [string, string][] = [['/quilt', 'Quilt'], ['/practice', 'Practice'], ['/play', 'Play'], ['/shots', 'Shots'], ['/openings', 'Openings'], ['/endings', 'Endings'], ['/friend', 'With a friend'], ['/cloth', 'My cloth'], ['/about', 'About']]
export function Header() {
  const p = usePath().split('?')[0]
  return (
    <header className="top">
      <Link to="/" className="mark">Hopstitch</Link>
      <nav aria-label="Main">{NAV.map(([to, t]) => <Link key={to} to={to} aria-current={p === to || p.startsWith(to + '/') || (to === '/friend' && p.startsWith('/t/')) || (to === '/quilt' && p.startsWith('/lesson')) ? 'page' : undefined}>{t}</Link>)}</nav>
    </header>
  )
}
/** The board on felt blue, with a panel beside it. Every board screen uses this. */
export function Table({ above, below, board, children, tone = 'navy' }: { above?: ReactNode; below?: ReactNode; board: ReactNode; children: ReactNode; tone?: 'navy' | 'green' | 'linen' | 'chambray' }) {
  return (
    <div className={`table ${tone}`}>
      <div className="side-board">
        {above !== undefined && <div className="who">{above}</div>}
        <div className="board-wrap">{board}</div>
        {below !== undefined && <div className="who">{below}</div>}
      </div>
      <section className="panel">{children}</section>
    </div>
  )
}
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { id: NoInfer<T>; name: string; title?: string }[]; onChange(v: NoInfer<T>): void }) {
  return (
    <fieldset className="choice"><legend>{label}</legend>
      <div>{options.map(o => <button key={o.id} type="button" aria-pressed={o.id === value} title={o.title} onClick={() => onChange(o.id)}>{o.name}</button>)}</div>
    </fieldset>
  )
}
/** The move list. Numbers count pairs, as in the books. */
export function Moves({ list, at, onPick, first = 1 }: { list: string[]; at?: number; onPick?(ply: number): void; first?: Side }) {
  const off = first < 0 ? 1 : 0
  return (
    <ol className="moves">{list.map((m, i) => (
      <li key={i}>{(i + off) % 2 === 0 && <span>{(i + off) / 2 + 1}</span>}{onPick
        ? <button type="button" aria-current={at === i + 1 || undefined} onClick={() => onPick(i + 1)}>{m}</button>
        : <b>{m}</b>}</li>
    ))}</ol>
  )
}
export const Stepper = ({ at, n, set }: { at: number; n: number; set(v: number): void }) => (
  <div className="stepper" role="group" aria-label="Step through the moves">
    <button type="button" onClick={() => set(0)} disabled={!at}>Start</button>
    <button type="button" onClick={() => set(at - 1)} disabled={!at}>Back</button>
    <button type="button" onClick={() => set(at + 1)} disabled={at >= n}>Next</button>
    <button type="button" onClick={() => set(n)} disabled={at >= n}>End</button>
  </div>
)
export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`
