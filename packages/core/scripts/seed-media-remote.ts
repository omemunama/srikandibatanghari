/**
 * Put the staged photos and logo into a REMOTE R2 bucket and create their `media` rows and links in
 * a REMOTE D1 database, through Wrangler. One-shot, safe to re-run, additions only (see
 * src/seed/media-remote.ts for the exact rules). Run `bash scripts/prepare-assets.sh` first.
 *
 *   pnpm --filter @sbi/core db:seed:media:remote                      # dry run (default): touches nothing
 *   pnpm --filter @sbi/core db:seed:media:remote -- --apply \
 *       --bucket <bucket> --database <database> --config <wrangler overlay>
 *
 * There are no defaults for the target: `--apply` without all three of --bucket, --database and
 * --config is refused. The config is the Wrangler file that names the account's D1 database (a
 * git-ignored overlay such as apps/web/wrangler.poc.jsonc); its contents are never printed.
 */
import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { prepareAsset } from '../src/seed/media'
import {
  buildRemotePlan,
  d1FileArgs,
  d1QueryArgs,
  parseD1Rows,
  parseRemoteArgs,
  presenceQuery,
  r2PutArgs,
  renderDryRun,
  renderSql,
} from '../src/seed/media-remote'
import { readStagedAssets, stagingDir } from './local-env'

const run = promisify(execFile)
const here = path.dirname(fileURLToPath(import.meta.url))
const wrangler = path.resolve(here, '../node_modules/.bin/wrangler')
/** `pnpm --filter` runs in packages/core; relative paths are the caller's (INIT_CWD). */
const fromCaller = (p: string) => path.resolve(process.env.INIT_CWD ?? process.cwd(), p)

const args = process.argv.slice(2).filter((a) => a !== '--')
const parsed = parseRemoteArgs(args)
if (!parsed.ok) {
  console.error(`seed-media-remote: ${parsed.error}`)
  console.error('usage: db:seed:media:remote [--assets <dir>] [--apply --bucket <name> --database <name> --config <wrangler config>]')
  process.exit(2)
}
const { options } = parsed

const files = await readStagedAssets(options.assets ? fromCaller(options.assets) : stagingDir)
if (files.length === 0) {
  console.error('No staged assets. Run: bash scripts/prepare-assets.sh')
  process.exit(1)
}
const plan = buildRemotePlan(await Promise.all(files.map(prepareAsset)))
const assetBytes = new Map(files.map((f) => [f.name, f.bytes]))

if (!options.apply) {
  console.log(renderDryRun(plan, options))
  process.exit(0)
}

const bucket = options.bucket!
const database = options.database!
const config = fromCaller(options.config!)

/** Run Wrangler with an args array (no shell). On failure print Wrangler's own message, not the arguments. */
async function wr(wranglerArgs: string[]): Promise<string> {
  try {
    const { stdout } = await run(wrangler, wranglerArgs, { maxBuffer: 16 * 1024 * 1024 })
    return stdout
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string }
    console.error(`wrangler ${wranglerArgs.slice(0, 3).join(' ')} failed:\n${(err.stderr || err.stdout || String(e)).trim()}`)
    process.exit(1)
  }
}

const query = async (command: string) => parseD1Rows<Record<string, number>>(await wr(d1QueryArgs({ database, command, config })))

console.log(`Applying to bucket "${bucket}" and database "${database}" (remote). Additions only.\n`)

// 1. Which media rows already exist (read-only)?
const present = new Set(parseD1Rows<{ key: string }>(await wr(d1QueryArgs({ database, command: presenceQuery(plan.uploads.map((u) => u.key)), config }))).map((r) => r.key))

// 2. Upload the objects whose row does not exist yet. The same key always holds the same bytes.
const tmp = await mkdtemp(path.join(os.tmpdir(), 'sbi-media-seed-'))
try {
  for (const u of plan.uploads) {
    if (present.has(u.key)) {
      console.log(`already present  ${u.key}  (${u.name})`)
      continue
    }
    const file = path.join(tmp, u.name)
    await writeFile(file, assetBytes.get(u.name)!)
    await wr(r2PutArgs({ bucket, key: u.key, file, mime: u.mime, config }))
    console.log(`uploaded         ${u.key}  ${u.size} bytes  (${u.name})`)
  }

  // 3. The additive SQL (media rows, links, gallery); idempotent by construction.
  const sqlFile = path.join(tmp, 'media-seed.sql')
  await writeFile(sqlFile, renderSql(plan))
  await wr(d1FileArgs({ database, file: sqlFile, config }))
  console.log('\nD1 statements applied.')
} finally {
  await rm(tmp, { recursive: true, force: true })
}

// 4. Read-only report of what is there now.
const [m] = await query('SELECT count(*) AS n FROM media')
const [g] = await query('SELECT count(*) AS n FROM gallery_item')
const [s] = await query('SELECT count(*) AS n FROM service WHERE photo_media_id IS NOT NULL')
const [f] = await query('SELECT count(*) AS n FROM fleet_item WHERE photo_media_id IS NOT NULL')
const [l] = await query('SELECT count(*) AS n FROM settings WHERE logo_media_id IS NOT NULL')
console.log(`Now in D1: media ${m?.n}, gallery_item ${g?.n}, services with photo ${s?.n}, fleet items with photo ${f?.n}, logo set ${l?.n}`)
