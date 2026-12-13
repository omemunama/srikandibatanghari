/**
 * The `--apply` flow of the remote media seed, with the Wrangler runner injected so a failure path
 * can be tested without a Cloudflare account. It never calls `process.exit`: a failing runner makes
 * it throw, and the temp directory (photo copies and the generated SQL) is removed first.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { d1FileArgs, d1QueryArgs, parseD1Rows, presenceQuery, r2PutArgs, renderSql, type RemotePlan } from './media-remote'

/** Runs Wrangler with an args array and returns stdout; throws on a non-zero exit. */
export type WranglerRunner = (args: string[]) => Promise<string>

export type ApplyInput = {
  plan: RemotePlan
  bytes: ReadonlyMap<string, Uint8Array>
  bucket: string
  database: string
  config: string
  run: WranglerRunner
  log: (line: string) => void
  /** Where the temp directory goes; the OS temp dir by default. */
  tmpRoot?: string
}

export async function applyRemote(input: ApplyInput): Promise<void> {
  const { plan, bytes, bucket, database, config, run, log } = input
  const query = async (command: string) => parseD1Rows<Record<string, number>>(await run(d1QueryArgs({ database, command, config })))

  log(`Applying to bucket "${bucket}" and database "${database}" (remote). Additions only.\n`)

  // 1. Which media rows already exist (read-only)?
  const present = new Set(parseD1Rows<{ key: string }>(await run(d1QueryArgs({ database, command: presenceQuery(plan.uploads.map((u) => u.key)), config }))).map((r) => r.key))

  // 2. Upload the objects whose row does not exist yet. The same key always holds the same bytes.
  const tmp = await mkdtemp(path.join(input.tmpRoot ?? os.tmpdir(), 'sbi-media-seed-'))
  try {
    for (const u of plan.uploads) {
      if (present.has(u.key)) {
        log(`already present  ${u.key}  (${u.name})`)
        continue
      }
      const file = path.join(tmp, u.name)
      await writeFile(file, bytes.get(u.name)!)
      await run(r2PutArgs({ bucket, key: u.key, file, mime: u.mime, config }))
      log(`uploaded         ${u.key}  ${u.size} bytes  (${u.name})`)
    }

    // 3. The additive SQL (media rows, links, gallery); idempotent by construction.
    const sqlFile = path.join(tmp, 'media-seed.sql')
    await writeFile(sqlFile, renderSql(plan))
    await run(d1FileArgs({ database, file: sqlFile, config }))
    log('\nD1 statements applied.')
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }

  // 4. Read-only report of what is there now.
  const [m] = await query('SELECT count(*) AS n FROM media')
  const [g] = await query('SELECT count(*) AS n FROM gallery_item')
  const [s] = await query('SELECT count(*) AS n FROM service WHERE photo_media_id IS NOT NULL')
  const [f] = await query('SELECT count(*) AS n FROM fleet_item WHERE photo_media_id IS NOT NULL')
  const [l] = await query('SELECT count(*) AS n FROM settings WHERE logo_media_id IS NOT NULL')
  log(`Now in D1: media ${m?.n}, gallery_item ${g?.n}, services with photo ${s?.n}, fleet items with photo ${f?.n}, logo set ${l?.n}`)
}
