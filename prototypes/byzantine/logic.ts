/**
 * Game 2 core engine — oral-message agreement with double-dealers.
 *
 * Pure, zero-DOM, deterministic TypeScript. No imports, no globals, no clock,
 * no randomness except the seeded generator at the bottom. Every function takes
 * plain JSON-able data and returns plain data, so the same module runs in the
 * browser, in a Web Worker, and under `node --test`.
 *
 * Formal backbone (see DESIGN.md §3):
 *   - Lamport, Shostak & Pease (1982), oral messages OM(m), generalised to an
 *     arbitrary directed network by the exponential-information-gathering (EIG)
 *     tree: a message is identified by the path it travelled.
 *   - Timing: every channel has a latency; a message counts only if it arrives
 *     by the deadline, and can be relayed only if the relay can still arrive.
 *   - Aggregation: weighted threshold rules (majority / plurality / quorum).
 *   - Adversary: exact worst case over traitor placements and every message a
 *     traitor sends to an honest node. For two values the honest decision is a
 *     monotone function of the adversary's messages, which gives an exact
 *     branch-and-bound (DESIGN.md §3.6). For more values: exhaustive, guarded.
 *
 * Nothing here knows about lighthouses, birds, or masks. Surface verbs map to
 * `Intervention`s; surface art reads `Run`, `Witness` and the inspector views.
 */

// ─────────────────────────────────────────────────────────────────────────────
// 1. Data model
// ─────────────────────────────────────────────────────────────────────────────

export type NodeId = string
/** A message value: an index into the board's alphabet (0..values-1). */
export type Value = number
/** What travelled on a wire: a value, or silence. */
export type Said = Value | null

export interface NodeSpec {
  id: NodeId
  label?: string
  /** Free-form tags for the surface layer (role art, region, …). Ignored by the engine. */
  tags?: string[]
}

/** A one-way channel. Use `twoWay` for the common symmetric case. */
export interface Link {
  from: NodeId
  to: NodeId
  /** Rounds a message spends on this channel. 1 = arrives in the round it was sent. */
  latency?: number
  /** A closed channel carries nothing. Default true. */
  open?: boolean
}

export type Rule =
  /** Value with strictly more than half the counted weight, else fallback. */
  | { kind: 'majority' }
  /** Value with the unique largest weight, else fallback. */
  | { kind: 'plurality' }
  /** Value whose weight reaches `need` (largest such, unique), else fallback. */
  | { kind: 'quorum'; need: number }

export interface Protocol {
  /** m in OM(m): relay rounds after the first. Path length is at most depth+1 hops. */
  depth: number
  /** Last round in which an arriving message still counts. Default depth+1. */
  deadline?: number
  rule?: Rule
  /** Silence is either ignored ('abstain', default) or counted as the fallback value. */
  silence?: 'abstain' | 'fallback'
  /** Tie-break and empty-tally value. Default 0. */
  fallback?: Value
  /** Weight a node gives what it heard directly, relative to relayed claims. Default 1. */
  selfWeight?: number
}

export interface Faults {
  /** Upper bound on double-dealers. */
  f: number
  /** 'known': exactly `suspects` are traitors. 'blind': any set of at most f. */
  mode: 'known' | 'blind'
  suspects?: NodeId[]
  /** Blind mode: may the source itself be a traitor? Default false. */
  sourceMayLie?: boolean
  /** May a traitor withhold a message instead of lying? Default false. */
  mayStaySilent?: boolean
}

export interface Board {
  id: string
  nodes: NodeSpec[]
  links: Link[]
  /** The one node whose word must be agreed on. It does not itself decide. */
  source: NodeId
  /** What an honest source says. */
  order: Value
  /** Alphabet size. Default 2. */
  values?: number
  protocol: Protocol
  faults: Faults
  /**
   * Validity: if the source is honest, honest deciders must take its order.
   * Default true. With false, only agreement is required.
   */
  obey?: boolean
  /** Signed source: nobody can forge the honest source's word, only drop it. */
  sealedSource?: boolean
  /** Weight `receiver` gives claims relayed by `sender`. Key `receiver<sender`. Default 1. */
  trust?: Record<string, number>
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Board builders
// ─────────────────────────────────────────────────────────────────────────────

export function twoWay(a: NodeId, b: NodeId, opts: Omit<Link, 'from' | 'to'> = {}): Link[] {
  return [{ from: a, to: b, ...opts }, { from: b, to: a, ...opts }]
}

/** Every ordered pair of distinct ids, minus the unordered `missing` pairs. */
export function mesh(ids: NodeId[], missing: [NodeId, NodeId][] = []): Link[] {
  const gone = new Set(missing.map(([a, b]) => pairKey(a, b)))
  const out: Link[] = []
  for (const a of ids) for (const b of ids) if (a !== b && !gone.has(pairKey(a, b))) out.push({ from: a, to: b })
  return out
}

export function pairKey(a: NodeId, b: NodeId): string {
  return a < b ? `${a}~${b}` : `${b}~${a}`
}

export const trustKey = (receiver: NodeId, sender: NodeId) => `${receiver}<${sender}`

// ─────────────────────────────────────────────────────────────────────────────
// 3. Compilation: every path a message can take
// ─────────────────────────────────────────────────────────────────────────────

const SEP = '>'

/** One delivery: the message that walked `nodes` and landed at `receiver`. */
export interface Path {
  key: string
  nodes: NodeId[]
  hops: number
  sender: NodeId
  receiver: NodeId
  /** Round in which it arrives. */
  arrival: number
  /** Key of the path the sender is repeating (the source's key for hop 1). */
  parent: string
}

export interface Net {
  board: Board
  ids: NodeId[]
  peers: NodeId[]
  source: NodeId
  m: number
  R: number
  k: number
  rule: Rule
  silence: 'abstain' | 'fallback'
  fallback: Value
  selfWeight: number
  /** All on-time deliveries, ordered by hops then key (parents before children). */
  paths: Path[]
  byKey: Map<string, Path>
  /** Open channels: `from>to` → latency. */
  wire: Map<string, number>
}

export function compile(board: Board): Net {
  const ids = board.nodes.map((n) => n.id)
  const idSet = new Set(ids)
  if (idSet.size !== ids.length) throw new Error(`board ${board.id}: duplicate node id`)
  if (!idSet.has(board.source)) throw new Error(`board ${board.id}: unknown source ${board.source}`)
  const k = board.values ?? 2
  if (k < 2) throw new Error(`board ${board.id}: need at least two values`)
  if (!(board.order >= 0 && board.order < k)) throw new Error(`board ${board.id}: order outside alphabet`)
  const m = board.protocol.depth
  if (!(Number.isInteger(m) && m >= 0)) throw new Error(`board ${board.id}: depth must be a natural number`)
  const R = board.protocol.deadline ?? m + 1
  const fallback = board.protocol.fallback ?? 0
  if (!(fallback >= 0 && fallback < k)) throw new Error(`board ${board.id}: fallback outside alphabet`)

  const wire = new Map<string, number>()
  for (const l of board.links) {
    if (!idSet.has(l.from) || !idSet.has(l.to)) throw new Error(`board ${board.id}: link to unknown node ${l.from}${SEP}${l.to}`)
    if (l.from === l.to || l.open === false) continue
    const lat = Math.max(1, Math.floor(l.latency ?? 1))
    const key = l.from + SEP + l.to
    wire.set(key, Math.min(lat, wire.get(key) ?? Infinity))
  }

  const paths: Path[] = []
  let frontier: { nodes: NodeId[]; key: string; arrival: number }[] = [{ nodes: [board.source], key: board.source, arrival: 0 }]
  for (let hop = 1; hop <= m + 1 && frontier.length; hop += 1) {
    const next: typeof frontier = []
    for (const t of frontier) {
      const last = t.nodes[t.nodes.length - 1]
      for (const q of ids) {
        if (t.nodes.includes(q)) continue
        const lat = wire.get(last + SEP + q)
        if (lat === undefined) continue
        const arrival = t.arrival + lat
        if (arrival > R) continue
        const nodes = [...t.nodes, q]
        const key = t.key + SEP + q
        paths.push({ key, nodes, hops: hop, sender: last, receiver: q, arrival, parent: t.key })
        next.push({ nodes, key, arrival })
      }
    }
    frontier = next
  }

  return {
    board,
    ids,
    peers: ids.filter((id) => id !== board.source),
    source: board.source,
    m,
    R,
    k,
    rule: board.protocol.rule ?? { kind: 'majority' },
    silence: board.protocol.silence ?? 'abstain',
    fallback,
    selfWeight: board.protocol.selfWeight ?? 1,
    paths,
    byKey: new Map(paths.map((p) => [p.key, p])),
    wire,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Running one world: who said what, and what each honest node decides
// ─────────────────────────────────────────────────────────────────────────────

/**
 * How traitors behave. Given a delivery whose sender is a traitor, and what an
 * honest sender in its seat would have said, return what it says instead.
 * `undefined` means "act honestly here".
 */
export type Strategy = (p: Path, honest: Said) => Said | undefined

export interface Run {
  net: Net
  traitors: NodeId[]
  /** Path key → what arrived along it. */
  said: Map<string, Said>
  /** Honest deciders → final value. */
  decisions: Map<NodeId, Value>
}

export function run(net: Net, traitors: Iterable<NodeId>, strategy?: Strategy | Map<string, Said>): Run {
  const T = new Set(traitors)
  const pick: Strategy =
    strategy instanceof Map ? (p) => (strategy.has(p.key) ? strategy.get(p.key)! : undefined) : strategy ?? (() => undefined)
  const said = new Map<string, Said>()
  const sealedHonest = !!net.board.sealedSource && !T.has(net.source)
  for (const p of net.paths) {
    const honest: Said = p.sender === net.source ? net.board.order : said.get(p.parent) ?? null
    let v = honest
    if (T.has(p.sender)) {
      const lie = pick(p, honest)
      if (lie !== undefined) {
        if (lie !== null && !(Number.isInteger(lie) && lie >= 0 && lie < net.k)) throw new Error(`illegal value ${lie} on ${p.key}`)
        if (sealedHonest && lie !== null && lie !== net.board.order) throw new Error(`sealed order cannot be forged on ${p.key}`)
        v = lie
      }
    }
    said.set(p.key, v)
  }
  const decisions = new Map<NodeId, Value>()
  for (const j of net.peers) if (!T.has(j)) decisions.set(j, decide(net, said, j))
  return { net, traitors: [...T], said, decisions }
}

/** Lamport's recursive majority, read off the EIG tree from j's point of view. */
function decide(net: Net, said: Map<string, Said>, j: NodeId): Value {
  const memo = new Map<string, Said>()
  const resolve = (tau: NodeId[], key: string): Said => {
    const hit = memo.get(key)
    if (hit !== undefined) return hit
    const direct = said.get(key + SEP + j) ?? null
    let out: Said
    if (tau.length - 1 >= net.m) out = direct
    else {
      const votes: [Said, number][] = [[direct, net.selfWeight]]
      for (const q of net.ids) {
        if (q === j || tau.includes(q)) continue
        const sub = key + SEP + q
        // A sub-tree no message ever entered is pure silence.
        const v = net.byKey.has(sub) ? resolve([...tau, q], sub) : null
        votes.push([v, weight(net, j, q)])
      }
      out = tally(net, votes)
    }
    memo.set(key, out)
    return out
  }
  return resolve([net.source], net.source) ?? net.fallback
}

function weight(net: Net, receiver: NodeId, sender: NodeId): number {
  return net.board.trust?.[trustKey(receiver, sender)] ?? 1
}

/** The aggregation rule. Exported so the surface can show a tally being made. */
export function tally(net: Net, votes: [Said, number][]): Said {
  const w = new Array<number>(net.k).fill(0)
  let total = 0
  let any = false
  for (const [raw, wt] of votes) {
    const v = raw === null ? (net.silence === 'fallback' ? net.fallback : null) : raw
    if (v === null || wt <= 0) continue
    w[v] += wt
    total += wt
    any = true
  }
  if (!any) return null
  const rule = net.rule
  if (rule.kind === 'majority') {
    for (let v = 0; v < net.k; v += 1) if (w[v] * 2 > total) return v
    return net.fallback
  }
  const eligible = rule.kind === 'quorum' ? w.map((x) => (x >= rule.need ? x : -1)) : w
  const top = Math.max(...eligible)
  if (top < 0) return net.fallback
  const winners = eligible.flatMap((x, v) => (x === top ? [v] : []))
  return winners.length === 1 ? winners[0] : net.fallback
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Judging a world
// ─────────────────────────────────────────────────────────────────────────────

export type HarmKind = 'split' | 'disobey'

/**
 * How badly a world failed. 'disobey' (honest source, validity on): number of
 * honest deciders off the order. 'split': honest deciders outside the largest
 * camp. 0 = the honest nodes are fine.
 */
export function harm(net: Net, r: Run): { harm: number; kind: HarmKind } {
  const ds = [...r.decisions.values()]
  if (!ds.length) return { harm: 0, kind: 'split' }
  if (validityApplies(net, r.traitors)) return { harm: ds.filter((d) => d !== net.board.order).length, kind: 'disobey' }
  const count = new Array<number>(net.k).fill(0)
  for (const d of ds) count[d] += 1
  return { harm: ds.length - Math.max(...count), kind: 'split' }
}

function validityApplies(net: Net, traitors: NodeId[]): boolean {
  return (net.board.obey ?? true) && !traitors.includes(net.source)
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. The adversary: exact worst case
// ─────────────────────────────────────────────────────────────────────────────

/** Every admissible traitor set, in a stable order. */
export function placements(net: Net): NodeId[][] {
  const fl = net.board.faults
  if (fl.mode === 'known') return [[...(fl.suspects ?? [])].sort()]
  const pool = fl.sourceMayLie ? net.ids : net.peers
  const out: NodeId[][] = []
  const pick = (start: number, acc: NodeId[]) => {
    out.push([...acc])
    if (acc.length === fl.f) return
    for (let i = start; i < pool.length; i += 1) pick(i + 1, [...acc, pool[i]])
  }
  pick(0, [])
  return out
}

/** The messages a traitor set controls that an honest node will hear. */
export function levers(net: Net, traitors: NodeId[]): { path: Path; choices: Said[] }[] {
  const T = new Set(traitors)
  const silent = !!net.board.faults.mayStaySilent
  const sealed = !!net.board.sealedSource && !T.has(net.source)
  const all: Value[] = Array.from({ length: net.k }, (_, v) => v)
  const out: { path: Path; choices: Said[] }[] = []
  for (const p of net.paths) {
    if (!T.has(p.sender) || T.has(p.receiver)) continue
    const base: Said[] = sealed ? [net.board.order] : all
    const choices = silent ? [...base, null] : base
    // Order by the monotone rank 0 < silence < 1 so [0] is the floor and [last] the ceiling.
    choices.sort((a, b) => rank(a) - rank(b))
    out.push({ path: p, choices })
  }
  return out
}

/** Binary monotone rank: 0 < silence < 1. Used only when k = 2. */
function rank(v: Said): number {
  return v === null ? 1 : v * 2
}

export interface Witness {
  traitors: NodeId[]
  /** The adversary's choices, path key → value said. */
  choices: Record<string, Said>
  harm: number
  kind: HarmKind
  run: Run
}

export interface Verdict {
  status: 'safe' | 'unsafe' | 'unknown'
  /** Worst (mode 'worst') or first (mode 'any') failing world. */
  witness: Witness | null
  placements: number
  evaluations: number
  /** Set when the search budget ran out before a proof. */
  reason?: string
}

export interface JudgeOptions {
  /** 'any' stops at the first failing world (certification); 'worst' maximises harm. */
  mode?: 'any' | 'worst'
  /** Max world evaluations before giving up with 'unknown'. */
  budget?: number
}

class OutOfBudget extends Error {}

export function judge(boardOrNet: Board | Net, opts: JudgeOptions = {}): Verdict {
  const net = 'paths' in boardOrNet ? boardOrNet : compile(boardOrNet)
  const mode = opts.mode ?? 'worst'
  const ctr = { n: 0, budget: opts.budget ?? 200_000 }
  let best: Witness | null = null
  const places = placements(net)
  try {
    for (const T of places) {
      const floor: number = (best as Witness | null)?.harm ?? 0
      const w: Witness | null = net.k === 2 ? searchMonotone(net, T, mode, ctr, floor) : searchExhaustive(net, T, mode, ctr, floor)
      if (w && w.harm > floor) best = w
      if (best && mode === 'any') break
    }
  } catch (e) {
    if (!(e instanceof OutOfBudget)) throw e
    return { status: best ? 'unsafe' : 'unknown', witness: best, placements: places.length, evaluations: ctr.n, reason: best ? undefined : 'search budget exhausted' }
  }
  return { status: best ? 'unsafe' : 'safe', witness: best ? simplify(net, best) : null, placements: places.length, evaluations: ctr.n }
}

/**
 * The smallest lie that still does the damage. Greedily turns each lie back
 * into the honest message, latest round first, keeping it honest whenever the
 * harm does not drop. Same harm, fewest lies — so the inspector shows the
 * equivocation that matters instead of a corner where the liar lies to everyone.
 */
export function simplify(net: Net, w: Witness): Witness {
  const keys = Object.keys(w.choices).sort((a, b) => net.byKey.get(b)!.hops - net.byKey.get(a)!.hops || a.localeCompare(b))
  const choices = { ...w.choices }
  let current = w
  for (const key of keys) {
    const trial = { ...choices }
    delete trial[key]
    const r = run(net, w.traitors, (p) => (p.key in trial ? trial[p.key] : undefined))
    const h = harm(net, r)
    if (h.harm >= w.harm) {
      delete choices[key]
      current = { traitors: w.traitors, choices: {}, harm: h.harm, kind: h.kind, run: r }
    }
  }
  // Report every lever (honest ones included) so the lie tree can show contradictions.
  const all: Record<string, Said> = {}
  for (const l of levers(net, w.traitors)) all[l.path.key] = current.run.said.get(l.path.key) ?? null
  return { ...current, choices: all }
}

function tick(ctr: { n: number; budget: number }) {
  ctr.n += 1
  if (ctr.n > ctr.budget) throw new OutOfBudget()
}

function witnessOf(net: Net, T: NodeId[], r: Run, keys: string[]): Witness {
  const h = harm(net, r)
  const choices: Record<string, Said> = {}
  for (const k of keys) choices[k] = r.said.get(k) ?? null
  return { traitors: T, choices, harm: h.harm, kind: h.kind, run: r }
}

/**
 * Exact branch-and-bound for two values.
 *
 * With k = 2 and any threshold rule, every honest decision is monotone in each
 * lever under the order 0 < silence < 1 (honest relays copy, tallies are
 * monotone, the recursion composes monotone maps). So for a partial assignment
 * the all-floor and all-ceiling completions bound every decision from below
 * and above, and both completions are themselves legal worlds.
 */
function searchMonotone(net: Net, T: NodeId[], mode: 'any' | 'worst', ctr: { n: number; budget: number }, floor: number): Witness | null {
  const lv = levers(net, T)
  const idx = new Map(lv.map((l, i) => [l.path.key, i]))
  const keys = lv.map((l) => l.path.key)
  const cur: (Said | undefined)[] = new Array(lv.length).fill(undefined)
  const world = (side: 0 | 1): Run => {
    tick(ctr)
    return run(net, T, (p) => {
      const i = idx.get(p.key)
      if (i === undefined) return undefined
      const set = cur[i]
      if (set !== undefined) return set
      const c = lv[i].choices
      return side ? c[c.length - 1] : c[0]
    })
  }

  // Validity with an honest source: the worst world is a single corner.
  if (validityApplies(net, T)) {
    const r = world(net.board.order === 1 ? 0 : 1)
    const w = witnessOf(net, T, r, keys)
    return w.harm > floor ? w : null
  }

  const deciders = net.peers.filter((p) => !T.includes(p)).length
  const ceiling = Math.floor(deciders / 2)
  let best: Witness | null = null
  let bestH = floor
  let done = false
  const rec = (i: number) => {
    const lo = world(0)
    const hi = world(1)
    for (const r of [lo, hi]) {
      const h = harm(net, r).harm
      if (h > bestH) {
        bestH = h
        best = witnessOf(net, T, r, keys)
        if (mode === 'any' || bestH >= ceiling) done = true
      }
    }
    if (done) return
    let ones = 0
    let zeros = 0
    for (const d of hi.decisions.values()) if (d === 1) ones += 1
    for (const d of lo.decisions.values()) if (d === 0) zeros += 1
    if (Math.min(ones, zeros) <= bestH) return
    let at = i
    while (at < lv.length && lv[at].choices.length < 2) at += 1
    if (at >= lv.length) return
    for (const c of lv[at].choices) {
      cur[at] = c
      rec(at + 1)
      if (done) break
    }
    cur[at] = undefined
  }
  rec(0)
  return best
}

/** Plain enumeration for alphabets above two. Small boards only. */
function searchExhaustive(net: Net, T: NodeId[], mode: 'any' | 'worst', ctr: { n: number; budget: number }, floor: number): Witness | null {
  const lv = levers(net, T)
  const keys = lv.map((l) => l.path.key)
  const pos = new Array<number>(lv.length).fill(0)
  let best: Witness | null = null
  let bestH = floor
  for (;;) {
    tick(ctr)
    const choice = new Map(lv.map((l, i) => [l.path.key, l.choices[pos[i]]]))
    const r = run(net, T, choice)
    const h = harm(net, r).harm
    if (h > bestH) {
      bestH = h
      best = witnessOf(net, T, r, keys)
      if (mode === 'any') return best
    }
    let i = 0
    while (i < lv.length && pos[i] === lv[i].choices.length - 1) pos[i++] = 0
    if (i >= lv.length) return best
    pos[i] += 1
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. Interventions: what the player (or the level) can change
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Engine-level edits. Surface verbs (shutter a lamp, ground a bird, seat a
 * guest elsewhere) are mapped onto these by the UI layer, never the reverse.
 */
export type Intervention =
  | { kind: 'cut'; a: NodeId; b: NodeId; oneWay?: boolean }
  | { kind: 'delay'; a: NodeId; b: NodeId; by?: number; oneWay?: boolean }
  | { kind: 'connect'; a: NodeId; b: NodeId; latency?: number; oneWay?: boolean }
  | { kind: 'trust'; receiver: NodeId; sender: NodeId; weight: number }
  | { kind: 'seal' }
  | { kind: 'extraRound' }
  | { kind: 'patience'; by: number }

export interface Move {
  id: string
  cost: number
  does: Intervention[]
}

export function apply(board: Board, edits: Intervention[]): Board {
  let links = board.links.map((l) => ({ ...l }))
  const protocol = { ...board.protocol }
  const trust = { ...(board.trust ?? {}) }
  let sealedSource = board.sealedSource
  const touches = (l: Link, a: NodeId, b: NodeId, oneWay?: boolean) =>
    (l.from === a && l.to === b) || (!oneWay && l.from === b && l.to === a)
  for (const e of edits) {
    switch (e.kind) {
      case 'cut':
        links = links.map((l) => (touches(l, e.a, e.b, e.oneWay) ? { ...l, open: false } : l))
        break
      case 'delay':
        links = links.map((l) => (touches(l, e.a, e.b, e.oneWay) ? { ...l, latency: (l.latency ?? 1) + (e.by ?? 1) } : l))
        break
      case 'connect': {
        const want = e.oneWay ? [[e.a, e.b]] : [[e.a, e.b], [e.b, e.a]]
        for (const [x, y] of want) {
          links = links.filter((l) => !(l.from === x && l.to === y))
          links.push({ from: x, to: y, latency: e.latency ?? 1 })
        }
        break
      }
      case 'trust':
        trust[trustKey(e.receiver, e.sender)] = e.weight
        break
      case 'seal':
        sealedSource = true
        break
      case 'extraRound':
        protocol.deadline = (protocol.deadline ?? protocol.depth + 1) + 1
        protocol.depth += 1
        break
      case 'patience':
        protocol.deadline = (protocol.deadline ?? protocol.depth + 1) + e.by
        break
    }
  }
  return { ...board, links, protocol, trust, sealedSource }
}

// ─────────────────────────────────────────────────────────────────────────────
// 8. The solver's certificate: par over a move menu
// ─────────────────────────────────────────────────────────────────────────────

export interface Attempt {
  moves: string[]
  cost: number
  status: Verdict['status']
  harm: number
}

export interface Certificate {
  boardId: string
  /** Verdict with no moves at all. */
  baseline: Verdict['status']
  /** Cheapest cost of a provably safe move set, or null if none within budget. */
  par: number | null
  best: string[] | null
  /** Every provably safe move set found. */
  safe: string[][]
  attempts: Attempt[]
  /** Fraction of attempted move sets that are safe — the "random play" pressure. */
  safeRate: number
  /** Move sets the search could not settle. Never counted as safe. */
  unknown: number
}

export interface SolveOptions {
  budget?: number
  maxMoves?: number
  judgeBudget?: number
}

export function solve(board: Board, menu: Move[], opts: SolveOptions = {}): Certificate {
  const budget = opts.budget ?? Infinity
  const maxMoves = opts.maxMoves ?? 3
  const sets: Move[][] = []
  const grow = (start: number, acc: Move[], cost: number) => {
    sets.push(acc)
    if (acc.length === maxMoves) return
    for (let i = start; i < menu.length; i += 1) {
      const c = cost + menu[i].cost
      if (c <= budget) grow(i + 1, [...acc, menu[i]], c)
    }
  }
  grow(0, [], 0)
  sets.sort((a, b) => sum(a) - sum(b) || a.length - b.length)

  const attempts: Attempt[] = []
  let par: number | null = null
  let best: string[] | null = null
  const safe: string[][] = []
  let unknown = 0
  for (const set of sets) {
    const v = judge(apply(board, set.flatMap((m) => m.does)), { mode: 'any', budget: opts.judgeBudget })
    const ids = set.map((m) => m.id)
    const cost = sum(set)
    attempts.push({ moves: ids, cost, status: v.status, harm: v.witness?.harm ?? 0 })
    if (v.status === 'unknown') unknown += 1
    if (v.status === 'safe') {
      safe.push(ids)
      if (par === null) {
        par = cost
        best = ids
      }
    }
  }
  const tried = attempts.length - 1
  return {
    boardId: board.id,
    baseline: attempts[0].status,
    par,
    best,
    safe,
    attempts,
    safeRate: tried > 0 ? attempts.slice(1).filter((a) => a.status === 'safe').length / tried : 0,
    unknown,
  }
}

const sum = (ms: Move[]) => ms.reduce((s, m) => s + m.cost, 0)

/** The standard menu: one cut and one delay per two-way channel, cost 1 each. */
export function linkMenu(board: Board, kinds: ('cut' | 'delay')[] = ['cut', 'delay']): Move[] {
  const seen = new Set<string>()
  const out: Move[] = []
  for (const l of board.links) {
    if (l.open === false) continue
    const pk = pairKey(l.from, l.to)
    if (seen.has(pk)) continue
    seen.add(pk)
    const [a, b] = pk.split('~')
    for (const kind of kinds) out.push({ id: `${kind}:${a}-${b}`, cost: 1, does: [{ kind, a, b }] })
  }
  return out
}

// ─────────────────────────────────────────────────────────────────────────────
// 9. Inspector views (dev overlay) — all derived, none stored
// ─────────────────────────────────────────────────────────────────────────────

export interface LieBranch {
  sender: NodeId
  receiver: NodeId
  /** The claim being repeated, as a path of node ids. */
  claim: NodeId[]
  said: Said
  /** What the sender actually heard (or, for the source, its true order). */
  heard: Said
  lie: boolean
  /** The same sender told different honest nodes different things about this claim. */
  contradiction: boolean
  arrival: number
}

/** The adversary lie tree: one branch per tailored message, grouped by claim. */
export function lieTree(w: Witness): LieBranch[] {
  const net = w.run.net
  const rows: LieBranch[] = []
  for (const key of Object.keys(w.choices)) {
    const p = net.byKey.get(key)!
    const heard: Said = p.sender === net.source ? net.board.order : w.run.said.get(p.parent) ?? null
    rows.push({ sender: p.sender, receiver: p.receiver, claim: p.nodes.slice(0, -1), said: w.choices[key], heard, lie: w.choices[key] !== heard, contradiction: false, arrival: p.arrival })
  }
  const groups = new Map<string, LieBranch[]>()
  for (const r of rows) {
    const g = r.sender + '|' + r.claim.join(SEP)
    groups.set(g, [...(groups.get(g) ?? []), r])
  }
  for (const g of groups.values()) {
    const distinct = new Set(g.map((r) => r.said))
    if (distinct.size > 1) for (const r of g) r.contradiction = true
  }
  return rows.sort((a, b) => a.claim.length - b.claim.length || a.sender.localeCompare(b.sender) || a.receiver.localeCompare(b.receiver))
}

export type Fate = 'counted' | 'counted-not-relayed' | 'too-late' | 'cut'

export interface LedgerRow {
  path: NodeId[]
  sender: NodeId
  receiver: NodeId
  hops: number
  arrival: number
  fate: Fate
  said: Said | undefined
}

/**
 * The message matrix: every delivery the network attempted in this world,
 * including the ones a cut or the deadline swallowed. Doubles as the
 * LATE vs DROPPED teaching table.
 */
export function ledger(r: Run): LedgerRow[] {
  const net = r.net
  const out: LedgerRow[] = []
  const all = new Map<string, { latency: number; open: boolean }>()
  for (const l of net.board.links) {
    if (l.from === l.to) continue
    all.set(l.from + SEP + l.to, { latency: Math.max(1, Math.floor(l.latency ?? 1)), open: l.open !== false })
  }
  const walk = (nodes: NodeId[], arrival: number) => {
    if (nodes.length - 1 >= net.m + 1) return
    const last = nodes[nodes.length - 1]
    for (const q of net.ids) {
      if (nodes.includes(q)) continue
      const ch = all.get(last + SEP + q)
      if (!ch) continue
      const path = [...nodes, q]
      const arr = arrival + ch.latency
      const base = { path, sender: last, receiver: q, hops: path.length - 1, arrival: arr }
      if (!ch.open) out.push({ ...base, fate: 'cut', said: undefined })
      else if (arr > net.R) out.push({ ...base, fate: 'too-late', said: undefined })
      else {
        const key = path.join(SEP)
        const canRelay = path.length - 1 < net.m + 1 && net.paths.some((p) => p.parent === key)
        out.push({ ...base, fate: canRelay || path.length - 1 >= net.m + 1 ? 'counted' : 'counted-not-relayed', said: r.said.get(key) })
        walk(path, arr)
      }
    }
  }
  walk([net.source], 0)
  return out
}

export interface Ballot {
  /** Whose word this vote stands for: the source (direct) or a relaying peer. */
  from: NodeId
  value: Said
  weight: number
}

/** What a node weighed at the top of its decision — the "two gold, one blue" view. */
export function ballots(r: Run, j: NodeId): Ballot[] {
  const net = r.net
  const out: Ballot[] = [{ from: net.source, value: r.said.get(net.source + SEP + j) ?? null, weight: net.selfWeight }]
  if (net.m === 0) return out
  for (const q of net.peers) {
    if (q === j) continue
    const key = net.source + SEP + q
    out.push({ from: q, value: net.byKey.has(key) ? resolveFor(r, j, [net.source, q]) : null, weight: weight(net, j, q) })
  }
  return out
}

/** j's resolved belief about what the last node of `tau` heard. */
function resolveFor(r: Run, j: NodeId, tau: NodeId[]): Said {
  const net = r.net
  const key = tau.join(SEP)
  const direct = r.said.get(key + SEP + j) ?? null
  if (tau.length - 1 >= net.m) return direct
  const votes: [Said, number][] = [[direct, net.selfWeight]]
  for (const q of net.ids) {
    if (q === j || tau.includes(q)) continue
    const sub = key + SEP + q
    votes.push([net.byKey.has(sub) ? resolveFor(r, j, [...tau, q]) : null, weight(net, j, q)])
  }
  return tally(net, votes)
}

/** Everything node j received, keyed by path. Two worlds with equal views are indistinguishable to j. */
export function viewOf(r: Run, j: NodeId): Record<string, Said> {
  const out: Record<string, Said> = {}
  for (const p of r.net.paths) if (p.receiver === j) out[p.key] = r.said.get(p.key) ?? null
  return out
}

export function sameView(a: Record<string, Said>, b: Record<string, Said>): boolean {
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  return ka.every((k) => k in b && a[k] === b[k])
}

/** Messages bucketed by the round they land in — the playback order for the surface. */
export function timeline(r: Run): { round: number; deliveries: { path: NodeId[]; said: Said; liar: boolean }[] }[] {
  const T = new Set(r.traitors)
  const rounds: { round: number; deliveries: { path: NodeId[]; said: Said; liar: boolean }[] }[] = []
  for (let t = 1; t <= r.net.R; t += 1) rounds.push({ round: t, deliveries: [] })
  for (const p of r.net.paths) rounds[p.arrival - 1].deliveries.push({ path: p.nodes, said: r.said.get(p.key) ?? null, liar: T.has(p.sender) })
  return rounds
}

export interface Check {
  name: 'size' | 'connectivity' | 'rounds'
  have: number
  need: number
  ok: boolean
}

/**
 * The classical necessary conditions for tolerating f double-dealers against
 * every placement, with no signatures: n ≥ 3f+1 (Lamport–Shostak–Pease),
 * connectivity ≥ 2f+1 (Dolev 1982), and f+1 rounds (Fischer–Lynch 1982).
 * They explain blind boards; the certifier, not this table, decides any board.
 */
export function thresholds(board: Board): { f: number; checks: Check[]; slack: number } {
  const net = compile(board)
  const f = board.faults.f
  const n = net.ids.length
  const kappa = vertexConnectivity(net)
  return {
    f,
    slack: n - (3 * f + 1),
    checks: [
      { name: 'size', have: n, need: 3 * f + 1, ok: n >= 3 * f + 1 },
      { name: 'connectivity', have: kappa, need: 2 * f + 1, ok: kappa >= 2 * f + 1 },
      { name: 'rounds', have: net.m + 1, need: f + 1, ok: net.m + 1 >= f + 1 },
    ],
  }
}

/** Smallest number of nodes whose removal disconnects the two-way channel graph. Brute force; n ≤ ~14. */
export function vertexConnectivity(net: Net): number {
  const ids = net.ids
  const n = ids.length
  const adj = new Map<NodeId, NodeId[]>(ids.map((id) => [id, []]))
  for (const a of ids) for (const b of ids) if (a !== b && net.wire.has(a + SEP + b) && net.wire.has(b + SEP + a)) adj.get(a)!.push(b)
  const connected = (gone: Set<NodeId>) => {
    const left = ids.filter((id) => !gone.has(id))
    if (left.length <= 1) return true
    const seen = new Set([left[0]])
    const stack = [left[0]]
    while (stack.length) for (const y of adj.get(stack.pop()!)!) if (!gone.has(y) && !seen.has(y)) (seen.add(y), stack.push(y))
    return seen.size === left.length
  }
  for (let size = 0; size < n - 1; size += 1) {
    let found = false
    const pick = (start: number, acc: NodeId[]) => {
      if (found) return
      if (acc.length === size) {
        if (!connected(new Set(acc))) found = true
        return
      }
      for (let i = start; i < n; i += 1) pick(i + 1, [...acc, ids[i]])
    }
    pick(0, [])
    if (found) return size
  }
  return n - 1
}

// ─────────────────────────────────────────────────────────────────────────────
// 10. Seeded generation
// ─────────────────────────────────────────────────────────────────────────────

export function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i += 1) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface GenSpec {
  /** Node count range, source included. */
  n?: [number, number]
  depth?: number
  /** Max cost the player may spend. */
  budget?: number
  kinds?: ('cut' | 'delay')[]
  attempts?: number
}

/**
 * "Starved listener" generator: a mesh with one known double-dealer, one
 * honest node cut off from the source and left with two relays (one of them
 * the double-dealer). Rejected unless the bare network fails, some move set
 * within budget is provably safe, and the answer is not "silence the source".
 */
export function generate(seed: string, spec: GenSpec = {}): { board: Board; menu: Move[]; cert: Certificate } | null {
  const r = rng(seed)
  const [lo, hi] = spec.n ?? [5, 6]
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1))
  for (let attempt = 0; attempt < (spec.attempts ?? 40); attempt += 1) {
    const n = int(lo, hi)
    const fallback = r() < 0.5 ? 0 : 1
    const ids = ['S', ...'ABCDEFGHIJKLM'.slice(0, n - 1).split('')]
    const peers = ids.slice(1)
    const liar = peers[int(0, peers.length - 1)]
    const honest = peers.filter((p) => p !== liar)
    const starved = honest[int(0, honest.length - 1)]
    const witness = honest.filter((p) => p !== starved)[int(0, honest.length - 2)]
    const missing: [NodeId, NodeId][] = [['S', starved]]
    for (const p of peers) if (p !== starved && p !== liar && p !== witness) missing.push([p, starved])
    // A few extra gaps for texture.
    for (const a of peers) for (const b of peers) if (a < b && a !== starved && b !== starved && r() < 0.12) missing.push([a, b])
    const board: Board = {
      id: `gen:${seed}#${attempt}`,
      nodes: ids.map((id) => ({ id })),
      links: mesh(ids, missing),
      source: 'S',
      // The tie-break must point away from the truth, or a starved tie lands on the order by luck.
      order: fallback === 0 ? 1 : 0,
      protocol: { depth: spec.depth ?? 1, fallback },
      faults: { f: 1, mode: 'known', suspects: [liar] },
    }
    const menu = linkMenu(board, spec.kinds)
    const cert = solve(board, menu, { budget: spec.budget ?? 2, maxMoves: spec.budget ?? 2 })
    if (cert.baseline !== 'unsafe' || cert.par === null || cert.par === 0) continue
    // Degenerate: the only answer is to silence the source on an honest node's line.
    const silencesHonestSource = (id: string) => {
      const [a, b] = id.split(':')[1].split('-')
      const other = a === 'S' ? b : b === 'S' ? a : null
      return other !== null && other !== liar
    }
    if (cert.best!.every(silencesHonestSource)) continue
    return { board, menu, cert }
  }
  return null
}

// ─────────────────────────────────────────────────────────────────────────────
// 11. Specimen boards (engine fixtures; names are placeholders, not the game's)
// ─────────────────────────────────────────────────────────────────────────────

const ids = (s: string) => s.split('')
const nodesOf = (s: string): NodeSpec[] => ids(s).map((id) => ({ id }))

export const SPECIMENS: Record<string, Board> = {
  /** Three nodes, one may be the liar, the liar may be the source. Impossible without a seal. */
  trio: {
    id: 'trio',
    nodes: nodesOf('SAB'),
    links: mesh(ids('SAB')),
    source: 'S',
    order: 1,
    protocol: { depth: 1 },
    faults: { f: 1, mode: 'blind', sourceMayLie: true },
  },
  /** Four nodes, complete, one blind liar anywhere. Exactly at 3f+1: OM(1) holds. */
  quartet: {
    id: 'quartet',
    nodes: nodesOf('SABC'),
    links: mesh(ids('SABC')),
    source: 'S',
    order: 1,
    protocol: { depth: 1 },
    faults: { f: 1, mode: 'blind', sourceMayLie: true },
  },
  /** Six nodes, known liar B, E hears only B and D. One correct cut. */
  starved: {
    id: 'starved',
    nodes: nodesOf('SABDEF'),
    links: mesh(ids('SABDEF'), [['S', 'E'], ['A', 'E'], ['F', 'E']]),
    source: 'S',
    order: 1,
    protocol: { depth: 1 },
    faults: { f: 1, mode: 'known', suspects: ['B'] },
  },
  /** Seven nodes, two blind liars, honest source. Needs depth 2 (f+1 rounds). */
  septet: {
    id: 'septet',
    nodes: nodesOf('SABCDEF'),
    links: mesh(ids('SABCDEF')),
    source: 'S',
    order: 1,
    protocol: { depth: 1 },
    faults: { f: 2, mode: 'blind', sourceMayLie: true },
  },
}
