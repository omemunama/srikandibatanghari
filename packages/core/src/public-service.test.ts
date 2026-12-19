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
      presence: { services: false, fleet: false, gallery: false, about: false },
      about: null,
      industries: [],
      fleet: [],
      areas: [],
      clients: [],
      gallery: [],
    })
  })

  it('listPublishedSlugs excludes draft', async () => {
    await seedService({ slug: 'terbit', titleId: 'Terbit' })
    await seedService({ slug: 'rahasia', status: 'draft', titleId: 'Belum Terbit' })

    // Even a preview service must never leak drafts into the sitemap list.
    const slugs = await createPublicService(testDb(), { includeDrafts: true }).listPublishedSlugs()

    expect(slugs).toEqual(['terbit'])
  })
  describe('includeDrafts applies to every query', () => {
    async function seedOnePerKind() {
      const db = testDb()
      const [m] = await db.insert(schema.media).values({ key: 'g/a.webp', mime: 'image/webp', size: 10, width: 8, height: 6 }).returning()
      for (const status of ['published', 'draft'] as const) {
        const tag = status === 'draft' ? 'DRAFT' : 'PUB'
        const [svc] = await db.insert(schema.service).values({ slug: `svc-${tag}`, status }).returning()
        await db.insert(schema.serviceTranslation).values({ entityId: svc!.id, locale: 'id', title: `S-${tag}` })
        await db.insert(schema.fleetItem).values({ status, name: `F-${tag}`, category: 'barge' })
        await db.insert(schema.serviceArea).values({ status, name: `A-${tag}`, kind: 'port' })
        await db.insert(schema.industry).values({ status, icon: `I-${tag}` })
        await db.insert(schema.client).values({ status, name: `C-${tag}` })
        await db.insert(schema.galleryItem).values({ status, mediaId: m!.id, category: 'fleet' })
      }
    }

    it('default and explicit false are published-only for every list, detail and getHome', async () => {
      await seedOnePerKind()
      for (const svc of [createPublicService(testDb()), createPublicService(testDb(), {}), createPublicService(testDb(), { includeDrafts: false })]) {
        const home = await svc.getHome('id')
        expect(home.services.map((x) => x.slug)).toEqual(['svc-PUB'])
        expect(home.fleet.map((x) => x.name)).toEqual(['F-PUB'])
        expect(home.areas.map((x) => x.name)).toEqual(['A-PUB'])
        expect(home.industries.map((x) => x.icon)).toEqual(['I-PUB'])
        expect(home.clients.map((x) => x.name)).toEqual(['C-PUB'])
        expect((await svc.listServices('id')).map((x) => x.slug)).toEqual(['svc-PUB'])
        expect((await svc.listFleet('id')).map((x) => x.name)).toEqual(['F-PUB'])
        expect(await svc.listGallery('id')).toHaveLength(1)
        expect(await svc.getService('svc-DRAFT', 'id')).toBeNull()
        expect(await svc.getService('svc-DRAFT', 'en')).toBeNull()
      }
    })

    it('includeDrafts: true includes drafts for every list, detail and getHome', async () => {
      await seedOnePerKind()
      const svc = createPublicService(testDb(), { includeDrafts: true })
      const home = await svc.getHome('id')
      expect(home.services.map((x) => x.slug).sort()).toEqual(['svc-DRAFT', 'svc-PUB'])
      expect(home.fleet.map((x) => x.name).sort()).toEqual(['F-DRAFT', 'F-PUB'])
      expect(home.areas.map((x) => x.name).sort()).toEqual(['A-DRAFT', 'A-PUB'])
      expect(home.industries.map((x) => x.icon).sort()).toEqual(['I-DRAFT', 'I-PUB'])
      expect(home.clients.map((x) => x.name).sort()).toEqual(['C-DRAFT', 'C-PUB'])
      expect(await svc.listServices('id')).toHaveLength(2)
      expect(await svc.listFleet('id')).toHaveLength(2)
      expect(await svc.listGallery('id')).toHaveLength(2)
      expect((await svc.getService('svc-DRAFT', 'en'))?.status).toBe('draft')
    })

    it('a truthy non-boolean option does not enable drafts', async () => {
      await seedOnePerKind()
      const svc = createPublicService(testDb(), { includeDrafts: 'yes' as unknown as boolean })
      expect((await svc.listServices('id')).map((x) => x.slug)).toEqual(['svc-PUB'])
    })
  })
})

describe('inner page queries (Task 17)', () => {
  async function seedSite(status: 'published' | 'draft' = 'published') {
    const db = testDb()
    const [m] = await db.insert(schema.media).values({ key: 'g/a.webp', mime: 'image/webp', size: 10, width: 800, height: 600 }).returning()
    await db.insert(schema.settings).values({ id: 1, companyName: 'PT SBI', whatsapp: '087872611698' })
    await seedService({ slug: 'sewa-tongkang', status, titleId: 'Sewa Tongkang', titleEn: 'Barge Rental' })
    await db.insert(schema.fleetItem).values({ status, name: 'MT50', category: 'dump_truck', quantity: 4, photoMediaId: m!.id })
    const [photo] = await db.insert(schema.galleryItem).values({ status, mediaId: m!.id, category: 'fleet' }).returning()
    await db.insert(schema.galleryItemTranslation).values({ entityId: photo!.id, locale: 'id', alt: 'Tongkang' })
    await db.insert(schema.serviceArea).values({ status, name: 'Jambi', kind: 'city' })
    await db.insert(schema.client).values({ status, name: 'PT Klien' })
    return m!
  }

  async function seedAbout(fields: { foundedYear?: number | null; legalDocs?: { name: string; number?: string }[] | null; bodyHtml?: string | null; vision?: string | null }) {
    const db = testDb()
    await db.insert(schema.about).values({ id: 1, foundedYear: fields.foundedYear ?? null, legalDocs: fields.legalDocs ?? null })
    await db.insert(schema.aboutTranslation).values({ entityId: 1, locale: 'id', title: 'Tentang', bodyHtml: fields.bodyHtml ?? null, vision: fields.vision ?? null })
  }

  const pages = (svc: ReturnType<typeof createPublicService>) => ({
    about: () => svc.getAboutPage('id'),
    services: () => svc.getServicesPage('id'),
    service: () => svc.getServicePage('sewa-tongkang', 'id'),
    fleet: () => svc.getFleetPage('id'),
    gallery: () => svc.getGalleryPage('id'),
    contact: () => svc.getContactPage('id'),
  })

  it('each page reads D1 in exactly one batch', async () => {
    await seedSite()
    for (const [name, load] of Object.entries(pages(createPublicService(testDb())))) {
      const { d1, counts } = countD1Calls(env.DB)
      const loadWith = pages(createPublicService(getDb(d1)))[name as keyof ReturnType<typeof pages>]
      await loadWith()
      expect(counts, name).toMatchObject({ batch: 1, direct: 0, exec: 0 })
      expect(load).toBeTypeOf('function')
    }
  })

  it('pages return their data plus the shared settings, services and presence', async () => {
    await seedSite()
    const svc = createPublicService(testDb())
    const fleet = await svc.getFleetPage('en')
    expect(fleet.settings?.companyName).toBe('PT SBI')
    expect(fleet.services.map((s) => s.title)).toEqual(['Barge Rental'])
    expect(fleet.fleet).toEqual(await svc.listFleet('en'))
    expect(fleet.presence).toEqual({ services: true, fleet: true, gallery: true, about: false })
    expect((await svc.getGalleryPage('en')).gallery).toEqual(await svc.listGallery('en'))
    expect((await svc.getContactPage('id')).areas.map((a) => a.name)).toEqual(['Jambi'])
    const about = await svc.getAboutPage('id')
    expect(about.about).toBeNull()
    expect(about.clients.map((c) => c.name)).toEqual(['PT Klien'])
    expect((await svc.getServicePage('sewa-tongkang', 'en')).service?.title).toBe('Barge Rental')
    expect((await svc.getHome('id')).presence).toEqual({ services: true, fleet: true, gallery: true, about: false })
  })

  it('drafts are invisible to the public on every page and in presence', async () => {
    await seedSite('draft')
    const svc = createPublicService(testDb())
    const none = { services: false, fleet: false, gallery: false, about: false }
    expect((await svc.getServicePage('sewa-tongkang', 'id')).service).toBeNull()
    expect((await svc.getServicePage('tidak-ada', 'id')).service).toBeNull()
    expect((await svc.getServicesPage('id')).services).toEqual([])
    expect((await svc.getFleetPage('id')).fleet).toEqual([])
    expect((await svc.getGalleryPage('id')).gallery).toEqual([])
    expect((await svc.getContactPage('id')).areas).toEqual([])
    expect((await svc.getAboutPage('id')).clients).toEqual([])
    for (const load of Object.values(pages(svc))) expect((await load()).presence).toEqual(none)
    expect((await svc.getHome('id')).presence).toEqual(none)
  })

  it('includeDrafts shows drafts on every page and in presence', async () => {
    await seedSite('draft')
    const svc = createPublicService(testDb(), { includeDrafts: true })
    expect((await svc.getServicePage('sewa-tongkang', 'id')).service?.status).toBe('draft')
    expect((await svc.getFleetPage('id')).fleet).toHaveLength(1)
    expect((await svc.getGalleryPage('id')).gallery).toHaveLength(1)
    expect((await svc.getContactPage('id')).areas).toHaveLength(1)
    expect((await svc.getAboutPage('id')).clients).toHaveLength(1)
    for (const load of Object.values(pages(svc))) {
      expect((await load()).presence).toMatchObject({ services: true, fleet: true, gallery: true })
    }
  })

  it('only links to a gallery or profile when text is available in this language', async () => {
    await seedSite()
    const db = testDb()
    await db.delete(schema.galleryItemTranslation)
    await db.insert(schema.about).values({ id: 1 })
    await db.insert(schema.aboutTranslation).values({ entityId: 1, locale: 'en', vision: 'Our vision' })
    const service = createPublicService(db)
    expect((await service.getHome('id')).presence).toMatchObject({ gallery: false, about: false })
    expect((await service.getHome('en')).presence).toMatchObject({ gallery: false, about: true })
  })

  it('falls back to the Indonesian profile for empty English editor markup', async () => {
    await seedAbout({ bodyHtml: '<p>Profil</p>' })
    await testDb().insert(schema.aboutTranslation).values({ entityId: 1, locale: 'en', bodyHtml: '<p><br></p>' })
    const about = await createPublicService(testDb()).getAbout('en')
    expect(about?.bodyHtml).toBe('<p>Profil</p>')
  })

  it('about presence follows the About content (an empty editor does not count)', async () => {
    const presence = async () => (await createPublicService(testDb()).getServicesPage('id')).presence.about
    expect(await presence()).toBe(false)
    await seedAbout({ bodyHtml: '<p></p>' })
    expect(await presence()).toBe(false)
    await resetDb(testDb())
    await seedAbout({ legalDocs: [] })
    expect(await presence()).toBe(false)
    for (const fields of [{ bodyHtml: '<p>Profil</p>' }, { vision: 'Visi' }, { foundedYear: 2015 }, { legalDocs: [{ name: 'NIB', number: '1' }] }]) {
      await resetDb(testDb())
      await seedAbout(fields)
      expect(await presence(), JSON.stringify(fields)).toBe(true)
      expect((await createPublicService(testDb()).getAboutPage('id')).about?.title).toBe('Tentang')
    }
  })
})
