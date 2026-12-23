# Accounts

Sign in with a passkey, and keep progress in step on every device. One small Worker and one D1 database for
every game in this repository. There is no password, no email, no name, and no outside sign-in service.

Live at `accounts.cinematicgenius007.com`. Used by [`apps/chess`](../../apps/chess) and [`apps/checkers`](../../apps/checkers).

## How it is laid out

An account is shared by all games. What a game saves is not: each game has its own place, and the server works
out which game is asking from the address of the site, so one game cannot read or change another's.

```
accounts_users        one row for each person: a random id, nothing else
accounts_passkeys     public keys, and a device name such as "Mac"
accounts_sessions     who is signed in, as hashes
accounts_challenges   sign-ins that are under way, gone after minutes
accounts_recovery     the recovery code, as a hash

games_data            game / user / name
                      chess    / 7f3a… / practice
                      chess    / 7f3a… / games
                      checkers / 7f3a… / practice
```

Each item is compressed JSON of up to 1 MB, and a game has up to 2 MB for each person. The $5 Workers plan includes 5 GB. New
accounts stop at 4.5 GB, so that those who have one can go on. All limits are in [`src/games.ts`](src/games.ts).

## Add a game

1. Add one line with its name and address to `GAMES` in `src/games.ts`, and a localhost port to `LOCAL`.
   The address must be under the same domain, because a passkey belongs to a domain.
2. Add its folder to `scripts/sync-client.mjs` and run `pnpm sync-client`. That copies `client/` into `src/account/`.
3. Write a `src/sync.ts` that tells `Sync` what to save and how to blend two copies.
   See [chess](../../apps/chess/src/sync.ts); the rules for blending are in `client/merge.ts`.
4. Call `sync.start()` when the app starts, and put `<AccountPanel>` on a page.
5. Allow `https://accounts.cinematicgenius007.com` in the app's `connect-src`.

The database does not change. A game that is not React can use `client/account.ts` alone.

## How sync works

The browser's own copy is the one the game uses, so everything works offline and without an account. About twelve
seconds after a change, `Sync` asks for the version of each item, fetches those that moved, blends them in, and sends
those that differ. A save names the version it is based on. If another device saved in between, the server says no,
and the browser blends again. Nothing is written over.

Blending must give the same result in any order. For cards the last answer counts, lessons keep the furthest step,
and games are put together. What is dropped leaves a mark, so an old copy cannot bring it back. Erasing everything
starts a new epoch, which clears the other devices too. The tests check this with random histories.

## Security

- A passkey is checked by [SimpleWebAuthn](https://github.com/MasterKale/SimpleWebAuthn) (MIT). User verification is required.
- The session is a random value in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie on this host only. The database holds its hash.
- Adding or removing a passkey, a new recovery code, the export and deleting the account each ask for a passkey again.
- Only the listed sites may call it, and each address has a limit of requests per minute.
- The recovery code has 120 bits. Using it signs out every device. It works until a new one is made.
- Deleting an account removes its rows at once. D1 keeps backups for up to 30 days.

There are no secrets to configure.

## Working on it

```bash
pnpm install
pnpm dev            # port 8793, with a local database
pnpm test           # the Worker against a real local D1, and the client
pnpm type-check
pnpm deploy         # migrations first, then the Worker
```

Apps on localhost use the local Worker by themselves. Start `pnpm dev` next to `pnpm dev` in the app.

To run your own: change `DOMAIN` and `GAMES` in `src/games.ts`, the address in `client/account.ts`, and the route and
database id in `wrangler.jsonc` (`wrangler d1 create accounts` gives you one).
