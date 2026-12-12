import { asc, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetDb, testDb } from '../test/helpers'
import { createMediaService, mediaReferences } from './media-service'
import * as schema from './schema'

const ACTOR = 'admin@example.com'
const db = testDb()
const svc = createMediaService(db)

let n = 0
const key = () => `media/2026/00000000-0000-4000-8000-${String(++n).padStart(12, '0')}.jpg`
const upload = (over: Partial<{ key: string; width: number | null; height: number | null }> = {}) =>
  svc.create({ key: key(), mime: 'image/jpeg', size: 1234, width: 640, height: 480, ...over }, ACTOR)

beforeEach(async () => {
  await resetDb(db)
  await db.delete(schema.auditLog)
})

describe('mediaReferences', () => {
  it('covers every column in the schema that references media.id', () => {
    const names = mediaReferences.map((r) => `${r.tableName}.${r.columnName}`).sort()
    expect(names).toEqual(
      [
        'about.photo_media_id',
        'client.logo_media_id',
        'fleet_item.photo_media_id',
        'gallery_item.media_id',
        'service.photo_media_id',
        'settings.logo_media_id',
        'settings.og_media_id',
      ].sort(),
    )
  })
})

describe('createMediaService', () => {
  it('create inserts the row and an upload audit entry in one go', async () => {
    const item = await upload({ key: 'media/2026/0f8fad5b-d9cb-469f-a165-70867728950e.jpg' })
    expect(item).toMatchObject({ key: 'media/2026/0f8fad5b-d9cb-469f-a165-70867728950e.jpg', mime: 'image/jpeg', size: 1234, width: 640, height: 480 })
    const audit = await db.select().from(schema.auditLog)
    expect(audit).toEqual([expect.objectContaining({ actorEmail: ACTOR, action: 'upload', entity: 'media', entityId: String(item.id) })])
  })

  it('create with a duplicate key fails and writes no audit entry', async () => {
    const k = key()
    await upload({ key: k })
    await expect(upload({ key: k })).rejects.toThrow()
    expect(await db.select().from(schema.media)).toHaveLength(1)
    expect(await db.select().from(schema.auditLog)).toHaveLength(1)
  })

  it('list is newest first and flags media in use', async () => {
    const a = await upload()
    const b = await upload()
    await db.insert(schema.client).values({ name: 'PT Contoh', logoMediaId: a.id })
    const items = await svc.list()
    expect(items.map((i) => [i.id, i.inUse])).toEqual([
      [b.id, false],
      [a.id, true],
    ])
  })

  it('remove deletes an unused row, audits it and returns its key', async () => {
    const a = await upload()
    await db.delete(schema.auditLog)
    expect(await svc.remove(a.id, ACTOR)).toEqual({ status: 'deleted', key: a.key })
    expect(await db.select().from(schema.media)).toHaveLength(0)
    expect(await db.select().from(schema.auditLog)).toEqual([
      expect.objectContaining({ actorEmail: ACTOR, action: 'delete', entity: 'media', entityId: String(a.id) }),
    ])
  })

  it('remove deletes only that row, even when other media are in use', async () => {
    const used = await upload()
    const other = await upload()
    const target = await upload()
    await db.insert(schema.fleetItem).values({ name: 'Tug', photoMediaId: used.id })
    expect(await svc.remove(target.id, ACTOR)).toEqual({ status: 'deleted', key: target.key })
    expect((await db.select().from(schema.media)).map((m) => m.id).sort()).toEqual([used.id, other.id].sort())
  })

  it('remove of an unknown id → not_found, nothing audited', async () => {
    expect(await svc.remove(999_999, ACTOR)).toEqual({ status: 'not_found' })
    expect(await db.select().from(schema.auditLog)).toHaveLength(0)
  })

  it('remove refuses media referenced from any table, and audits nothing', async () => {
    const refs: [string, (id: number) => Promise<unknown>][] = [
      ['service', (id) => db.insert(schema.service).values({ slug: `s-${id}`, photoMediaId: id })],
      ['fleet', (id) => db.insert(schema.fleetItem).values({ name: 'Tug', photoMediaId: id })],
      ['client', (id) => db.insert(schema.client).values({ name: 'PT', logoMediaId: id })],
      ['gallery', (id) => db.insert(schema.galleryItem).values({ mediaId: id })],
      ['settings.logo', (id) => db.insert(schema.settings).values({ id: 1, logoMediaId: id })],
      ['settings.og', (id) => db.insert(schema.settings).values({ id: 1, ogMediaId: id })],
      ['about', (id) => db.insert(schema.about).values({ id: 1, photoMediaId: id })],
    ]
    for (const [name, attach] of refs) {
      await resetDb(db)
      await db.delete(schema.auditLog)
      const bystander = await upload()
      const m = await upload()
      await attach(m.id)
      await db.delete(schema.auditLog)
      expect(await svc.remove(m.id, ACTOR), name).toEqual({ status: 'in_use' })
      expect(await db.select().from(schema.media).where(eq(schema.media.id, m.id)), name).toHaveLength(1)
      expect(await db.select().from(schema.media).where(eq(schema.media.id, bystander.id)), name).toHaveLength(1)
      expect(await db.select().from(schema.auditLog), name).toHaveLength(0)
      // Nothing was cascaded or nulled either.
      expect((await db.select().from(schema.about).orderBy(asc(schema.about.id))).length + (await db.select().from(schema.galleryItem)).length +
        (await db.select().from(schema.service)).length + (await db.select().from(schema.fleetItem)).length +
        (await db.select().from(schema.client)).length + (await db.select().from(schema.settings)).length, name).toBe(1)
    }
  })
})
