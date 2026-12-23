# Masterstroke

Chess that teaches, from the first move to advanced study. Every piece has a colour and every
move leaves a shape, so a finished game becomes a painting you can learn to read.

Live at [chess.cinematicgenius007.com](https://chess.cinematicgenius007.com).
Design: [Paper file](https://app.paper.design/file/01MAEN4HPG3G2Q6JR91Q8ZB303/Pa1).

## What is in it

| Part | Size |
| --- | --- |
| Rooms | 12 rooms, 38 lessons, 136 steps |
| Puzzles | 79,166 in 58 themes, rated 400 to 3,000, picked near your level |
| Practice | A short daily session of openings, endings, tactics and mates. Everything you meet returns when you are about to forget it, timed by [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) |
| Openings | 3,865 named lines; 12,864 positions counted from 53,493 games |
| Endings | 23 to play out against the engine |
| Masters | 26 famous games and 1,067 more that end in mate, each as a painting |
| Field guide | 107 patterns and 37 named mates, found in any position |
| Play | Eight strengths, with a coach that says nothing, nudges, explains or shows the move |
| On the board | A king in check turns red, with a line from the piece that attacks it. Checks, mates, promotions and tactics are named as they happen and underlined in the move list |
| Study | Engine lines and patterns for any position or pasted game |
| With a friend | A link, live moves, clocks. Uses [`services/match`](../../services/match) |

Progress lives in the browser. An optional account, opened with a passkey, keeps it on every device through
[`services/accounts`](../../services/accounts).

## Working on it

```bash
pnpm install
pnpm dev
pnpm test                          # lessons, endings, patterns, mates
node test/lessons.check.mts 120    # asks Stockfish if every lesson is right
pnpm deploy
```

For games with a friend, also run `pnpm dev:chess` in `services/match`.

- `src/game/see.ts` finds patterns in a position; `mates.ts` names a checkmate; `names.ts` holds the words.
- `src/art/paint.ts` draws pieces, move shapes and paintings as SVG.
- `scripts/` builds the files in `public/data` from the sources below. The files are committed, so you only need it to change them.

## Licence

This folder is **GPL-3.0** (see [LICENSE](LICENSE)). The rest of the repository is MIT. The app ships
[Stockfish](https://github.com/official-stockfish/Stockfish), which is GPL-3.0, through
[stockfish.js](https://github.com/nmrugg/stockfish.js), unchanged. Every build puts its own source at
`/source.tar.gz`, linked from the About page.

Puzzles, opening names and recent games come from [Lichess open data](https://database.lichess.org) (CC0).
Rules by [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause).
