/**
 * Apply the initial content (Task 21) to the LOCAL D1 database that `astro dev` and
 * `wrangler d1 migrations apply --local` share. Local only: nothing here talks to a
 * Cloudflare account.
 *
 *   pnpm --filter @sbi/core db:migrate:local
 *   bash scripts/prepare-assets.sh          # once: stages the photos in .local-assets/
 *   pnpm --filter @sbi/core db:seed:local
 *
 * Photos in `.local-assets/` are first uploaded to the local R2 bucket (see seed-media-local.ts);
 * without them the text content is still seeded, just without photos.
 *
 * Safe to re-run: a list kind (services, fleet, ...) is seeded only while it has NO rows, so a
 * re-run never duplicates or undoes anything edited in the admin (a corrected client name, a new
 * slug, a swapped photo). The flip side: a local database that still holds old fixture rows (the
 * former dev seed's "Contoh" clients, published services) is NOT seeded for those kinds. Reset it
 * first: delete apps/web/.wrangler/state/v3/d1, run db:migrate:local, then this script.
 * `--force` matches by natural key instead and can bring back originals of renamed items; see
 * `applyContentSeed`.
 */
import { applyContentSeed } from '../src/seed/content'
import { seedLocalMedia } from '../src/seed/media'
import { readStagedAssets, withLocalEnv } from './local-env'

const files = await readStagedAssets()
if (files.length === 0) {
  console.warn('No staged assets in .local-assets/ (run `bash scripts/prepare-assets.sh`): seeding text without photos.')
}
await withLocalEnv(async ({ db, media }) => {
  const mediaKeys = await seedLocalMedia(db, media, files)
  await applyContentSeed(db, mediaKeys, { force: process.argv.includes('--force') })
  console.log('Content seed applied to the local D1 database (all items are drafts). Media ids:', mediaKeys)
})
