import { applyD1Migrations } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { beforeAll, expect, test } from 'vitest'
import { Passkey } from './passkey'
import { LIMITS } from '../src/games'

const CHESS = 'https://chess.cinematicgenius007.com', CHECKERS = 'https://checkers.cinematicgenius007.com'
beforeAll(() => applyD1Migrations(env.DB, env.MIGRATIONS))

let ips = 0
/** One browser: an address of its own and a cookie jar. */
class Browser {
  cookie = ''
  ip = `10.0.0.${++ips}`
  constructor(public origin = CHESS) {}
  async raw(method: string, path: string, body?: BodyInit, head: Record<string, string> = {}) {
    const size = body === undefined ? undefined : typeof body === 'string' ? body.length : (body as Uint8Array).byteLength
    const r = await exports.default.fetch(new Request(`https://accounts.test${path}`, { method, body, headers: { Origin: this.origin, Cookie: this.cookie, 'CF-Connecting-IP': this.ip, ...(size === undefined ? {} : { 'Content-Length': String(size) }), ...head } }))
    const set = r.headers.get('Set-Cookie')
    if (set) this.cookie = set.split(';')[0]
    return r
  }
  async post(path: string, body: unknown = {}): Promise<any> { const r = await this.raw('POST', path, JSON.stringify(body)); return { status: r.status, ...(await r.json() as object) } }
  async get(path: string): Promise<any> { const r = await this.raw('GET', path); return { status: r.status, ...(await r.json() as object) } }
  async put(name: string, version: number, data: string | Uint8Array<ArrayBuffer>): Promise<any> { const r = await this.raw('PUT', `/data/${name}`, data, { 'If-Match': String(version) }); return { status: r.status, ...(await r.json() as object) } }
  async register(key = new Passkey(this.origin)) {
    const o = await this.post('/register/options')
    const r = await this.post('/register/verify', { id: o.id, response: await key.make(o.options.challenge), label: 'Laptop' })
    return { key, ...r } as { key: Passkey; status: number; code: string }
  }
  async login(key: Passkey) { const o = await this.post('/login/options'); return this.post('/login/verify', { id: o.id, response: await key.sign(o.options.challenge) }) }
  async act(act: string, key: Passkey, as = act) { const o = await this.post('/confirm', { act }); return this.post(`/do/${encodeURIComponent(as)}`, { id: o.id, response: await key.sign(o.options.challenge) }) }
}

test('a new account signs out and in again, and the cookie is closed to scripts', async () => {
  const b = new Browser()
  const o = await b.post('/register/options')
  const key = new Passkey(CHESS)
  const r = await b.raw('POST', '/register/verify', JSON.stringify({ id: o.id, response: await key.make(o.options.challenge), label: '<b>My</b> Mac' }))
  expect(r.headers.get('Set-Cookie')).toMatch(/^__Host-account=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=15552000$/)
  expect(((await r.json()) as { code: string }).code).toMatch(/^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/)
  const me = await b.get('/me')
  expect(me.passkeys).toHaveLength(1)
  expect(me.passkeys[0].label).toBe('bMyb Mac')
  const old = b.cookie
  await b.post('/logout')
  b.cookie = old
  expect((await b.get('/me')).status).toBe(401)
  expect((await b.login(key)).status).toBe(200)
  expect((await b.get('/me')).status).toBe(200)
})

test('nothing in the database signs anyone in', async () => {
  const b = new Browser()
  const { code } = await b.register()
  const all = JSON.stringify(await Promise.all(['users', 'passkeys', 'sessions', 'recovery'].map(async t => (await env.DB.prepare(`SELECT * FROM accounts_${t}`).all()).results)))
  expect(all).not.toContain(b.cookie.split('=')[1])
  expect(all).not.toContain(code)
  expect(all).not.toContain(code.replaceAll('-', ''))
})

test('an answer works once, for its own site, and only with the device unlocked', async () => {
  const b = new Browser()
  const { key } = await b.register()
  const o = await b.post('/login/options')
  const body = { id: o.id, response: await key.sign(o.options.challenge) }
  expect((await b.post('/login/verify', body)).status).toBe(200)
  expect((await b.post('/login/verify', body)).code).toBe('expired')
  // Begun on chess, finished on checkers.
  const c = new Browser(CHECKERS)
  const o2 = await b.post('/login/options')
  expect((await c.post('/login/verify', { id: o2.id, response: await key.sign(o2.options.challenge) })).code).toBe('expired')
  // Signed for a page that is not ours.
  const evil = new Passkey('https://chess.example.com')
  const o3 = await b.post('/register/options')
  expect((await b.post('/register/verify', { id: o3.id, response: await evil.make(o3.options.challenge) })).code).toBe('passkey')
  key.flags = 0x01
  expect((await b.login(key)).code).toBe('passkey')
  // A signature by another key.
  const thief = new Passkey(CHESS)
  await thief.make('x')
  const o4 = await b.post('/login/options')
  expect((await b.post('/login/verify', { id: o4.id, response: { ...(await thief.sign(o4.options.challenge)), id: key.id, rawId: key.id } })).code).toBe('passkey')
})

test('an old challenge does not work', async () => {
  const b = new Browser()
  const { key } = await b.register()
  const o = await b.post('/login/options')
  await env.DB.prepare('UPDATE accounts_challenges SET expires = 1 WHERE id = ?').bind(o.id).run()
  expect((await b.post('/login/verify', { id: o.id, response: await key.sign(o.options.challenge) })).code).toBe('expired')
})

test('other sites are turned away', async () => {
  for (const origin of ['https://evil.com', 'http://localhost:5173', 'https://rooms.cinematicgenius007.com', 'null', '']) {
    const r = await new Browser(origin).raw('POST', '/login/options', '{}')
    expect(r.status).toBe(403)
    expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull()
  }
})

test('one account reaches every game, and each site only its own', async () => {
  const b = new Browser()
  await b.register()
  expect(await b.put('practice', 0, 'chess cards')).toMatchObject({ status: 200, version: 1 })
  b.origin = CHECKERS
  expect((await b.get('/data')).items).toEqual({})
  expect((await b.raw('GET', '/data/practice')).status).toBe(404)
  expect(await b.put('practice', 0, 'checkers cards')).toMatchObject({ version: 1 })
  b.origin = CHESS
  const r = await b.raw('GET', '/data/practice')
  expect([await r.text(), r.headers.get('X-Version')]).toEqual(['chess cards', '1'])
  // Somebody else sees nothing.
  const other = new Browser()
  await other.register()
  expect((await other.raw('GET', '/data/practice')).status).toBe(404)
  expect((await new Browser().raw('GET', '/data/practice')).status).toBe(401)
})

test('a save on top of a newer one is refused', async () => {
  const b = new Browser()
  await b.register()
  await b.put('games', 0, 'one')
  expect(await b.put('games', 1, 'two')).toMatchObject({ version: 2 })
  expect(await b.put('games', 1, 'late')).toMatchObject({ status: 409, version: 2 })
  expect(await b.put('games', 0, 'late')).toMatchObject({ status: 409, version: 2 })
  expect(await b.put('none', 4, 'x')).toMatchObject({ status: 409, version: 0 })
  expect(await (await b.raw('GET', '/data/games')).text()).toBe('two')
})

test('there is a limit to what one player can keep', async () => {
  const b = new Browser()
  await b.register()
  const mb = new Uint8Array(LIMITS.item)
  expect((await b.put('big', 0, new Uint8Array(LIMITS.item + 1))).status).toBe(413)
  expect((await b.put('a', 0, mb)).status).toBe(200)
  expect((await b.put('b', 0, mb)).status).toBe(200)
  expect((await b.put('c', 0, 'x')).code).toBe('large')
  expect((await b.put('b', 1, 'x')).status).toBe(200)
  expect((await b.put('c', 0, 'x')).status).toBe(200)
  expect((await b.put('b', 2, mb)).code).toBe('large')
  expect((await b.raw('GET', '/data/a')).status).toBe(200)
  expect((await b.put('Bad Name', 0, 'x')).status).toBe(404)
  await env.DB.batch(Array.from({ length: LIMITS.items }, (_, i) => env.DB.prepare('INSERT INTO games_data SELECT game, user_id, ?1, 1, 1, 1, x\'00\' FROM games_data WHERE name = \'c\' LIMIT 1').bind(`n${i}`)))
  expect((await b.put('more', 0, 'x')).code).toBe('large')
})

test('the recovery code brings the account back with a new passkey and signs out the rest', async () => {
  const lost = new Browser()
  const { code } = await lost.register()
  await lost.put('practice', 0, 'kept')
  const b = new Browser()
  expect((await b.post('/recover/options', { code: 'nope' })).code).toBe('code')
  expect((await b.post('/recover/options', { code: '0'.repeat(24) })).status).toBe(404)
  const typed = code.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l')
  const o = await b.post('/recover/options', { code: typed })
  const key = new Passkey(CHESS)
  expect((await b.post('/recover/verify', { id: o.id, response: await key.make(o.options.challenge), label: 'Phone' })).status).toBe(200)
  expect(await (await b.raw('GET', '/data/practice')).text()).toBe('kept')
  expect((await lost.get('/me')).status).toBe(401)
  expect((await b.get('/me')).passkeys).toHaveLength(2)
  // A new code ends the old one.
  const next = await b.act('code', key)
  expect(next.code).not.toBe(code)
  expect((await b.post('/recover/options', { code })).status).toBe(404)
  expect((await b.post('/recover/options', { code: next.code })).status).toBe(200)
})

test('a signature for one act does not do another, and a stranger cannot sign', async () => {
  const b = new Browser()
  const { key } = await b.register()
  expect((await b.act('export', key, 'delete')).code).toBe('expired')
  const other = new Browser()
  const { key: theirs } = await other.register()
  expect((await b.act('delete', theirs)).code).toBe('other')
  // Signing in is not consent to delete.
  const o = await b.post('/login/options')
  expect((await b.post('/do/delete', { id: o.id, response: await key.sign(o.options.challenge) })).code).toBe('expired')
  // Another account's session cannot use a challenge that was made for this one.
  const c = await b.post('/confirm', { act: 'delete' })
  expect((await other.post('/do/delete', { id: c.id, response: await theirs.sign(c.options.challenge) })).code).toBe('other')
  expect((await b.get('/me')).status).toBe(200)
  expect((await other.get('/me')).status).toBe(200)
})

test('passkeys can be added and removed, but not the last one', async () => {
  const b = new Browser()
  const { key } = await b.register()
  expect((await b.act(`remove:${key.id}`, key)).code).toBe('last')
  const o = await b.act('add', key)
  expect(o.options.excludeCredentials.map((x: { id: string }) => x.id)).toEqual([key.id])
  const second = new Passkey(CHESS)
  expect((await b.post('/passkeys/verify', { id: o.id, response: await second.make(o.options.challenge), label: 'Phone' })).status).toBe(200)
  const phone = new Browser(CHECKERS)
  const phoneKey = Object.assign(second, { origin: CHECKERS })
  expect((await phone.login(phoneKey)).status).toBe(200)
  expect((await phone.act(`remove:${key.id}`, phoneKey)).status).toBe(200)
  // The removed one is signed out at once and cannot come back.
  expect((await b.get('/me')).status).toBe(401)
  expect((await b.login(key)).code).toBe('unknown')
  expect((await phone.get('/me')).passkeys).toHaveLength(1)
})

test('export gives everything, delete leaves nothing', async () => {
  const b = new Browser()
  const { key } = await b.register()
  await b.put('practice', 0, 'chess cards')
  b.origin = CHECKERS
  await b.put('games', 0, 'checkers games')
  b.origin = CHESS
  const out = await b.act('export', key)
  expect(out.items.map((i: { game: string; name: string; data: string }) => [i.game, i.name, atob(i.data)])).toEqual([['checkers', 'games', 'checkers games'], ['chess', 'practice', 'chess cards']])
  const count = async () => (await env.DB.prepare('SELECT (SELECT COUNT(*) FROM accounts_users) u, (SELECT COUNT(*) FROM accounts_passkeys) p, (SELECT COUNT(*) FROM accounts_sessions) s, (SELECT COUNT(*) FROM accounts_recovery) r, (SELECT COUNT(*) FROM games_data) g').first<Record<string, number>>())!
  const before = await count()
  expect((await b.act('delete', key)).status).toBe(200)
  const after = await count()
  expect(Object.keys(before).map(k => before[k] - after[k])).toEqual([1, 1, 1, 1, 2])
  expect((await b.login(key)).code).toBe('unknown')
})

test('too many tries from one address have to wait', async () => {
  const b = new Browser()
  const codes: number[] = []
  for (let i = 0; i < 64; i++) codes.push((await b.post('/login/options')).status)
  expect(codes[0]).toBe(200)
  expect(codes.at(-1)).toBe(429)
})

test('sweeping removes what expired and keeps the rest', async () => {
  const b = new Browser()
  await b.register()
  await b.post('/login/options')
  await env.DB.prepare('UPDATE accounts_challenges SET expires = 1').run()
  const w = (await import('../src/worker')).default
  await w.scheduled({} as ScheduledController, env)
  expect((await env.DB.prepare('SELECT COUNT(*) n FROM accounts_challenges').first<{ n: number }>())!.n).toBe(0)
  expect((await b.get('/me')).status).toBe(200)
})
