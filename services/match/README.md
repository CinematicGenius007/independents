# match

Two-player tables for [Masterstroke](../../apps/chess) and [Hopstitch](../../apps/checkers), on Cloudflare
Workers and Durable Objects. One code base, two Workers:

| Worker | Address | Config |
| --- | --- | --- |
| Chess | `chess-backend.cinematicgenius007.com` | `wrangler.chess.jsonc` |
| Checkers | `checkers-backend.cinematicgenius007.com` | `wrangler.checkers.jsonc` |

Each table is one Durable Object. It holds the moves, checks every move against the rules, runs the
clock, and sleeps while nobody moves. A lobby object pairs people who want any opponent and counts the
tables opened each day.

## Limits

They keep the cost inside the Workers paid plan. They are not a spending cap: Cloudflare has none.

- 200 ms of CPU per request
- 8 new tables and 60 connections a minute from one address
- 5,000 new tables a day per game, 500 people waiting in the lobby, 30 watchers a table
- messages up to 256 bytes, at most 12 at once and then 3 a second
- only the app's own site may connect
- tables are deleted after 24 hours if never started, 14 days if idle, 30 days after the end

Players send moves and six fixed phrases. There is no free text apart from the name.

## Working on it

```bash
pnpm install
pnpm dev:chess      # localhost:8791
pnpm dev:checkers   # localhost:8792
pnpm test
pnpm smoke          # plays against running Workers
pnpm deploy:chess
pnpm deploy:checkers
```
