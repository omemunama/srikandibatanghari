import { getTableName, is } from 'drizzle-orm'
import { SQLiteTable } from 'drizzle-orm/sqlite-core'
import * as schema from './schema'

/**
 * Weekly D1 → R2 export (spec section 9, "ekspor D1 berkala"). Structural env so core never
 * depends on @sbi/api; the real `Env` satisfies it.
 *
 * What is exported: every table in `schema.ts` except `EXCLUDED_TABLES`, discovered from the
 * schema, so a new table is backed up by default (the test that lists the expected tables
 * forces a conscious decision when one is added). `audit_log` is included: it is the forensic
 * trail, and it is small (one short row per admin action).
 *
 * What is not: `admin_session` (its `id_hash` values are credential-equivalent while a session
 * is live) and `rate_limit` (ephemeral counters keyed by client IP). Neither is needed to
 * restore the site; admins simply sign in again.
 *
 * Size: a content site of a few hundred rows is well under 1 MB of JSON, built in memory and
 * written with one `put`. Rows are read in pages so no single D1 query is large.
 *
 * The CMS writes an audit row in the same transaction as each edit. Check the audit sequence
 * around the paged reads so a concurrent edit cannot mix two versions in one export.
 * Direct SQL outside the CMS still needs to run outside the backup window.
 */
export type BackupEnv = { DB: D1Database; BACKUPS: R2Bucket }

export const BACKUP_FORMAT = 1
export const KEEP_BACKUPS = 8
export const PAGE_SIZE = 500
const PREFIX = 'backups/'
/** The only keys pruning may touch. */
const BACKUP_KEY = /^backups\/(\d{4}-\d{2}-\d{2})\.json$/

export const EXCLUDED_TABLES: readonly string[] = ['admin_session', 'rate_limit']

const allTables = (Object.values(schema) as unknown[])
  .filter((v): v is SQLiteTable => is(v, SQLiteTable))
  .map((t) => getTableName(t))

/** Tables written to the backup, in schema order. */
export const BACKUP_TABLES: readonly string[] = allTables.filter((n) => !EXCLUDED_TABLES.includes(n))

export type BackupFile = {
  format: number
  exportedAt: string
  /** Name of the last applied migration (null if it cannot be read). */
  migration: string | null
  rowCounts: Record<string, number>
  excludedTables: readonly string[]
  tables: Record<string, Record<string, unknown>[]>
}

export function backupKey(now: Date): string {
  // toISOString is always UTC; it throws RangeError on an invalid Date.
  return `${PREFIX}${now.toISOString().slice(0, 10)}.json`
}

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`

/** Read a table in rowid order, `PAGE_SIZE` rows per query (keyset on rowid, so no OFFSET rescans). */
async function readTable(db: D1Database, table: string): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = []
  const stmt = db.prepare(`select rowid as "__rowid", * from ${quote(table)} where rowid > ?1 order by rowid limit ${PAGE_SIZE}`)
  let after = 0
  for (;;) {
    const { results } = await stmt.bind(after).all<Record<string, unknown>>()
    for (const row of results) {
      after = row.__rowid as number
      delete row.__rowid
      rows.push(row)
    }
    if (results.length < PAGE_SIZE) return rows
  }
}

async function lastMigration(db: D1Database): Promise<string | null> {
  try {
    const row = await db.prepare('select name from d1_migrations order by id desc limit 1').first<{ name: string }>()
    return row?.name ?? null
  } catch {
    return null
  }
}

/**
 * Keep the `KEEP_BACKUPS` newest `backups/YYYY-MM-DD.json` objects (by the date in the key); touch
 * nothing else. `justWritten` is never deleted: a manual run with an old `now` writes a key that
 * sorts below the newest 8, and pruning it would delete the backup that was just made (the bucket
 * then briefly holds KEEP_BACKUPS + 1 objects; the next normal run trims it).
 */
async function pruneBackups(bucket: R2Bucket, justWritten: string): Promise<void> {
  const keys: string[] = []
  let cursor: string | undefined
  do {
    const page = await bucket.list({ prefix: PREFIX, cursor })
    for (const o of page.objects) if (BACKUP_KEY.test(o.key)) keys.push(o.key)
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  // The date is zero-padded, so lexical order is date order.
  const stale = keys.sort().reverse().slice(KEEP_BACKUPS).filter((k) => k !== justWritten)
  for (let i = 0; i < stale.length; i += 1000) await bucket.delete(stale.slice(i, i + 1000))
}

async function readContent(db: D1Database): Promise<BackupFile['tables']> {
  const latest = db.prepare('select coalesce(max(id), 0) as id from audit_log')
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = await latest.first<number>('id')
    const tables: BackupFile['tables'] = {}
    for (const name of BACKUP_TABLES) tables[name] = await readTable(db, name)
    const after = await latest.first<number>('id')
    if (before === after) return tables
  }
  throw new Error('CMS changed during both backup attempts')
}

/**
 * Write today's (UTC) export to `backups/YYYY-MM-DD.json` in the BACKUPS bucket (a re-run the
 * same day overwrites it), then prune old ones. Any export error rejects before anything is
 * deleted; a pruning error is logged and does not fail the export.
 */
export async function exportDatabaseToR2(env: BackupEnv, now: Date): Promise<{ key: string; tables: number }> {
  const key = backupKey(now)
  const tables = await readContent(env.DB)
  const rowCounts: Record<string, number> = {}
  for (const name of BACKUP_TABLES) {
    rowCounts[name] = tables[name].length
  }
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    exportedAt: now.toISOString(),
    migration: await lastMigration(env.DB),
    rowCounts,
    excludedTables: EXCLUDED_TABLES,
    tables,
  }
  await env.BACKUPS.put(key, JSON.stringify(file), { httpMetadata: { contentType: 'application/json' } })

  try {
    await pruneBackups(env.BACKUPS, key)
  } catch (err) {
    console.error('backup prune failed', err instanceof Error ? err.name : 'unknown error')
  }
  return { key, tables: BACKUP_TABLES.length }
}
