# Game 2 — design groundwork

Status: **groundwork**. This folder holds the design notes, the pure core engine
(`logic.ts`) and its tests. There is no playable UI here on purpose: the visual
direction is being iterated in Paper first, and the player's verbs are not locked.

```
prototypes/byzantine/
  DESIGN.md         this file
  logic.ts          pure, zero-DOM engine: model, runs, adversary, certifier, inspector views
  logic.test.ts     node --test prototypes/byzantine/logic.test.ts   (Node ≥ 23, no build step)
  diagrams/*.mmd    diagram sources; the .svg beside each is rendered by ondine 0.0.3
```

Re-render diagrams with `npx ondine@0.0.3 diagrams/*.mmd` from this folder.

---

## 1. Where this starts: Byzantine Choir, and what it could not do

The first prototype (`prototypes/cs-formalisms`, §2 of its ARCHITECTURE.md, and
§2 of `guides/03-cs-formalisms.md`) proved the core feeling exists: a double-dealer
tells two neighbours two different things, and an honest tower ends up out of step
with everyone else. It also set good rules we keep: cut and delay are different
acts, "agree" and "obey" are different goals, known-suspect and blind boards use
different quantifiers, and the adversary is a real worst case, not a script.

Its limits, which this groundwork removes:

| Limit in the prototype | What changes here |
| --- | --- |
| Hard-wired to **two rounds** (OM(1)). It could not show why two liars need a third round. | General **OM(m)** on any network, via the path tree. `depth` is a dial. |
| "Delay" was a special case (round-1 late counts, round-2 late drops). | A general **timing model**: every channel has a latency, every board a deadline. The old rule falls out as one setting. |
| One fixed rule: majority, ties go to Retreat. | **Pluggable aggregation**: majority, plurality, quorum, weighted trust, silence as abstain or as default. |
| Adversary by brute enumeration; a 34-second check needed a hand-tuned shortcut. | **Exact branch-and-bound** using monotonicity. Seven towers, two liars, three rounds: a fraction of a second. |
| Theme, verbs and engine lived in one HTML file. | Engine knows nothing about the theme. Player verbs are mapped onto a small set of **interventions** (§4). |
| The jargon showed: commander, lieutenant, traitor, OM, 3f+1. | The surface uses a world (§2). The formal names live only in the inspector (Artboard C). |

![The layers: surface verbs edit a plain board, the engine runs worlds, the adversary picks the worst one, and the certifier proves par.](diagrams/layers.svg)

*Layers: the surface never talks to the engine except through interventions and read-only views.*

<details><summary>Mermaid source</summary>

```mermaid
flowchart TD
  S[Surface: a world, its art and the player's verbs] -->|maps each verb to| I[Interventions: cut, delay, connect, trust, seal, extra round, patience]
  I -->|edit a plain| B[Board: nodes, channels, protocol, faults]
  B -->|compiled into every path a message can take| E[Engine: one world run with the EIG tree]
  A[Adversary: exact worst case over liars and their messages] -->|chooses what each liar says| E
  E -->|decisions, ledger, ballots, lie tree| V[Views the surface and the inspector read]
  A -->|safe with proof, unsafe with witness, or unknown| C[Certifier: par over a move menu]
```

</details>

---

## 2. Naming and world: five candidates

The test for a world, borrowed from Night Shift: the formal idea must be **what
people in that world already do**, not a skin. "Telling two neighbours two
different things" has to be a physical act you can *see*, so a contradiction reads
with the eyes, not from a table.

| # | Working name | The world | The double-dealer's act, seen | Verbs that fall out naturally |
| --- | --- | --- | --- | --- |
| 1 | **Sector Light** | Lighthouse keepers on a fog coast pass the harbour master's call to a convoy waiting offshore: enter, or stand off. | A **sector lens** — a real lighthouse fitting that throws different colours on different bearings. The double-dealer's lamp is green toward one keeper and red toward the next. | Shutter a bearing (cut), fog bank (delay), a recognised light characteristic that cannot be faked (seal), the keeper's log (ledger), a later tide (patience). |
| 2 | **Murmur** | A starling murmuration at dusk. Each bird turns with the birds it can see. | A **turncoat** banks left in the eyes of one neighbour and right in the eyes of another. The flock visibly tears in two. | Thin the flock (cut), wind (delay), a lead bird everyone knows (trust). Pure motion, zero words; the most "visual-first". |
| 3 | **The Masked Supper** | A candlelit masquerade table. A toast must be raised together, or not at all. Word travels by whisper. | A **two-faced mask**: the guest turns one face left and whispers "raise", the other face right and whispers "hold". | Reseat a guest (cut), a footman carries a note (delay), a wax-sealed letter (seal), "I trust her more" (trust). Human and social; risk of reading like text. |
| 4 | **Peal** | Bell towers across a valley pass a muster call: ring the alarm, or the all-clear. | A **cracked bell** rings two notes: one heard down-valley, one up-valley. Sound rings ripple across the map. | Muffle a bell (cut), wind carries late (delay), a tower's known tenor (seal). Strong in audio, weaker on a silent screen. |
| 5 | **Shadowplay** | A puppet theatre with screens on several sides of the lamp. | One hand casts a **hare on one screen and a wolf on another**. Two shadows of one hand, side by side. | Draw a curtain (cut), dim a lamp (delay). Gorgeous for the three-node lesson; does not scale to a network of twenty. |

**Recommendation: Sector Light** as the lead, with **Murmur** as the alternate.

- Sector Light is real maritime craft, so it can carry the seriousness and density
  that made Night Shift work: light lists, characteristics like `Fl(2) G 6s`, a
  keeper's log, tide tables, a convoy whose fate is the score. It is not a toy.
- The contradiction is a single image a player understands instantly: **one tower,
  two colours**. Honest towers throw one colour all round.
- Every engine knob has a native meaning: fog is a missing line of sight, a fog
  bank is latency, the tide is the deadline, a light characteristic is a signature,
  extra rounds are extra watches of the night.
- The stake is concrete: if the keepers disagree, half the convoy enters the
  channel and half stands off, and ships cross on the bar.

Murmur is the better pick if the game should be wordless and ambient rather than
operational. Both are kept alive through Artboard A until one wins in play.

---

## 3. Core logic

All of this is in `logic.ts`. Section numbers in the file match the headings here.

### 3.1 Model

A **board** is plain data:

| Field | Meaning | In Sector Light |
| --- | --- | --- |
| `nodes` | Participants. One of them is the `source`. | The harbour and the keepers. |
| `links` | One-way channels with a `latency` and an `open` flag. | Lines of sight; fog makes some missing. |
| `source`, `order` | Whose word must be agreed on, and what it is when honest. | The harbour master's call. |
| `values` | Alphabet size, 2 by default. | Green / red; later green / red / white. |
| `protocol.depth` | `m` in OM(m): how many times a claim may be repeated onward. | Watches of the night. |
| `protocol.deadline` | Last round in which an arriving message still counts. Default `depth + 1`. | The tide. |
| `protocol.rule` | `majority`, `plurality`, or `quorum(need)`. | How a keeper settles conflicting lamps. |
| `protocol.silence` | A missing message is ignored (`abstain`) or counts as the `fallback`. | "No light means stand off." |
| `faults` | `f`, and `known` (these suspects) or `blind` (any set up to `f`, maybe the source). | Who the inspector says might be crooked. |
| `obey` | Validity: with an honest source, honest nodes must take its order. | The convoy must actually do what the harbour said. |
| `sealedSource` | The honest source's word cannot be forged, only withheld. | A light characteristic no one can imitate. |
| `trust` | Per-pair weights a receiver gives a sender's relayed claims. | "I've known keeper D for thirty years." |

**Wires are public.** Every node knows which channels exist. Nobody can claim to
have heard something over a channel that isn't there. A useful consequence the
tests surfaced: cutting a liar's *input* (`cut:S-B`) is as good as cutting its
output (`cut:B-E`). Starving the liar is a real verb, and in blind boards you do
not know whom to starve.

### 3.2 Paths, not rounds

The engine compiles the board into **every path a message can take**: a path
`S>A>C` is "C heard from A what A heard from S". This is the exponential
information gathering tree, and it is OM(m) generalised to any network:

- A path extends by one hop over an open channel to a node not yet on it.
- At most `depth + 1` hops.
- The arrival round is the sum of latencies. A path that would arrive after the
  `deadline` is never created.

What a sender puts on a path: an honest source says its order; an honest node
repeats exactly what reached it along the path's parent; a liar says whatever the
adversary picks. Silence propagates as silence.

### 3.3 Deciding

Node `j` decides with Lamport's recursive majority, read off the path tree from
its own seat. For a claim path `τ` ending at node `p`:

```
belief_j(τ) = what j heard directly on τ>j                     if τ has depth hops
            = tally( what j heard on τ>j,   weight selfWeight
                     belief_j(τ>q) for every other q, weight trust(j,q) )   otherwise
decision_j  = belief_j(S), or the fallback if j heard nothing at all
```

`belief_j(τ>q)` is "what j believes q heard from p". This is exactly OM(m): in the
sub-game where `p` is the speaker, `j` combines its own copy with every other
node's report of theirs.

### 3.4 Timing

One rule replaces the prototype's special case: **a message counts if it arrives by
the deadline, and can be repeated only if the repeat can also arrive in time.** With
`depth 1, deadline 2`:

- A slow first message (latency 2) arrives in round 2: it counts for its receiver,
  but there is no time to pass it on. (The prototype's `LATE`.)
- A slow relay (sent round 2, latency 2) would arrive in round 3: it never counts.
  (The prototype's `DROPPED`.)
- A later deadline (`patience`) turns the first case back into a normal message.

`ledger(run)` labels every attempted delivery `counted`, `counted-not-relayed`,
`too-late` or `cut`, so the inspector can show the difference.

### 3.5 Judging a world

A world is a choice of liars plus everything they say. `harm` scores it:

- **disobey** — the source is honest and `obey` is on: how many honest nodes ended
  off the order.
- **split** — otherwise: how many honest nodes sit outside the biggest camp.

`0` means the honest nodes are fine. Larger numbers are worse worlds, which gives
the adversary something to maximise and the surface something to show (how big
the tear is), rather than a bare yes/no.

### 3.6 The adversary: exact worst case

The adversary picks the liars (every admissible placement) and, for each liar, the
value of **every message it sends to an honest node** (its *levers*). Messages
between liars are dropped from the search: a receiving liar can say anything
anyway.

Brute force is exponential in levers. The engine avoids it with one fact:

> **Monotonicity.** With two values, order the lever choices `0 < silence < 1`.
> Honest repetition copies its input. Majority, plurality and quorum are each
> monotone in every vote under that order. The recursive decision is a
> composition of monotone maps, so every honest decision is monotone in every
> lever.

So for any partial assignment, filling the unset levers all-low and all-high gives
a lower and upper bound on every decision, and **both fillings are legal worlds**.
That yields an exact branch-and-bound:

- **Validity** (honest source, `obey` on) needs no search at all: the all-opposite
  corner is the exact worst world. One evaluation.
- **Agreement** branches on levers in round order and prunes whenever the bounds
  prove no larger split is possible. Each corner visited is also checked as a real
  witness, so splits are found early.

With three or more values the monotone order does not exist, and the engine falls
back to plain enumeration under the same budget.

**Soundness is tested, not assumed.** `logic.test.ts` checks the branch-and-bound
against brute force on 120 random boards mixing missing links, latency, silence,
quorum rules, trust weights, a source that may lie, and both goals.

Measured on a laptop (`judge`, mode `any`):

| Board | Paths | Verdict | Worlds evaluated | Time |
| --- | --- | --- | --- | --- |
| 4 nodes, 1 blind liar, depth 1 | 9 | safe | 26 | 3 ms |
| 7 nodes, 2 blind liars, depth 1 | 36 | unsafe | 159 | 4 ms |
| 7 nodes, 2 blind liars incl. source, depth 2 | 156 | safe | 5,308 | 0.2 s |
| 8 nodes, 2 blind liars incl. source, depth 2 | 259 | safe | 20,733 | 1.4 s |
| 10 nodes, 3 blind liars, honest source, depth 2 | 585 | safe | 130 | 27 ms |
| 10 nodes, 3 blind liars incl. source, depth 3 | 3,609 | — | over budget | `unknown` |

The certifier's contract: **`safe` only with a complete proof, `unsafe` only with
a concrete witness, `unknown` when the budget runs out.** A budget overrun never
becomes a pass.

### 3.7 Interventions and the certificate

The player never edits the board directly. Every verb becomes one or more
**interventions**:

| Intervention | Effect |
| --- | --- |
| `cut a b` | Close a channel (both ways unless `oneWay`). |
| `delay a b by` | Add latency to a channel. |
| `connect a b` | Open a new channel. |
| `trust receiver sender weight` | Reweight one relationship. |
| `seal` | The honest source becomes unforgeable. |
| `extraRound` | One more relay generation and one more round. |
| `patience by` | Move the deadline later. |

A **move** is a priced bundle of interventions with an id. `solve(board, menu)`
enumerates move sets by cost, judges each, and returns a **certificate**: the bare
board's verdict, `par` (cheapest provably safe cost), the best set, every safe set,
the safe rate across all tried sets (a board where random play is usually safe does
not teach), and how many sets came back `unknown`.

Because moves are data, the same board can be played with a lighthouse menu
(shutters, fog lamps) or a murmuration menu (gaps, gusts) and certified identically.

### 3.8 Inspector views

All derived, none stored, all produced from the same objects the certifier uses so
they cannot disagree with the verdict:

| View | Function | What it shows |
| --- | --- | --- |
| Simplest witness | `simplify(net, witness)` | `judge` returns witnesses already simplified: every lie that is not needed for the harm is turned back into the honest message. Without this the worst case is a corner where the liar lies to everyone, which hides the equivocation. With it, the Paper board (Artboard C) shows exactly one lie, to East Reef, beside two honest messages from the same tower. |
| Lie tree | `lieTree(witness)` | One branch per tailored message: sender, receiver, claim, what was said vs what was heard, and a contradiction flag when one sender tells two honest nodes different things about the same claim. |
| Message matrix | `ledger(run)` | Every attempted delivery with its arrival round and fate. |
| Ballots | `ballots(run, j)` | The top-level votes node `j` weighed: "two green, one red". The surface uses this for the player view. |
| Timeline | `timeline(run)` | Deliveries bucketed by arrival round: the playback order. |
| Views | `viewOf`, `sameView` | Everything a node received. Two worlds with the same view are indistinguishable to it. This is the impossibility proof made concrete (§5). |
| Thresholds | `thresholds(board)` | `n ≥ 3f+1`, connectivity `≥ 2f+1`, rounds `≥ f+1`, with have/need/ok. These explain blind boards; the certifier decides every board. |

### 3.9 Generation

`generate(seed)` builds a "starved listener" board: a mesh with one known liar and
one honest node cut off from the source with two relays left, one of them the liar.
It rejects boards that are already safe, boards with no safe move set in budget,
and boards whose only answer silences the source on an honest node's line. It is a
seed, not the level pipeline; the generator families for blind, timing and
two-liar boards come after the world is chosen.

Two things the generator taught already:

- **The tie-break must point away from the truth**, or a starved node's tie lands
  on the right answer by luck and the board is trivially safe.
- **Starving the liar dominates** known-suspect boards: `cut:S-<liar>` is always a
  par-1 answer. Known-suspect boards therefore need either a menu without that
  move, or a reason it costs more (the liar's input line also feeds an honest
  node). Blind boards do not have the problem.

---

## 4. Keeping the verbs open

The engine fixes the **logic**, not the **game**. Things deliberately left to the
surface:

- **Which interventions exist, what they cost, and what they are called.** A menu
  is data.
- **When the player acts.** Before the night (plan the network), between watches
  (react to what arrived), or after (explain who lied). The engine can run a world
  to any round with `timeline`, so each is possible.
- **What the player is told.** Known suspects, blind, or partial ("one of these
  three").
- **What a win is.** Zero harm against every world (certified), or least harm
  against a scripted night, or naming the liar from the ledger.
- **The adversary's personality.** `run` takes any `Strategy`, so early tiers can
  use a naive liar (one lie, same to everyone) before the minimax one arrives.

---

## 5. Scaling: from three towers to a coastline

The same engine, the same board format; the ladder only turns dials.

| Tier | Board | Dial turned | What the player feels |
| --- | --- | --- | --- |
| 0 | **Two nights.** Harbour and two keepers, shown on two nights side by side. | none | Keeper A sees exactly the same lamps on both nights. On one night the harbour lied, on the other keeper B did. Whatever A does, one night ends in a split. No words needed: the two views are pixel-identical. (`viewOf` / `sameView`) |
| 1 | **The fourth light.** Add one keeper. | `n` | The same lie no longer wins: two honest witnesses out-shine one double-dealer. The 3f+1 rule, felt, not stated. |
| 2 | **Fog.** Missing lines of sight, known suspect. | links, `known` | Find the bearing that carries the contradiction; shutter it, not the honest witness. |
| 3 | **Weather.** Latency and tide. | `latency`, `deadline` | A late lamp still informs a keeper but cannot be passed on. Delay is not a weaker cut. |
| 4 | **Two crooked keepers.** | `f = 2`, `depth` | One watch of relays is not enough; a second watch is (`f+1` rounds). |
| 5 | **Blind night.** You don't know who. | `blind`, connectivity | Robust for every placement. The coast's shape (`2f+1` connectivity) becomes the puzzle. |
| 6 | **Craft.** Trust, seals, three-colour lamps, quorum rules. | `trust`, `seal`, `values`, `rule` | Expert trade-offs: a trusted old keeper vs an extra shutter; the cost of a light characteristic. |

![Two nights: keeper A sees the same lights either way, but the right action differs.](diagrams/two-nights.svg)

*Tier 0: one view, two worlds, two different right answers. That is the whole impossibility.*

<details><summary>Mermaid source</summary>

```mermaid
flowchart LR
  subgraph N1[Night one: the harbour lies]
    H1[Harbour] -->|shows A green| A1[Keeper A]
    H1 -->|shows B red| B1[Keeper B]
    B1 -->|honestly repeats red| A1
  end
  subgraph N2[Night two: keeper B lies]
    H2[Harbour] -->|shows A green| A2[Keeper A]
    H2 -->|shows B green| B2[Keeper B]
    B2 -->|falsely repeats red| A2
  end
  A1 -->|sees green plus red| X[Same view on both nights, so A must act the same, and one night ends in a split]
  A2 -->|sees green plus red| X
```

</details>

Browser envelope today: up to about 8 nodes with a source that may lie, and 10+
with an honest source, certify in under ~1.5 s on the main thread. Beyond that the
roadmap is, in order: run `judge` in a Web Worker; collapse placements that are
equivalent under the network's symmetry; cache verdicts by board hash; and ship
precomputed certificates for curated boards (re-checked in the browser when cheap).

---

## 6. Honest limits and open questions

- **Signatures are modelled only for the source.** An honest sealed source cannot
  be forged. A *lying* sealed source is treated as unsealed, which over-estimates
  the adversary. That keeps `safe` sound but may call some sealed boards unsafe.
  Full signed-message protocols (SM(m), set-based decisions) are a later engine.
- **One speaker per night.** The engine is single-source broadcast. "Everyone
  announces, everyone agrees on the list" (interactive consistency) is n copies of
  it and can be added without changing the model.
- **No randomness in the network.** Loss and probabilistic delay would turn
  certificates into probabilities. Deliberately out of scope until the
  deterministic game is fun.
- **Design files.** Paper file "Fish Night", page "Game 2 — Sector Light (design iteration)": A (world, cast and naming), B (player mode, second watch), C (inspector overlay). The numbers in C are real engine output for the board drawn in B.
- **Which world?** Sector Light vs Murmur is open until Artboard B is played as a
  paper prototype.
- **What the player does between watches** (§4) is the big open design question.
  The engine supports all three timings; the playtest decides.

---

## 7. References

- L. Lamport, R. Shostak, M. Pease. *The Byzantine Generals Problem.* ACM TOPLAS 4(3), 1982.
- D. Dolev. *The Byzantine Generals Strike Again.* J. Algorithms 3(1), 1982 (connectivity 2f+1).
- M. Fischer, N. Lynch. *A Lower Bound for the Time to Assure Interactive Consistency.* IPL 14(4), 1982 (f+1 rounds).
- A. Bar-Noy, D. Dolev, C. Dwork, R. Strong. *Shifting Gears: Changing Algorithms on the Fly to Expedite Byzantine Agreement.* PODC 1987 (the EIG tree).
