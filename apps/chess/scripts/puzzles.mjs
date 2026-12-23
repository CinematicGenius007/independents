/**
 * Samples the Lichess puzzle database (CC0, database.lichess.org) into small files by theme and rating.
 * Usage: zstd -dc lichess_db_puzzle.csv.zst | node scripts/puzzles.mjs public/data/puzzles
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

const out = process.argv[2]
const CAP = 130
const THEMES = `anastasiaMate arabianMate backRankMate balestraMate blindSwineMate bodenMate cornerMate doubleBishopMate dovetailMate epauletteMate hookMate killBoxMate morphysMate operaMate pillsburysMate smotheredMate swallowstailMate triangleMate vukovicMate
mateIn1 mateIn2 mateIn3 mateIn4 mateIn5
fork pin skewer discoveredAttack discoveredCheck doubleCheck hangingPiece trappedPiece attraction deflection capturingDefender clearance interference intermezzo xRayAttack sacrifice quietMove zugzwang defensiveMove exposedKing attackingF2F7 kingsideAttack queensideAttack
advancedPawn promotion underPromotion enPassant castling
pawnEndgame knightEndgame bishopEndgame rookEndgame queenEndgame queenRookEndgame`.split(/\s+/)
const known = new Set(THEMES)
const band = r => Math.max(4, Math.min(28, Math.floor(r / 200) * 2))
const box = new Map()
let read = 0
let kept = 0
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  read++
  const [id, fen, moves, rating, dev, pop, plays, themes] = line.split(',')
  if (+pop < 85 || +plays < 200 || +dev > 100 || !themes) continue
  const b = band(+rating)
  let best = null
  let size = CAP
  for (const t of themes.split(' ')) {
    if (!known.has(t)) continue
    const k = `${t}-${b}`
    const n = box.get(k)?.length ?? 0
    if (n < size) { size = n; best = k }
  }
  if (!best) continue
  if (!box.has(best)) box.set(best, [])
  box.get(best).push([id, fen, moves, +rating, themes.split(' ').filter(t => known.has(t)).map(t => THEMES.indexOf(t))])
  kept++
}
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const counts = {}
for (const [k, v] of box) {
  const [t, b] = k.split('-')
  ;(counts[t] ??= {})[b] = v.length
  writeFileSync(`${out}/${k}.json`, '[' + v.sort((x, y) => x[3] - y[3]).map(r => JSON.stringify(r)).join(',\n') + ']')
}
writeFileSync(`${out}/index.json`, JSON.stringify({ themes: THEMES, counts }))
console.log({ read, kept, files: box.size })
