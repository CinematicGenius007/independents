import type { Lobby } from './lobby'
import type { Setup } from './table'

interface TableStub {
  open(s: Setup): Promise<boolean>
  info(): Promise<unknown>
  fetch(r: Request): Promise<Response>
}
export interface Env {
  TABLES: { getByName(name: string): TableStub }
  LOBBY: DurableObjectNamespace<Lobby>
  CREATE: RateLimit
  CONNECT: RateLimit
  ALLOWED_ORIGINS: string
}
