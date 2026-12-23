/**
 * Copies the account client into every app that uses it. The apps stand alone, so each carries its own copy.
 *
 *   pnpm sync-client           write the files into every app
 *   pnpm sync-client --check   exit 1 if any copy differs
 *
 * To add an app, add its folder here and its address in src/games.ts.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..', '..')
const APPS = ['apps/chess', 'apps/checkers']
const FILES = ['account.ts', 'merge.ts', 'AccountPanel.tsx']
const check = process.argv.includes('--check')
let drifted = 0
for (const app of APPS) for (const file of FILES) {
  const to = join(app, 'src', 'account', file)
  const want = readFileSync(join(here, '..', 'client', file), 'utf8')
  const same = existsSync(join(root, to)) && readFileSync(join(root, to), 'utf8') === want
  if (!same && !check) { mkdirSync(dirname(join(root, to)), { recursive: true }); writeFileSync(join(root, to), want) }
  if (!same && check) drifted++
  console.log(`${same ? 'ok     ' : check ? 'differs' : 'written'}  ${to}`)
}
if (drifted) { console.error('Run: pnpm sync-client'); process.exit(1) }
