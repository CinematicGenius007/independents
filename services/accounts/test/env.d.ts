import type { D1Migration } from 'cloudflare:test'
import type { Env as AccountsEnv } from '../src/worker'

declare global {
  namespace Cloudflare {
    interface Env extends AccountsEnv { MIGRATIONS: D1Migration[] }
    interface GlobalProps { mainModule: typeof import('../src/worker') }
  }
}
