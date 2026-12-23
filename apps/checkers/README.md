# Hopstitch

Checkers that teaches, from the first jump to solved endings. The board is cloth, the pieces are
buttons and a jump is a stitch. Each finished game weaves its own tartan.

Live at [checkers.cinematicgenius007.com](https://checkers.cinematicgenius007.com).
Design: [Paper file](https://app.paper.design/file/01MAEN5H1ZPTJK70WB3XBNKCGH/Pa1).

Rules are English draughts, also called American checkers: 8 by 8, jumps are compulsory, kings move one square.

## What is in it

| Part | Size |
| --- | --- |
| Lessons | A twelve-patch quilt, from the first move to endings |
| Shots | 12,301 positions where a sacrifice wins |
| Traps | 4,084 |
| Practice | A short daily session of shots, traps, openings and won endings. Everything you meet returns when you are about to forget it, timed by [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) |
| Openings | 302 named |
| Endings | 6,408,836 positions solved exactly |
| With a friend | A link, live moves, clocks. Uses [`services/match`](../../services/match) |

The engine is written from scratch and runs in a worker. The shots, traps and model games were mined
from games that engine played against itself, not from human games. Progress lives in the browser.
An optional account, opened with a passkey, keeps it on every device through [`services/accounts`](../../services/accounts).

## Working on it

```bash
pnpm install
pnpm dev
pnpm test
pnpm deploy
```

For games with a friend, also run `pnpm dev:checkers` in `services/match`.
`scripts/` solves the endings and mines the shots and openings. The results are in `public/`.
