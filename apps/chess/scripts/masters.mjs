/**
 * Builds the gallery from the same PGN files: a hand-picked list of famous games,
 * then every game that really ended in checkmate on the board.
 * Usage: node scripts/masters.mjs part file.pgn out.json, then node scripts/masters.mjs merge public/data parts...
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'

/** Title, White, Black, year, note. The number of half moves in PLIES tells it from other games by the pair that year. */
export const FAMOUS = [
  ['The Immortal Game', 'Anderssen', 'Kieseritzky', 1851, 'Both rooks and the queen are given away. Three small pieces give mate.'],
  ['The Evergreen Game', 'Anderssen', 'Dufresne', 1852, 'A quiet rook move sets up a queen sacrifice and a mate with two bishops.'],
  ['The Opera Game', 'Morphy', 'Duke|Karl|Isouard|Brunswick', 1858, 'Every move brings a new piece out. It is still the best first lesson in attack.'],
  ['The queen sacrifice at New York', 'Paulsen', 'Morphy', 1857, 'Morphy gives his queen for a bishop, and the open king cannot get away.'],
  ['The Battle of Hastings', 'Steinitz', 'Bardeleben', 1895, 'A rook walks along the seventh rank and cannot be taken.'],
  ['The two bishops', 'Lasker', 'Bauer', 1889, 'Both bishops are given up to strip the king. Players still copy it.'],
  ['The Pearl of Zandvoort', 'Euwe', 'Alekhine', 1935, 'A knight and three pawns against a rook, in a match for the world title.'],
  ['Rubinstein\u2019s Immortal', 'Rotlewi|Rotlevi', 'Rubinstein', 1907, 'Four pieces hang at once, and none of them can be taken safely.'],
  ['The gold coins game', 'Levitsk', 'Marshall', 1912, 'The queen moves to a square where three pieces can take her.'],
  ['The Immortal Zugzwang Game', 'Saemisch|Samisch', 'Nimzowitsch|Nimzovich|Nimzovitch', 1923, 'A full board, and White has no good move left.'],
  ['Mate in eleven', 'Reti', 'Tartakower', 1910, 'A queen sacrifice, a double check, and it is over.'],
  ['Alekhine\u2019s rook on e3', 'Reti', 'Alekhine', 1925, 'One rook move starts a combination that ends a knight up many moves later.'],
  ['Three queens promote', 'Bogolj', 'Alekhine', 1922, 'Black gives up both rooks and keeps making queens.'],
  ['Capablanca meets the Marshall', 'Capablanca', 'Marshall', 1918, 'Marshall attacks with a new idea. Capablanca defends it at the board.'],
  ['The Botvinnik bishop', 'Botvinnik', 'Capablanca', 1938, 'A bishop is offered on a3 to pull the queen away from the king.'],
  ['The Game of the Century', 'Byrne', 'Fischer', 1956, 'Fischer is thirteen. He leaves his queen to be taken and wins with everything else.'],
  ['Twenty-one moves', 'Byrne', 'Fischer', 1963, 'White is lost before most people can see why.'],
  ['The film game', 'Spassky', 'Bronstein', 1960, 'A rook is left hanging with check. The final position was borrowed for a James Bond film.'],
  ['Tal leaves the queen', 'Tal', 'Smyslov', 1959, 'Tal gives piece after piece and lets a former world champion take the queen.'],
  ['Game six in Reykjavik', 'Fischer', 'Spassky', 1972, 'Fischer plays the Queen\u2019s Gambit, and Spassky joins the applause.'],
  ['The octopus knight', 'Karpov', 'Kasparov', 1985, 'A knight lands on d3 and holds the whole position by itself.'],
  ['The king who walked to h6', 'Short', 'Timman', 1991, 'With all the big pieces on the board, White walks the king up to give mate.'],
  ['The bishop on h3', 'Topalov', 'Shirov', 1998, 'In an ending, Black puts a bishop where a pawn can take it.'],
  ['Kasparov\u2019s Immortal', 'Kasparov', 'Topalov', 1999, 'A rook sacrifice pulls the king across the board, move after forced move.'],
  ['Bishops on the long diagonals', 'Aronian', 'Anand', 2013, 'Anand leaves pieces to be taken and opens two long diagonals.'],
  ['The queen on h6', 'Carlsen', 'Karjakin', 2016, 'The last move of a world championship: a queen offered in front of the king.'],
]
const PLIES = { 0: 45, 3: 56, 5: 75, 6: 93, 7: 50, 9: 50, 10: 21, 12: 106, 16: 42, 18: 51, 19: 81, 20: 80, 21: 67, 22: 106, 23: 87, 25: 99 }
const [mode, ...rest] = process.argv.slice(2)
if (mode === 'part') {
  const fam = FAMOUS.map(f => [new RegExp(`^(${f[1]})`, 'i'), new RegExp(f[2], 'i'), f[3]])
  const out = { famous: [], mates: [] }
  for (const g of readFileSync(rest[0], 'latin1').split(/\n(?=\[Event )/)) {
    const tag = n => g.match(new RegExp(`\\[${n} "([^"]*)"`))?.[1].trim() ?? ''
    const res = tag('Result')
    const moves = g.slice(g.lastIndexOf(']\n') + 1).replace(/\{[^}]*\}|\d+\.+|\$\d+|1-0|0-1|1\/2-1\/2|\*/g, ' ').trim().split(/\s+/)
    if (moves.length < 8) continue
    const year = +tag('Date').slice(0, 4)
    const row = [tag('White'), tag('Black'), year, tag('Event'), res === '1-0' ? 1 : res === '0-1' ? -1 : 0]
    const f = fam.findIndex(x => x[0].test(row[0]) && x[1].test(row[1]) && x[2] === year)
    const end = res !== '1/2-1/2' && /[+#]$/.test(moves.at(-1))
    if (f < 0 && !end) continue
    try {
      const c = new Chess()
      const san = moves.map(m => c.move(m).san)
      row.push(san.join(' '))
      if (f >= 0) out.famous.push([f, ...row])
      if (c.isCheckmate()) out.mates.push(row)
    } catch { /* A broken record: leave it out. */ }
  }
  writeFileSync(rest[1], JSON.stringify(out))
} else if (mode === 'merge') {
  const [out, ...parts] = rest
  const all = parts.map(p => JSON.parse(readFileSync(p, 'utf8')))
  const fam = all.flatMap(p => p.famous)
  const mates = new Map()
  for (const m of all.flatMap(p => p.mates)) if (!mates.has(m[5])) mates.set(m[5], m)
  const famous = FAMOUS.map((f, i) => {
    const g = fam.find(x => x[0] === i && (!PLIES[i] || x[6].split(' ').length === PLIES[i]))
    if (!g) throw new Error(`No game for ${f[0]}`)
    return [f[0], f[4], ...g.slice(1)]
  })
  const { mateNames } = await import('../src/game/mates.ts')
  const list = [...mates.values()].map(m => { const c = new Chess(); m[5].split(' ').forEach(x => c.move(x)); return [...m, mateNames(c.fen(), m[5].split(' ').length)[0].id] }).sort((a, b) => a[2] - b[2])
  writeFileSync(out, JSON.stringify({ famous, mates: list }))
  console.log(famous.length, 'famous,', list.length, 'mates')
}
