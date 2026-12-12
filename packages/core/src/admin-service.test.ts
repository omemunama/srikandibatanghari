import { asc, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { testDb, resetDb } from '../test/helpers'
import { NotFoundError, ValidationError, createAdminService } from './admin-service'
import { createPublicService } from './public-service'
import * as schema from './schema'

const ACTOR = 'admin@example.com'

const service = (over: Record<string, unknown> = {}) => ({
  status: 'draft',
  slug: 'sewa-tongkang',
  translations: { id: { title: 'Sewa Tongkang', summary: 'Ringkas' } },
  ...over,
})

async function fieldsOf(promise: Promise<unknown>): Promise<Record<string, string>> {
  try {
    await promise
  } catch (e) {
    if (e instanceof ValidationError) return e.fields
    throw e
  }
  throw new Error('expected a ValidationError')
}

describe('createAdminService', () => {
  const db = testDb()
  const svc = createAdminService(db, 'services')

  beforeEach(async () => {
    await resetDb(db)
    await db.delete(schema.auditLog)
  })

  describe('validation', () => {
    it('create service rejects empty id title', async () => {
      const fields = await fieldsOf(
        svc.create(service({ status: 'published', translations: { id: { title: '   ' } } }), ACTOR),
      )
      expect(fields).toHaveProperty(['translations.id.title'])
      expect(await db.select().from(schema.service)).toHaveLength(0)
    })

    it('publishing item with empty id title is rejected', async () => {
      const draft = await svc.create(service({ translations: { id: { title: 'Awal' } } }), ACTOR)
      const fields = await fieldsOf(
        svc.update(draft.id, service({ status: 'published', translations: { id: { title: '' } } }), ACTOR),
      )
      expect(fields).toHaveProperty(['translations.id.title'])
      const [row] = await db.select().from(schema.service)
      expect(row!.status).toBe('draft')
    })

    it('a draft may be saved with empty texts', async () => {
      const item = await svc.create(service({ translations: { id: {} } }), ACTOR)
      expect(item.status).toBe('draft')
      expect((item.translations as any).id.title).toBeNull()
    })

    it('en translation is optional', async () => {
      const item = await svc.create(service(), ACTOR)
      expect((item.translations as any).en).toBeNull()
      expect(await db.select().from(schema.serviceTranslation)).toHaveLength(1)
    })

    it('stores an en translation when given, and keeps it when en is omitted on update', async () => {
      const item = await svc.create(service({ translations: { id: { title: 'A' }, en: { title: 'Barge rental' } } }), ACTOR)
      expect((item.translations as any).en.title).toBe('Barge rental')
      const updated = await svc.update(item.id, service({ translations: { id: { title: 'B' } } }), ACTOR)
      expect((updated.translations as any).id.title).toBe('B')
      expect((updated.translations as any).en.title).toBe('Barge rental')
    })

    it('en: null (or an all-empty en) removes the en row', async () => {
      const item = await svc.create(service({ translations: { id: { title: 'A' }, en: { title: 'X' } } }), ACTOR)
      await svc.update(item.id, service({ translations: { id: { title: 'A' }, en: null } }), ACTOR)
      expect(await db.select().from(schema.serviceTranslation)).toHaveLength(1)
      await svc.update(item.id, service({ translations: { id: { title: 'A' }, en: { title: 'Y' } } }), ACTOR)
      expect(await db.select().from(schema.serviceTranslation)).toHaveLength(2)
      await svc.update(item.id, service({ translations: { id: { title: 'A' }, en: { title: '  ' } } }), ACTOR)
      expect(await db.select().from(schema.serviceTranslation)).toHaveLength(1)
    })

    it("slug 'Sewa Tongkang!' rejected and 'sewa-tongkang' accepted", async () => {
      expect(await fieldsOf(svc.create(service({ slug: 'Sewa Tongkang!' }), ACTOR))).toHaveProperty('slug')
      const ok = await svc.create(service({ slug: 'sewa-tongkang' }), ACTOR)
      expect(ok.slug).toBe('sewa-tongkang')
    })

    it.each(['-a', 'a-', 'a--b', 'A', 'a_b', 'a b', '', 'a'.repeat(81)])('rejects slug %j', async (slug) => {
      expect(await fieldsOf(svc.create(service({ slug }), ACTOR))).toHaveProperty('slug')
    })

    it('accepts a slug of exactly 80 characters', async () => {
      const slug = 'a'.repeat(80)
      expect((await svc.create(service({ slug }), ACTOR)).slug).toBe(slug)
    })

    it('duplicate slug rejected with a field error, on create and on update', async () => {
      const a = await svc.create(service({ slug: 'a' }), ACTOR)
      const b = await svc.create(service({ slug: 'b' }), ACTOR)
      expect(await fieldsOf(svc.create(service({ slug: 'a' }), ACTOR))).toHaveProperty('slug')
      expect(await fieldsOf(svc.update(b.id, service({ slug: 'a' }), ACTOR))).toHaveProperty('slug')
      // keeping its own slug is fine
      expect((await svc.update(a.id, service({ slug: 'a' }), ACTOR)).slug).toBe('a')
    })

    it('a slug race (UNIQUE failure inside the batch) is still a field error', async () => {
      await svc.create(service({ slug: 'taken' }), ACTOR)
      // Simulate the lost race: the pre-check passes, the INSERT then hits UNIQUE.
      const racing = createAdminService(
        new Proxy(db, {
          get(target, prop, receiver) {
            if (prop === 'select') {
              return () => ({
                from: () => ({ where: () => ({ limit: async () => [] }) }),
              })
            }
            return Reflect.get(target, prop, receiver)
          },
        }) as typeof db,
        'services',
      )
      expect(await fieldsOf(racing.create(service({ slug: 'taken' }), ACTOR))).toHaveProperty('slug')
      expect(await db.select().from(schema.service)).toHaveLength(1)
      expect(await db.select().from(schema.auditLog)).toHaveLength(1)
    })

    it('rejects a bad status, over-long texts and a non-object input', async () => {
      expect(await fieldsOf(svc.create(service({ status: 'archived' }), ACTOR))).toHaveProperty('status')
      expect(await fieldsOf(svc.create(service({ status: undefined }), ACTOR))).toHaveProperty('status')
      expect(
        await fieldsOf(svc.create(service({ translations: { id: { title: 'x'.repeat(201) } } }), ACTOR)),
      ).toHaveProperty(['translations.id.title'])
      expect(
        await fieldsOf(svc.create(service({ translations: { id: { summary: 'x'.repeat(501) } } }), ACTOR)),
      ).toHaveProperty(['translations.id.summary'])
      expect(await fieldsOf(svc.create(null, ACTOR))).toHaveProperty('_')
      expect(await fieldsOf(svc.create([], ACTOR))).toHaveProperty('_')
      expect(await fieldsOf(svc.create(service({ translations: undefined }), ACTOR))).toHaveProperty('translations')
      expect(await fieldsOf(svc.create(service({ photoMediaId: 'x' }), ACTOR))).toHaveProperty('photoMediaId')
    })

    it('caps descriptionHtml at 100,000 characters before sanitising', async () => {
      const big = 'a'.repeat(100_001)
      const fields = await fieldsOf(svc.create(service({ translations: { id: { descriptionHtml: big } } }), ACTOR))
      expect(fields).toHaveProperty(['translations.id.descriptionHtml'])
      const fieldsEn = await fieldsOf(
        svc.create(service({ translations: { id: {}, en: { descriptionHtml: big } } }), ACTOR),
      )
      expect(fieldsEn).toHaveProperty(['translations.en.descriptionHtml'])
      const ok = await svc.create(service({ translations: { id: { descriptionHtml: 'a'.repeat(100_000) } } }), ACTOR)
      expect(ok.id).toBeGreaterThan(0)
    })

    it('rejects a photoMediaId that does not exist', async () => {
      expect(await fieldsOf(svc.create(service({ photoMediaId: 9999 }), ACTOR))).toHaveProperty('photoMediaId')
      const [m] = await db.insert(schema.media).values({ key: 'k1', mime: 'image/webp', size: 1 }).returning()
      expect((await svc.create(service({ photoMediaId: m!.id }), ACTOR)).photoMediaId).toBe(m!.id)
    })
  })

  describe('rich text', () => {
    it('descriptionHtml is sanitized on save', async () => {
      const item = await svc.create(
        service({
          translations: {
            id: { descriptionHtml: '<p onclick="x()">Halo <script>alert(1)</script><strong>dunia</strong></p>' },
            en: { descriptionHtml: '<p>Hi<img src=x onerror=alert(1)></p><a href="javascript:alert(1)">z</a>' },
          },
        }),
        ACTOR,
      )
      const rows = await db.select().from(schema.serviceTranslation).orderBy(asc(schema.serviceTranslation.locale))
      const html = rows.map((r) => r.descriptionHtml).join('|')
      expect(html).not.toMatch(/script|onclick|onerror|javascript:|<img/i)
      expect(rows.find((r) => r.locale === 'id')!.descriptionHtml).toBe('<p>Halo <strong>dunia</strong></p>')
      expect((item.translations as any).id.descriptionHtml).toBe('<p>Halo <strong>dunia</strong></p>')
      // update path too
      await svc.update(item.id, service({ translations: { id: { descriptionHtml: '<p>x</p><script>y</script>' } } }), ACTOR)
      const [after] = await db.select().from(schema.serviceTranslation).where(eq(schema.serviceTranslation.locale, 'id'))
      expect(after!.descriptionHtml).toBe('<p>x</p>')
    })
  })

  describe('reads', () => {
    it('ignores id, sortOrder and timestamps sent in the input', async () => {
      const item = await svc.create(service({ id: 77, sortOrder: 50, createdAt: 1, updatedAt: 1, bogus: 'x' }), ACTOR)
      expect(item.id).not.toBe(77)
      expect(item.sortOrder).toBe(0)
      expect(item.createdAt).toBeGreaterThan(1)
      expect(item).not.toHaveProperty('bogus')
    })

    it('get returns null for an unknown id; list is ordered by sortOrder', async () => {
      expect(await svc.get(12345)).toBeNull()
      const a = await svc.create(service({ slug: 'a' }), ACTOR)
      const b = await svc.create(service({ slug: 'b' }), ACTOR)
      expect((await svc.list()).map((i) => i.id)).toEqual([a.id, b.id])
      expect((await svc.get(b.id))!.slug).toBe('b')
      expect(a.sortOrder).toBe(0)
      expect(b.sortOrder).toBe(1)
    })
  })

  describe('update and remove', () => {
    it('update and remove 404 on an unknown id', async () => {
      await expect(svc.update(999, service(), ACTOR)).rejects.toBeInstanceOf(NotFoundError)
      await expect(svc.remove(999, ACTOR)).rejects.toBeInstanceOf(NotFoundError)
      expect(await db.select().from(schema.auditLog)).toHaveLength(0)
    })

    it('update replaces the stored fields and bumps updatedAt', async () => {
      const item = await svc.create(service(), ACTOR)
      await new Promise((r) => setTimeout(r, 5))
      const updated = await svc.update(item.id, service({ slug: 'baru', translations: { id: { title: 'Baru' } } }), ACTOR)
      expect(updated.slug).toBe('baru')
      expect((updated.translations as any).id.title).toBe('Baru')
      expect((updated.translations as any).id.summary).toBeNull()
      expect(updated.updatedAt).toBeGreaterThan(item.updatedAt)
      expect(updated.createdAt).toBe(item.createdAt)
    })

    it('remove deletes the item and its translations', async () => {
      const item = await svc.create(service({ translations: { id: { title: 'A' }, en: { title: 'B' } } }), ACTOR)
      expect(await db.select().from(schema.serviceTranslation)).toHaveLength(2)
      await svc.remove(item.id, ACTOR)
      expect(await db.select().from(schema.service)).toHaveLength(0)
      expect(await db.select().from(schema.serviceTranslation)).toHaveLength(0)
      expect(await svc.get(item.id)).toBeNull()
    })
  })

  describe('reorder', () => {
    const make = async (n: number) => {
      const ids: number[] = []
      for (let i = 0; i < n; i++) ids.push((await svc.create(service({ slug: `s-${i}` }), ACTOR)).id)
      return ids
    }
    const order = async () =>
      (await db.select().from(schema.service).orderBy(asc(schema.service.sortOrder))).map((r) => [r.id, r.sortOrder])

    it('reorder rewrites sortOrder to consecutive 0..n-1', async () => {
      const [a, b, c] = await make(3)
      await svc.reorder([c!, a!, b!], ACTOR)
      expect(await order()).toEqual([[c, 0], [a, 1], [b, 2]])
      expect((await svc.list()).map((i) => i.id)).toEqual([c, a, b])
    })

    it('remove then reorder leaves no gaps', async () => {
      const [a, b, c, d] = await make(4)
      await svc.remove(b!, ACTOR)
      await svc.reorder([d!, a!, c!], ACTOR)
      expect((await order()).map(([, s]) => s)).toEqual([0, 1, 2])
    })

    it('rejects duplicate, unknown, missing and non-integer ids without changing anything', async () => {
      const [a, b, c] = await make(3)
      const before = await order()
      for (const ids of [[a, a, b, c], [a, b, 9999], [a, b], [a, b, c, 9999], [a, b, c, 0], [a, b, -1], [a, b, 1.5], [a, b, 'x'], 'nope', null]) {
        expect(await fieldsOf(svc.reorder(ids as never, ACTOR))).toHaveProperty('ids')
      }
      expect(await order()).toEqual(before)
    })

    it('reorder of an empty set is a no-op that accepts []', async () => {
      await svc.reorder([], ACTOR)
    })

    it('handles a long list in one statement', async () => {
      const rows = Array.from({ length: 150 }, (_, i) => ({ slug: `g${i}`, sortOrder: i }))
      const inserted = []
      for (let i = 0; i < rows.length; i += 20) inserted.push(...(await db.insert(schema.service).values(rows.slice(i, i + 20)).returning()))
      const ids = inserted.map((r) => r.id).reverse()
      await svc.reorder(ids, ACTOR)
      expect((await svc.list()).map((i) => i.id)).toEqual(ids)
    })
  })

  describe('audit', () => {
    const actions = async () =>
      (await db.select().from(schema.auditLog).orderBy(asc(schema.auditLog.id))).map((r) => [r.action, r.entity, r.entityId, r.actorEmail])

    it('every mutation writes an audit row', async () => {
      const a = await svc.create(service({ slug: 'a' }), ACTOR)
      const b = await svc.create(service({ slug: 'b' }), ACTOR)
      await svc.update(a.id, service({ slug: 'a', translations: { id: { title: 'Ubah' } } }), 'second@example.com')
      await svc.reorder([b.id, a.id], ACTOR)
      await svc.remove(a.id, ACTOR)
      expect(await actions()).toEqual([
        ['create', 'service', String(a.id), ACTOR],
        ['create', 'service', String(b.id), ACTOR],
        ['update', 'service', String(a.id), 'second@example.com'],
        ['update', 'service', 'reorder', ACTOR],
        ['delete', 'service', String(a.id), ACTOR],
      ])
    })

    it('records publish and unpublish on status transitions', async () => {
      const a = await svc.create(service(), ACTOR)
      await svc.update(a.id, service({ status: 'published' }), ACTOR)
      await svc.update(a.id, service({ status: 'published', slug: 'sewa-tongkang' }), ACTOR)
      await svc.update(a.id, service({ status: 'draft' }), ACTOR)
      expect((await actions()).map((r) => r[0])).toEqual(['create', 'publish', 'update', 'unpublish'])
    })

    it('a rejected mutation writes no audit row and changes nothing', async () => {
      await fieldsOf(svc.create(service({ slug: 'BAD' }), ACTOR))
      await expect(svc.remove(42, ACTOR)).rejects.toBeInstanceOf(NotFoundError)
      expect(await actions()).toEqual([])
    })
  })

  describe('public visibility', () => {
    it('saving a published item is immediately visible to createPublicService.listServices', async () => {
      const pub = createPublicService(db)
      const item = await svc.create(service({ status: 'draft' }), ACTOR)
      expect(await pub.listServices('id')).toHaveLength(0)

      await svc.update(item.id, service({ status: 'published', translations: { id: { title: 'Tayang' }, en: { title: 'Live' } } }), ACTOR)
      const [id] = await pub.listServices('id')
      expect(id).toMatchObject({ slug: 'sewa-tongkang', title: 'Tayang' })
      expect((await pub.listServices('en'))[0]!.title).toBe('Live')

      await svc.update(item.id, service({ status: 'published', translations: { id: { title: 'Diubah' } } }), ACTOR)
      expect((await pub.listServices('id'))[0]!.title).toBe('Diubah')

      await svc.update(item.id, service({ status: 'draft' }), ACTOR)
      expect(await pub.listServices('id')).toHaveLength(0)
    })
  })
})

describe('other list kinds', () => {
  const db = testDb()
  beforeEach(async () => {
    await resetDb(db)
    await db.delete(schema.auditLog)
  })

  it('fleet: validates category and name, stores specs per locale', async () => {
    const svc = createAdminService(db, 'fleet')
    expect(await fieldsOf(svc.create({ status: 'draft', category: 'rocket', name: 'X', translations: { id: {} } }, ACTOR))).toHaveProperty('category')
    expect(await fieldsOf(svc.create({ status: 'draft', category: 'barge', name: '  ', translations: { id: {} } }, ACTOR))).toHaveProperty('name')
    expect(await fieldsOf(svc.create({ status: 'draft', category: 'barge', name: 'X', quantity: -1, translations: { id: {} } }, ACTOR))).toHaveProperty('quantity')
    const item = await svc.create(
      { status: 'published', category: 'barge', name: 'Tongkang 300ft', quantity: 4, translations: { id: { specs: '300 feet' }, en: { specs: '300 ft' } } },
      ACTOR,
    )
    expect(item).toMatchObject({ category: 'barge', name: 'Tongkang 300ft', quantity: 4 })
    const view = await createPublicService(db).listFleet('en')
    expect(view[0]).toMatchObject({ name: 'Tongkang 300ft', specs: '300 ft' })
  })

  it('areas: no translations; kind enum is enforced', async () => {
    const svc = createAdminService(db, 'areas')
    expect(await fieldsOf(svc.create({ status: 'draft', name: 'Jakarta', kind: 'airport' }, ACTOR))).toHaveProperty('kind')
    const item = await svc.create({ status: 'published', name: 'Jakarta', province: 'DKI Jakarta', kind: 'city' }, ACTOR)
    expect(item).toMatchObject({ name: 'Jakarta', province: 'DKI Jakarta', kind: 'city', status: 'published' })
    expect(item).not.toHaveProperty('translations')
  })

  it('industries: needs an Indonesian name to publish', async () => {
    const svc = createAdminService(db, 'industries')
    expect(await fieldsOf(svc.create({ status: 'published', translations: { id: { description: 'x' } } }, ACTOR))).toHaveProperty(['translations.id.name'])
    const item = await svc.create({ status: 'published', icon: 'pickaxe', translations: { id: { name: 'Pertambangan' }, en: { name: 'Mining' } } }, ACTOR)
    expect(item.icon).toBe('pickaxe')
  })

  it('clients: status hides or shows; logo is optional and must exist when given', async () => {
    const svc = createAdminService(db, 'clients')
    expect(await fieldsOf(svc.create({ status: 'published', name: 'PT A', logoMediaId: 777 }, ACTOR))).toHaveProperty('logoMediaId')
    const item = await svc.create({ status: 'published', name: 'PT A' }, ACTOR)
    expect(item.logoMediaId).toBeNull()
    expect((await createPublicService(db).getHome('id')).clients).toHaveLength(1)
    await svc.update(item.id, { status: 'draft', name: 'PT A' }, ACTOR)
    expect((await createPublicService(db).getHome('id')).clients).toHaveLength(0)
  })

  it('gallery: needs an existing media, a category, and Indonesian alt to publish', async () => {
    const svc = createAdminService(db, 'gallery')
    const [m] = await db.insert(schema.media).values({ key: 'g1', mime: 'image/webp', size: 1 }).returning()
    expect(await fieldsOf(svc.create({ status: 'draft', mediaId: 4040, category: 'fleet', translations: { id: {} } }, ACTOR))).toHaveProperty('mediaId')
    expect(await fieldsOf(svc.create({ status: 'published', mediaId: m!.id, category: 'fleet', translations: { id: { caption: 'x' } } }, ACTOR))).toHaveProperty(['translations.id.alt'])
    const item = await svc.create({ status: 'published', mediaId: m!.id, category: 'office', translations: { id: { alt: 'Kantor', caption: 'Kantor kami' } } }, ACTOR)
    expect(item).toMatchObject({ mediaId: m!.id, category: 'office' })
    expect(await createPublicService(db).listGallery('id')).toHaveLength(1)
    // deleting the gallery item leaves the media alone
    await svc.remove(item.id, ACTOR)
    expect(await db.select().from(schema.media)).toHaveLength(1)
  })

  it('every kind lists, reorders and removes through the same code path', async () => {
    const svc = createAdminService(db, 'areas')
    const a = await svc.create({ status: 'draft', name: 'A', kind: 'city' }, ACTOR)
    const b = await svc.create({ status: 'draft', name: 'B', kind: 'port' }, ACTOR)
    await svc.reorder([b.id, a.id], ACTOR)
    expect((await svc.list()).map((i) => i.name)).toEqual(['B', 'A'])
    const rows = await db.select().from(schema.auditLog)
    expect(new Set(rows.map((r) => r.entity))).toEqual(new Set(['service_area']))
  })
})
