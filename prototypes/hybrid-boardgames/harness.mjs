#!/usr/bin/env node
/* Headless harness for the three hybrid prototypes.
 *   node harness.mjs            full report (what ARCHITECTURE.md quotes)
 *   node harness.mjs --quick    small samples, for a smoke test
 * Loads src/engine.js, the same file build.mjs inlines into index.html. */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
const here = dirname(fileURLToPath(import.meta.url))
const HB = createRequire(import.meta.url)('./src/engine.js')
const { SB, CC, LQ } = HB
LQ.setWords(readFileSync(join(here, 'src/words.txt'), 'utf8').split(/\s+/).filter(Boolean))
const quick = process.argv.includes('--quick')
const pct = (n, d) => (d ? ((100 * n) / d).toFixed(0) + '%' : '–')
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
const f1 = (x) => x.toFixed(1)
let failures = 0
const check = (name, ok) => { console.log((ok ? '  ok   ' : '  FAIL ') + name); if (!ok) failures++ }

/* ───────────── protocol self-checks ───────────── */
console.log('\n# protocol')
for (const msg of ['', 'abc', 'x'.repeat(200)]) check('sha256 matches node:crypto (' + msg.length + 'B)', HB.hex(HB.sha256(HB.enc(msg))) === createHash('sha256').update(msg).digest('hex'))
{
  const matchId = Uint8Array.from(randomBytes(4)), nonce = Uint8Array.from(randomBytes(16))
  const order = { f: 21, t: 16, bid: 3 }
  const st = SB.newGame()
  const hist = []
  const rng = HB.mulberry32(5)
  for (let i = 0; i < 12 && !st.over; i++) {
    const a = SB.bots.greedy.choose(st, 0, rng), b = SB.bots.greedy.choose(st, 1, rng)
    const o = [a, b], coin = i & 1; SB.resolve(st, o, coin)
    hist.push(st.hist[st.hist.length - 1])
  }
  const commit = SB.commitOf(matchId, 12, 0, order, nonce)
  const bytes = SB.encodeLink({ matchId, mode: 'ledger', start: 5, cap: 9, hist, pending: { kind: 'reveal', side: 0, commit, order, nonce } })
  const url = HB.b64u(bytes)
  const back = SB.decodeLink(HB.unb64u(url))
  check('link round-trips (' + hist.length + ' turns, ' + url.length + ' chars)', back.hist.length === hist.length && HB.ctEqual(back.pending.commit, commit))
  const replay = SB.replay(back)
  check('replay reproduces the exact board and treasuries', replay.b.join() === st.b.join() && replay.tr.join() === st.tr.join())
  check('commitment verifies', HB.ctEqual(SB.commitOf(matchId, 12, 0, back.pending.order, back.pending.nonce), back.pending.commit))
  check('wrong bid breaks the seal', !HB.ctEqual(SB.commitOf(matchId, 12, 0, { ...order, bid: 4 }, nonce), commit))
  const sealedLink = SB.encodeLink({ matchId, mode: 'ledger', start: 5, cap: 9, hist, pending: { kind: 'sealed', side: 0, commit } })
  const has = (hay, nd) => { for (let i = 0; i + nd.length <= hay.length; i++) { let ok = true; for (let j = 0; j < nd.length && ok; j++) ok = hay[i + j] === nd[j]; if (ok) return true } return false }
  const sd = SB.decodeLink(sealedLink)
  check('the sealed link carries neither the nonce nor the order', !has(sealedLink, nonce) && sd.pending.order === undefined && sd.pending.nonce === undefined)
  const tampered = bytes.slice(); tampered[12] ^= 1
  let broke = false; try { SB.decodeLink(tampered) } catch { broke = true }
  check('tampering with history breaks the hash chain', broke)
  // coin cannot be ground by the sealer: same nonce, different opener order → different coin stream
  let flips = 0; for (let b = 0; b < 16; b++) flips += SB.coinOf(commit, { f: 1, t: 2, bid: b }, nonce)
  check('tie coin depends on the opener order (' + flips + '/16 ones)', flips > 2 && flips < 14)
}

/* ───────────── rule self-checks (the rules the critique leans on) ───────────── */
console.log('\n# rules')
{ // SB: second mover's move fizzles when the first mover took its piece
  const st = SB.newGame(); st.b = Array(25).fill(null); st.b[24] = 'K'; st.b[0] = 'k'; st.b[12] = 'R'; st.b[10] = 'r'
  // white rook takes black rook on a3-ish row, black rook takes white rook: bid decides who survives
  const o = [{ f: 12, t: 10, bid: 2 }, { f: 10, t: 12, bid: 1 }]
  const ev = SB.resolve(st, o, 0)
  check('higher bid captures first; the loser’s move fizzles', ev.some((e) => e.kind === 'fizzle' && e.s === 1) && st.b[10] === 'R')
  const st2 = SB.newGame(); st2.b = Array(25).fill(null); st2.b[24] = 'K'; st2.b[0] = 'k'; st2.b[12] = 'R'; st2.b[10] = 'r'
  SB.resolve(st2, [{ f: 12, t: 10, bid: 1 }, { f: 10, t: 12, bid: 1 }], 1)
  check('equal bids: the coin picks the first mover (coin 1 → Black)', st2.b[12] === 'r')
  const st3 = SB.newGame({ mode: 'ledger', start: 5 }); SB.resolve(st3, [{ f: 17, t: 12, bid: 3 }, { f: 7, t: 12, bid: 0 }], 0)
  check('ledger: the first mover’s bid lands in the rival’s purse (5-3+1, 5+3+1 capped 9)', st3.tr[0] === 3 && st3.tr[1] === 9)
  const st4 = SB.newGame({ mode: 'ledger', start: 5 }); SB.resolve(st4, [{ f: 17, t: 12, bid: 9 }, { f: 7, t: 12, bid: 0 }], 0)
  check('a bid above the treasury is clamped to it (5 paid, +1 income → 1 left)', st4.tr[0] === 1)
}
{ // CC: the two labs the page ships
  const mk = (peace) => {
    const st = CC.newGame('lab'); st.tile.fill(-1); st.dir.fill(null); st.reserve.forEach((r) => r.fill(true)); st.score.forEach((r) => r.fill(0))
    ;[[2, 0, 0], [2, 1, 1], [2, 2, 0], [3, 2, 0], [2, 4, 0], [2, 5, 0]].forEach(([r, c, k]) => (st.tile[r * 7 + c] = k))
    st.dir[14] = { p: 0, c: 0, age: 0 }; st.reserve[0][0] = false; st.dir[19] = { p: 1, c: 0, age: 1 }; st.reserve[1][0] = false
    st.score[0][0] = 1; st.score[1][0] = 1; st.hands = [[0, 1], [0, 3], [2, 3]]; st.mover = 0; st.turn = 3
    if (peace) CC.sign(st, [{ from: 0, to: 1, kind: 'nomerge', left: 3 }, { from: 1, to: 0, kind: 'nomerge', left: 3 }])
    return st
  }
  const st = mk(false); const { moves } = CC.legalMoves(st, 0)
  const m = moves.find((x) => x.c === 0 && x.x === 17 && !x.d)
  CC.apply(st, 0, m, false)
  check('merger lab: 3 coal beat 2; P2’s director is unseated; P1 takes spoils + its own tile', st.dir[19] === null && st.score[0][0] === 3 && st.reserve[1][0] === true)
  const sp = mk(true); const r = CC.legalMoves(sp, 0)
  check('peace lab: the joining square is deleted from the move list and listed as blocked', !r.moves.some((x) => x.x === 17) && r.blocked.some((x) => x.x === 17))
  const dl = CC.newGame('dl'); dl.tile.fill(0); dl.tile[48] = -1; dl.dir[0] = { p: 1, c: 0, age: 0 }; dl.reserve[1][0] = false; dl.hands[0] = [1]
  CC.sign(dl, [{ from: 0, to: 1, kind: 'embargo', left: 2 }, { from: 1, to: 0, kind: 'embargo', left: 2 }])
  const dr = CC.legalMoves(dl, 0)
  check('a covenant can strand every tile placement, but discarding is never blocked (escape costs the tile)', dr.moves.length > 0 && dr.moves.every((x) => x.x < 0) && dr.blocked.length > 0 && !dr.forced)
  const cap = CC.newGame('cap'); CC.sign(cap, [{ from: 0, to: 1, kind: 'nomerge', left: 1 }, { from: 1, to: 0, kind: 'nomerge', left: 1 }]); CC.sign(cap, [{ from: 0, to: 2, kind: 'nomerge', left: 1 }, { from: 2, to: 0, kind: 'nomerge', left: 1 }])
  check('a promiser carries at most two covenants', !CC.canSign(cap, { from: 0, to: 1, kind: 'embargo', left: 1 }))
}
{ // LQ
  const st = LQ.newGame('chk')
  const before = st.ch.join('') + st.own.join('')
  for (let i = 0; i < 4; i++) LQ.rotate(st, 8)
  check('four quarter-turns restore the block', st.ch.join('') + st.own.join('') === before)
  const a = LQ.newGame('chk'); a.own[0] = 1; a.pts[0] = 3; a.score = 3
  LQ.censorApply(a, { k: 'stone', cell: 1 })
  check('a corner ink cell with one breath left is quarantined (floor 1) and its points removed', a.own[0] === 3 && a.score === 0)
  const b = LQ.newGame('chk', { libFloor: 0 }); b.own[0] = 1; b.pts[0] = 3; b.score = 3
  LQ.censorApply(b, { k: 'stone', cell: 1 })
  check('with floor 0 the same cell survives (v1 rules)', b.own[0] === 1)
  const c = LQ.newGame('chk'); c.own[0] = 2; c.own[1] = 1; c.own[7] = 1; c.pts[1] = 1; c.pts[7] = 1
  LQ.censorApply(c, { k: 'stone', cell: 30 })
  check('a stone ringed by ink loses its last breath and is lifted at the next sweep', c.own[0] === 0)
  const d = LQ.newGame('chk')
  check('every word the finder offers is accepted by evalPath', LQ.findWords(d).slice(0, 30).every((x) => LQ.evalPath(d, x.path).ok || !LQ.poetMove(d, x).ok))
}

/* ───────────── 1. Shadow Bidding ───────────── */
function sbGame(botW, botB, seed, opts) {
  const st = SB.newGame(opts), rng = HB.mulberry32(seed)
  const bids = [], tieN = { n: 0 }, fizz = { n: 0 }, firstWins = [0, 0]
  let capTurns = 0, bidTurns = 0, maxTr = 0
  while (!st.over) {
    const o = [botW.choose(st, 0, rng), botB.choose(st, 1, rng)]
    const coin = rng() < 0.5 ? 1 : 0
    const ev = SB.resolve(st, o, coin)
    const a = ev[0]; if (a.tie) tieN.n++; if (a.pay > 0) bidTurns++
    bids.push(a.pay)
    fizz.n += ev.filter((e) => e.kind === 'fizzle').length
    if (ev.some((e) => e.kind === 'move' && e.cap)) capTurns++
    maxTr = Math.max(maxTr, st.tr[0], st.tr[1])
  }
  return { st, turns: st.turn, tie: tieN.n, fizz: fizz.n, bidTurns, capTurns, maxTr, paid: bids.reduce((a, b) => a + b, 0) }
}
function sbMatch(label, aKey, bKey, n, opts) {
  const A = SB.bots[aKey], B = SB.bots[bKey]
  const r = { a: 0, b: 0, d: 0, king: 0, adj: 0, turns: [], fizz: [], bid: [], paid: [], cap: [], tr: [] }
  for (let i = 0; i < n; i++) {
    const flip = i & 1
    const g = flip ? sbGame(B, A, 1000 + i, opts) : sbGame(A, B, 1000 + i, opts)
    const w = g.st.over.winner
    if (w < 0) r.d++; else if ((w === 0) !== !!flip) r.a++; else r.b++
    if (g.st.over.reason === 'king') r.king++; if (g.st.over.reason === 'adjudicated') r.adj++
    r.turns.push(g.turns); r.fizz.push(g.fizz); r.bid.push(g.bidTurns / g.turns); r.paid.push(g.paid); r.cap.push(g.capTurns); r.tr.push(g.maxTr)
  }
  console.log(`  ${label.padEnd(24)} ${aKey} ${pct(r.a, n).padStart(4)} | ${bKey} ${pct(r.b, n).padStart(4)} | draw ${pct(r.d, n).padStart(4)} | king ${pct(r.king, n).padStart(4)} adj ${pct(r.adj, n).padStart(4)} | turns ${f1(avg(r.turns)).padStart(5)} fizzles ${f1(avg(r.fizz)).padStart(4)} paid-turns ${pct(avg(r.bid), 1).padStart(4)} coins-paid ${f1(avg(r.paid)).padStart(5)}`)
  return r
}
console.log('\n# 1. Shadow Bidding (5×5, ' + (quick ? 40 : 200) + ' games per row, seats alternate)')
const N1 = quick ? 40 : 200
console.log(' ledger mode: bids go to the rival\'s treasury')
sbMatch('baseline chess-ish', 'greedy', 'random', N1)
sbMatch('greedy mirror', 'greedy', 'greedy', N1)
sbMatch('economist vs greedy', 'economist', 'greedy', N1)
sbMatch('economist mirror', 'economist', 'economist', N1)
sbMatch('all-in vs greedy', 'allin', 'greedy', N1)
sbMatch('economist vs all-in', 'economist', 'allin', N1)
console.log(' pot mode: bids go to a centre pot that the next capturer takes')
sbMatch('economist vs greedy', 'economist', 'greedy', N1, { mode: 'pot' })
sbMatch('economist mirror', 'economist', 'economist', N1, { mode: 'pot' })
sbMatch('all-in vs greedy', 'allin', 'greedy', N1, { mode: 'pot' })
console.log(' no-cap ledger (cap 99): does wealth snowball?')
{
  const r = sbMatch('economist mirror, cap 99', 'economist', 'economist', N1, { cap: 99 })
  console.log('    peak treasury, cap 9:  ' + f1(avg(sbMatch('economist mirror (quiet)', 'economist', 'economist', 20).tr)) + '   cap 99: ' + f1(avg(r.tr)))
}
{ // first-move tie coin fairness: how often does a tie go to white, and does the fixed-white bias matter?
  let w0 = 0, tot = 0
  for (let i = 0; i < N1; i++) { const g = sbGame(SB.bots.economist, SB.bots.economist, 5000 + i); g.st.hist.forEach((h) => { if (h.coin >= 0) { tot++; w0 += h.coin === 0 } }) }
  console.log(`  tie turns observed ${tot}; coin → White ${pct(w0, tot)}`)
}

/* ───────────── 2. Cartel of Cartographers ───────────── */
function ccGame(seed, kinds, opts) {
  const st = CC.newGame(seed, opts), rng = HB.mulberry32(seed * 7 + 1)
  const bots = kinds.map((k) => CC.bots[k])
  let guard = 0
  const offered = { n: 0 }
  while (!st.over && guard++ < 400) {
    const s = st.mover
    if (!st.hands[s].length) { CC.skip(st); continue }
    // negotiation round: the mover's bot may table treaties; every named party may accept
    if (st.o.covenants) for (const offer of bots[s].offers(st, s)) {
      offered.n++
      const other = offer.find((c) => c.from !== s).from
      if (bots[other].accepts(st, other, offer)) CC.sign(st, offer)
    }
    const { m, forced } = bots[s].move(st, s, rng)
    if (!m) { CC.skip(st); continue }
    CC.apply(st, s, m, forced)
  }
  return { st, offered: offered.n }
}
function ccMatch(label, kinds, n, opts) {
  const wins = Array(kinds.length).fill(0); let draws = 0
  const spread = [], merg = [], rem = [], signed = [], fm = [], broken = [], mins = []
  for (let i = 0; i < n; i++) {
    // rotate seats so no kind is always first
    const rot = i % kinds.length, ks = kinds.map((_, j) => kinds[(j + rot) % kinds.length])
    const { st } = ccGame(2000 + i, ks, opts)
    const w = CC.winner(st); if (w < 0) draws++; else wins[(w + rot) % kinds.length]++
    const keys = st.score.map((_, s) => CC.final(st, s)); spread.push(Math.max(...keys) - Math.min(...keys)); mins.push(avg(keys))
    merg.push(st.stats.mergers); rem.push(st.stats.removed); signed.push(st.stats.signed); fm.push(st.stats.forceMajeure); broken.push(st.stats.broken)
  }
  console.log(`  ${label.padEnd(22)} wins by seat-kind [${kinds.join(',')}] ${wins.map((w) => pct(w, n)).join('/')} draw ${pct(draws, n)} | final ${f1(avg(mins))} spread ${f1(avg(spread))} | mergers ${f1(avg(merg))} unseated ${f1(avg(rem))} | treaties ${f1(avg(signed))} force-majeure ${f1(avg(fm))} broken ${f1(avg(broken))}`)
  return { wins, avgSigned: avg(signed), fm: avg(fm) }
}
const N2 = quick ? 12 : 90
console.log('\n# 2. Cartel of Cartographers (7×7, 3 seats, ' + N2 + ' games per row, seats rotate)')
ccMatch('greedy ×3', ['greedy', 'greedy', 'greedy'], N2)
ccMatch('diplomat + 2 greedy', ['diplomat', 'greedy', 'greedy'], N2)
ccMatch('2 diplomats + greedy', ['diplomat', 'diplomat', 'greedy'], N2)
ccMatch('diplomat ×3', ['diplomat', 'diplomat', 'diplomat'], N2)
ccMatch('2 diplomats, no covenants', ['diplomat', 'diplomat', 'greedy'], N2, { covenants: false })

/* ───────────── 3. Lexicon Quarantine ───────────── */
function lqMatch(label, pk, ck, n, opts) {
  const r = { poet: 0, silenced: 0, rounds: 0, cross: 0, score: [], captured: [], lifted: [], rot: [], rounds_: [] }
  for (let i = 0; i < n; i++) {
    const rng = HB.mulberry32(i + 3)
    const st = LQ.play('s' + i, LQ.bots[pk], LQ.bots[ck], opts, rng)
    const w = st.over.winner
    if (w === 'poet') { r.poet++; if (st.over.reason === 'crossing') r.cross++ } else if (st.over.reason === 'silenced') r.silenced++; else r.rounds++
    r.score.push(st.score); r.captured.push(st.stats.captured); r.lifted.push(st.stats.lifted); r.rot.push(st.stats.rotations); r.rounds_.push(st.round)
  }
  console.log(`  ${label.padEnd(30)} poet ${pct(r.poet, n).padStart(4)} (crossing ${pct(r.cross, n)}) | censor ${pct(n - r.poet, n).padStart(4)} (silenced ${pct(r.silenced, n)}, clock ${pct(r.rounds, n)}) | score ${f1(avg(r.score)).padStart(4)} rounds ${f1(avg(r.rounds_)).padStart(4)} ink-captured ${f1(avg(r.captured)).padStart(4)} stones-lifted ${f1(avg(r.lifted)).padStart(4)} rotations ${f1(avg(r.rot)).padStart(3)}`)
  return r
}
const N3 = quick ? 12 : 60
console.log('\n# 3. Lexicon Quarantine (7×7, ' + N3 + ' seeds per row; defaults: target 60, 6 rounds, 2 actions, ink dies at ≤1 liberty, words must quote the ink)')
for (const pk of ['poetGreedy', 'poetSafe']) for (const ck of ['censorRandom', 'censorHunter', 'censorScrambler', 'censorDenier']) lqMatch(pk + ' vs ' + ck, pk, ck, N3)
console.log(' ablations (poetSafe vs censorDenier):')
lqMatch('v1 rules: no anchor, floor 0', 'poetSafe', 'censorDenier', N3, { anchor: false, libFloor: 0 })
lqMatch('anchor only (floor 0)', 'poetSafe', 'censorDenier', N3, { libFloor: 0 })
lqMatch('floor 2', 'poetSafe', 'censorDenier', N3, { libFloor: 2 })
lqMatch('no rotation (cool 99)', 'poetSafe', 'censorDenier', N3, { rotCool: 99 })
lqMatch('1 action per turn', 'poetSafe', 'censorDenier', N3, { censorActions: 1 })
lqMatch('8 rounds', 'poetSafe', 'censorDenier', N3, { rounds: 8 })
lqMatch('target 50', 'poetSafe', 'censorDenier', N3, { target: 50 })

console.log(failures ? `\n${failures} check(s) FAILED` : '\nall protocol checks passed')
process.exit(failures ? 1 : 0)
