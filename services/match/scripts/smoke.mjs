/**
 * Plays through the real protocol against a running deployment.
 *   node scripts/smoke.mjs <chess|checkers> <http base> <origin>
 */
import WebSocket from 'ws'
import { randomBytes } from 'node:crypto'

const [game, base, origin] = process.argv.slice(2)
const LINES = {
  chess: { moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], bad: 'e2e5', end: 'checkmate', winner: 1 },
  checkers: { moves: ['11-15', '23-19'], bad: '11-20' },
}[game]
const player = () => [randomBytes(9).toString('hex'), randomBytes(18).toString('hex')]
let passed = 0
const ok = (what, cond, extra) => { if (!cond) { console.error('FAIL', what, extra ?? ''); process.exit(1) } passed++; console.log('ok  ', what) }
const http = (path, init = {}) => fetch(base + path, { ...init, headers: { Origin: origin, ...init.headers } })
function connect(path, who, from = origin) {
  return new Promise((yes, no) => {
    const ws = new WebSocket(base.replace(/^http/, 'ws') + path, ['match', ...who], { headers: { Origin: from } })
    const all = []; const waits = []
    ws.on('message', d => {
      const m = d.toString() === 'pong' ? { t: 'pong' } : JSON.parse(d)
      all.push(m)
      for (const w of [...waits]) if (w.f(m)) { waits.splice(waits.indexOf(w), 1); w.r(m) }
    })
    const until = f => new Promise((r, bad) => { const hit = all.findLast(f); if (hit) return r(hit); waits.push({ f, r }); setTimeout(() => bad(new Error('timed out waiting')), 8000) })
    ws.on('open', () => yes({ ws, all, until, send: m => ws.send(JSON.stringify(m)), closed: new Promise(r => ws.on('close', c => r(c))) }))
    ws.on('unexpected-response', (_, res) => no(Object.assign(new Error('refused'), { status: res.statusCode })))
    ws.on('error', no)
  })
}
const refused = p => p.then(() => 0, e => e.status)

ok('health', (await (await fetch(base + '/health')).json()).game === game)
ok('other origins are refused', (await fetch(base + '/v1/lobby', { headers: { Origin: 'https://example.com' } })).status === 403)
const A = player(), B = player(), C = player()
ok('unknown clock is refused', (await http('/v1/tables', { method: 'POST', headers: { 'X-Player': A.join('.') }, body: '{"clock":"constructor"}' })).status === 400)
const made = await http('/v1/tables', { method: 'POST', headers: { 'X-Player': A.join('.') }, body: JSON.stringify({ clock: 'none', side: 'first', name: 'Ann' }) })
const { code } = await made.json()
ok('opens a table', made.status === 201 && /^[A-Z2-9]{8}$/.test(code), code)
ok('socket from another origin is refused', (await refused(connect(`/v1/tables/${code}`, A, 'https://example.com'))) === 403)
ok('missing table is 404', (await http('/v1/tables/ZZZZZZZZ')).status === 404)
const a = await connect(`/v1/tables/${code}?name=Ann`, A)
await a.until(m => m.t === 'state' && m.you === 0)
a.send({ t: 'move', m: LINES.moves[0], n: 0 })
ok('cannot move before the other player sits down', (await a.until(m => m.t === 'no')).why.startsWith('Wait'))
const b = await connect(`/v1/tables/${code}?name=${encodeURIComponent('<b>Bo</b>')}`, B)
const s = await b.until(m => m.t === 'state' && m.you === 1)
ok('second player sits down, name is cleaned', !/[<>]/.test(s.seats[1].name), s.seats[1].name)
const w = await connect(`/v1/tables/${code}?watch=1`, C)
ok('a third person watches', (await w.until(m => m.t === 'state')).you === -1)
w.send({ t: 'resign' })
b.send({ t: 'move', m: LINES.moves[0], n: 0 })
ok('out of turn is refused', (await b.until(m => m.t === 'no')).why.includes('turn'))
a.all.length = 0
a.send({ t: 'move', m: LINES.bad, n: 0 })
ok('illegal move is refused', (await a.until(m => m.t === 'no')).why.includes('legal'))
for (const [i, m] of LINES.moves.entries()) {
  ;(i % 2 ? b : a).send({ t: 'move', m, n: i })
  await Promise.all([a, b, w].map(x => x.until(v => v.t === 'state' && v.moves.length === i + 1)))
}
ok('moves reach everyone', true)
if (LINES.end) ok(LINES.end, (await a.until(m => m.over)).over.winner === LINES.winner)
else {
  a.send({ t: 'draw' }); await b.until(m => m.offer === 0); b.send({ t: 'draw' })
  ok('draw by agreement', (await a.until(m => m.over)).over.why === 'agreed')
}
a.send({ t: 'again' }); b.send({ t: 'again' })
ok('rematch swaps sides', (await a.until(m => m.t === 'state' && m.round === 2)).you === 1)
a.ws.close()
await b.until(m => m.t === 'state' && m.round === 2 && m.seats[0].on && !m.seats[1].on)
ok('leaving is shown', true)
const a2 = await connect(`/v1/tables/${code}?name=Ann`, A)
ok('coming back finds the same seat', (await a2.until(m => m.t === 'state')).you === 1)
b.ws.send('x'.repeat(400)); ok('large message is cut off', (await b.closed) === 1009)
for (let i = 0; i < 40; i++) a2.send({ t: 'say', i: 1 })
ok('flood is cut off', (await a2.closed) === 1008)
const q1 = await connect('/v1/lobby?clock=3%2B2&name=Cy', B)
await q1.until(m => m.t === 'waiting')
const q2 = await connect('/v1/lobby?clock=3%2B2&name=Di', C)
const [p1, p2] = await Promise.all([q1, q2].map(q => q.until(m => m.t === 'paired')))
ok('quick match pairs two people', p1.code === p2.code)
const t1 = await connect(`/v1/tables/${p1.code}`, B), t2 = await connect(`/v1/tables/${p1.code}`, C)
const v = await t1.until(m => m.t === 'state'), u = await t2.until(m => m.t === 'state')
ok('both have a seat and a clock', v.you + u.you === 1 && v.left[0] === 180000)
const [f, g2] = v.you === 0 ? [t1, t2] : [t2, t1]
f.send({ t: 'move', m: LINES.moves[0], n: 0 }); await g2.until(m => m.moves?.length === 1)
g2.send({ t: 'move', m: LINES.moves[1], n: 1 })
ok('clock runs after both have moved', (await f.until(m => m.moves?.length === 2)).running)
f.send({ t: 'resign' })
ok('resigning ends it', (await g2.until(m => m.over)).over.winner === 1)
console.log(passed, 'checks passed'); process.exit(0)
