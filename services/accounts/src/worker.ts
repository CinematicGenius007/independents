/**
 * Accounts for every app in this repository: sign in with a passkey, and keep each game's progress.
 *
 *   GET    /health
 *   POST   /register/options            begins a new account
 *   POST   /register/verify             { id, response, label } answers with the recovery code, once
 *   POST   /login/options
 *   POST   /login/verify                { id, response }
 *   POST   /recover/options             { code } begins a new passkey for the account of that code
 *   POST   /recover/verify              { id, response, label }
 *   GET    /me                          the account and its passkeys
 *   POST   /logout
 *   GET    /data                        the items of this game, with their versions
 *   GET    /data/:name                  one item
 *   PUT    /data/:name                  saves one item, if If-Match is still its version (0 for a new one)
 *
 * What could harm an account asks for the passkey again. The signature is made for that one act.
 *
 *   POST   /confirm                     { act } where act is add, code, export, delete or remove:<passkey id>
 *   POST   /do/:act                     { id, response }
 *   POST   /passkeys/verify             { id, response, label } ends what /do/add began
 *
 * The game comes from the Origin header, so a site reaches the data of its own game only.
 */
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server'
import type { AuthenticationResponseJSON, AuthenticatorTransport, RegistrationResponseJSON } from '@simplewebauthn/server'
import { DOMAIN, GAMES, LIMITS, LOCAL } from './games'

export interface Env {
  DB: D1Database
  AUTH: RateLimit
  DATA: RateLimit
  DEV?: string
}
class Fail extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly more: object = {}) { super(message) }
}
const MINUTE = 60_000, DAY = 86_400_000
const SESSION = 180 * DAY
const COOKIE = '__Host-account'
const NAME = /^[a-z0-9][a-z0-9_/-]{0,63}$/
const enc = new TextEncoder()

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const random = (n: number) => b64(crypto.getRandomValues(new Uint8Array(n)))
const hash = async (s: string) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))))
/** Letters and digits that are hard to mix up: no I, L, O or U. */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const newCode = () => [...crypto.getRandomValues(new Uint8Array(24))].map(x => LETTERS[x & 31]).join('')
const readCode = (s: unknown) => {
  const c = String(s ?? '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  if (!/^[0-9A-HJKMNP-TV-Z]{24}$/.test(c)) throw new Fail(400, 'code', 'That is not a recovery code. It has 24 letters and digits.')
  return c
}
const show = (c: string) => c.match(/.{4}/g)!.join('-')
const readLabel = (s: unknown) => (typeof s === 'string' ? s : '').replace(/[^\p{L}\p{N} .,'()-]/gu, '').trim().slice(0, 40) || 'Passkey'

interface Key { id: string; user_id: string; public_key: ArrayBuffer | number[]; counter: number; transports: string; label: string; created: number; used: number }
interface Challenge { value: string; act: string; user_id: string | null; origin: string; expires: number }
interface Answer { id?: string; response?: unknown; label?: string; code?: string; act?: string }

class Call {
  readonly now = Date.now()
  readonly rpID: string
  readonly head = new Headers()
  constructor(readonly req: Request, readonly env: Env, readonly origin: string, readonly game: string) {
    this.rpID = env.DEV ? 'localhost' : DOMAIN
  }
  sql(q: string, ...v: unknown[]) { return this.env.DB.prepare(q).bind(...v) }
  async body(): Promise<Answer> {
    if (!(Number(this.req.headers.get('Content-Length') ?? NaN) <= 32_000)) throw new Fail(413, 'large', 'Request too large.')
    const b = await this.req.json().catch(() => null)
    if (!b || typeof b !== 'object') throw new Fail(400, 'bad', 'Bad request.')
    return b as Answer
  }

  // Challenges
  async challenge(value: string, act: string, user: string | null) {
    const id = random(16)
    await this.sql('INSERT INTO accounts_challenges (id, value, act, user_id, origin, expires) VALUES (?,?,?,?,?,?)', id, value, act, user, this.origin, this.now + 5 * MINUTE).run()
    return id
  }
  /** Reading a challenge removes it, so an answer works once. */
  async take(id: unknown, act: string): Promise<Challenge> {
    const c = await this.sql('DELETE FROM accounts_challenges WHERE id = ? RETURNING *', String(id)).first<Challenge>()
    if (!c || c.act !== act || c.origin !== this.origin || c.expires < this.now) throw new Fail(400, 'expired', 'That took too long. Try again.')
    return c
  }

  // Sessions
  async cookie() { const m = new RegExp(`(?:^|; )${COOKIE}=([\\w-]{43})(?:;|$)`).exec(this.req.headers.get('Cookie') ?? ''); return m ? { token: m[1], hash: await hash(m[1]) } : null }
  setCookie(token: string, ms: number) { this.head.append('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${Math.floor(ms / 1000)}`) }
  async session(user: string) {
    const token = random(32)
    this.setCookie(token, SESSION)
    return this.sql('INSERT INTO accounts_sessions (hash, user_id, expires) VALUES (?,?,?)', await hash(token), user, this.now + SESSION)
  }
  async user(): Promise<string> {
    const c = await this.cookie()
    const s = c && await this.sql('SELECT user_id, expires FROM accounts_sessions WHERE hash = ? AND expires > ?', c.hash, this.now).first<{ user_id: string; expires: number }>()
    if (!s) throw new Fail(401, 'out', 'You are signed out.')
    // Someone who keeps coming back stays signed in. One write a week is enough for that.
    if (s.expires < this.now + SESSION - 7 * DAY) {
      await this.sql('UPDATE accounts_sessions SET expires = ? WHERE hash = ?', this.now + SESSION, c.hash).run()
      this.setCookie(c.token, SESSION)
    }
    return s.user_id
  }

  // Passkeys
  keys = async (user: string) => (await this.sql('SELECT * FROM accounts_passkeys WHERE user_id = ? ORDER BY created', user).all<Key>()).results
  async create(act: string, user: string, old: Key[] = []) {
    const name = `Player ${(await hash(user)).replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase()}`
    const options = await generateRegistrationOptions({
      rpName: this.rpID, rpID: this.rpID, userID: enc.encode(user), userName: name, userDisplayName: name, attestationType: 'none',
      excludeCredentials: old.map(k => ({ id: k.id, transports: JSON.parse(k.transports) as AuthenticatorTransport[] })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    })
    return { id: await this.challenge(options.challenge, act, user), options }
  }
  /** Checks a new passkey and gives the statement that stores it. */
  async created(act: string, a: Answer) {
    const c = await this.take(a.id, act)
    const r = await verifyRegistrationResponse({ response: a.response as RegistrationResponseJSON, expectedChallenge: c.value, expectedOrigin: this.origin, expectedRPID: this.rpID, requireUserVerification: true }).catch(() => null)
    if (!r?.verified) throw new Fail(400, 'passkey', 'That passkey could not be checked. Try again.')
    const k = r.registrationInfo.credential
    const user = c.user_id!
    return { user, add: this.sql('INSERT INTO accounts_passkeys (id, user_id, public_key, counter, transports, label, created, used) VALUES (?,?,?,?,?,?,?,?)', k.id, user, k.publicKey, k.counter, JSON.stringify(k.transports ?? []), readLabel(a.label), this.now, this.now) }
  }
  async ask(act: string, user: string | null) {
    const keys = user ? await this.keys(user) : []
    const options = await generateAuthenticationOptions({ rpID: this.rpID, userVerification: 'required', allowCredentials: keys.map(k => ({ id: k.id, transports: JSON.parse(k.transports) as AuthenticatorTransport[] })) })
    return { id: await this.challenge(options.challenge, act, user), options }
  }
  /** Checks a signature, and that it belongs to this user when one is given. */
  async signed(act: string, a: Answer, user: string | null): Promise<string> {
    const c = await this.take(a.id, act)
    const response = a.response as AuthenticationResponseJSON
    const k = await this.sql('SELECT * FROM accounts_passkeys WHERE id = ?', String(response?.id)).first<Key>()
    if (!k) throw new Fail(404, 'unknown', 'There is no account for that passkey. It may have been deleted.')
    if (c.user_id !== user || (user && k.user_id !== user)) throw new Fail(403, 'other', 'That passkey belongs to another account.')
    const r = await verifyAuthenticationResponse({
      response, expectedChallenge: c.value, expectedOrigin: this.origin, expectedRPID: this.rpID, requireUserVerification: true,
      credential: { id: k.id, publicKey: new Uint8Array(k.public_key), counter: k.counter },
    }).catch(() => null)
    if (!r?.verified) throw new Fail(400, 'passkey', 'That passkey could not be checked. Try again.')
    await this.sql('UPDATE accounts_passkeys SET counter = ?, used = ? WHERE id = ?', r.authenticationInfo.newCounter, this.now, k.id).run()
    return k.user_id
  }
  async recovery(user: string) {
    const code = newCode()
    return { code: show(code), save: this.sql('INSERT INTO accounts_recovery (user_id, hash) VALUES (?,?) ON CONFLICT (user_id) DO UPDATE SET hash = excluded.hash', user, await hash(code)) }
  }
  /** Signs out everywhere but here. */
  async others(user: string) { return this.sql('DELETE FROM accounts_sessions WHERE user_id = ? AND hash <> ?', user, (await this.cookie())?.hash ?? '') }

  async route(): Promise<Response> {
    const { req, env } = this
    const path = new URL(req.url).pathname
    const json = (b: unknown = { ok: true }) => Response.json(b)
    const [, first, ...rest] = path.split('/')

    if (first === 'data') return this.data(rest.join('/'))
    if (req.method === 'GET' && path === '/me') {
      const user = await this.user()
      return json({ passkeys: (await this.keys(user)).map(({ id, label, created, used }) => ({ id, label, created, used })) })
    }
    if (req.method !== 'POST') throw new Fail(404, 'route', 'No such route.')

    if (path === '/register/options') {
      const n = await this.sql('SELECT COUNT(*) AS n FROM accounts_users WHERE created > ?', this.now - DAY).all<{ n: number }>()
      if (n.results[0].n >= LIMITS.newAccountsADay || n.meta.size_after > LIMITS.database) throw new Fail(503, 'full', 'No more new accounts today. Your progress is still saved in this browser.')
      return json(await this.create('register', random(16)))
    }
    if (path === '/register/verify') {
      const { user, add } = await this.created('register', await this.body())
      const r = await this.recovery(user)
      await env.DB.batch([this.sql('INSERT INTO accounts_users (id, created) VALUES (?,?)', user, this.now), add, r.save, await this.session(user)])
      return json({ code: r.code })
    }
    if (path === '/login/options') return json(await this.ask('login', null))
    if (path === '/login/verify') {
      const user = await this.signed('login', await this.body(), null)
      await (await this.session(user)).run()
      return json()
    }
    if (path === '/recover/options') {
      const r = await this.sql('SELECT user_id FROM accounts_recovery WHERE hash = ?', await hash(readCode((await this.body()).code))).first<{ user_id: string }>()
      if (!r) throw new Fail(404, 'code', 'No account has that recovery code.')
      const old = await this.keys(r.user_id)
      if (old.length >= LIMITS.passkeys) throw new Fail(400, 'many', `An account can have ${LIMITS.passkeys} passkeys.`)
      return json(await this.create('recover', r.user_id, old))
    }
    if (path === '/recover/verify') {
      // Whoever needs the code has lost a device, so every other device is signed out.
      const { user, add } = await this.created('recover', await this.body())
      await env.DB.batch([add, this.sql('DELETE FROM accounts_sessions WHERE user_id = ?', user), await this.session(user)])
      return json()
    }
    if (path === '/logout') {
      const c = await this.cookie()
      if (c) await this.sql('DELETE FROM accounts_sessions WHERE hash = ?', c.hash).run()
      this.setCookie('', 0)
      return json()
    }

    const user = await this.user()
    if (path === '/confirm') {
      const act = String((await this.body()).act)
      if (!/^(add|code|export|delete|remove:[\w-]{1,1400})$/.test(act)) throw new Fail(400, 'bad', 'Bad request.')
      return json(await this.ask(act, user))
    }
    if (path === '/passkeys/verify') {
      const made = await this.created('added', await this.body())
      if (made.user !== user) throw new Fail(403, 'other', 'That passkey belongs to another account.')
      await made.add.run()
      return json()
    }
    if (first !== 'do') throw new Fail(404, 'route', 'No such route.')
    const act = decodeURIComponent(rest.join('/'))
    await this.signed(act, await this.body(), user)
    if (act === 'add') {
      const old = await this.keys(user)
      if (old.length >= LIMITS.passkeys) throw new Fail(400, 'many', `An account can have ${LIMITS.passkeys} passkeys.`)
      return json(await this.create('added', user, old))
    }
    if (act === 'code') {
      const r = await this.recovery(user)
      await r.save.run()
      return json({ code: r.code })
    }
    if (act === 'export') {
      const [keys, items] = await Promise.all([this.keys(user), this.sql('SELECT game, name, updated, data FROM games_data WHERE user_id = ? ORDER BY game, name', user).all<{ game: string; name: string; updated: number; data: number[] }>()])
      const text = (d: number[]) => { const u = new Uint8Array(d); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s) }
      return json({ passkeys: keys.map(({ id, label, created, used }) => ({ id, label, created, used })), items: items.results.map(i => ({ ...i, data: text(i.data) })) })
    }
    if (act === 'delete') {
      // The tables that point at the user follow it.
      await this.sql('DELETE FROM accounts_users WHERE id = ?', user).run()
      this.setCookie('', 0)
      return json()
    }
    const gone = await this.sql('DELETE FROM accounts_passkeys WHERE id = ? AND user_id = ? AND (SELECT COUNT(*) FROM accounts_passkeys WHERE user_id = ?) > 1', act.slice(7), user, user).run()
    if (!gone.meta.changes) throw new Fail(400, 'last', 'An account needs at least one passkey.')
    await (await this.others(user)).run()
    return json()
  }

  // Games
  async data(name: string): Promise<Response> {
    const { req, game } = this
    const user = await this.user()
    if (!name && req.method === 'GET') {
      const r = await this.sql('SELECT name, version FROM games_data WHERE game = ? AND user_id = ?', game, user).all<{ name: string; version: number }>()
      // `who` tells a browser that the account changed, without telling it the user id.
      return Response.json({ who: (await hash(`who:${user}`)).slice(0, 12), items: Object.fromEntries(r.results.map(x => [x.name, x.version])) })
    }
    if (!NAME.test(name)) throw new Fail(404, 'route', 'No such item.')
    if (req.method === 'GET') {
      const r = await this.sql('SELECT version, data FROM games_data WHERE game = ? AND user_id = ? AND name = ?', game, user, name).first<{ version: number; data: number[] }>()
      if (!r) throw new Fail(404, 'none', 'Nothing is saved there.')
      return new Response(new Uint8Array(r.data), { headers: { 'Content-Type': 'application/octet-stream', 'X-Version': String(r.version) } })
    }
    if (req.method !== 'PUT') throw new Fail(405, 'route', 'Not supported.')
    const old = Number(req.headers.get('If-Match') ?? NaN)
    if (!Number.isSafeInteger(old) || old < 0) throw new Fail(400, 'bad', 'Bad version.')
    if (!(Number(req.headers.get('Content-Length') ?? NaN) <= LIMITS.item)) throw new Fail(413, 'large', 'That is too much to save.')
    const data = await req.arrayBuffer()
    const size = data.byteLength
    if (!size || size > LIMITS.item) throw new Fail(413, 'large', 'That is too much to save.')
    const room = '(SELECT COALESCE(SUM(size), 0) FROM games_data WHERE game = ?1 AND user_id = ?2 AND name <> ?3) + ?4 <= ?7'
    const done = old === 0
      ? await this.sql(`INSERT INTO games_data (game, user_id, name, version, size, updated, data) SELECT ?1, ?2, ?3, 1, ?4, ?5, ?6 WHERE ${room} AND (SELECT COUNT(*) FROM games_data WHERE game = ?1 AND user_id = ?2) < ?8 ON CONFLICT DO NOTHING RETURNING version`, game, user, name, size, this.now, data, LIMITS.game, LIMITS.items).first<{ version: number }>()
      : await this.sql(`UPDATE games_data SET version = version + 1, size = ?4, updated = ?5, data = ?6 WHERE game = ?1 AND user_id = ?2 AND name = ?3 AND version = ?8 AND ${room} RETURNING version`, game, user, name, size, this.now, data, LIMITS.game, old).first<{ version: number }>()
    if (done) return Response.json(done)
    const have = await this.sql('SELECT version FROM games_data WHERE game = ? AND user_id = ? AND name = ?', game, user, name).first<{ version: number }>()
    if ((have?.version ?? 0) !== old) throw new Fail(409, 'changed', 'Another device saved first.', { version: have?.version ?? 0 })
    throw new Fail(413, 'large', 'That is too much to save.')
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    const origin = req.headers.get('Origin') ?? ''
    const sites = env.DEV ? LOCAL : GAMES
    const game = Object.hasOwn(sites, origin) ? sites[origin] : null
    const head = new Headers({ Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
    if (game) {
      head.set('Access-Control-Allow-Origin', origin)
      head.set('Access-Control-Allow-Credentials', 'true')
      head.set('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS')
      head.set('Access-Control-Allow-Headers', 'Content-Type, If-Match')
      head.set('Access-Control-Expose-Headers', 'X-Version')
      head.set('Access-Control-Max-Age', '86400')
    }
    const send = (r: Response, more?: Headers) => { const h = new Headers(r.headers); head.forEach((v, k) => h.set(k, v)); more?.forEach((v, k) => h.append(k, v)); return new Response(r.body, { status: r.status, headers: h }) }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head })
    if (url.pathname === '/health') return send(Response.json({ ok: true }))
    const call = game ? new Call(req, env, origin, game) : null
    try {
      if (!call) throw new Fail(403, 'site', 'This site may not use accounts.')
      const ip = req.headers.get('CF-Connecting-IP') ?? 'local'
      // One home has a whole /64 of IPv6 addresses.
      const who = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip
      const gate = req.method === 'POST' ? env.AUTH : env.DATA
      if (!(await gate.limit({ key: who })).success) throw new Fail(429, 'busy', 'Too many tries. Wait a minute.')
      return send(await call.route(), call.head)
    } catch (e) {
      if (e instanceof Fail) return send(Response.json({ error: e.message, code: e.code, ...e.more }, { status: e.status }))
      console.error(e)
      return send(Response.json({ error: 'Something went wrong here. Try again.', code: 'broken' }, { status: 500 }))
    }
  },
  /** Once a day: sweep out what has expired. */
  async scheduled(_, env) {
    const now = Date.now()
    await env.DB.batch([env.DB.prepare('DELETE FROM accounts_challenges WHERE expires < ?').bind(now), env.DB.prepare('DELETE FROM accounts_sessions WHERE expires < ?').bind(now)])
  },
} satisfies ExportedHandler<Env>
