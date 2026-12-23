/**
 * Accounts and sync for any app in this repository. The copy in services/accounts/client is the real one:
 * change it there and run `pnpm sync-client`.
 *
 * An app keeps working from localStorage and never waits for the network. When someone signs in, `sync` blends
 * what is here with what the account has, one item at a time, and saves the result.
 */
const LOCAL = typeof location !== 'undefined' && location.hostname === 'localhost'
const BASE = LOCAL ? 'http://localhost:8793' : 'https://accounts.cinematicgenius007.com'

export class AccountError extends Error {
  constructor(readonly code: string, message: string, readonly version = 0) { super(message) }
}
async function call(method: string, path: string, body?: BodyInit, head: Record<string, string> = {}, keepalive = false): Promise<Response> {
  let r: Response
  try { r = await fetch(BASE + path, { method, body, headers: head, credentials: 'include', keepalive, signal: AbortSignal.timeout(30_000) }) } catch { throw new AccountError('offline', 'The account server did not answer. Check your connection.') }
  if (r.ok) return r
  const e = (await r.json().catch(() => ({}))) as { error?: string; code?: string; version?: number }
  throw new AccountError(e.code ?? 'broken', e.error ?? 'Something went wrong. Try again.', e.version)
}
const post = async <T = object>(path: string, body: object = {}) => (await call('POST', path, JSON.stringify(body), { 'Content-Type': 'application/json' })).json() as Promise<T>

// Passkeys
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const text = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
interface Named { id: string; transports?: string[] }
type Options = Record<string, unknown> & { challenge: string; user?: { id: string; name: string; displayName: string }; excludeCredentials?: Named[]; allowCredentials?: Named[] }
export interface Begun { id: string; options: Options }
export const canPasskey = () => typeof window !== 'undefined' && 'PublicKeyCredential' in window
const keys = (l?: Named[]) => l?.map(k => ({ ...k, type: 'public-key', id: bytes(k.id) }))
async function passkey(kind: 'create' | 'get', { id, options: o }: Begun) {
  if (!canPasskey()) throw new AccountError('support', 'This browser cannot use passkeys. Try a newer one.')
  const publicKey = { ...o, challenge: bytes(o.challenge), ...(o.user ? { user: { ...o.user, id: bytes(o.user.id) } } : {}), ...(o.excludeCredentials ? { excludeCredentials: keys(o.excludeCredentials) } : {}), ...(o.allowCredentials ? { allowCredentials: keys(o.allowCredentials) } : {}) }
  let c: PublicKeyCredential | null
  try { c = (await navigator.credentials[kind]({ publicKey } as unknown as CredentialCreationOptions & CredentialRequestOptions)) as PublicKeyCredential | null } catch (e) {
    const name = (e as Error).name
    if (name === 'InvalidStateError') throw new AccountError('have', 'This device already has a passkey for the account.')
    if (name === 'NotAllowedError' || name === 'AbortError') throw new AccountError('cancelled', 'No passkey was used. Try again when you are ready.')
    throw new AccountError('support', 'This browser could not use a passkey here.')
  }
  if (!c) throw new AccountError('cancelled', 'No passkey was used. Try again when you are ready.')
  const r = c.response as AuthenticatorAttestationResponse & AuthenticatorAssertionResponse
  const response = kind === 'create'
    ? { clientDataJSON: text(r.clientDataJSON), attestationObject: text(r.attestationObject), transports: r.getTransports?.() ?? [] }
    : { clientDataJSON: text(r.clientDataJSON), authenticatorData: text(r.authenticatorData), signature: text(r.signature), ...(r.userHandle ? { userHandle: text(r.userHandle) } : {}) }
  return { id, response: { id: c.id, rawId: text(c.rawId), type: c.type, clientExtensionResults: c.getClientExtensionResults(), ...(c.authenticatorAttachment ? { authenticatorAttachment: c.authenticatorAttachment } : {}), response } }
}
/** What to call this device in the list of passkeys. */
export const deviceName = (ua = navigator.userAgent) => (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'Passkey')
const made = async (b: Begun) => ({ ...(await passkey('create', b)), label: deviceName() })
const confirm = async <T = object>(act: string) => post<T>(`/do/${encodeURIComponent(act)}`, await passkey('get', await post<Begun>('/confirm', { act })))

export interface Me { passkeys: { id: string; label: string; created: number; used: number }[] }
/** The account that is signed in, or null. */
export const me = async (): Promise<Me | null> => { try { return (await (await call('GET', '/me')).json()) as Me } catch (e) { if ((e as AccountError).code === 'out') return null; throw e } }
/** Makes an account. The recovery code is shown once and cannot be read again. */
export const register = async () => (await post<{ code: string }>('/register/verify', await made(await post<Begun>('/register/options')))).code
export const login = async () => { await post('/login/verify', await passkey('get', await post<Begun>('/login/options'))) }
export const recover = async (code: string) => { await post('/recover/verify', await made(await post<Begun>('/recover/options', { code }))) }
export const logout = () => post('/logout')
/** Two steps, because a browser wants a tap for each passkey window. */
export const beginAdd = () => confirm<Begun>('add')
export const finishAdd = async (b: Begun) => { await post('/passkeys/verify', await made(b)) }
export const removePasskey = (id: string) => confirm(`remove:${id}`)
export const newCode = async () => (await confirm<{ code: string }>('code')).code
export const deleteAccount = () => confirm('delete')
/** Everything the server holds about the account, readable. */
export async function exportAccount(): Promise<string> {
  const r = await confirm<{ passkeys: unknown[]; items: { game: string; name: string; updated: number; data: string }[] }>('export')
  const items = await Promise.all(r.items.map(async i => ({ ...i, data: JSON.parse(await unpack(bytes(i.data))) as unknown })))
  return JSON.stringify({ passkeys: r.passkeys, items }, null, 2)
}

// Sync
const pack = async (s: string) => new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
const unpack = (b: BlobPart) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
/** The same text for the same content, in whatever order it was built. */
export const canon = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x))
function digest(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (b >>> 0).toString(36) + (a >>> 0).toString(36)
}

/** What an app gives, so that its progress can be kept in step. */
export interface Game {
  /** The localStorage key for the notes about sync. */
  key: string
  /** The names of what is saved, each at game/user/name. Split what changes often from what does not. */
  items: readonly string[]
  /** Raise this when older versions of the app could not read the new data. */
  format: number
  read(item: string): unknown
  /** Blends a copy from the account into what is here. The order of two copies must not matter. */
  blend(item: string, theirs: unknown): void
  /** Erasing everything starts a new epoch, so that older copies on other devices do not bring it back. */
  epoch(): number
  /** Empties this browser's copy and moves it to that epoch. */
  reset(epoch: number): void
  /** Joins an account that already has progress, keeping what is here. On the first time, where only one value can stay, the account's stays. */
  join(epoch: number, first: boolean): void
  watch(f: () => void): void
}
export type Status = 'off' | 'saving' | 'saved' | 'offline' | 'old' | 'full' | 'out'
interface Notes { on: boolean; who: string; join?: 'first' | 'again'; items: Record<string, { v: number; h: string }> }
interface Wrapped { f: number; e: number; d: unknown }

const readNotes = (key: string): Notes | null => { try { const n = JSON.parse(localStorage.getItem(key) ?? 'null') as Notes | null; return n && typeof n.who === 'string' && n.items ? n : null } catch { return null } }
/** Whether this browser saves to an account. */
export const linked = (key: string) => !!readNotes(key)?.on

export class Sync {
  status: Status
  private listeners = new Set<() => void>()
  private timer: ReturnType<typeof setTimeout> | undefined
  private last = 0
  private blending = false
  private running: Promise<void> | null = null
  constructor(readonly game: Game) { this.status = linked(game.key) ? 'saved' : 'off' }
  get on() { return linked(this.game.key) }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  snapshot = () => this.status
  private set(s: Status) { this.status = s; this.listeners.forEach(f => f()) }
  private write(n: Notes) { localStorage.setItem(this.game.key, JSON.stringify(n)) }

  /** Call once when the app starts. */
  start() {
    this.game.watch(() => { if (!this.blending && this.on) this.soon(12_000) })
    document.addEventListener('visibilitychange', () => {
      if (!this.on) return
      if (document.visibilityState === 'hidden') { if (this.timer) void this.run() } else if (Date.now() - this.last > 60_000) void this.run()
    })
    addEventListener('online', () => { if (this.on) void this.run() })
    if (this.on) void this.run()
  }
  private soon(ms: number) { clearTimeout(this.timer); this.timer = setTimeout(() => void this.run(), ms) }

  /** Starts keeping this browser in step with the account that is signed in. */
  async link() {
    const { who } = await this.list()
    const n = readNotes(this.game.key)
    // Always blend with all that the account has. What happened here while signed out must not write over it.
    this.write({ on: true, who, join: n?.who === who ? 'again' : 'first', items: {} })
    await this.run()
  }
  /** Stops. The progress stays in this browser. */
  unlink(status: Status = 'off') {
    clearTimeout(this.timer); this.timer = undefined
    const n = readNotes(this.game.key)
    if (n) this.write({ ...n, on: false })
    this.set(status)
  }
  private list = async () => (await call('GET', '/data')).json() as Promise<{ who: string; items: Record<string, number> }>

  run(): Promise<void> {
    clearTimeout(this.timer); this.timer = undefined
    if (this.running) return this.running.then(() => this.run())
    return (this.running = this.locked().finally(() => { this.running = null; this.last = Date.now() }))
  }
  /** One tab at a time. */
  private async locked() {
    const go = async () => {
      if (!this.on) return
      this.set('saving')
      try {
        for (let i = 0; i < 5; i++) if (await this.once()) return this.on ? this.set('saved') : undefined
        this.soon(30_000); this.set('saved')
      } catch (e) {
        const code = e instanceof AccountError ? e.code : 'broken'
        if (code === 'out') return this.unlink('out')
        if (code === 'old' || code === 'large') return this.set(code === 'old' ? 'old' : 'full')
        if (code !== 'offline') console.error(e)
        this.soon(60_000); this.set('offline')
      }
    }
    if (!navigator.locks) return go()
    await navigator.locks.request(this.game.key, go)
  }
  /** Fetches what is new, blends it in, and saves what differs. False when another device saved in between. */
  private async once(): Promise<boolean> {
    const { game } = this
    const { who, items } = await this.list()
    const n = readNotes(game.key)
    if (!n?.on) return true
    // Somebody else signed in to this browser through another app. Their progress is not ours to mix.
    if (n.who !== who) { this.unlink('out'); return true }
    const got: { name: string; v: number; text: string; w: Wrapped }[] = []
    await Promise.all(game.items.filter(i => items[i] && items[i] !== n.items[i]?.v).map(async name => {
      const r = await call('GET', `/data/${name}`)
      const text = await unpack(await r.blob())
      got.push({ name, v: Number(r.headers.get('X-Version')), text, w: JSON.parse(text) as Wrapped })
    }))
    if (got.some(g => g.w.f > game.format)) throw new AccountError('old', 'A newer version of the app saved this.')
    const notes: Notes = { on: true, who, items: { ...n.items } }
    this.blending = true
    try {
      const newest = Math.max(0, ...got.map(g => g.w.e))
      if (n.join && got.length) game.join(newest, n.join === 'first')
      else if (newest > game.epoch()) game.reset(newest)
      for (const g of got) {
        if (g.w.e === game.epoch()) game.blend(g.name, g.w.d)
        notes.items[g.name] = { v: g.v, h: digest(g.text) }
      }
    } finally { this.blending = false }
    this.write(notes)
    let clear = true
    for (const name of game.items) {
      const text = canon({ f: game.format, e: game.epoch(), d: game.read(name) } satisfies Wrapped)
      const h = digest(text)
      if (notes.items[name]?.h === h) continue
      const body = await pack(text)
      try {
        const r = (await (await call('PUT', `/data/${name}`, body, { 'If-Match': String(notes.items[name]?.v ?? 0) }, body.length < 60_000 && document.visibilityState === 'hidden')).json()) as { version: number }
        notes.items[name] = { v: r.version, h }
        this.write(notes)
      } catch (e) {
        if ((e as AccountError).code !== 'changed') throw e
        clear = false
        // Gone from the account: save it anew.
        if (!(e as AccountError).version) { delete notes.items[name]; this.write(notes) }
      }
    }
    return clear
  }
}
