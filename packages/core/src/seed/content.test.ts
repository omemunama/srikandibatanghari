import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { itemSchemas, listKinds, singletonSchemas, toWhatsAppDigits, type ListKind } from '@sbi/shared'
import { resetDb, testDb } from '../../test/helpers'
import { createAdminService, createSingletonService } from '../admin-service'
import { sanitizeRichText } from '../sanitize'
import * as t from '../schema'
import doc from '../../../../docs/content-review.md?raw'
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

/**
 * The owner's own About text, given on 2026-12-12/13 (Indonesian, verbatim; do not edit the wording).
 * The three paragraphs are stored as `<p>` rich text; `&` is `&amp;` because that is how the
 * sanitiser writes it.
 */
const OWNER_ABOUT_ID = [
  'PT Srikandi Batanghari Indonesia adalah perusahaan jasa transportasi dan logistik yang melayani kebutuhan angkutan bagi industri pertambangan, perkebunan, serta perdagangan dan distribusi komoditas.',
  'Kami menyediakan jasa ekspedisi dan pengangkutan, sewa truk dan armada angkutan, serta sewa tongkang untuk transportasi sungai. Armada kami terdiri dari dump truck tambang LGMG MT50 dan tongkang, dengan wilayah layanan di Kalimantan, Jambi, Palembang, dan Pekanbaru.',
  'Sesuai semboyan kami, Your Trusted Partner in Mining, Transportation &amp; Logistics, kami berkomitmen menjadi mitra yang dapat diandalkan bagi setiap klien.',
]
const OWNER_VISION_ID = 'Menjadi mitra transportasi dan logistik terpercaya bagi industri pertambangan, perkebunan, dan komoditas di Sumatra dan Kalimantan.'
const OWNER_MISSION_ID = [
  'Mengutamakan keselamatan kerja di setiap operasi.',
  'Menyediakan armada yang terawat dan siap operasi.',
  'Menjaga ketepatan waktu dan keterbukaan biaya.',
]
/** The assistant's draft English translation of the owner's text: literal, nothing added or softened. Owner to review. */
const OWNER_ABOUT_EN = [
  'PT Srikandi Batanghari Indonesia is a transportation and logistics services company that serves the transportation needs of the mining, plantation, and commodity trading and distribution industries.',
  'We provide expedition and transportation services, truck and transport fleet rental, and barge rental for river transportation. Our fleet consists of LGMG MT50 mining dump trucks and barges, with service areas in Kalimantan, Jambi, Palembang, and Pekanbaru.',
  'In line with our motto, Your Trusted Partner in Mining, Transportation &amp; Logistics, we are committed to being a reliable partner for every client.',
]
const OWNER_VISION_EN = 'To become a trusted transportation and logistics partner for the mining, plantation, and commodity industries in Sumatra and Kalimantan.'
const OWNER_MISSION_EN = [
  'Put work safety first in every operation.',
  'Provide a well-maintained fleet that is ready to operate.',
  'Maintain punctuality and cost transparency.',
]
const html = (paragraphs: string[]) => paragraphs.map((p) => `<p>${p}</p>`).join('')

/**
 * The strings the owner wrote (or the assistant translated word for word): exempt from the
 * copy guards below (risky words, no area names, no digits-other-than...), which keep applying to
 * every other seeded string. These are the owner's own words dated 2026-12-13, so they may name
 * "komoditas", the areas, the model and make claims the owner stands behind.
 */
const OWNER_PROVIDED_TEXT = [
  html(OWNER_ABOUT_ID),
  html(OWNER_ABOUT_EN),
  OWNER_VISION_ID,
  OWNER_VISION_EN,
  OWNER_MISSION_ID.join('\n'),
  OWNER_MISSION_EN.join('\n'),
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

  it('Kalimantan is an island (owner, 2026-12-13); the other three areas keep kind city and no province', () => {
    expect(seedContent.areas.map((a) => [a.name, a.kind, a.province])).toEqual([
      ['Kalimantan', 'island', null],
      ['Jambi', 'city', null],
      ['Palembang', 'city', null],
      ['Pekanbaru', 'city', null],
    ])
  })

  it('About body, vision and mission are the owner text, Indonesian verbatim', () => {
    const id = seedContent.about.translations.id
    expect(id.bodyHtml).toBe(html(OWNER_ABOUT_ID))
    expect(id.vision).toBe(OWNER_VISION_ID)
    expect(id.mission).toBe(OWNER_MISSION_ID.join('\n'))
    expect(id.mission.split('\n')).toHaveLength(3)
  })

  it('the English About text is the faithful translation and keeps the motto verbatim', () => {
    const en = seedContent.about.translations.en
    expect(en.bodyHtml).toBe(html(OWNER_ABOUT_EN))
    expect(en.vision).toBe(OWNER_VISION_EN)
    expect(en.mission).toBe(OWNER_MISSION_EN.join('\n'))
    expect(en.bodyHtml).toContain('Your Trusted Partner in Mining, Transportation &amp; Logistics')
    expect(seedContent.about.translations.id.bodyHtml).toContain('Your Trusted Partner in Mining, Transportation &amp; Logistics')
  })

  it('the exempt owner text is exactly strings of the seed (nothing else is exempt by accident)', () => {
    const all = allSeedStrings()
    for (const text of OWNER_PROVIDED_TEXT) expect(all, text).toContain(text)
    expect(OWNER_PROVIDED_TEXT).toHaveLength(6)
  })

  it('the company name is Title Case everywhere it is seeded', () => {
    expect(seedContent.settings.companyName).toBe('PT Srikandi Batanghari Indonesia')
    for (const text of allSeedStrings()) expect(text).not.toContain('SRIKANDI BATANGHARI')
  })

  it('the three industries stay as the spec lists them', () => {
    expect(seedContent.industries.map((i) => [i.translations.id.name, i.translations.en.name])).toEqual([
      ['Pertambangan', 'Mining'],
      ['Perkebunan', 'Plantation'],
      ['Perdagangan dan Distribusi Komoditas', 'Commodity Trading and Distribution'],
    ])
  })

  it('seed settings whatsapp normalizes to 6287872611698', () => {
    expect(seedContent.settings.whatsapp).toBe('087872611698')
    expect(toWhatsAppDigits(seedContent.settings.whatsapp)).toBe('6287872611698')
    expect(seedContent.settings.email).toBe('srikandibatanghariindonesia@gmail.com')
  })

  it('seed tagline is YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS', () => {
    // Test name kept from Task 21. The owner approved sentence case on 2026-12-13
    // (docs/design/direction.md section 13, decision 3) and an Indonesian version.
    expect(seedContent.settings.translations.id.tagline).toBe(
      'Mitra tepercaya Anda dalam pertambangan, transportasi, dan logistik',
    )
    expect(seedContent.settings.translations.en.tagline).toBe(
      'Your trusted partner in mining, transportation & logistics',
    )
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

  it('claims nothing the owner did not give: no founding year, legal docs, address or phone (vision and mission are the owner text)', () => {
    const about = seedAboutInput({})
    expect(about.foundedYear).toBeNull()
    expect(about.legalDocs).toEqual([])
    expect(about.translations.id.vision).toBe(OWNER_VISION_ID)
    expect(about.translations.id.mission).toBe(OWNER_MISSION_ID.join('\n'))
    for (const loc of [about.translations.id, about.translations.en]) {
      expect(loc.metaTitle).toBeNull()
      expect(loc.metaDescription).toBeNull()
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

/** Every string of the seed that is copy or a name (asset references and enum values are not). */
function allSeedStrings(): string[] {
  const skip = new Set(['photo', 'status', 'category', 'kind', 'slug', 'icon', 'logo'])
  const out: string[] = []
  const walk = (v: unknown): void => {
    if (typeof v === 'string') out.push(v)
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!skip.has(k)) walk(x)
  }
  walk(seedContent)
  return out
}

/** The strings the copy guards apply to: everything except the owner-provided text (OWNER_PROVIDED_TEXT). */
const seedStrings = (): string[] => allSeedStrings().filter((s) => !OWNER_PROVIDED_TEXT.includes(s))

/** The owner's own words: the approved taglines and the three industry names (spec section 13). */
const OWNER_WORDS = [
  seedContent.settings.translations.id.tagline,
  seedContent.settings.translations.en.tagline,
  ...seedContent.industries.flatMap((i) => [i.translations.id.name, i.translations.en.name]),
]
const withoutOwnerWords = (text: string) => OWNER_WORDS.reduce((acc, w) => acc.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\&]/g, '\\$&'), 'gi'), ''), text)

describe('seed copy only states what spec section 13 gives', () => {
  // Words that would invent a cargo type, a capability, a service level or a boast. The owner gave
  // the three service names, the industry names, the fleet and the areas, and nothing else.
  const risky = [
    'hasil', 'produce', 'komoditas', 'commodity', 'commodities', 'material', 'materials', 'kebutuhan', 'supplies',
    'muatan', 'cargo', 'barang', 'goods', 'freight', 'operator', 'kapasitas', 'capacity', 'tepat waktu', 'on time',
    'aman', 'safe', 'cepat', 'fast', 'terbaik', 'best', 'leading', 'terkemuka', 'terpercaya', 'trusted', 'profesional',
    'professional', 'berpengalaman', 'experienced', 'terbesar', 'largest', 'lengkap', 'complete', '24',
  ]

  it('uses none of the risky words (outside the tagline and the industry names)', () => {
    for (const text of seedStrings()) {
      const rest = withoutOwnerWords(text)
      for (const word of risky) {
        expect(rest, `"${word}" in: ${text}`).not.toMatch(new RegExp(`(^|[^\\p{L}])${word}([^\\p{L}]|$)`, 'iu'))
      }
    }
  })

  it('never names a service area outside the area items (industries and areas are not paired)', () => {
    const areas = seedContent.areas.map((a) => a.name)
    expect(areas).toEqual(['Kalimantan', 'Jambi', 'Palembang', 'Pekanbaru'])
    const outside = seedStrings().filter((s) => !areas.includes(s))
    expect(outside.length).toBeGreaterThan(50)
    for (const text of outside) for (const area of areas) expect(text, `"${area}" in: ${text}`).not.toMatch(new RegExp(area, 'i'))
  })

  it('does not describe the barge photo as being on a river (the spec only names the barge)', () => {
    const service = seedContent.services.find((s) => s.photo === 'foto7')!
    expect(service.translations.id.photoAlt).not.toMatch(/sungai/i)
    expect(service.translations.en.photoAlt).not.toMatch(/river/i)
  })

  it('every seeded string appears in docs/content-review.md, so the owner reviews what is seeded', () => {
    const plain = (markup: string) => markup.replace(/<\/p><p>/g, '\n').replace(/<\/?p>/g, '').replaceAll('&amp;', '&').split('\n')
    for (const text of allSeedStrings()) for (const part of plain(text)) expect(doc, part).toContain(part)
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
    const rich: string[] = []
    for (const s of seedContent.services) rich.push(s.translations.id.descriptionHtml, s.translations.en.descriptionHtml)
    rich.push(seedContent.about.translations.id.bodyHtml, seedContent.about.translations.en.bodyHtml)
    expect(rich.length).toBe(8)
    for (const h of rich) expect(sanitizeRichText(h), h).toBe(h)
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

  it('a second run changes nothing, even when it has more photos (a kind with any rows is skipped)', async () => {
    const keys = await insertMedia()
    await applyContentSeed(db, { foto1: keys.foto1! })
    expect((await counts()).gallery).toBe(1)
    await applyContentSeed(db, keys)
    expect((await counts()).gallery).toBe(1)
  })

  it('seeds the gallery on a later run when the first run had no photos at all', async () => {
    await applyContentSeed(db, {})
    expect((await counts()).gallery).toBe(0)
    await applyContentSeed(db, await insertMedia())
    expect((await counts()).gallery).toBe(5)
  })

  it('does not recreate a seeded item whose key field an admin has since changed', async () => {
    const keys = await insertMedia()
    await applyContentSeed(db, keys)
    const before = await counts()

    // Fix a client spelling (what docs/content-review.md tells the owner to do).
    const clients = createAdminService(db, 'clients')
    const [client] = await clients.list()
    await clients.update(client!.id, { status: 'draft', name: 'PT Rapisarana Texpro (dikoreksi)', logoMediaId: null }, 'admin@example.com')
    // Swap a gallery photo.
    const gallery = createAdminService(db, 'gallery')
    const [shot] = await gallery.list()
    const trs = shot!.translations as { id: Record<string, string>; en: Record<string, string> }
    await gallery.update(shot!.id, { status: 'draft', mediaId: keys.foto4, category: 'fleet', translations: { id: trs.id, en: trs.en } }, 'admin@example.com')
    // Rename a slug.
    const services = createAdminService(db, 'services')
    const [svc] = await services.list()
    const str = svc!.translations as { id: Record<string, string>; en: Record<string, string> }
    await services.update(svc!.id, { status: 'draft', slug: 'slug-baru', photoMediaId: null, translations: { id: str.id, en: str.en } }, 'admin@example.com')

    await applyContentSeed(db, keys)

    expect(await counts()).toEqual(before)
    expect((await clients.list()).map((c) => c.name)).not.toContain('PT Rapisarana Texpro')
    expect((await services.list()).map((x) => x.slug)).not.toContain('ekspedisi-dan-pengangkutan')
  })

  it('skips each kind independently: an empty kind is still seeded', async () => {
    const keys = await insertMedia()
    await applyContentSeed(db, keys)
    await db.delete(t.client)
    await applyContentSeed(db, keys)
    expect((await counts()).client).toBe(11)
    expect((await counts()).service).toBe(3)
  })

  it('force matches by natural key instead (fills what is missing, and brings back a renamed original)', async () => {
    const keys = await insertMedia()
    await applyContentSeed(db, { foto1: keys.foto1! })
    await applyContentSeed(db, keys, { force: true })
    expect((await counts()).gallery).toBe(5)
    await applyContentSeed(db, keys, { force: true })
    expect(await counts()).toMatchObject({ service: 3, fleet: 2, areas: 4, industry: 3, client: 11, gallery: 5 })

    const clients = createAdminService(db, 'clients')
    const [client] = await clients.list()
    await clients.update(client!.id, { status: 'draft', name: 'Nama baru', logoMediaId: null }, 'admin@example.com')
    await applyContentSeed(db, keys, { force: true })
    expect((await counts()).client).toBe(12) // the documented cost of force
  })

  it('records the seed in the audit log under a fixed actor', async () => {
    await applyContentSeed(db, await insertMedia())
    const actors = new Set((await db.select({ a: t.auditLog.actorEmail }).from(t.auditLog)).map((r) => r.a))
    expect([...actors]).toEqual(['seed@content.local'])
    expect(await db.select().from(t.service).where(eq(t.service.status, 'published'))).toHaveLength(0)
  })
})
