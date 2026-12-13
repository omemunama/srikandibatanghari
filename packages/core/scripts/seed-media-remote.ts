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
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { prepareAsset } from '../src/seed/media'
import { buildRemotePlan, parseRemoteArgs, renderDryRun } from '../src/seed/media-remote'
import { applyRemote } from '../src/seed/media-remote-apply'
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

const config = fromCaller(options.config!)

/** Run Wrangler with an args array (no shell). Throws Wrangler's own message, not the arguments. */
async function wr(wranglerArgs: string[]): Promise<string> {
  try {
    const { stdout } = await run(wrangler, wranglerArgs, { maxBuffer: 16 * 1024 * 1024 })
    return stdout
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string }
    throw new Error(`wrangler ${wranglerArgs.slice(0, 3).join(' ')} failed:\n${(err.stderr || err.stdout || String(e)).trim()}`)
  }
}

// One exit point, reached only after applyRemote's `finally` has removed its temp directory.
try {
  await applyRemote({ plan, bytes: assetBytes, bucket: options.bucket!, database: options.database!, config, run: wr, log: console.log })
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e))
  process.exit(1)
}
