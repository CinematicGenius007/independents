/**
 * The front door. Everything that does not need a table's state is checked
 * here, so a bad request never wakes a Durable Object.
 *
 *   GET  /health
 *   GET  /v1/lobby                      how many people are waiting, by clock
 *   POST /v1/tables                     { clock, side } opens a private table
 *   GET  /v1/tables/:code               who is there
 *   WS   /v1/tables/:code               sit down, or watch with ?watch=1
 *   WS   /v1/lobby?clock=10%2B0         wait for an opponent
 *
 * A player is a random id and secret made by the browser. They travel in the
 * WebSocket subprotocol list, which keeps the secret out of URLs and logs.
 */
import type { Env } from './env'
import { CLIENT, CLOCKS, CODE, PROTOCOL, SECRET, cleanName, hash } from './protocol'
import type { Rules } from './rules'

export function worker(rules: Rules): ExportedHandler<Env> {
  return {
    async fetch(req, env) {
      const url = new URL(req.url)
      const origin = req.headers.get('Origin')
      const allowed = origin !== null && env.ALLOWED_ORIGINS.split(',').includes(origin)
      const head: Record<string, string> = { Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
      if (allowed) {
        head['Access-Control-Allow-Origin'] = origin
        head['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
        head['Access-Control-Allow-Headers'] = 'Content-Type, X-Player'
        head['Access-Control-Max-Age'] = '86400'
      }
      const json = (body: unknown, status = 200) => Response.json(body, { status, headers: head })
      const fail = (status: number, error: string) => json({ error }, status)
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head })
      if (url.pathname === '/health') return json({ ok: true, game: rules.id, protocol: PROTOCOL })
      if (!allowed) return fail(403, 'This site may not use the match server.')

      const ip = req.headers.get('CF-Connecting-IP') ?? 'local'
      const lobby = env.LOBBY.getByName('main')
      const socket = req.headers.get('Upgrade')?.toLowerCase() === 'websocket'
      const gate = socket || req.method === 'POST' ? null : await env.CONNECT.limit({ key: `g:${ip}` })
      if (gate && !gate.success) return fail(429, 'Too many requests. Wait a minute.')

      if (url.pathname === '/v1/tables' && req.method === 'POST') {
        if (!(await env.CREATE.limit({ key: ip })).success) return fail(429, 'Too many new games. Wait a minute.')
        if (Number(req.headers.get('Content-Length') ?? 0) > 300) return fail(413, 'Request too large.')
        const player = await identify(req.headers.get('X-Player')?.split('.') ?? [])
        if (!player) return fail(400, 'Missing player.')
        const body = (await req.json().catch(() => null)) as { clock?: string; side?: string; name?: string } | null
        if (!body || typeof body.clock !== 'string' || !Object.hasOwn(CLOCKS, body.clock)) return fail(400, 'Unknown clock.')
        const seat = { id: player, name: cleanName(typeof body.name === 'string' ? body.name : null) }
        const first = body.side === 'first' || (body.side !== 'second' && crypto.getRandomValues(new Uint8Array(1))[0] < 128)
        const code = await lobby.open(body.clock, first ? [seat, null] : [null, seat], false)
        return code ? json({ code }, 201) : fail(503, 'The server has opened all the games it can today.')
      }

      const table = /^\/v1\/tables\/([A-Za-z0-9]{8})$/.exec(url.pathname)
      const code = table?.[1].toUpperCase()
      if (table && !CODE.test(code!)) return fail(404, 'No such game.')
      if (!socket) {
        if (req.method !== 'GET') return fail(405, 'Not supported.')
        if (url.pathname === '/v1/lobby') return json(await lobby.waiting())
        if (code) {
          const info = await env.TABLES.getByName(code).info()
          return info ? json(info) : fail(404, 'No such game.')
        }
        return fail(404, 'No such route.')
      }

      if (!(await env.CONNECT.limit({ key: `w:${ip}` })).success) return fail(429, 'Too many connections. Wait a minute.')
      const protocols = (req.headers.get('Sec-WebSocket-Protocol') ?? '').split(',').map(s => s.trim())
      const id = protocols[0] === 'match' ? await identify(protocols.slice(1)) : null
      if (!id) return fail(400, 'Missing player.')
      const clock = url.searchParams.get('clock') ?? ''
      if (url.pathname === '/v1/lobby' ? !Object.hasOwn(CLOCKS, clock) : !code) return fail(404, 'No such route.')
      const on = new Request(req)
      on.headers.set('x-join', JSON.stringify({ id, name: cleanName(url.searchParams.get('name')), watch: url.searchParams.get('watch') === '1', clock }))
      const res = await (code ? env.TABLES.getByName(code).fetch(on) : lobby.fetch(on))
      if (res.status !== 101) return fail(res.status, await res.text())
      return new Response(null, { status: 101, webSocket: res.webSocket, headers: { 'Sec-WebSocket-Protocol': 'match' } })
    },
  }
}
async function identify([client, secret]: string[]): Promise<string | null> {
  return client && secret && CLIENT.test(client) && SECRET.test(secret) ? hash(`${client}.${secret}`) : null
}
