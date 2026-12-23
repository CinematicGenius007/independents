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
/** One puzzle. The first move is the other side's, the rest is the answer. */
export interface Puzzle { id: string; fen: string; line: string[]; rating: number; themes: string[]; shard: string }
interface Index { themes: string[]; counts: Record<string, Record<string, number>> }
type Row = [string, string, string, number, number[]]
export const loadIndex = () => load<Index>('/data/puzzles/index.json')
export async function loadShard(shard: string): Promise<Puzzle[]> {
  const [ix, rows] = await Promise.all([loadIndex(), load<Row[]>(`/data/puzzles/${shard}.json`)])
  return rows.map(([id, fen, line, rating, t]) => ({ id, fen, line: line.split(' '), rating, themes: t.map(i => ix.themes[i]), shard }))
}
/** The stored bands of a theme, nearest to a rating first. */
export async function bands(theme: string, rating: number): Promise<string[]> {
  const c = (await loadIndex()).counts[theme] ?? {}
  return Object.keys(c).filter(b => c[b]).sort((a, b) => Math.abs(+a * 100 + 100 - rating) - Math.abs(+b * 100 + 100 - rating)).map(b => `${theme}-${b}`)
}
export interface NextMove { san: string; w: number; d: number; l: number; n: number }
export const loadExplorer = () => load<{ games: number; at: Record<string, string> }>('/data/explorer.json')
export const nextMoves = (s?: string): NextMove[] => (s ? s.split(',').map(x => { const [san, w, d, l] = x.split(' '); return { san, w: +w, d: +d, l: +l, n: +w + +d + +l } }).sort((a, b) => b.n - a.n) : [])
export const loadOpenings = () => load<{ lines: [string, string, string][]; at: Record<string, number> }>('/data/openings.json')

export interface MasterGame { title: string; note: string; white: string; black: string; year: number | string; event: string; result: 1 | -1 | 0; moves: string[]; mate?: string }
interface RawMasters { famous: [string, string, string, string, number, string, 1 | -1 | 0, string][]; mates: [string, string, number, string, 1 | -1 | 0, string, string][] }
let masters: Promise<{ famous: MasterGame[]; mates: MasterGame[] }> | null = null
export const loadMasters = () => (masters ??= load<RawMasters>('/data/masters.json').then(r => ({
  famous: r.famous.map(([title, note, white, black, year, event, result, m]) => ({ title, note, white, black, year, event: place(event), result, moves: m.split(' ') })),
  mates: r.mates.map(([white, black, year, event, result, m, mate]) => ({ title: `${person(white)} against ${person(black)}`, note: '', white, black, year, event: place(event), result, moves: m.split(' '), mate })),
})).catch(e => { masters = null; throw e }))
export const loadGuide = () => load<Record<string, [fen: string, from: string][]>>('/data/guide.json')

export const THEMES: { name: string; ids: string[] }[] = [
  { name: 'Mate in a number', ids: ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5'] },
  { name: 'Tactics', ids: ['fork', 'pin', 'skewer', 'discoveredAttack', 'discoveredCheck', 'doubleCheck', 'hangingPiece', 'trappedPiece', 'xRayAttack'] },
  { name: 'Sharper ideas', ids: ['sacrifice', 'attraction', 'deflection', 'capturingDefender', 'clearance', 'interference', 'intermezzo', 'quietMove', 'zugzwang', 'defensiveMove'] },
  { name: 'Attacking the king', ids: ['exposedKing', 'attackingF2F7', 'kingsideAttack', 'queensideAttack'] },
  { name: 'Mates with a name', ids: ['backRankMate', 'smotheredMate', 'anastasiaMate', 'arabianMate', 'hookMate', 'operaMate', 'morphysMate', 'pillsburysMate', 'bodenMate', 'doubleBishopMate', 'balestraMate', 'dovetailMate', 'swallowstailMate', 'epauletteMate', 'blindSwineMate', 'cornerMate', 'killBoxMate', 'triangleMate', 'vukovicMate'] },
  { name: 'Pawns', ids: ['advancedPawn', 'promotion', 'underPromotion', 'enPassant', 'castling'] },
  { name: 'Endings', ids: ['pawnEndgame', 'knightEndgame', 'bishopEndgame', 'rookEndgame', 'queenEndgame', 'queenRookEndgame'] },
]
const SPECIAL: Record<string, string> = { attackingF2F7: 'Attack on f2 or f7', xRayAttack: 'X-ray attack', enPassant: 'En passant', underPromotion: 'Promote to something else', kingsideAttack: 'Attack on the king\u2019s side', queensideAttack: 'Attack on the queen\u2019s side', capturingDefender: 'Take the defender', intermezzo: 'In-between move', morphysMate: 'Morphy\u2019s mate', pillsburysMate: 'Pillsbury\u2019s mate', bodenMate: 'Boden\u2019s mate', anastasiaMate: 'Anastasia\u2019s mate', swallowstailMate: 'Swallow\u2019s tail mate', queenRookEndgame: 'Queen and rook ending', vukovicMate: 'Vukovi\u0107 mate' }
export const themeName = (id: string) => SPECIAL[id] ?? (id.startsWith('mateIn') ? `Mate in ${id[6]}` : id.replace('Endgame', 'Ending').replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, c => c.toUpperCase()))
/** "Morphy, Paul" as it is said. */
export const person = (n: string) => n.split(/,\s*/).reverse().join(' ')
/** Archive notes such as "Paris it" or "World Championship 16th", down to a name anyone can read. Codes are left out. */
const place = (e: string) => {
  const t = e.replace(/ ?'.*?'/, '').replace(/^USA-01\.Congress$|^New York Rosenwald$/, 'New York').replace(/^AVRO$/, 'AVRO tournament').replace(/^Candidats.*/, 'Candidates').replace(/^(World Championship).*/, '$1').replace(/^WCh.*/, 'World Rapid Championship tiebreak')
    .replace(/ (tour sim|sim|simul|it|mt?|MT|ol|olm|op|mem|schev|prel)([\d -].*)?$/, '').replace(/\d+$/, '')
  return /^(AVRO|[A-Z][a-z]+)([ -]([A-Z][a-z]+|tiebreak|tournament))*$/.test(t) ? t : ''
}
/** The name of the last known opening position in a game. */
export function openingName(o: { lines: [string, string, string][]; at: Record<string, number> } | null, fens: string[]): string {
  if (o) for (let i = Math.min(fens.length - 1, 40); i > 0; i--) { const n = o.at[fens[i].split(' ').slice(0, 4).join(' ')]; if (n !== undefined) return o.lines[n][1] }
  return ''
}
