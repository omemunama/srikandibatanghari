/**
 * Apply the text-only content seed (no photos; every list item a draft) to a SCRATCH local D1
 * database, so it can be exported as SQL and applied to a remote database with
 * `wrangler d1 execute --remote --file`. Nothing here talks to a Cloudflare account, and it never
 * touches the dev database in apps/web/.wrangler.
 *
 *   SCRATCH=$(mktemp -d)
 *   (cd apps/web && pnpm exec wrangler d1 migrations apply DB --local --persist-to "$SCRATCH" --config wrangler.jsonc)
 *   pnpm --filter @sbi/core db:seed:sql "$SCRATCH/v3"
 *   DB=$(ls "$SCRATCH"/v3/d1/miniflare-D1DatabaseObject/*.sqlite | grep -v metadata)
 *   for t in about about_translation settings settings_translation service service_translation \
 *            service_area industry industry_translation fleet_item fleet_item_translation client audit_log; do
 *     sqlite3 "$DB" ".mode insert $t" "select * from $t"
 *   done > seed.sql          # parents before children; one INSERT per line
 *   (cd apps/web && pnpm exec wrangler d1 execute <db> --remote --file "$SCRATCH/seed.sql" --config <overlay>)
 *
 * (`wrangler d1 export` has no `--persist-to`, hence sqlite3. sqlite3 writes a newline inside a string as `unistr(...\u000a...)`, which D1 refuses: rewrite it as `' || char(10) || '`.) Run it only on a database that holds
 * no content yet; the seed is not idempotent as SQL.
 *
 * Photos are left to the admin (docs/content-review.md); a gallery item needs its photo, so the
 * gallery stays empty.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPlatformProxy } from 'wrangler'
import { getDb } from '../src/db'
import { applyContentSeed } from '../src/seed/content'

const persist = process.argv[2]
if (!persist) {
  console.error('usage: pnpm --filter @sbi/core db:seed:sql <scratch persist dir>')
  process.exit(2)
}
const here = path.dirname(fileURLToPath(import.meta.url))
const proxy = await getPlatformProxy<{ DB: D1Database }>({
  configPath: path.resolve(here, '../../../apps/web/wrangler.jsonc'),
  persist: { path: path.resolve(persist) },
  remoteBindings: false,
})
try {
  await applyContentSeed(getDb(proxy.env.DB), {})
  console.log('Text-only content seed applied to the scratch D1 database at', path.resolve(persist))
} finally {
  await proxy.dispose()
}
