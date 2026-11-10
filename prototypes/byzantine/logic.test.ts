// Run: node --test prototypes/byzantine/logic.test.ts   (Node ≥ 23 strips types natively)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SPECIMENS, apply, compile, generate, harm, judge, ledger, levers, lieTree, linkMenu, mesh, placements, rng, run,
  sameView, solve, thresholds, viewOf, ballots, timeline,
  type Board, type Said,
} from './logic.ts'

test('three nodes cannot survive one liar (oral messages)', () => {
  const v = judge(SPECIMENS.trio)
  assert.equal(v.status, 'unsafe')
  assert.ok(v.witness && v.witness.harm >= 1)
})

test('the two worlds of the trio look identical to A', () => {
  const net = compile(SPECIMENS.trio)
  // World 1: the source lies — tells A "1", B "0". B honestly relays "0".
  const w1 = run(net, ['S'], (p) => (p.key === 'S>A' ? 1 : p.key === 'S>B' ? 0 : undefined))
  // World 2: the source is honest ("1"); B lies to A, claiming it heard "0".
  const w2 = run(net, ['B'], (p) => (p.key === 'S>B>A' ? 0 : undefined))
  assert.ok(sameView(viewOf(w1, 'A'), viewOf(w2, 'A')))
  // Same view, so A decides the same in both — and one of the two worlds fails.
  assert.equal(w1.decisions.get('A'), w2.decisions.get('A'))
  assert.ok(harm(net, w1).harm > 0 || harm(net, w2).harm > 0)
})

test('a sealed source rescues the trio', () => {
  assert.equal(judge(apply(SPECIMENS.trio, [{ kind: 'seal' }])).status, 'safe')
})

test('four nodes, one blind liar: exactly at 3f+1, safe', () => {
  assert.equal(judge(SPECIMENS.quartet).status, 'safe')
  const t = thresholds(SPECIMENS.quartet)
  assert.equal(t.slack, 0)
  assert.ok(t.checks.every((c) => c.ok))
})

test('quartet stays safe even if liars may go silent', () => {
  const b: Board = { ...SPECIMENS.quartet, faults: { ...SPECIMENS.quartet.faults, mayStaySilent: true } }
  assert.equal(judge(b).status, 'safe')
})

test('starved listener: cut the liar, not the honest witness', () => {
  const b = SPECIMENS.starved
  assert.equal(judge(b).status, 'unsafe')
  assert.equal(judge(apply(b, [{ kind: 'cut', a: 'B', b: 'E' }])).status, 'safe')
  assert.equal(judge(apply(b, [{ kind: 'cut', a: 'D', b: 'E' }])).status, 'unsafe')
  const cert = solve(b, linkMenu(b, ['cut']), { budget: 1, maxMoves: 1 })
  assert.equal(cert.par, 1)
  // Two answers: shutter the lie where it lands (B–E), or starve the liar of anything
  // to repeat (S–B). Wires are public, so B cannot claim to have heard on a cut wire.
  assert.deepEqual(cert.safe.sort(), [['cut:B-E'], ['cut:B-S']])
  assert.ok(cert.safeRate < 0.2)
})

test('the lie tree marks the double-dealer', () => {
  const v = judge(SPECIMENS.trio)
  const tree = lieTree(v.witness!)
  assert.ok(tree.length > 0)
  assert.ok(tree.some((r) => r.lie))
  // Force an explicit equivocation and check the contradiction flag.
  const net = compile(SPECIMENS.quartet)
  const r = run(net, ['S'], (p) => (p.key === 'S>A' ? 0 : p.key.startsWith('S>') && p.hops === 1 ? 1 : undefined))
  const keys = levers(net, ['S']).map((l) => l.path.key)
  const choices: Record<string, Said> = {}
  for (const k of keys) choices[k] = r.said.get(k) ?? null
  const t2 = lieTree({ traitors: ['S'], choices, harm: 0, kind: 'split', run: r })
  assert.ok(t2.filter((x) => x.sender === 'S').every((x) => x.contradiction))
})

test('delay: a late direct order counts but cannot be relayed; a late relay is dropped', () => {
  const base: Board = { ...SPECIMENS.quartet, faults: { f: 0, mode: 'known', suspects: [] } }
  const b = apply(base, [{ kind: 'delay', a: 'S', b: 'A', oneWay: true }, { kind: 'delay', a: 'B', b: 'C', oneWay: true }])
  const r = run(compile(b), [])
  const rows = ledger(r)
  const find = (p: string) => rows.find((x) => x.path.join('>') === p)!
  assert.equal(find('S>A').fate, 'counted-not-relayed')
  assert.equal(find('S>A').arrival, 2)
  assert.equal(find('S>B>C').fate, 'too-late')
  assert.equal(find('S>B>A').fate, 'counted')
  // Patience (a later deadline) lets the late order be relayed again.
  const patient = run(compile(apply(b, [{ kind: 'patience', by: 1 }])), [])
  assert.equal(ledger(patient).find((x) => x.path.join('>') === 'S>A')!.fate, 'counted')
})

test('two blind liars in seven: one relay round is not enough, two are', () => {
  assert.equal(judge(SPECIMENS.septet, { mode: 'any' }).status, 'unsafe')
  const deeper = apply(SPECIMENS.septet, [{ kind: 'extraRound' }])
  const t0 = Date.now()
  const v = judge(deeper, { mode: 'any', budget: 2_000_000 })
  assert.equal(v.status, 'safe', `got ${v.status} after ${v.evaluations} evaluations`)
  assert.ok(Date.now() - t0 < 30_000)
})

test('trust: weighting a known-good witness can replace a cut', () => {
  const b = apply(SPECIMENS.starved, [{ kind: 'trust', receiver: 'E', sender: 'D', weight: 2 }])
  assert.equal(judge(b).status, 'safe')
})

test('ballots and timeline are consistent with the decision', () => {
  const net = compile(SPECIMENS.starved)
  const v = judge(net)
  const r = v.witness!.run
  const bE = ballots(r, 'E')
  assert.equal(bE.find((x) => x.from === 'S')!.value, null) // E has no direct line
  assert.equal(timeline(r).length, 2)
})

// ── Soundness: the branch-and-bound must agree with brute force ───────────────

function bruteWorst(b: Board): number {
  const net = compile(b)
  let worst = 0
  for (const T of placements(net)) {
    const lv = levers(net, T)
    const pos = new Array(lv.length).fill(0)
    for (;;) {
      const choice = new Map(lv.map((l, i) => [l.path.key, l.choices[pos[i]]]))
      worst = Math.max(worst, harm(net, run(net, T, choice)).harm)
      let i = 0
      while (i < lv.length && pos[i] === lv[i].choices.length - 1) pos[i++] = 0
      if (i >= lv.length) break
      pos[i] += 1
    }
  }
  return worst
}

test('branch-and-bound equals brute force on 120 random small boards', () => {
  const r = rng('soundness')
  let checked = 0
  for (let i = 0; i < 120; i += 1) {
    const n = 3 + Math.floor(r() * 3)
    const ids = ['S', 'A', 'B', 'C', 'D'].slice(0, n)
    const missing: [string, string][] = []
    for (const a of ids) for (const c of ids) if (a < c && r() < 0.25) missing.push([a, c])
    const links = mesh(ids, missing).map((l) => (r() < 0.15 ? { ...l, latency: 2 } : l))
    const b: Board = {
      id: `rand${i}`,
      nodes: ids.map((id) => ({ id })),
      links,
      source: 'S',
      order: r() < 0.5 ? 0 : 1,
      protocol: { depth: 1, silence: r() < 0.3 ? 'fallback' : 'abstain', rule: r() < 0.2 ? { kind: 'quorum', need: 2 } : { kind: 'majority' } },
      faults: { f: 1, mode: 'blind', sourceMayLie: r() < 0.6, mayStaySilent: r() < 0.4 },
      obey: r() < 0.7,
      trust: r() < 0.3 ? { 'A<B': 2 } : undefined,
    }
    const fast = judge(b, { mode: 'worst' })
    assert.notEqual(fast.status, 'unknown')
    assert.equal(fast.witness?.harm ?? 0, bruteWorst(b), `board ${b.id}`)
    checked += 1
  }
  assert.equal(checked, 120)
})

test('three values fall back to exhaustive search', () => {
  const b: Board = { ...SPECIMENS.quartet, values: 3, order: 2 }
  assert.equal(judge(b).status, 'safe')
  assert.equal(judge({ ...SPECIMENS.trio, values: 3, order: 2 }).status, 'unsafe')
})

test('generator is deterministic and certified', () => {
  const a = generate('RELAY-201')
  const b = generate('RELAY-201')
  assert.ok(a && b)
  assert.deepEqual(a.board, b.board)
  assert.equal(a.cert.baseline, 'unsafe')
  assert.ok(a.cert.par !== null && a.cert.par >= 1)
})

test('witnesses are simplified to the smallest lie that still does the damage', () => {
  const ids = ['H', 'W', 'P', 'S', 'E']
  const b: Board = {
    id: 'night3', nodes: ids.map((id) => ({ id })), links: mesh(ids, [['H', 'E'], ['W', 'E']]),
    source: 'H', order: 1, protocol: { depth: 1, fallback: 0 }, faults: { f: 1, mode: 'known', suspects: ['P'] },
  }
  const v = judge(b)
  assert.equal(v.status, 'unsafe')
  const tree = lieTree(v.witness!)
  const lies = tree.filter((r) => r.lie)
  assert.equal(lies.length, 1)
  assert.equal(lies[0].receiver, 'E')
  // The one lie sits next to honest messages from the same tower: an equivocation.
  assert.ok(tree.every((r) => r.contradiction))
})
