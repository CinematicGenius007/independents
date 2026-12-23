import type { Board } from './game/rules.ts'
import { fromKey } from './game/rules.ts'

const cache = new Map<string, Promise<unknown>>()
function load<T>(url: string): Promise<T> {
  let p = cache.get(url)
  if (!p) {
    p = fetch(url).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.json() })
    p.catch(() => cache.delete(url))
    cache.set(url, p)
  }
  return p as Promise<T>
}
/** Red to move and win something. `opening` holds the game that led here, from the start. */
export interface ShotRow { id: string; key: string; line: string[]; gives: number; takes: number; rating: number; wins: boolean; crowns: boolean; opening?: string[] }
type RawShot = [string, string, number, number, number, number, string?]
const hash = (s: string) => {
  let a = 0x811c9dc5
  let b = 0x1b873593
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 0x01000193)
    b = Math.imul(b ^ s.charCodeAt(i), 0x85ebca6b)
    b ^= b >>> 13
  }
  return (a >>> 0).toString(36) + ((b >>> 0) % 46656).toString(36)
}
let parsed: Promise<ShotRow[]> | null = null
export const loadShots = () => (parsed ??= load<RawShot[]>('/data/shots.json').then(rows => rows.map(r => ({
  id: hash(r[0]), key: 'r' + r[0], line: r[1].split(' '), gives: r[2], takes: r[3], rating: r[4],
  wins: !!(r[5] & 1), crowns: !!(r[5] & 2), opening: r[6]?.split(' '),
}))).catch(e => { parsed = null; throw e }))
export const shotBoard = (s: ShotRow): Board => fromKey(s.key).board

/** Lines the engine worked out for the named openings that no drawn start reaches: the moves, and the score for Red. */
export const loadLines = () => load<[string, number][]>('/data/lines.json').then(rows => rows.map(r => ({ game: r[0].split(' '), score: r[1] })))

export interface OpeningRow { moves: string[]; score: number; game: string[]; result: 1 | -1 | 0 }
let ops: Promise<OpeningRow[]> | null = null
export const loadOpenings = () => (ops ??= load<[string, number, string, 1 | -1 | 0][]>('/data/openings.json').then(rows => rows.map(r => ({
  moves: r[0].split(' '), score: r[1], game: r[2].split(' '), result: r[3],
}))).catch(e => { ops = null; throw e }))
