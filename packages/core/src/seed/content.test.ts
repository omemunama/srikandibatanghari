import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { itemSchemas, listKinds, singletonSchemas, toWhatsAppDigits, type ListKind } from '@sbi/shared'
import { resetDb, testDb } from '../../test/helpers'
import { createAdminService, createSingletonService } from '../admin-service'
import { sanitizeRichText } from '../sanitize'
import * as t from '../schema'
import { applyContentSeed, assetNames, seedContent, seedInput, seedSettingsInput, seedAboutInput } from './content'

const db = testDb()

/** The 11 clients of spec section 13, spelled as in the spec. */
const SPEC_CLIENTS = [
  'PT Rapisarana Texpro',
  'PT Masurai Energi Utama',
  'PT Babja Energi Sinar Tama',
  'PT Gelora Sukses Bersama',
  'PT Kurnia Alam Investama',
  'PT Nagame Bara Sinergi',
  'PT Bidukmas',
  'PT MAF Muhammad Alif Al Paqih',
  'PT Tawan Perkasa Mandiri',
  'PT Sumber Panca Coal Mining',
  'Difan Agro Perkasa',
]

/** media ids for every asset name, as the local media seed would return. */
async function insertMedia(names: readonly string[] = assetNames): Promise<Record<string, number>> {
  const keys: Record<string, number> = {}
  for (const [i, name] of names.entries()) {
    const [row] = await db
      .insert(t.media)
      .values({
        key: `media/2026/00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}.${name === 'logo' ? 'png' : 'jpg'}`,
        mime: name === 'logo' ? 'image/png' : 'image/jpeg',
        size: 1000,
        width: 640,
        height: 480,
      })
      .returning({ id: t.media.id })
    keys[name] = row!.id
  }
  return keys
}

const counts = async () => ({
  service: (await db.select().from(t.service)).length,
  serviceTranslation: (await db.select().from(t.serviceTranslation)).length,
  fleet: (await db.select().from(t.fleetItem)).length,
  fleetTranslation: (await db.select().from(t.fleetItemTranslation)).length,
  areas: (await db.select().from(t.serviceArea)).length,
  industry: (await db.select().from(t.industry)).length,
  industryTranslation: (await db.select().from(t.industryTranslation)).length,
  client: (await db.select().from(t.client)).length,
  gallery: (await db.select().from(t.galleryItem)).length,
  galleryTranslation: (await db.select().from(t.galleryItemTranslation)).length,
  settings: (await db.select().from(t.settings)).length,
  settingsTranslation: (await db.select().from(t.settingsTranslation)).length,
  about: (await db.select().from(t.about)).length,
  aboutTranslation: (await db.select().from(t.aboutTranslation)).length,
})

beforeEach(async () => {
  await resetDb(db)
  await db.delete(t.auditLog)
})

describe('seedContent (pure data)', () => {
  it('seed has 3 services each with an id title', () => {
    expect(seedContent.services).toHaveLength(3)
    expect(seedContent.services.map((s) => s.slug)).toEqual([
      'ekspedisi-dan-pengangkutan',
      'sewa-truk-dan-armada-angkutan',
      'sewa-tongkang-dan-transportasi-sungai',
    ])
    for (const s of seedContent.services) expect(s.translations.id.title.trim()).not.toBe('')
  })

  it('seed fleet has dump truck quantity 4 and barge quantity 1 and no excavator or tugboat item', () => {
    expect(seedContent.fleet.map((f) => [f.category, f.name, f.quantity])).toEqual([
      ['dump_truck', 'Dump Truck LGMG MT50', 4],
      ['barge', 'Tongkang', 1],
    ])
    expect(seedContent.fleet.some((f) => f.category === ('excavator' as string) || f.category === ('tugboat' as string))).toBe(false)
    const text = JSON.stringify(seedContent.fleet).toLowerCase()
    for (const word of ['excavator', 'ekskavator', 'zoomlion', 'tugboat', 'kapal tunda']) expect(text).not.toContain(word)
  })

  it('seed has exactly the 11 clients from spec section 13', () => {
    expect(seedContent.clients.map((c) => c.name)).toEqual(SPEC_CLIENTS)
  })

  it('seed areas are Kalimantan, Jambi, Palembang, Pekanbaru', () => {
    expect(seedContent.areas.map((a) => a.name)).toEqual(['Kalimantan', 'Jambi', 'Palembang', 'Pekanbaru'])
  })

  it('seed settings whatsapp normalizes to 6287872611698', () => {
    expect(seedContent.settings.whatsapp).toBe('087872611698')
    expect(toWhatsAppDigits(seedContent.settings.whatsapp)).toBe('6287872611698')
    expect(seedContent.settings.email).toBe('srikandibatanghariindonesia@gmail.com')
  })

  it('seed tagline is YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS', () => {
    const tagline = 'YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS'
    expect(seedContent.settings.translations.id.tagline).toBe(tagline)
    expect(seedContent.settings.translations.en.tagline).toBe(tagline)
  })

  it('every seeded item is draft', () => {
    for (const kind of listKinds) {
      expect(seedContent[kind].length, kind).toBeGreaterThan(0)
      for (const item of seedContent[kind]) expect(item.status, `${kind}`).toBe('draft')
    }
  })

  it('seed copy contains no digits other than the fleet quantities and contacts', () => {
    // The only digit strings allowed in text: the contact values and the model name LGMG MT50.
    // Quantities are numbers, not text, so they never show up here. `photo` holds an asset name
    // (foto1...), a reference to a file and not copy, so it is not walked.
    const allowed = [seedContent.settings.whatsapp, seedContent.settings.email, 'LGMG MT50']
    const strings: string[] = []
    const walk = (v: unknown): void => {
      if (typeof v === 'string') strings.push(v)
      else if (Array.isArray(v)) v.forEach(walk)
      else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => k !== 'photo' && walk(x))
    }
    walk(seedContent)
    expect(strings.length).toBeGreaterThan(50)
    for (const s of strings) {
      const stripped = allowed.reduce((acc, a) => acc.replaceAll(a, ''), s)
      expect(stripped, `string with a digit: ${s}`).not.toMatch(/\d/)
    }
    // Quantities: exactly the two the spec gives.
    expect(seedContent.fleet.map((f) => f.quantity)).toEqual([4, 1])
  })

  it('assigns the photos from the brief', () => {
    const photo = (items: readonly { photo?: string }[]) => items.map((i) => i.photo)
    expect(photo(seedContent.services)).toEqual(['foto3', 'foto5', 'foto7'])
    expect(photo(seedContent.fleet)).toEqual(['foto5', 'foto4'])
    expect(photo(seedContent.gallery)).toEqual(['foto1', 'foto2', 'foto3', 'foto6', 'foto8'])
    expect(seedContent.gallery.every((g) => g.category === 'fleet')).toBe(true) // there are no office photos
  })

  it('claims nothing the owner did not give: no vision, mission, founding year, legal docs, address or phone', () => {
    const about = seedAboutInput({})
    expect(about.foundedYear).toBeNull()
    expect(about.legalDocs).toEqual([])
    for (const loc of [about.translations.id, about.translations.en]) {
      expect(loc.vision).toBeNull()
      expect(loc.mission).toBeNull()
    }
    const settings = seedSettingsInput({})
    expect(settings.phone).toBeNull()
    expect(settings.address).toBeNull()
    expect(settings.socialLinks).toBeNull()
    expect(seedContent.industries.map((i) => i.translations.en.name)).toEqual([
      'Mining',
      'Plantation',
      'Commodity Trading and Distribution',
    ])
  })
})

describe('seedContent passes the same validation as the admin API', () => {
  const keys = Object.fromEntries(assetNames.map((n, i) => [n, i + 1]))

  it.each(listKinds)('%s items validate as drafts and can later be published', (kind: ListKind) => {
    for (const item of seedContent[kind]) {
      const draft = seedInput(kind, item, keys)
      expect(itemSchemas[kind].safeParse(draft).success, JSON.stringify(draft)).toBe(true)
      // After the owner reviews, flipping the status to published must not hit a validation error.
      const published = itemSchemas[kind].safeParse({ ...draft, status: 'published' })
      expect(published.success, JSON.stringify(published.error?.issues)).toBe(true)
    }
  })

  it('every seeded service and industry has a non-empty Indonesian title / name', () => {
    for (const s of seedContent.services) expect(s.translations.id.title.trim().length).toBeGreaterThan(0)
    for (const i of seedContent.industries) expect(i.translations.id.name.trim().length).toBeGreaterThan(0)
    for (const g of seedContent.gallery) expect(g.translations.id.alt.trim().length).toBeGreaterThan(0)
  })

  it('settings and about validate', () => {
    expect(singletonSchemas.settings.safeParse(seedSettingsInput(keys)).success).toBe(true)
    expect(singletonSchemas.about.safeParse(seedAboutInput(keys)).success).toBe(true)
  })

  it('rich text passes sanitizeRichText unchanged', () => {
    const html: string[] = []
    for (const s of seedContent.services) html.push(s.translations.id.descriptionHtml, s.translations.en.descriptionHtml)
    html.push(seedContent.about.translations.id.bodyHtml, seedContent.about.translations.en.bodyHtml)
    expect(html.length).toBe(8)
    for (const h of html) expect(sanitizeRichText(h), h).toBe(h)
  })

  it('every English text is filled where the Indonesian one is (nothing half translated)', () => {
    for (const s of seedContent.services) {
      expect(Object.keys(s.translations.en).sort()).toEqual(Object.keys(s.translations.id).sort())
    }
  })
})

describe('applyContentSeed', () => {
  it('creates 3 services, 2 fleet items, 4 areas, 3 industries, 11 clients and 5 gallery items, all draft', async () => {
    const keys = await insertMedia()
    await applyContentSeed(db, keys)

    expect(await counts()).toMatchObject({ service: 3, fleet: 2, areas: 4, industry: 3, client: 11, gallery: 5, settings: 1, about: 1 })
    for (const table of [t.service, t.fleetItem, t.serviceArea, t.industry, t.client, t.galleryItem]) {
      const rows = await db.select({ status: table.status }).from(table)
      expect(rows.every((r) => r.status === 'draft')).toBe(true)
    }
  })

  it('attaches the photos from the brief', async () => {
    const keys = await insertMedia()
    await applyContentSeed(db, keys)

    const services = await createAdminService(db, 'services').list()
    expect(services.map((s) => [s.slug, s.photoMediaId])).toEqual([
      ['ekspedisi-dan-pengangkutan', keys.foto3],
      ['sewa-truk-dan-armada-angkutan', keys.foto5],
      ['sewa-tongkang-dan-transportasi-sungai', keys.foto7],
    ])
    const fleet = await createAdminService(db, 'fleet').list()
    expect(fleet.map((f) => [f.name, f.quantity, f.photoMediaId])).toEqual([
      ['Dump Truck LGMG MT50', 4, keys.foto5],
      ['Tongkang', 1, keys.foto4],
    ])
    const gallery = await createAdminService(db, 'gallery').list()
    expect(gallery.map((g) => g.mediaId)).toEqual([keys.foto1, keys.foto2, keys.foto3, keys.foto6, keys.foto8])
    expect(gallery.every((g) => g.category === 'fleet')).toBe(true)

    const settings = await createSingletonService(db, 'settings').get()
    expect(settings).toMatchObject({ companyName: 'PT Srikandi Batanghari Indonesia', whatsappDigits: '6287872611698', logoMediaId: keys.logo })
  })

  it('stores Indonesian and English text', async () => {
    await applyContentSeed(db, await insertMedia())
    const [first] = await createAdminService(db, 'services').list()
    const tr = first!.translations as { id: Record<string, string>; en: Record<string, string> }
    expect(tr.id.title).toBe('Ekspedisi dan Pengangkutan')
    expect(tr.en.title).toBe('Expedition and Transportation')
    const about = await createSingletonService(db, 'about').get()
    expect(about.translations.id.bodyHtml).toContain('<p>')
    expect(about.foundedYear).toBeNull()
    expect(about.legalDocs).toEqual([])
  })

  it('is idempotent: applying twice leaves every row count unchanged', async () => {
    const keys = await insertMedia()
    await applyContentSeed(db, keys)
    const first = await counts()
    const ids = (await createAdminService(db, 'services').list()).map((s) => s.id)

    await applyContentSeed(db, keys)
    expect(await counts()).toEqual(first)
    expect((await createAdminService(db, 'services').list()).map((s) => s.id)).toEqual(ids)
  })

  it('does not overwrite what an admin has edited since', async () => {
    const keys = await insertMedia()
    await applyContentSeed(db, keys)
    const admin = createAdminService(db, 'services')
    const [first] = await admin.list()
    const tr = first!.translations as { id: Record<string, string>; en: Record<string, string> }
    await admin.update(
      first!.id,
      {
        status: 'published',
        slug: first!.slug,
        photoMediaId: first!.photoMediaId,
        translations: { id: { ...tr.id, title: 'Judul baru dari admin' }, en: tr.en },
      },
      'admin@example.com',
    )
    await createSingletonService(db, 'settings').save(
      { ...seedSettingsInput(keys), companyName: 'Nama dari admin' },
      'admin@example.com',
    )

    await applyContentSeed(db, keys)

    const [after] = await admin.list()
    expect(after).toMatchObject({ status: 'published' })
    expect((after!.translations as { id: Record<string, string> }).id.title).toBe('Judul baru dari admin')
    expect((await createSingletonService(db, 'settings').get()).companyName).toBe('Nama dari admin')
    expect((await counts()).service).toBe(3)
  })

  it('works with a partial mediaKeys: items without a photo, gallery items skipped, never throws', async () => {
    const keys = await insertMedia(['foto3', 'foto4'])
    await applyContentSeed(db, keys)

    const services = await createAdminService(db, 'services').list()
    expect(services.map((s) => s.photoMediaId)).toEqual([keys.foto3, null, null])
    const fleet = await createAdminService(db, 'fleet').list()
    expect(fleet.map((f) => f.photoMediaId)).toEqual([null, keys.foto4])
    // Only foto3 of the gallery photos exists.
    expect((await createAdminService(db, 'gallery').list()).map((g) => g.mediaId)).toEqual([keys.foto3])
    expect((await createSingletonService(db, 'settings').get()).logoMediaId).toBeNull()
    expect(await counts()).toMatchObject({ service: 3, fleet: 2, areas: 4, industry: 3, client: 11 })
  })

  it('works with no mediaKeys at all', async () => {
    await expect(applyContentSeed(db, {})).resolves.toBeUndefined()
    expect(await counts()).toMatchObject({ service: 3, fleet: 2, areas: 4, industry: 3, client: 11, gallery: 0, settings: 1, about: 1 })
  })

  it('ignores a media id that does not exist (treated as a missing photo)', async () => {
    await expect(applyContentSeed(db, { foto3: 99999, foto1: 99998 })).resolves.toBeUndefined()
    const services = await createAdminService(db, 'services').list()
    expect(services.every((s) => s.photoMediaId === null)).toBe(true)
    expect((await counts()).gallery).toBe(0)
  })

  it('fills the gallery later when a re-run has more photos', async () => {
    const keys = await insertMedia()
    await applyContentSeed(db, { foto1: keys.foto1! })
    expect((await counts()).gallery).toBe(1)
    await applyContentSeed(db, keys)
    expect((await counts()).gallery).toBe(5)
    await applyContentSeed(db, keys)
    expect((await counts()).gallery).toBe(5)
  })

  it('records the seed in the audit log under a fixed actor', async () => {
    await applyContentSeed(db, await insertMedia())
    const actors = new Set((await db.select({ a: t.auditLog.actorEmail }).from(t.auditLog)).map((r) => r.a))
    expect([...actors]).toEqual(['seed@content.local'])
    expect(await db.select().from(t.service).where(eq(t.service.status, 'published'))).toHaveLength(0)
  })
})
