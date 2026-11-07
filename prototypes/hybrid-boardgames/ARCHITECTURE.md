# Hybrid board games

Three browser-only board games, each fusing three older ones. Same constraint as the rest of
this repository: no account service, no game server, no hosted database. Read
[`docs/CONCEPTS.md`](../../docs/CONCEPTS.md) and [`docs/HUSHWORD.md`](../../docs/HUSHWORD.md) first;
this file uses their method (engine first, play it against itself, record what broke).

| Game | Parents | Players | Transport | Register in the prototype |
| --- | --- | --- | --- | --- |
| **Cartel of Cartographers** | Carcassonne · Tigris & Euphrates · Sidereal Confluence | 3–4 | WebRTC (host deals) | Gilded-Age railroad stock certificate |
| **Shadow Bidding** | Chess · Modern Art · Diplomacy | 2 | URL commit-reveal, or WebRTC | Venetian counting-house ledger |
| **Lexicon Quarantine** | Boggle · Go | 2, asymmetric | history in the URL, or WebRTC | Samizdat typewriter zine |

## What is in this folder

```text
index.html        self-contained prototype, built from src/ (open it; no server needed)
src/engine.js     the three rule sets, three bot families, SHA-256 and the link codec
src/ui.js         the three tables; calls only HB.SB / HB.CC / HB.LQ
src/*.css         one stylesheet per register
build.mjs         inlines src/ into index.html (no bundler, no dependencies)
harness.mjs       headless protocol checks, rule checks and bot tournaments
diagrams/*.mmd    diagram sources; the .svg beside each is rendered by ondine 0.0.3
```

```bash
node build.mjs                 # regenerate index.html
node harness.mjs               # full report, about four minutes
node harness.mjs --quick       # smoke test, about ten seconds
npx ondine@0.0.3 diagrams/*.mmd
```

`index.html` and `harness.mjs` load the **same** `src/engine.js`. A number quoted below is a number the
page obeys. Samples are 60–200 games, so a gap under about eight points is noise; where a claim rests on
a gap that small it is marked *suspected*.

**What exists and what is only specified.** The engines, bots, link codec, hash chain, commit and
coin are built and checked. The prototype page plays all three games against bots and shows real
encoded links for Shadow Bidding. The WebRTC rooms and the paste-a-link flow are *specified here and not
wired*: a ported app would put them behind the same engine calls.

---

## Principles shared by all three

1. **The engine is a pure function of `(seed, ordered moves)`.** No clock, no `Math.random`, no
   ambient state. Every bot gets an explicit seeded RNG. Replays and link-borne histories are
   therefore bit-identical on both ends.
2. **Hidden information is solved by the transport, not hidden in the client.** If the browser can
   grade a move, the answer is in the browser (HUSHWORD.md says this bluntly, and it applies here).
   So secrecy is either a hash commitment (Shadow Bidding), a host that deals and never discloses the
   bag (Cartel), or absent by design (Lexicon: the whole position is public).
3. **Cheating is detected, not prevented.** A broken seal, a diverging hash chain or a `PEEKED` stamp is
   shown to the other player. Nothing here pretends to stop a determined client; it makes tampering
   visible, which is all a serverless game can promise.
4. **A hybrid earns its place only if removing one parent breaks the game.** Each critique below ends
   with that test.

---

## 1. Cartel of Cartographers

### The move

A 7×7 map. Each turn you may **seat a director** and then **lay one tile** from a hand of two.
Tiles that touch form a *realm*. A realm holds at most one director per commodity (Coal, Timber,
Cattle, Grain). When anyone lays a tile of commodity *c* in a realm, **the owner of that realm's
*c* director banks a point in *c*, not the player who laid it.** A tile that joins two realms holding the
same commodity of director starts a **hostile merger**: the realm with more tiles of that commodity wins,
the loser's director is unseated and the winner takes a spoil point. Players can also sign
**covenants**, binding promises the engine enforces by deleting the moves that would break them.

Why it is a hybrid and not a collage: Carcassonne supplies the shared map, Tigris & Euphrates supplies the
rule that *other people's tiles score for you* and that a placement can be an attack, and Sidereal
Confluence supplies the idea that a promise is a game object. The third only works because of the second: a
covenant is worth signing because a hostile merger is a real threat.

![Covenant lifecycle: proposal, storage, move filtering, expiry](diagrams/cc-covenant.svg)

*A covenant is not a rule the player remembers; it is a filter the move generator applies.*

### Refined ruleset (as built in `CC`)

| Rule | Value | Source of the value |
| --- | --- | --- |
| Board | 7×7, three tiles pre-placed in a row from the seeded bag | |
| Bag | 12 tiles per commodity, seeded shuffle | |
| Hand | 2 tiles; one drawn after each turn | |
| Placement | **any empty square**; a lone tile founds a realm | first draft required adjacency, see below |
| Director | one per commodity per realm; sits on a tile of its own colour; returns to its owner when unseated | |
| Score | the owner of a realm's *c* director banks +1 in *c* whenever *c* is laid there | T&E |
| Merger winner | more tiles of that commodity in the pre-merger realm; tie → the older director | deterministic |
| Spoil | winner's owner +1 in that commodity per *opposing owner's* unseated director | T&E |
| Final | **sum of your two weakest commodities**, tie-break the other two | T&E counts one; see below |
| Covenants | `embargo`, `nomerge`, `feed`; 1–3 of the promiser's own turns; at most 2 per promiser | |
| Escape | discarding a tile is never blocked | see critique |

Covenant templates are a closed set on purpose. An open "promise anything" text field cannot be enforced
by a move filter; three templates can, and each is a pure predicate over `(state, move)`.

### Critique

**Where the first draft broke (measured).**

- **The map was one blob.** The first rule required every tile to touch an existing one. In the first
  harness run every row showed **0.0 mergers** and all five rows came out identical, because a single
  growing realm has nothing to merge. The Tigris & Euphrates parent was dead on arrival. Placement is now free, and a
  game averages **7.8 hostile mergers and 8.6 directors unseated**, which is nearly every director on the
  board. The pendulum went too far (below).
- **T&E's "weakest colour counts" scored zero.** With four colours and about fifteen tiles a head, the
  average lowest pile was **0.00**, so every game fell through to the tie-break. The final score is now
  the two weakest piles. Average final is still low, **1.2** with a spread of **2.8**: *open*, see below.

**Stalemate.** None possible in the rule sense: the game ends when hands and bag are empty (45 turns).
The nearest thing is a *frozen* table in which every director is protected by a covenant. All-diplomat tables
reach that state: **17.0 treaties, 1.5 mergers, 0.0 directors unseated**, and the score spread drops from
**2.8 to 1.9**. That is not a bug (peace is a legitimate outcome) but it means the covenant is strong
enough that a table of cooperators plays a different, quieter game.

**Runaway leader.** Directors are the only engine of scoring, and a hostile merger removes one and pays the
winner, so one early large realm can snowball. Mitigations in the rules: a covenant cap (2 per promiser) and
the two-weakest scoring, which punishes a player who owns a single rich colour. *Suspected, not shown:* the
first seat wins more often (37% / 29% / 32% in a Greedy mirror; n = 90, ±5).

**Kingmaking and collusion.** Pairwise covenants let two players protect each other and expose the third.
The harness gives a hint, not a proof: with two diplomats and one greedy bot the greedy seat won **39%**
against 33% and 27%. That could be a "treaty tax" (each promise removes your own options while the
non-signer pays nothing). *Suspected.* The fix if it holds: make a treaty mutual **and** public to all
seats, and let a third party buy into it.

**Covenants cannot trap you, and that weakens them.** I expected deadlocks: a player holding two covenants
and a hand of tiles none of which can be placed. The harness found **zero** in 450 games and a check
proves why: discarding a tile is never blocked, so a player can always step out of a covenant by
paying a tile. The "force majeure, pay damages" path in the engine is therefore reachable only by a `feed`
obligation on its last turn. The consequence is the real critique: *the enforcement strength of a
covenant is the value of one tile placement*, not infinity. For a table that wants a harder promise, set
`escape: 'none'` in the rules and accept deadlocks.

**Information.** Hands are hidden; the bag order is hidden from everyone but the host. If the bag were seeded
from a value every player knows, every player could compute every hand. So the **host deals**
(the Azulejo pattern): tiles are sent already drawn, and no guest holds the future.

**Does removing a parent break it?** Remove T&E and the map is a solitaire. Remove the covenants and it
is T&E on a free grid, noisy and brutal (8.6 unseated per game). Remove Carcassonne's free placement and, as
measured, nothing happens at all. Each parent is load-bearing.

### Engine spec

```ts
interface CCState {
  tile: Int8Array      // 49, -1 empty else commodity 0..3
  dir: (Dir | null)[]  // 49, a director sits on its tile
  reserve: boolean[][] // [seat][commodity] directors still in hand
  score: number[][]    // [seat][commodity]
  hands: number[][]    // host-only for other seats' hands
  bag: number[]        // host-only
  cov: Covenant[]      // public
  turn: number; mover: number
}
type Move = { d: {cell:number, c:number} | null; h: number; c: number; x: number } // x = -1 is a discard
legalMoves(st, seat) -> { moves, blocked, forced }   // `blocked` is what the UI hatches
apply(st, seat, move, forced) -> Event[]
```

`legalMoves` returning `blocked` as well as `moves` is deliberate: the interface shows *which* squares a
promise has struck out, because a promise you cannot see is not a mechanic.

### Open

- Average final of 1.2 is too sparse to read. Candidates: spoil = 2, a hand of three, a smaller map.
- The bots do not plan, so how humans use `feed` is unknown. A bot that scouts for merger squares and
  signs `nomerge` only when it is the *smaller* realm would test the "treaty tax" suspicion.
- Four seats were not run. The harness uses three.

---

## 2. Shadow Bidding

### The move

Gardner 5×5 minichess (no castling, no en passant, pawns promote to a queen, **no check: a king can be
captured, and capturing it wins**). Each turn both players write **a move and a bid** in secret. Reveal them
together. **The higher bid moves first** and pays its bid. The other move is then **re-validated against
the board the first move produced**; if its piece was taken or its path is now blocked, it **fizzles**.
Equal bids go to a coin.

The bid does not buy a move. It buys the **order in which two moves collide**. On a quiet turn the order
does not matter and the right bid is 0; the bid matters only when the moves interact. That is why it is a
poker face and not a tax.

![Resolution of one turn: bids, order, payment, re-validation](diagrams/sb-resolve.svg)

*Every branch is deterministic given the two orders and one coin bit.*

### Refined ruleset (as built in `SB`)

| Rule | Value | Why |
| --- | --- | --- |
| Board | 5×5 Gardner | a full 8×8 with king capture resolves in far fewer turns than a sealed-link game can afford, and 5×5 keeps the hop count survivable |
| Treasury | start 5, **+1 income per turn**, **vault limit 9** | see "runaway" |
| Bid | integer 0..treasury, packed into 4 bits (max 15) | |
| Payment | only the first mover pays. `ledger`: to the rival. `pot`: to a centre pot that the next capturer takes | |
| Tie | coin from `SHA-256(commit ‖ opener order ‖ nonce)` | fair, ungrindable; see protocol |
| Fizzle | the loser's illegal move becomes a pass; its bid was never paid | |
| End | king captured; else after 30 turns without a capture or pawn move, or 80 turns, material lead ≥ 2 wins, otherwise a draw | |
| Treasuries | **public** | a wallet nobody can verify is a wallet nobody can audit |

### Critique

**Initiative is worth more than money.** Greedy never bids. An All-in bot that bids its whole treasury every
turn beats it **100–0**. In a ledger game it even feeds Greedy its own coins, which Greedy never spends. A
one-coin bid beats any zero-bidder, so the game against a naive player is already decided on turn one. The
interesting game is entirely between players who *model each other's bids*.

**Is the bid economy deep?** *Partly.* Economist (a bot that predicts its rival's move, simulates both orders
and bids what going first is worth) beats Greedy **100–0** and beats All-in **66–35**, but All-in is a
one-line strategy and loses by only a third. In an Economist mirror only **36%** of turns involve a payment
and a game pays **3.4 coins in total**: the economy is thin, not inflated. I do not claim the sealed bid
is deep for human players; I claim bots cannot yet say. The Sealed Orders approach (fictitious play over the
turn's payoff matrix, reported after each turn as "this order was worth X against their equilibrium mix")
is the right next probe, and it reuses an existing technique in this repository.

**Runaway inflation / snowball.** In `ledger` mode every bid is a transfer, so wealth could accumulate in
whoever is winning. With no vault limit the peak treasury in an Economist mirror was **22.9**, against **9.0**
with the limit of 9. And yet the **win rate did not move** (48–52% either way): the bots bid only the minimal
amount needed to win the order, so wealth never decided anything. The cap stays as insurance against human
hoarding, not as a measured necessity. Overflow above the cap is burned.

**`ledger` vs `pot`.** In `pot` mode every bid goes to the pot and the next capturer takes it, so a bid is a
bet on capturing. Measured: games shrink from **16.4** to **10.4** turns and kings are captured in **94%** of games
against **71%**. The pot makes captures explosive. `ledger` is the default; `pot` is a variant for a table that
wants shorter games.

**Stalemate.** King capture makes decisive games the norm: **49–100%** end on a king (the low end is
Economist against All-in, which trades down). The remainder are adjudicated on material. Draws are **0–15%**, the high end being Greedy against Greedy, which never advances
anything. The 30-turn quiet limit keeps a sealed-link game from outliving its players.

**Asymmetry.** The board is mirrored, so first-move advantage is replaced by **tie luck** and by **who seals**.
White won the tie coin **48%** of 3,579 tie turns, so the coin is fair. The remaining asymmetry is
*information order*: the opener plays in plain after seeing a hash, the sealer is committed first. Neither can
change a move, so this is not an information gap, but it **is an abort advantage**: the sealer learns the
outcome before the opener does and can simply not send link 3. That cannot be prevented. It is equalised by
alternating the sealer every turn (below).

**A trap I almost shipped.** A tie coin derived from the sealer's own nonce can be *ground*: the sealer tries
nonces until the coin favours them. So the coin mixes the nonce with the **opener's plain order**, which the
sealer cannot know when choosing a nonce, and the opener cannot know the nonce when choosing an order. The
harness checks that changing only the opener's bid changes the coin stream.

**Does removing a parent break it?** Remove Modern Art and it is chess with fizzles: a coin flip on contested
squares. Remove Diplomacy's simultaneity and the bid has nothing to resolve. Remove chess's board and the
bid has no consequence. All three are load-bearing; Chess is the one a player will feel first.

### Engine spec

```ts
type Order = { f: number; t: number; bid: number } | null   // f = -1: pass
resolve(st, [white, black], coin: 0|1) -> Event[]           // mutates st; deterministic
movesFor(board, side) -> {f,t}[]                            // pseudo-legal
```

Events are `auction`, `move`, `fizzle`, `pass`, `pot`. The UI draws the auction (the two seals breaking) from
`auction` and the journal from the rest.

### Open

- A solver to say what a *single* turn is worth would settle whether bids are a decision or a ritual.
- `pot` mode with Economist ends on a king in 94% of games, which may be too sharp to be fun.
- 8×8 was not run. The 5×5 choice is made for hop count, not measured against a bigger board.

---

## 3. Lexicon Quarantine

### The move

A 7×7 grid of letters. The **Poet** traces words through touching cells (diagonals included, no cell
twice in a word) and **inks** every new cell the word passes through, scoring the letters' values plus a
length bonus. The **Censor** has two actions a round: **bar** an un-inked letter with a stone, or **turn** any 2×2
block a quarter-turn (ink, stones and letters move together; at most one turn a round, and then it jams for
a round). Ink groups connect **orthogonally**; a group's *air* is the number of free squares touching it
orthogonally. **An ink group with one breath or fewer is quarantined**: its cells die and its points go. A stone
group with none is lifted.

The Poet wins at **60 points**, or by inking a connected path from the left edge to the right. The Censor wins
if the Poet has no legal word at the start of a round (silenced) or after six rounds.

![One round: word, sweep, Censor actions, sweep](diagrams/lq-round.svg)

*Both sides sweep after their own action, so threats are real but never instant: the Poet always sees the air count.*

Boggle sets the Poet's verb, Go sets the Censor's. They meet on the same 49 cells, which is the whole
reason to put them in one game: a word is simultaneously a score and a group with air.

### Refined ruleset (as built in `LQ`)

| Rule | Value | Why |
| --- | --- | --- |
| Board | 7×7, generated from a seed by planting six dictionary words along random paths, filling the rest by letter frequency, and re-rolling until at least 25 words exist | a random grid is often unplayable |
| Lexicon | 3,199 words, 3–6 letters | |
| Letter value | 1 (eaiotnrsl) · 2 (dugcmhpb) · 3 (the rest); bonus `2 × (length − 3)` | |
| **Anchor** | after the first word, every word must pass through an inked cell | see critique |
| **Air floor** | ink with ≤ 1 breath is quarantined (stones: 0) | see critique |
| Censor | 2 actions a round; rotation cooldown 2 rounds | |
| Poet suicide | a word that leaves its own new ink at or under the floor is illegal | as in Go |
| Win | Poet: 60 points or a left-to-right ink group. Censor: silenced, or round 6 passes | |

### Critique

**The first rules were a Poet's game.** With 12 rounds and a target of 30, the Poet won **100%** and finished
in two rounds, against all three of the first Censor bots (random, hunter, scrambler). A one-ply *denial*
Censor (take whichever stone or turn most reduces the Poet's best word) fared no better: the Poet still won
every game at a target of 70 inside eight rounds.

**The Go layer never fired.** Under the first rules the Poet lost **0.1 cells of ink per game** to
encirclement, even against a Censor that hunted the weakest group. A Boggle word is a chain of diagonals, so it
inks small orthogonal groups, each with three or four breaths. Nobody was playing Go. That is the exact
failure CONCEPTS.md warns about: *the novelty is decoration*.

Two changes, both measured against the Denier Censor (60 seeds, at the shipped target of 60 and six
rounds, so the first row is the *old rules on the new clock*, not the original 100%):

| Rules | Poet wins | Ink quarantined per game |
| --- | --- | --- |
| v1: no anchor, floor 0 | **92%** | 0.1 |
| + anchor only | 58% | 0.3 |
| + air floor 1 (the shipped rules) | **50%** | 1.7 |
| air floor 2 | 28% | 5.2 |

The **anchor** (a poem grows from itself) is what makes Go relevant: a Poet who must keep passing through
existing ink cannot sprawl, so its groups have a frontier the Censor can squeeze. The **air floor** makes the
squeeze lethal at one breath instead of none. The Censor no longer needs to surround; it needs to threaten.
Floor 2 is brutal (28%) and not the default.

**Asymmetric imbalance by skill.** The Poet is easier to play well than the Censor. Against a random Censor the
careful Poet wins **97%**; against the Denier **50%**. A greedy Poet versus the Denier wins **40%**, a careful
one **50%**. So the Censor's skill range (97% → 50%) is much wider than the Poet's (40% → 50%). The Poet is the
beginner's seat and the Censor is the expert's. That is a design feature if it is named, and the prototype says
so in its role switch.

**Rotation has not earned its place.** It is the most novel verb and the least demonstrated. Removing it
changed nothing measurable (**50% both ways** against the Denier), and the Scrambler (which rotates)
does five points *worse* than the Hunter (which does not): the Poet wins 75% against one and 70% against the
other, inside the noise. It stays because it changes
*who is next to whom* in a way no stone can, but the evidence is *not there*. A cheaper rotation or a
rotation that can also unlock a stone are the two variants to test.

**The crossing win dominates.** Against the Denier the Poet wins 50% of games, and **38% of all games** end with a
poem that crosses the page, so roughly three Poet wins in four are crossings and the 60-point target is
the minor road. The careful Poet's `span` heuristic aims at it, so this is partly the bot, but it says the
second win condition is much easier than the first and the score target is close to irrelevant. *Open:* make
crossing need a longer or a diagonal-proof path, or lift the target and drop the page.

**Stalemate.** Impossible: six rounds is a clock. **Silencing** happens in about 2% of games, which is
too rare to be a strategy; the clock is how the Censor usually wins.

**Does removing a parent break it?** Remove Go and the Poet is a Boggle solver racing a clock. Remove Boggle and
the Censor has nothing to enclose. The anchor rule is what welds them, and it is not in either parent.

### Engine spec

```ts
findWords(st)   -> { word, path, gain }[]       // every legal, anchored word
evalPath(st, path) -> { ok, why, mv }           // for a human tracing by hand
poetMove(st, mv) -> { ok, st, lifted, fresh }   // pure: returns the next state
censorApply(st, { k: 'stone' | 'rot', cell })   // mutates; sweeps ink then stones
```

Sweeps happen in a fixed order: after a Censor action, **ink first, then stones**; after a Poet word,
**stones only**, then the suicide check on the new ink.

### Open

- The 3,199-word lexicon is a curated subset. Contested spellings are not adjudicated.
- Rotation (above) and the crossing win (above).
- No second human rule set has been tried at a different board size.

---

## Protocols

### A. Stateless commit-reveal over URLs (Shadow Bidding)

The whole match lives in the link: the full history, a hash chain over it, and at most one pending step.
Nothing is stored anywhere. The grammar is a URL **fragment**, never a path or query, so no server
or CDN sees it (HUSHWORD.md, "Open").

![Three links per turn: sealed, opened, revealed](diagrams/sb-links.svg)

*The sealer commits first, the opener plays in plain, the sealer reveals. Roles alternate every turn.*

**Byte layout** (big-endian), then base64url after `#sb1/`:

```text
ver(1)=1  flags(1)  matchId(4)  start(1)  cap(1)  turns(2)
history:  turns × [ orderWhite(2) orderBlack(2) coin(1) ]
chain(8)                       truncated SHA-256, hash-chained over the history
pending:  kind(1) ...
   0                                         nothing pending
   1 sealed  : side(1) commit(16)
   2 opened  : side(1) commit(16) opener_order(2)
   3 reveal  : side(1) commit(16) order(2) nonce(16)
```

`order` is 14 bits: `from(5) to(5) bid(4)`, with `from = 31` for a pass. `flags` bit 0 is
`pot` mode. A 12-turn game is 152 characters; a 40-turn game is under 400.

```text
commit  = SHA-256("sb1|" ‖ matchId ‖ "|turn|side|" ‖ order ‖ nonce)[0..16]
coin    = SHA-256("sb1:coin|" ‖ commit ‖ opener_order ‖ nonce)[0] & 1
chain₀  = SHA-256("sb1:chain|" ‖ matchId)[0..8]
chainₙ  = SHA-256(chainₙ₋₁ ‖ orderW ‖ orderB ‖ coin)[0..8]
```

**Why a nonce.** There are fewer than a thousand orders in a position, so a bare hash is brute-forced instantly.
A 128-bit nonce is not. It lives only in the sealer's browser until reveal. The harness checks that the
sealed link contains neither before link 3.

**Verification.** The opener recomputes `commit` from link 3 and compares in constant time. The history is
checked by recomputing `chain`; a link whose history was edited fails to decode. The harness covers
these cases: round-trip, replay reproduces the exact board and treasuries, a one-bit change in the history breaks
the chain, a bid of +1 breaks the seal.

**Abort.** A sealer who dislikes the outcome can simply not send link 3. No protocol prevents this. It is
**detected socially**: link 2 is a signed-in-effect record of the opener's move and the sealer's hash, and
the opener can show it. The alternation of sealers makes abort a symmetric option, not a seat advantage.
`seal: 'every' | 'half' | 'never'` trades fairness for hops: three links a turn when alternating, two when one
player always seals.

**Cost, stated plainly.** Three links per turn is about 75 exchanges for a 25-turn game. That is
correspondence chess, not a quick game. The *live* mode (below) seals and reveals in one round-trip.

### B. WebRTC room sync

One JSON envelope for every game; one channel. Host-authoritative replication, the pattern in
[`apps/azul/src/net/protocol.ts`](../../apps/azul/src/net/protocol.ts): peers replicate an ordered log of
events and never send a board, and a peer that sees a gap asks for a snapshot instead of guessing. The relay is
whichever of Trystero or `services/rooms` the app already uses; the payload is identical.

![Room sync: hello, roster, begin, act, event, ack, resync](diagrams/room-sync.svg)

*Guests send intent; only the host orders events. A guest that sees a gap resyncs instead of guessing.*

```ts
type Envelope<T> = { v: 1; app: 'hybrid-cartel-v1' | 'hybrid-bidding-v1' | 'hybrid-lexicon-v1'; room: string; from: PeerId; seq: number; t: T }

type Common =
  | { t: 'hello'; name: string; fresh?: boolean }
  | { t: 'roster'; hostId: PeerId; seats: Seat[]; config: Rules; started: boolean }
  | { t: 'begin'; seed: string; seats: Seat[]; rulesHash: string }
  | { t: 'resync'; lastSeq: number }
  | { t: 'snapshot'; seq: number; state: unknown; seats: Seat[] }
  | { t: 'ack'; seq: number }

type Cartel =
  | { t: 'act'; move: CCMove }                                  // guest → host
  | { t: 'event'; seat: number; move: CCMove; drawn: number[] } // host → all; `drawn` goes only to the owner
  | { t: 'propose'; id: number; offer: Covenant[] }
  | { t: 'sign'; id: number; accept: boolean }

type Bidding =
  | { t: 'seal'; turn: number; commit: string }                 // both sides, same turn
  | { t: 'reveal'; turn: number; order: Order; nonce: string }  // after both seals are in
  | { t: 'tie'; turn: number; coin: 0 | 1 }                     // derived by both; sent only as a check

type Lexicon =
  | { t: 'word'; path: number[] }
  | { t: 'acts'; acts: ({ k: 'stone' | 'rot'; cell: number })[] }
```

Notes that are not obvious from the types:

- **Cartel's `event` carries `drawn` only to the seat that drew.** Other guests receive the move and a
  count, not the tile, so no peer holds the future of the bag. Snapshots omit other seats' hands.
- **In live Shadow Bidding both sides `seal` first, then both `reveal`.** Two round-trips settle a turn, not
  three links, and neither side can see the other's order before sealing. The host does not decide anything;
  it only orders the messages.
- **Covenant `sign` is a two-phase commit.** A covenant exists only after every named party has accepted the
  same `id` and `offer`. Until then it is a proposal and filters nothing.
- **Lexicon has no hidden information**, so it needs no commit-reveal: the history is the whole state. As a
  link it is `seed ‖ moves` and can be replayed by anyone; "undo" is not sending.
- `rulesHash` in `begin` pins the exact option set so two clients with different defaults cannot desync.

### C. Deterministic tie-breaking

Everything that could vary is named here. If it is not on this list, the engine does not break the tie.

| Where | Situation | Resolution |
| --- | --- | --- |
| SB | Equal bids | coin = `SHA-256(commit ‖ opener_order ‖ nonce)[0] & 1`; 0 → White first |
| SB | Second move no longer legal | it becomes a pass, never an error; no refund (its bid was never paid) |
| SB | Pawn reaches the far rank | queen, no choice |
| SB | King captured | immediate end; the second move is **not** executed |
| SB | Bid exceeds treasury | clamped to the treasury before comparison |
| SB | Treasury exceeds the vault limit | clamped after income; overflow is burned |
| SB | No capture or pawn move for 30 turns, or turn 80 | material lead ≥ 2 wins, else draw |
| CC | Hostile merger | more tiles of that commodity in the *pre*-merger realm wins; a tie goes to the older director (turn placed) |
| CC | Several commodities contested by one tile | resolved in commodity order 0..3 |
| CC | Final scores equal | sum of the two weakest, then the other two, else a draw |
| CC | A covenant makes every placement illegal | discarding is always legal; otherwise force majeure + damages |
| CC | A `feed` is not honoured by its last turn | promisee banks +1 in that commodity |
| CC | Bag order | shuffled from `mulberry32(hash("cc" ‖ seed))`; the host deals, never the seed |
| LQ | Board generation | seed + bump counter `0..39`; first board with ≥ 25 words wins |
| LQ | Two words with equal gain (bots only) | lexicographic |
| LQ | Rotation | always clockwise; the block is addressed by its top-left cell |
| LQ | Same-round sweep order | after a Censor action: ink, then stones; after a Poet word: stones, then the suicide check |

### D. Headless bot harnesses

`harness.mjs` is the playtest of record and is read as a design document: three sections, one per game,
plus the protocol and rule checks. **A rule that no bot can exercise is a rule nobody has tested.** That is how
the two silent failures above (a map with no mergers and a Go layer with no captures) were caught: a table
of identical rows or a column of zeros.

| Game | Bots | What each is for |
| --- | --- | --- |
| Shadow Bidding | **Random** | floor: any rule that lets it win is broken |
| | **Greedy** | best one-ply material, never bids; the "no economy" baseline |
| | **All-in** | bids its whole treasury every turn; the "initiative is everything" baseline |
| | **Economist** | predicts the rival's move, simulates both orders, bids the price of going first scaled by 0.5 (ledger) or 0.8 (pot) |
| Cartel | **Greedy** | maximises own two-weakest value minus half the others' gain; never signs |
| | **Diplomat** | Greedy plus: proposes a mutual `nomerge` when a hostile-merger square touches both realms |
| Lexicon | **Greedy / Careful Poet** | best gain; best gain + air + page span |
| | **Random / Hunter / Scrambler / Denier Censor** | random stones; squeeze the weakest group; best rotation then hunt; one-ply denial of the Poet's best word |

Each row is a probe, not an opponent. The question a tournament answers is not "who wins" but "does this rule
change anything": ablations (`anchor`, `libFloor`, `rotCool`, `cap`, `mode`, `covenants`) run the same pairing with
one rule switched.

**What a ported app adds.** The engine ports unchanged as TypeScript with Vitest (as `apps/hushword` did), the
bots become `scripts/playtest.ts`, and the checks above become tests. The seams to keep: engine has no DOM,
bots take an explicit RNG, every transport sends `Order`/`Move` objects and never a board.

---

## Visual registers

One register per game, never blended (CONCEPTS.md, "Design direction").

| Game | Reference | What it gave |
| --- | --- | --- |
| Cartel | Gilded-Age railroad stock certificate | cream rag paper, engraved bottle-green rules, rosettes, a share register, seals as directors; realms drawn as silhouettes, so the map reads as territory |
| Shadow Bidding | Venetian counting-house ledger | vellum folio with oxblood rulings, DARE / AVERE columns, ducats, red sealing wax for anything still hidden; the seal is the interaction |
| Lexicon Quarantine | Samizdat typewriter zine | photocopy grey, near-black ribbon, red pen, censor bars that are real black rectangles; the paper grain is an SVG turbulence filter |

Shared on purpose: legal moves are always visible and illegal ones say why (covenant squares are hatched,
rotation previews its 2×2), the engine's own numbers are shown (air counts, realm sizes, link lengths), and
nothing moves unless a rule moved it. `prefers-reduced-motion` removes animation.
