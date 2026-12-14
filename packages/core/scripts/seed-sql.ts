/**
 * Apply the text-only content seed (no photos; every list item a draft) to a SCRATCH local D1
 * database, so it can be exported as SQL and applied to a remote database with
 * `wrangler d1 execute --remote --file`. Nothing here talks to a Cloudflare account, and it never
 * touches the dev database in apps/web/.wrangler.
 *
 *   SCRATCH=$(mktemp -d)
 *   (cd apps/web && pnpm exec wrangler d1 migrations apply DB --local --persist-to "$SCRATCH" --config wrangler.jsonc)
 *   pnpm --filter @sbi/core db:seed:sql "$SCRATCH/v3" "$SCRATCH/seed.sql"
 *   (cd apps/web && pnpm exec wrangler d1 execute <db> --remote --file "$SCRATCH/seed.sql" --config <overlay>)
 *
 * Only import the SQL once into a new database. Without an output path, just seed the scratch DB.
 *
 * Photos and gallery rows are linked later by db:seed:media:remote.
 */
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPlatformProxy } from 'wrangler'
import { getDb } from '../src/db'
import { applyContentSeed } from '../src/seed/content'
import { sqlText } from '../src/seed/media-remote'

// Parents before children. Never export admin sessions or unrelated local tables.
const tables = [
  'about', 'about_translation', 'settings', 'settings_translation', 'service', 'service_translation',
  'service_area', 'industry', 'industry_translation', 'fleet_item', 'fleet_item_translation', 'client', 'audit_log',
]

function literal(value: unknown): string {
  if (value === null) return 'NULL'
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value)
  // SQLite's dump can emit unistr(), which D1 rejects. Keep each statement on one line.
  if (typeof value === 'string') return value.split('\n').map(sqlText).join(' || char(10) || ')
  throw new Error('Unexpected seed value type')
}

async function exportSql(db: D1Database, output: string) {
  const statements: string[] = []
  for (const table of tables) {
    const { results } = await db.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all()
    for (const row of results) {
      const columns = Object.keys(row).map((name) => `"${name.replaceAll('"', '""')}"`).join(', ')
      const values = Object.values(row).map(literal).join(', ')
      statements.push(`INSERT INTO "${table}" (${columns}) VALUES (${values});`)
    }
  }
  await writeFile(output, statements.join('\n') + '\n', { flag: 'wx' })
  console.log(`Wrote ${statements.length} seed statements to ${output}`)
}

const persist = process.argv[2]
if (!persist) {
  console.error('usage: pnpm --filter @sbi/core db:seed:sql <scratch persist dir> [output.sql]')
  process.exit(2)
}
const here = path.dirname(fileURLToPath(import.meta.url))
const proxy = await getPlatformProxy<{ DB: D1Database }>({
  configPath: path.resolve(here, '../../../apps/web/wrangler.jsonc'),
  persist: { path: path.resolve(persist) },
  remoteBindings: false,
})
try {
  const output = process.argv[3]
  if (output) {
    const checks = tables.map((table) => `EXISTS(SELECT 1 FROM "${table}")`)
    const populated = await proxy.env.DB.prepare(`SELECT ${checks.join(' OR ')} AS populated`).first('populated')
    if (populated) throw new Error('SQL export requires a freshly migrated, empty scratch database')
  }
  await applyContentSeed(getDb(proxy.env.DB), {})
  console.log('Text-only content seed applied to the scratch D1 database at', path.resolve(persist))
  if (output) await exportSql(proxy.env.DB, path.resolve(output))
} finally {
  await proxy.dispose()
}
