/**
 * Upload the staged photos and logo to the LOCAL R2 bucket and create their `media` rows in
 * the LOCAL D1 database, then print the `{ name: media.id }` map `applyContentSeed` takes.
 * Run `bash scripts/prepare-assets.sh` first (it fills `.local-assets/`).
 *
 *   pnpm --filter @sbi/core db:seed:media:local
 *
 * Production never uses this: images are uploaded through the admin UI (see docs/content-review.md).
 */
import { seedLocalMedia } from '../src/seed/media'
import { readStagedAssets, withLocalEnv } from './local-env'

const files = await readStagedAssets()
if (files.length === 0) {
  console.error('No staged assets in .local-assets/. Run: bash scripts/prepare-assets.sh')
  process.exit(1)
}
const map = await withLocalEnv(({ db, media }) => seedLocalMedia(db, media, files))
console.log(JSON.stringify(map, null, 2))
