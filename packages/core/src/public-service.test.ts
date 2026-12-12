import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from './db'
import { createPublicService } from './public-service'
import * as schema from './schema'
import { countD1Calls, resetDb, testDb } from '../test/helpers'

type NewService = {
  slug: string
  status?: 'draft' | 'published'
  sortOrder?: number
  titleId: string
  titleEn?: string | null
}

async function seedService(input: NewService) {
  const db = testDb()
  const [row] = await db
    .insert(schema.service)
    .values({ slug: input.slug, status: input.status ?? 'published', sortOrder: input.sortOrder ?? 0 })
    .returning()
  await db.insert(schema.serviceTranslation).values([
    { entityId: row!.id, locale: 'id', title: input.titleId, summary: `Ringkasan ${input.titleId}` },
    ...(input.titleEn === undefined
      ? []
      : [{ entityId: row!.id, locale: 'en' as const, title: input.titleEn, summary: '' }]),
  ])
  return row!
}

beforeEach(async () => {
  await resetDb(testDb())
})

describe('createPublicService', () => {
  it('listServices excludes draft', async () => {
    await seedService({ slug: 'sewa-tongkang', titleId: 'Sewa Tongkang' })
    await seedService({ slug: 'rahasia', status: 'draft', titleId: 'Belum Terbit' })

    const list = await createPublicService(testDb()).listServices('id')

    expect(list.map((s) => s.slug)).toEqual(['sewa-tongkang'])
  })

  it('listServices orders by sortOrder', async () => {
    await seedService({ slug: 'c', sortOrder: 3, titleId: 'C' })
    await seedService({ slug: 'a', sortOrder: 1, titleId: 'A' })
    await seedService({ slug: 'b', sortOrder: 2, titleId: 'B' })

    const list = await createPublicService(testDb()).listServices('id')

    expect(list.map((s) => s.slug)).toEqual(['a', 'b', 'c'])
  })

  it('getService returns null for draft slug', async () => {
    await seedService({ slug: 'rahasia', status: 'draft', titleId: 'Belum Terbit' })

    expect(await createPublicService(testDb()).getService('rahasia', 'id')).toBeNull()
    expect(await createPublicService(testDb()).getService('tidak-ada', 'id')).toBeNull()
  })

  it('getService with includeDrafts returns draft', async () => {
    await seedService({ slug: 'rahasia', status: 'draft', titleId: 'Belum Terbit' })

    const view = await createPublicService(testDb(), { includeDrafts: true }).getService('rahasia', 'id')

    expect(view?.title).toBe('Belum Terbit')
    expect(view?.status).toBe('draft')
  })

  it('getService en falls back to id title when en empty', async () => {
    await seedService({ slug: 'sewa-tongkang', titleId: 'Sewa Tongkang', titleEn: '' })

    const view = await createPublicService(testDb()).getService('sewa-tongkang', 'en')

    expect(view?.title).toBe('Sewa Tongkang')
    expect(view?.fellBack).toBe(true)
  })

  it('getService en uses en title when present', async () => {
    await seedService({ slug: 'sewa-tongkang', titleId: 'Sewa Tongkang', titleEn: 'Barge Rental' })

    const view = await createPublicService(testDb()).getService('sewa-tongkang', 'en')

    expect(view?.title).toBe('Barge Rental')
    // The English summary was left empty, so that one field still falls back.
    expect(view?.summary).toBe('Ringkasan Sewa Tongkang')
    expect(view?.fellBack).toBe(true)
  })

  it('getHome calls D1Database.batch exactly once', async () => {
    const db = testDb()
    await seedService({ slug: 'sewa-tongkang', titleId: 'Sewa Tongkang', titleEn: 'Barge Rental' })
    await seedService({ slug: 'rahasia', status: 'draft', titleId: 'Belum Terbit' })
    await db.insert(schema.settings).values({ id: 1, companyName: 'PT Srikandi Batanghari Indonesia' })
    await db.insert(schema.settingsTranslation).values({ entityId: 1, locale: 'id', tagline: 'Logistik' })
    await db.insert(schema.industry).values({ status: 'published', icon: 'mine' })
    await db.insert(schema.fleetItem).values({ status: 'published', name: 'Tongkang 300ft', category: 'barge' })
    await db.insert(schema.serviceArea).values({ status: 'published', name: 'Banjarmasin', kind: 'port' })
    await db.insert(schema.client).values({ status: 'published', name: 'PT Klien' })

    const { d1, counts } = countD1Calls(env.DB)
    const home = await createPublicService(getDb(d1)).getHome('id')

    expect(counts.batch).toBe(1)
    expect(counts.direct).toBe(0)
    expect(counts.exec).toBe(0)
    expect(home.settings?.companyName).toBe('PT Srikandi Batanghari Indonesia')
    expect(home.settings?.tagline).toBe('Logistik')
    expect(home.services.map((s) => s.slug)).toEqual(['sewa-tongkang'])
    expect(home.industries).toHaveLength(1)
    expect(home.fleet.map((f) => f.name)).toEqual(['Tongkang 300ft'])
    expect(home.areas.map((a) => a.name)).toEqual(['Banjarmasin'])
    expect(home.clients.map((c) => c.name)).toEqual(['PT Klien'])
  })

  it('getHome returns the same rows as the single-list calls (ids, photos, english text)', async () => {
    const db = testDb()
    const [photo] = await db.insert(schema.media).values({ key: 'svc/a.webp', mime: 'image/webp', size: 10, width: 800, height: 600 }).returning()
    const svc = await seedService({ slug: 'sewa-tongkang', titleId: 'Sewa Tongkang', titleEn: 'Barge Rental' })
    await db.update(schema.service).set({ photoMediaId: photo!.id }).where(eq(schema.service.id, svc.id))
    const [ind] = await db.insert(schema.industry).values({ status: 'published', icon: 'mine' }).returning()
    await db.insert(schema.industryTranslation).values([
      { entityId: ind!.id, locale: 'id', name: 'Pertambangan', description: 'Deskripsi ID' },
      { entityId: ind!.id, locale: 'en', name: 'Mining', description: '' },
    ])
    await db.insert(schema.settings).values({ id: 1, companyName: 'PT SBI', logoMediaId: photo!.id })
    await db.insert(schema.settingsTranslation).values([
      { entityId: 1, locale: 'id', tagline: 'Logistik' },
      { entityId: 1, locale: 'en', tagline: 'Logistics' },
    ])

    const service = createPublicService(testDb())
    const home = await service.getHome('en')

    expect(home.services).toEqual(await service.listServices('en'))
    expect(home.services[0]).toMatchObject({
      id: svc.id,
      title: 'Barge Rental',
      photo: { id: photo!.id, key: 'svc/a.webp', width: 800, height: 600 },
    })
    expect(home.industries[0]).toMatchObject({
      id: ind!.id,
      name: 'Mining',
      description: 'Deskripsi ID',
      fellBack: true,
    })
    expect(home.settings).toEqual(await service.getSettings('en'))
    expect(home.settings).toMatchObject({ tagline: 'Logistics', logo: { key: 'svc/a.webp' }, og: null })
  })

  it('getHome returns empty collections and null settings on an empty database', async () => {
    const home = await createPublicService(testDb()).getHome('en')

    expect(home).toEqual({
      settings: null,
      services: [],
      industries: [],
      fleet: [],
      areas: [],
      clients: [],
    })
  })

  it('listPublishedSlugs excludes draft', async () => {
    await seedService({ slug: 'terbit', titleId: 'Terbit' })
    await seedService({ slug: 'rahasia', status: 'draft', titleId: 'Belum Terbit' })

    // Even a preview service must never leak drafts into the sitemap list.
    const slugs = await createPublicService(testDb(), { includeDrafts: true }).listPublishedSlugs()

    expect(slugs).toEqual(['terbit'])
  })
})
