/**
 * Apply the dev seed to the local D1 database that `astro dev` and
 * `wrangler d1 migrations apply --local` share (apps/web/.wrangler/state/v3).
 * Local only: getPlatformProxy never talks to a Cloudflare account.
 * Run it through `pnpm --filter @sbi/core db:seed:local` after `db:migrate:local`.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPlatformProxy } from 'wrangler'
import { getDb } from '../src/db'
import { applySeed } from '../src/seed/dev-seed'

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../apps/web')

const proxy = await getPlatformProxy<{ DB: D1Database }>({
  configPath: path.join(webDir, 'wrangler.jsonc'),
  persist: { path: path.join(webDir, '.wrangler/state/v3') },
})
try {
  await applySeed(getDb(proxy.env.DB))
  console.log('Dev seed applied to the local D1 database.')
} finally {
  await proxy.dispose()
}
