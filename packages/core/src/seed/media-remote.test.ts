import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { isMediaKey } from '@sbi/shared'
import { resetDb, testDb } from '../../test/helpers'
import * as t from '../schema'
import { applyContentSeed, seedContent, type SeedContent } from './content'
import { prepareAsset, type AssetFile } from './media'
import {
  buildRemotePlan,
  d1FileArgs,
  d1QueryArgs,
  parseRemoteArgs,
  parseD1Rows,
  presenceQuery,
  r2PutArgs,
  renderDryRun,
  renderSql,
  sqlText,
} from './media-remote'

const db = testDb()
const d1 = env.DB

const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff]
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))
const jpeg = (w: number, h: number, salt = 0) =>
  new Uint8Array([
    0xff, 0xd8, 0xff, 0xc0, ...be16(17), 8, ...be16(h), ...be16(w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1,
    0xff, 0xda, ...be16(12), 3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0, 0x12, salt, 0xff, 0xd9,
  ])
const png = (w: number, h: number) =>
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...be32(13), ...ascii('IHDR'), ...be32(w), ...be32(h), 8, 6, 0, 0, 0, ...be32(1), ...be32(0), ...ascii('IEND'), ...be32(0)])

/** The nine staged files with distinct bytes, like `.local-assets/`. */
const allFiles = (): AssetFile[] => [
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ name: `foto${n}`, type: 'image/jpeg', bytes: jpeg(600 + n, 400 + n, n) })),
  { name: 'logo', type: 'image/png', bytes: png(1200, 208) },
]
const prepared = (files = allFiles()) => Promise.all(files.map(prepareAsset))

describe('parseRemoteArgs', () => {
  it('is a dry run by default and needs no target', () => {
    expect(parseRemoteArgs([])).toEqual({ ok: true, options: { apply: false, bucket: undefined, database: undefined, config: undefined, assets: undefined } })
  })

  it('accepts a full apply', () => {
    const r = parseRemoteArgs(['--apply', '--bucket', 'sbi-media', '--database', 'sbi-db-poc', '--config', 'apps/web/wrangler.poc.jsonc'])
    expect(r).toEqual({ ok: true, options: { apply: true, bucket: 'sbi-media', database: 'sbi-db-poc', config: 'apps/web/wrangler.poc.jsonc', assets: undefined } })
  })

  it.each([
    [['--apply'], /--bucket/],
    [['--apply', '--bucket', 'b', '--database', 'd'], /--config/],
    [['--apply', '--bucket', 'b', '--config', 'c'], /--database/],
    [['--apply', '--database', 'd', '--config', 'c'], /--bucket/],
  ])('refuses %j without every target', (argv, message) => {
    const r = parseRemoteArgs(argv)
    expect(r.ok).toBe(false)
    expect((r as { error: string }).error).toMatch(message)
  })

  it('refuses unknown flags, a flag without a value, and a flag value that is another flag', () => {
    expect(parseRemoteArgs(['--force']).ok).toBe(false)
    expect(parseRemoteArgs(['--bucket']).ok).toBe(false)
    expect(parseRemoteArgs(['--bucket', '--apply']).ok).toBe(false)
    expect(parseRemoteArgs(['--bucket', '']).ok).toBe(false)
    expect(parseRemoteArgs(['stray']).ok).toBe(false)
  })

  it('refuses bucket or database names with anything but letters, digits, dot, dash, underscore', () => {
    expect(parseRemoteArgs(['--bucket', 'a b']).ok).toBe(false)
    expect(parseRemoteArgs(['--database', 'x;rm']).ok).toBe(false)
    expect(parseRemoteArgs(['--bucket', '../x']).ok).toBe(false)
    expect(parseRemoteArgs(['--database', '-x']).ok).toBe(false)
    expect(parseRemoteArgs(['--bucket', '.hidden']).ok).toBe(false)
    expect(parseRemoteArgs(['--bucket', '_x']).ok).toBe(false)
  })

  it('never targets the backups bucket', () => {
    const r = parseRemoteArgs(['--apply', '--bucket', 'sbi-backups', '--database', 'd', '--config', 'c'])
    expect(r.ok).toBe(false)
    expect((r as { error: string }).error).toMatch(/backups/)
  })
})

describe('keys', () => {
  it('are deterministic from the file name and bytes and are valid media keys', async () => {
    const a = await prepared()
    const b = await prepared()
    expect(a.map((x) => x.key)).toEqual(b.map((x) => x.key))
    expect(new Set(a.map((x) => x.key)).size).toBe(9)
    for (const x of a) expect(isMediaKey(x.key)).toBe(true)
  })

  it('change with the content or the name', async () => {
    const [orig] = await prepared([{ name: 'foto1', type: 'image/jpeg', bytes: jpeg(10, 10, 1) }])
    const [bytes] = await prepared([{ name: 'foto1', type: 'image/jpeg', bytes: jpeg(10, 10, 2) }])
    const [name] = await prepared([{ name: 'foto2', type: 'image/jpeg', bytes: jpeg(10, 10, 1) }])
    expect(new Set([orig!.key, bytes!.key, name!.key]).size).toBe(3)
  })
})

describe('sqlText', () => {
  it('doubles apostrophes', () => {
    expect(sqlText("Dump truck d'sungai")).toBe("'Dump truck d''sungai'")
    expect(sqlText("'; drop table media; --")).toBe("'''; drop table media; --'")
  })
  it('refuses control characters (one statement per line, no NUL)', () => {
    expect(() => sqlText('a\nb')).toThrow()
    expect(() => sqlText('a\0b')).toThrow()
  })
})

describe('buildRemotePlan', () => {
  it('uploads every asset once, with its key, size and type', async () => {
    const assets = await prepared()
    const plan = buildRemotePlan(assets)
    expect(plan.uploads).toHaveLength(9)
    expect(plan.uploads.find((u) => u.name === 'logo')).toMatchObject({ mime: 'image/png', size: assets.find((a) => a.name === 'logo')!.size })
  })

  it('generates only additive SQL: no delete, drop, replace, truncate, pragma or transaction', async () => {
    const sql = renderSql(buildRemotePlan(await prepared()))
    expect(sql).not.toMatch(/\b(delete|drop|replace|truncate|pragma|begin|commit|alter)\b/i)
    for (const line of sql.trim().split('\n')) expect(line).toMatch(/^(INSERT INTO|UPDATE) /)
  })

  it('guards every media insert with NOT EXISTS on the key', async () => {
    const plan = buildRemotePlan(await prepared())
    const inserts = plan.statements.filter((s) => s.startsWith('INSERT INTO media '))
    expect(inserts).toHaveLength(9)
    for (const s of inserts) expect(s).toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM media WHERE key = '[^']+'\);$/)
  })

  it('guards every link update with "column IS NULL"', async () => {
    const plan = buildRemotePlan(await prepared())
    const updates = plan.statements.filter((s) => s.startsWith('UPDATE '))
    // logo + 3 services + 2 fleet items
    expect(updates).toHaveLength(6)
    for (const s of updates) expect(s).toMatch(/_media_id IS NULL/)
    expect(plan.links.map((l) => l.target)).toEqual([
      'settings logo',
      'service ekspedisi-dan-pengangkutan',
      'service sewa-truk-dan-armada-angkutan',
      'service sewa-tongkang-dan-transportasi-sungai',
      "fleet_item Dump Truck LGMG MT50",
      'fleet_item Tongkang',
    ])
  })

  it('creates the five gallery items only while the gallery is empty', async () => {
    const plan = buildRemotePlan(await prepared())
    expect(plan.gallery.map((g) => g.asset)).toEqual(['foto1', 'foto2', 'foto3', 'foto6', 'foto8'])
    const insert = plan.statements.find((s) => s.startsWith('INSERT INTO gallery_item ('))!
    expect(insert).toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM gallery_item\);$/)
  })

  it('quotes an apostrophe in a seeded value', async () => {
    const content = structuredClone(seedContent) as SeedContent
    content.services[0]!.slug = "o'brien"
    content.gallery[0]!.translations.en.caption = "Kapal d'tunda"
    const sql = renderSql(buildRemotePlan(await prepared(), content))
    expect(sql).toContain("slug = 'o''brien'")
    expect(sql).toContain("'Kapal d''tunda'")
    expect(sql).not.toContain("slug = 'o'brien'")
  })

  it('skips links and gallery items whose file is missing, and reports them', async () => {
    const files = allFiles().filter((f) => f.name !== 'foto3' && f.name !== 'logo')
    const plan = buildRemotePlan(await prepared(files))
    expect(plan.uploads).toHaveLength(7)
    expect(plan.gallery.map((g) => g.asset)).toEqual(['foto1', 'foto2', 'foto6', 'foto8'])
    expect(plan.skipped.sort()).toEqual(['gallery foto3 (foto3)', 'settings logo (logo)', 'service ekspedisi-dan-pengangkutan (foto3)'].sort())
  })

  it('ignores files that are not seed assets', async () => {
    const files = [...allFiles(), { name: 'extra', type: 'image/jpeg', bytes: jpeg(9, 9, 99) }]
    const plan = buildRemotePlan(await prepared(files))
    expect(plan.uploads).toHaveLength(9)
    expect(plan.ignored).toEqual(['extra'])
  })
})

describe('renderDryRun', () => {
  it('lists each object with key and size, the rows and links, and says nothing was touched', async () => {
    const assets = await prepared()
    const plan = buildRemotePlan(assets)
    const out = renderDryRun(plan, { bucket: undefined, database: undefined, config: undefined })
    expect(out).toMatch(/DRY RUN/)
    for (const a of assets) expect(out).toContain(`${a.key}  ${a.size} bytes`)
    expect(out).toMatch(/9 media rows/)
    expect(out).toContain('service ekspedisi-dan-pengangkutan')
    expect(out).toMatch(/gallery_item/)
    expect(out).toMatch(/Nothing was uploaded or changed/)
    expect(out).toMatch(/--apply --bucket <name> --database <name> --config <path>/)
  })
})

describe('wrangler argument builders', () => {
  it('r2 put: args array, remote, bucket/key path, type and cache headers', () => {
    expect(r2PutArgs({ bucket: 'sbi-media', key: 'media/2026/x.jpg', file: '/tmp/f.jpeg', mime: 'image/jpeg', config: '/c.jsonc' })).toEqual([
      'r2', 'object', 'put', 'sbi-media/media/2026/x.jpg',
      '--file', '/tmp/f.jpeg',
      '--content-type', 'image/jpeg',
      '--content-disposition', 'inline',
      '--cache-control', 'public, max-age=31536000, immutable',
      '--remote', '--config', '/c.jsonc',
    ])
  })
  it('d1 file and query: remote, never local', () => {
    expect(d1FileArgs({ database: 'db', file: '/tmp/s.sql', config: '/c.jsonc' })).toEqual(['d1', 'execute', 'db', '--remote', '--yes', '--file', '/tmp/s.sql', '--config', '/c.jsonc'])
    expect(d1QueryArgs({ database: 'db', command: 'select 1', config: '/c.jsonc' })).toEqual(['d1', 'execute', 'db', '--remote', '--json', '--command', 'select 1', '--config', '/c.jsonc'])
  })
  it('the presence query is a read-only select with quoted keys', () => {
    expect(presenceQuery(["media/2026/a.jpg", "b'c"])).toBe("SELECT key FROM media WHERE key IN ('media/2026/a.jpg', 'b''c')")
  })
})

describe('parseD1Rows', () => {
  it('reads the rows of the first result set, ignoring text before the JSON', () => {
    expect(parseD1Rows('noise\n[{"results":[{"key":"a"},{"key":"b"}],"success":true}]')).toEqual([{ key: 'a' }, { key: 'b' }])
    expect(parseD1Rows('[{"results":[],"success":true}]')).toEqual([])
    expect(() => parseD1Rows('nothing')).toThrow()
  })
})

// ------------------------------------------------------------------ the generated SQL on a scratch D1

async function snapshot() {
  const tables = ['media', 'audit_log', 'settings', 'service', 'fleet_item', 'gallery_item', 'gallery_item_translation', 'client', 'about']
  const out: Record<string, unknown[]> = {}
  for (const name of tables) out[name] = (await d1.prepare(`SELECT * FROM ${name} ORDER BY 1, 2`).all()).results
  return out
}

describe('the generated SQL on a locally seeded scratch D1', () => {
  beforeEach(async () => {
    await resetDb(db)
    await applyContentSeed(db, {}) // what the remote has: text only, no photos
    await d1.prepare('DELETE FROM audit_log').run() // count only what the media seed adds
  })

  it('creates the media rows and links, and a second run changes nothing', async () => {
    const assets = await prepared()
    const sql = renderSql(buildRemotePlan(assets))
    await d1.exec(sql)

    const media = await db.select().from(t.media)
    expect(media.map((m) => m.key).sort()).toEqual(assets.map((a) => a.key).sort())
    const idOf = (name: string) => media.find((m) => m.key === assets.find((a) => a.name === name)!.key)!.id
    expect(media.find((m) => m.id === idOf('foto1'))).toMatchObject({ mime: 'image/jpeg', width: 601, height: 401 })

    const services = await db.select().from(t.service)
    expect(services.find((s) => s.slug === 'ekspedisi-dan-pengangkutan')!.photoMediaId).toBe(idOf('foto3'))
    expect(services.find((s) => s.slug === 'sewa-truk-dan-armada-angkutan')!.photoMediaId).toBe(idOf('foto5'))
    expect(services.find((s) => s.slug === 'sewa-tongkang-dan-transportasi-sungai')!.photoMediaId).toBe(idOf('foto7'))
    const fleet = await db.select().from(t.fleetItem)
    expect(fleet.find((f) => f.name === 'Dump Truck LGMG MT50')!.photoMediaId).toBe(idOf('foto5'))
    expect(fleet.find((f) => f.name === 'Tongkang')!.photoMediaId).toBe(idOf('foto4'))
    expect((await db.select().from(t.settings))[0]!.logoMediaId).toBe(idOf('logo'))

    const gallery = await db.select().from(t.galleryItem)
    expect(gallery.map((g) => g.mediaId).sort()).toEqual(['foto1', 'foto2', 'foto3', 'foto6', 'foto8'].map(idOf).sort())
    expect(gallery.every((g) => g.status === 'draft' && g.category === 'fleet')).toBe(true)
    expect(gallery.map((g) => g.sortOrder).sort()).toEqual([0, 1, 2, 3, 4])
    const tr = await db.select().from(t.galleryItemTranslation)
    expect(tr).toHaveLength(10)
    expect(tr.find((x) => x.entityId === gallery.find((g) => g.mediaId === idOf('foto8'))!.id && x.locale === 'id')).toMatchObject({ caption: 'Kapal tunda dan tongkang' })

    // One audit row per new media row, per gallery item, per link.
    const audit = await d1.prepare("SELECT action, entity, count(*) AS n FROM audit_log WHERE actor_email = 'seed@content.local' GROUP BY 1, 2").all<{ action: string; entity: string; n: number }>()
    const count = (action: string, entity: string) => audit.results.find((r) => r.action === action && r.entity === entity)?.n
    expect(count('upload', 'media')).toBe(9)
    expect(count('create', 'gallery_item')).toBe(5)
    expect(count('update', 'service')).toBe(3)
    expect(count('update', 'fleet_item')).toBe(2)
    expect(count('update', 'settings')).toBe(1)

    const before = await snapshot()
    await d1.exec(sql)
    expect(await snapshot()).toEqual(before)
  })

  it('never overwrites a photo or a logo the owner already set', async () => {
    const assets = await prepared()
    const own = await db.insert(t.media).values({ key: 'media/2026/00000000-0000-4000-8000-000000000001.jpg', mime: 'image/jpeg', size: 1 }).returning()
    const ownId = own[0]!.id
    await d1.prepare('UPDATE service SET photo_media_id = ? WHERE slug = ?').bind(ownId, 'ekspedisi-dan-pengangkutan').run()
    await d1.prepare('UPDATE settings SET logo_media_id = ?').bind(ownId).run()

    await d1.exec(renderSql(buildRemotePlan(assets)))

    const services = await db.select().from(t.service)
    expect(services.find((s) => s.slug === 'ekspedisi-dan-pengangkutan')!.photoMediaId).toBe(ownId)
    expect((await db.select().from(t.settings))[0]!.logoMediaId).toBe(ownId)
    // the rest were still linked
    expect(services.find((s) => s.slug === 'sewa-truk-dan-armada-angkutan')!.photoMediaId).not.toBeNull()
  })

  it('leaves a gallery the owner already has alone', async () => {
    const assets = await prepared()
    const own = await db.insert(t.media).values({ key: 'media/2026/00000000-0000-4000-8000-000000000002.jpg', mime: 'image/jpeg', size: 1 }).returning()
    await db.insert(t.galleryItem).values({ mediaId: own[0]!.id, status: 'published', sortOrder: 0 })

    await d1.exec(renderSql(buildRemotePlan(assets)))

    const gallery = await db.select().from(t.galleryItem)
    expect(gallery).toHaveLength(1)
    expect(gallery[0]!.mediaId).toBe(own[0]!.id)
  })

  it('does not delete or alter anything else: text content and statuses are untouched', async () => {
    await d1.prepare("UPDATE service SET status = 'published'").run()
    const textBefore = (await d1.prepare('SELECT * FROM service_translation ORDER BY 1, 2').all()).results
    await d1.exec(renderSql(buildRemotePlan(await prepared())))
    expect((await d1.prepare('SELECT * FROM service_translation ORDER BY 1, 2').all()).results).toEqual(textBefore)
    expect((await db.select().from(t.service)).every((s) => s.status === 'published')).toBe(true)
    expect(await db.select().from(t.client)).toHaveLength(seedContent.clients.length)
  })

  it('keeps a media row that is already present (no duplicate)', async () => {
    const assets = await prepared()
    await db.insert(t.media).values({ key: assets[0]!.key, mime: 'image/jpeg', size: assets[0]!.size })
    await d1.exec(renderSql(buildRemotePlan(assets)))
    expect(await db.select().from(t.media)).toHaveLength(9)
  })
})
