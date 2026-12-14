import { env } from 'cloudflare:workers'
import { getTableName, is, sql } from 'drizzle-orm'
import { SQLiteTable } from 'drizzle-orm/sqlite-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetDb, testDb } from '../test/helpers'
import { BACKUP_TABLES, KEEP_BACKUPS, backupKey, exportDatabaseToR2, type BackupFile } from './backup'
import * as schema from './schema'

const db = testDb()
const NOW = new Date('2026-12-12T03:00:00Z')

async function clearBucket() {
  for (;;) {
    const page = await env.BACKUPS.list()
    if (page.objects.length === 0) return
    await env.BACKUPS.delete(page.objects.map((o) => o.key))
  }
}
const keys = async () => (await env.BACKUPS.list()).objects.map((o) => o.key).sort()
async function read(key: string): Promise<BackupFile> {
  return JSON.parse(await (await env.BACKUPS.get(key))!.text()) as BackupFile
}

beforeEach(async () => {
  await resetDb(db)
  await db.batch([db.delete(schema.adminSession), db.delete(schema.rateLimit), db.delete(schema.auditLog)])
  await clearBucket()
})

describe('exportDatabaseToR2', () => {
  it('key is backups/2026-12-12.json for 2026-12-12', async () => {
    expect(backupKey(new Date('2026-12-12T10:00:00+07:00'))).toBe('backups/2026-12-12.json')
    const res = await exportDatabaseToR2(env, NOW)
    expect(res.key).toBe('backups/2026-12-12.json')
    expect(await keys()).toEqual(['backups/2026-12-12.json'])
    const obj = await env.BACKUPS.get(res.key)
    expect(obj!.httpMetadata?.contentType).toBe('application/json')
  })

  it('uses the UTC date of now, not the local one', async () => {
    expect(backupKey(new Date('2026-12-12T23:59:59Z'))).toBe('backups/2026-12-12.json')
    expect(backupKey(new Date('2026-12-13T00:00:00Z'))).toBe('backups/2026-12-13.json')
    // 06:00 WIB on the 13th is still the 12th in UTC.
    expect(backupKey(new Date('2026-12-13T06:00:00+07:00'))).toBe('backups/2026-12-12.json')
    expect(() => backupKey(new Date('nope'))).toThrow()
  })

  it('export excludes admin_session and rate_limit', async () => {
    await db.insert(schema.adminSession).values({ idHash: 'secret-session-hash-123', email: 'a@example.com', expiresAt: Date.now() + 1000 })
    await db.insert(schema.rateLimit).values({ key: 'auth:login:203.0.113.9', windowStart: 1, count: 3 })
    const { key } = await exportDatabaseToR2(env, NOW)
    const text = await (await env.BACKUPS.get(key))!.text()
    const file = JSON.parse(text) as BackupFile
    expect(Object.keys(file.tables)).not.toContain('admin_session')
    expect(Object.keys(file.tables)).not.toContain('rate_limit')
    expect(file.excludedTables).toEqual(['admin_session', 'rate_limit'])
    expect(text).not.toContain('secret-session-hash-123')
    expect(text).not.toContain('203.0.113.9')
  })

  it('export includes all content tables', async () => {
    // Adding a table to schema.ts fails this test until it is classified here (exported or excluded).
    const classified = {
      exported: [
        'media', 'service', 'service_translation', 'fleet_item', 'fleet_item_translation', 'service_area', 'industry',
        'industry_translation', 'client', 'gallery_item', 'gallery_item_translation', 'settings', 'settings_translation',
        'about', 'about_translation', 'audit_log',
      ],
      excluded: ['admin_session', 'rate_limit'],
    }
    const inSchema = (Object.values(schema) as unknown[]).filter((v) => is(v, SQLiteTable)).map((t) => getTableName(t as never))
    expect([...inSchema].sort()).toEqual([...classified.exported, ...classified.excluded].sort())

    const { key, tables } = await exportDatabaseToR2(env, NOW)
    expect(tables).toBe(classified.exported.length)
    const file = await read(key)
    expect(Object.keys(file.tables).sort()).toEqual([...classified.exported].sort())
    expect(Object.keys(file.rowCounts).sort()).toEqual([...classified.exported].sort())
    expect([...BACKUP_TABLES].sort()).toEqual([...classified.exported].sort())
  })

  it('writes valid JSON with metadata and round-trips unicode, NULL and integers', async () => {
    const big = 1_798_000_000_000 // epoch ms
    await db.insert(schema.media).values({ key: 'media/2026/é.jpg', mime: 'image/jpeg', size: 123, width: null, height: null, createdAt: big })
    await db.insert(schema.service).values({ slug: 'jasa-angkut', status: 'published', sortOrder: 2, createdAt: big, updatedAt: big })
    await db.insert(schema.serviceTranslation).values({
      entityId: 1, locale: 'id', title: 'Angkutan 🚛 “Sungai” \u0000x', summary: null, descriptionHtml: '<p>Halo\n"dunia"</p>',
    })
    await db.insert(schema.settings).values({ id: 1, companyName: 'PT Srikandi', socialLinks: { instagram: 'https://x.test' }, updatedAt: big })
    const { key } = await exportDatabaseToR2(env, NOW)
    const file = await read(key)

    expect(file.format).toBe(1)
    expect(file.exportedAt).toBe('2026-12-12T03:00:00.000Z')
    expect(file.migration).toMatch(/^0000_/)
    expect(file.rowCounts.media).toBe(1)
    expect(file.rowCounts.service).toBe(1)
    expect(file.rowCounts.about).toBe(0)
    for (const [name, rows] of Object.entries(file.tables)) expect(file.rowCounts[name]).toBe(rows.length)

    expect(file.tables.media![0]).toEqual({ id: 1, key: 'media/2026/é.jpg', mime: 'image/jpeg', size: 123, width: null, height: null, created_at: big })
    expect(file.tables.service_translation![0]).toMatchObject({
      entity_id: 1, locale: 'id', title: 'Angkutan 🚛 “Sungai” \u0000x', summary: null, description_html: '<p>Halo\n"dunia"</p>',
    })
    expect(file.tables.service![0]).toMatchObject({ slug: 'jasa-angkut', status: 'published', sort_order: 2, created_at: big })
    // JSON columns are stored as text and exported as stored.
    expect(JSON.parse(file.tables.settings![0]!.social_links as string)).toEqual({ instagram: 'https://x.test' })
  })

  it('includes audit_log and reads tables larger than one page in rowid order', async () => {
    await db.run(sql`with recursive n(i) as (select 1 union all select i + 1 from n where i < 1203)
      insert into audit_log (actor_email, action, entity, entity_id, at) select 'a@example.com', 'update', 'service', i, i from n`)
    const { key } = await exportDatabaseToR2(env, NOW)
    const rows = (await read(key)).tables.audit_log!
    expect(rows).toHaveLength(1203)
    expect(rows.map((r) => r.at)).toEqual(Array.from({ length: 1203 }, (_, i) => i + 1))
  })

  it('retries an overlapping CMS edit and preserves the previous backup if edits continue', async () => {
    const latest = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2).mockResolvedValue(2)
    const changingDb = {
      prepare(query: string) {
        if (query.includes('max(id)')) return { first: latest }
        return env.DB.prepare(query)
      },
    } as D1Database
    const { key } = await exportDatabaseToR2({ DB: changingDb, BACKUPS: env.BACKUPS }, NOW)
    expect(latest).toHaveBeenCalledTimes(4)
    await db.insert(schema.client).values({ name: 'New client' })
    latest.mockResolvedValueOnce(2).mockResolvedValueOnce(3).mockResolvedValueOnce(3).mockResolvedValueOnce(4)
    await expect(exportDatabaseToR2({ DB: changingDb, BACKUPS: env.BACKUPS }, NOW)).rejects.toThrow('CMS changed')
    expect((await read(key)).tables.client).toEqual([])
  })

  it('a re-run on the same day overwrites the same key', async () => {
    await exportDatabaseToR2(env, new Date('2026-12-12T01:00:00Z'))
    await db.insert(schema.client).values({ name: 'Klien Baru' })
    await exportDatabaseToR2(env, new Date('2026-12-12T20:00:00Z'))
    expect(await keys()).toEqual(['backups/2026-12-12.json'])
    const file = await read('backups/2026-12-12.json')
    expect(file.exportedAt).toBe('2026-12-12T20:00:00.000Z')
    expect(file.tables.client).toHaveLength(1)
  })

  it('prunes to the 8 newest backups', async () => {
    const old = Array.from({ length: 10 }, (_, i) => `backups/2026-11-${String(i + 1).padStart(2, '0')}.json`)
    for (const k of old) await env.BACKUPS.put(k, '{}')
    // Not backups by the exact pattern: must survive.
    const others = ['media/2026/a.jpg', 'backups/notes.txt', 'backups/2026-12-1.json', 'backups/2026-11-01.json.bak', 'backups/old/2020-01-01.json', 'other/backups/2020-01-01.json']
    for (const k of others) await env.BACKUPS.put(k, 'x')

    await exportDatabaseToR2(env, NOW)

    const left = await keys()
    const backups = left.filter((k) => /^backups\/\d{4}-\d{2}-\d{2}\.json$/.test(k))
    expect(KEEP_BACKUPS).toBe(8)
    expect(backups).toEqual([...old.slice(3), 'backups/2026-12-12.json'])
    for (const k of others) expect(left).toContain(k)
  })

  it('keeps the 8 newest by the date in the key, not by upload time', async () => {
    // Uploaded last, but the oldest date.
    for (let d = 1; d <= 8; d++) await env.BACKUPS.put(`backups/2026-12-${String(d).padStart(2, '0')}.json`, '{}')
    await env.BACKUPS.put('backups/2025-01-01.json', '{}')
    await exportDatabaseToR2(env, new Date('2026-12-09T00:00:00Z'))
    expect(await keys()).toEqual(Array.from({ length: 8 }, (_, i) => `backups/2026-12-${String(i + 2).padStart(2, '0')}.json`))
  })

  it('never prunes the key it just wrote, even when it is older than the newest 8 (manual run with an old now)', async () => {
    for (let d = 1; d <= 8; d++) await env.BACKUPS.put(`backups/2026-12-${String(d).padStart(2, '0')}.json`, '{}')
    const res = await exportDatabaseToR2(env, new Date('2025-06-01T00:00:00Z'))
    expect(res.key).toBe('backups/2025-06-01.json')
    const left = await keys()
    expect(left).toContain('backups/2025-06-01.json')
    // The newest 8 stay as well: the just-written key is an extra, so 9 remain.
    expect(left).toHaveLength(KEEP_BACKUPS + 1)
    expect((await read('backups/2025-06-01.json')).exportedAt).toBe('2025-06-01T00:00:00.000Z')
  })

  it('does not fail the export when pruning fails', async () => {
    for (let d = 1; d <= 10; d++) await env.BACKUPS.put(`backups/2026-11-${String(d).padStart(2, '0')}.json`, '{}')
    const broken = {
      put: env.BACKUPS.put.bind(env.BACKUPS),
      list: env.BACKUPS.list.bind(env.BACKUPS),
      delete: async () => {
        throw new Error('r2 unavailable')
      },
    } as unknown as R2Bucket
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await exportDatabaseToR2({ DB: env.DB, BACKUPS: broken }, NOW)
    expect(res.key).toBe('backups/2026-12-12.json')
    expect(log).toHaveBeenCalledOnce()
    expect(await keys()).toContain('backups/2026-12-12.json')
    log.mockRestore()
  })

  it('a failed export rejects and deletes nothing', async () => {
    const old = Array.from({ length: 10 }, (_, i) => `backups/2026-11-${String(i + 1).padStart(2, '0')}.json`)
    for (const k of old) await env.BACKUPS.put(k, '{}')
    const brokenDb = { prepare: () => { throw new Error('d1 down') } } as unknown as D1Database
    await expect(exportDatabaseToR2({ DB: brokenDb, BACKUPS: env.BACKUPS }, NOW)).rejects.toThrow('d1 down')
    expect(await keys()).toEqual(old)

    const brokenPut = { put: async () => { throw new Error('put failed') }, list: env.BACKUPS.list.bind(env.BACKUPS), delete: vi.fn() } as unknown as R2Bucket
    await expect(exportDatabaseToR2({ DB: env.DB, BACKUPS: brokenPut }, NOW)).rejects.toThrow('put failed')
    expect(brokenPut.delete).not.toHaveBeenCalled()
    expect(await keys()).toEqual(old)
  })
})
