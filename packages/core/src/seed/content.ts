/**
 * Initial content (Task 21): the facts the owner gave in spec section 13 plus
 * generic, plain-language draft copy (Indonesian and English) for the three
 * services, the industries, the fleet and the gallery.
 *
 * Rules this file keeps (see docs/content-review.md):
 *  - Nothing invented: no founding year, statistics, certifications, legal
 *    numbers, addresses or phone numbers. Those stay empty.
 *  - The one exception is the About body, vision and mission: the owner's own text
 *    (given 2026-12-12/13, Indonesian). The English is the assistant's literal draft
 *    translation, flagged for the owner in docs/content-review.md. The copy guards in
 *    content.test.ts exempt exactly those strings (OWNER_PROVIDED_TEXT).
 *  - The only digits in any text are the contacts and the model name LGMG MT50;
 *    the only numbers are the two fleet quantities the owner gave (4 and 1).
 *  - Outside the owner's About text, copy states only what spec section 13 gives: the three service names, the
 *    industry names, the fleet, the areas. It names no cargo or commodity, no
 *    capability, capacity or service level, and never pairs an industry or a
 *    service with an area (the spec lists them separately). A test guards a
 *    denylist of such words.
 *  - Every list item is `draft` (for clients that means hidden). The owner
 *    reviews and publishes from the admin.
 *  - Settings and About have no draft state: once the public site renders them
 *    they are live, so they only hold what the spec and the owner state.
 *
 * `applyContentSeed` writes through the same admin services (and so the same
 * zod validation, sanitising and audit log) the CMS uses.
 */
import { inArray } from 'drizzle-orm'
import { listKinds, type FleetCategory, type GalleryCategory, type ListKind } from '@sbi/shared'
import { createAdminService, createSingletonService } from '../admin-service'
import type { Db } from '../db'
import * as t from '../schema'

/** Names the photo and logo files go by; `mediaKeys` maps them to `media.id`. */
export const assetNames = ['foto1', 'foto2', 'foto3', 'foto4', 'foto5', 'foto6', 'foto7', 'foto8', 'logo'] as const
export type AssetName = (typeof assetNames)[number]

type Bilingual<T> = { id: T; en: T }

/**
 * The owner's tagline (spec 13 gives it in capitals) in the sentence case the owner approved on
 * 2026-12-13, plus the approved Indonesian version (docs/design/direction.md section 13, decision 3).
 */
const TAGLINE = {
  id: 'Mitra tepercaya Anda dalam pertambangan, transportasi, dan logistik',
  en: 'Your trusted partner in mining, transportation & logistics',
}

type SeedService = {
  status: 'draft'
  slug: string
  photo?: AssetName
  translations: Bilingual<{ title: string; summary: string; descriptionHtml: string; photoAlt: string }>
}
type SeedFleet = {
  status: 'draft'
  category: FleetCategory
  name: string
  quantity: number
  photo?: AssetName
  translations: Bilingual<{ specs: string | null }>
}
type SeedArea = { status: 'draft'; name: string; province: string | null; kind: 'city' | 'port' | 'island' }
type SeedIndustry = {
  status: 'draft'
  icon: string | null
  translations: Bilingual<{ name: string; description: string }>
}
type SeedClient = { status: 'draft'; name: string }
type SeedGallery = {
  status: 'draft'
  category: GalleryCategory
  photo: AssetName
  translations: Bilingual<{ caption: string; alt: string }>
}

export type SeedContent = {
  settings: {
    companyName: string
    whatsapp: string
    email: string
    logo: AssetName
    translations: Bilingual<{ tagline: string; seoTitle: string; seoDescription: string }>
  }
  about: { translations: Bilingual<{ title: string; bodyHtml: string; vision: string; mission: string }> }
  services: SeedService[]
  fleet: SeedFleet[]
  areas: SeedArea[]
  industries: SeedIndustry[]
  clients: SeedClient[]
  gallery: SeedGallery[]
}

export const seedContent: SeedContent = {
  settings: {
    companyName: 'PT Srikandi Batanghari Indonesia',
    whatsapp: '087872611698',
    email: 'srikandibatanghariindonesia@gmail.com',
    logo: 'logo',
    translations: {
      id: {
        tagline: TAGLINE.id,
        seoTitle: 'PT Srikandi Batanghari Indonesia - Ekspedisi, Sewa Truk, dan Sewa Tongkang',
        seoDescription:
          'Jasa ekspedisi dan pengangkutan, sewa truk dan armada angkutan, serta sewa tongkang dan transportasi sungai.',
      },
      en: {
        tagline: TAGLINE.en,
        seoTitle: 'PT Srikandi Batanghari Indonesia - Expedition, Truck Rental, and Barge Rental',
        seoDescription:
          'Expedition and transportation, truck and transport fleet rental, and barge rental and river transportation services.',
      },
    },
  },

  about: {
    translations: {
      id: {
        title: 'Tentang Kami',
        bodyHtml:
          '<p>PT Srikandi Batanghari Indonesia adalah perusahaan jasa transportasi dan logistik yang melayani kebutuhan angkutan bagi industri pertambangan, perkebunan, serta perdagangan dan distribusi komoditas.</p>' +
          '<p>Kami menyediakan jasa ekspedisi dan pengangkutan, sewa truk dan armada angkutan, serta sewa tongkang untuk transportasi sungai. Armada kami terdiri dari dump truck tambang LGMG MT50 dan tongkang, dengan wilayah layanan di Kalimantan, Jambi, Palembang, dan Pekanbaru.</p>' +
          '<p>Sesuai semboyan kami, Your Trusted Partner in Mining, Transportation &amp; Logistics, kami berkomitmen menjadi mitra yang dapat diandalkan bagi setiap klien.</p>',
        vision: 'Menjadi mitra transportasi dan logistik terpercaya bagi industri pertambangan, perkebunan, dan komoditas di Sumatra dan Kalimantan.',
        // Plain text, one point per line: the public page shows several lines as a list.
        mission: [
          'Mengutamakan keselamatan kerja di setiap operasi.',
          'Menyediakan armada yang terawat dan siap operasi.',
          'Menjaga ketepatan waktu dan keterbukaan biaya.',
        ].join('\n'),
      },
      en: {
        title: 'About Us',
        // Draft translation by the assistant of the owner's text above: literal, to be reviewed by the owner.
        bodyHtml:
          '<p>PT Srikandi Batanghari Indonesia is a transportation and logistics services company that serves the transportation needs of the mining, plantation, and commodity trading and distribution industries.</p>' +
          '<p>We provide expedition and transportation services, truck and transport fleet rental, and barge rental for river transportation. Our fleet consists of LGMG MT50 mining dump trucks and barges, with service areas in Kalimantan, Jambi, Palembang, and Pekanbaru.</p>' +
          '<p>In line with our motto, Your Trusted Partner in Mining, Transportation &amp; Logistics, we are committed to being a reliable partner for every client.</p>',
        vision: 'To become a trusted transportation and logistics partner for the mining, plantation, and commodity industries in Sumatra and Kalimantan.',
        mission: [
          'Put work safety first in every operation.',
          'Provide a well-maintained fleet that is ready to operate.',
          'Maintain punctuality and cost transparency.',
        ].join('\n'),
      },
    },
  },

  // One plain sentence per service: the owner gave the service names and nothing else about them.
  services: [
    {
      status: 'draft',
      slug: 'ekspedisi-dan-pengangkutan',
      photo: 'foto3',
      translations: {
        id: {
          title: 'Ekspedisi dan Pengangkutan',
          summary: 'Jasa ekspedisi dan pengangkutan.',
          descriptionHtml: '<p>PT Srikandi Batanghari Indonesia menyediakan jasa ekspedisi dan pengangkutan.</p>',
          photoAlt: 'Dump truck di tepi sungai',
        },
        en: {
          title: 'Expedition and Transportation',
          summary: 'Expedition and transportation services.',
          descriptionHtml: '<p>PT Srikandi Batanghari Indonesia provides expedition and transportation services.</p>',
          photoAlt: 'Dump trucks at the river bank',
        },
      },
    },
    {
      status: 'draft',
      slug: 'sewa-truk-dan-armada-angkutan',
      photo: 'foto5',
      translations: {
        id: {
          title: 'Sewa Truk dan Armada Angkutan',
          summary: 'Jasa sewa truk dan armada angkutan.',
          descriptionHtml: '<p>PT Srikandi Batanghari Indonesia menyediakan jasa sewa truk dan armada angkutan.</p>',
          photoAlt: 'Dump truck berjajar',
        },
        en: {
          title: 'Truck and Transport Fleet Rental',
          summary: 'Truck and transport fleet rental services.',
          descriptionHtml: '<p>PT Srikandi Batanghari Indonesia provides truck and transport fleet rental services.</p>',
          photoAlt: 'Dump trucks parked in a row',
        },
      },
    },
    {
      status: 'draft',
      slug: 'sewa-tongkang-dan-transportasi-sungai',
      photo: 'foto7',
      translations: {
        id: {
          title: 'Sewa Tongkang dan Transportasi Sungai',
          summary: 'Jasa sewa tongkang dan transportasi sungai.',
          descriptionHtml: '<p>PT Srikandi Batanghari Indonesia menyediakan jasa sewa tongkang dan transportasi sungai.</p>',
          photoAlt: 'Tongkang',
        },
        en: {
          title: 'Barge Rental and River Transportation',
          summary: 'Barge rental and river transportation services.',
          descriptionHtml: '<p>PT Srikandi Batanghari Indonesia provides barge rental and river transportation services.</p>',
          photoAlt: 'A barge',
        },
      },
    },
  ],

  // Only the two kinds the owner wants listed. The company also owns an excavator and a tugboat
  // (they appear in photos) but they are deliberately not fleet items; the admin can add them later.
  // No specifications: the owner gave a model and a quantity only.
  fleet: [
    {
      status: 'draft',
      category: 'dump_truck',
      name: 'Dump Truck LGMG MT50',
      quantity: 4,
      photo: 'foto5',
      translations: {
        id: { specs: null },
        en: { specs: null },
      },
    },
    {
      status: 'draft',
      category: 'barge',
      name: 'Tongkang',
      quantity: 1,
      photo: 'foto4',
      translations: {
        id: { specs: null },
        en: { specs: null },
      },
    },
  ],

  // Names from the spec. Province stays empty. Kalimantan is an island (owner, 2026-12-13); the
  // other three keep the default `city` until the owner or admin says otherwise.
  areas: [
    { name: 'Kalimantan', kind: 'island' as const },
    { name: 'Jambi', kind: 'city' as const },
    { name: 'Palembang', kind: 'city' as const },
    { name: 'Pekanbaru', kind: 'city' as const },
  ].map((area) => ({ status: 'draft' as const, province: null, ...area })),

  industries: [
    {
      status: 'draft',
      icon: null,
      translations: {
        id: { name: 'Pertambangan', description: 'Layanan transportasi untuk sektor pertambangan.' },
        en: { name: 'Mining', description: 'Transportation services for the mining sector.' },
      },
    },
    {
      status: 'draft',
      icon: null,
      translations: {
        id: { name: 'Perkebunan', description: 'Layanan transportasi untuk sektor perkebunan.' },
        en: { name: 'Plantation', description: 'Transportation services for the plantation sector.' },
      },
    },
    {
      status: 'draft',
      icon: null,
      translations: {
        id: {
          name: 'Perdagangan dan Distribusi Komoditas',
          description: 'Layanan transportasi untuk sektor perdagangan dan distribusi komoditas.',
        },
        en: {
          name: 'Commodity Trading and Distribution',
          description: 'Transportation services for the commodity trading and distribution sector.',
        },
      },
    },
  ],

  // Spelled exactly as in spec section 13. Draft = hidden on the public site (clients have no
  // other state). Two spellings still need the owner's confirmation (docs/content-review.md).
  clients: [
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
  ].map((name) => ({ status: 'draft' as const, name })),

  // All `fleet`: there are no office photos, so nothing goes in the `office` category. Captions and
  // alt texts say only what spec section 13 says each photo shows.
  gallery: [
    {
      status: 'draft',
      category: 'fleet',
      photo: 'foto1',
      translations: {
        id: { caption: 'Tambang', alt: 'Ekskavator dan dump truck kuning di tambang' },
        en: { caption: 'Mine', alt: 'Excavator and yellow dump truck at a mine' },
      },
    },
    {
      status: 'draft',
      category: 'fleet',
      photo: 'foto2',
      translations: {
        id: { caption: 'Ekskavator dan dump truck', alt: 'Ekskavator memuat dump truck' },
        en: { caption: 'Excavator and dump truck', alt: 'Excavator loading a dump truck' },
      },
    },
    {
      status: 'draft',
      category: 'fleet',
      photo: 'foto3',
      translations: {
        id: { caption: 'Dump truck di tepi sungai', alt: 'Dump truck di tepi sungai' },
        en: { caption: 'Dump trucks at the river bank', alt: 'Dump trucks at the river bank' },
      },
    },
    {
      status: 'draft',
      category: 'fleet',
      photo: 'foto6',
      translations: {
        id: { caption: 'Dump truck sedang dimuat', alt: 'Dump truck sedang dimuat' },
        en: { caption: 'A dump truck being loaded', alt: 'A dump truck being loaded' },
      },
    },
    {
      status: 'draft',
      category: 'fleet',
      photo: 'foto8',
      translations: {
        id: { caption: 'Kapal tunda dan tongkang', alt: 'Kapal tunda dengan tongkang' },
        en: { caption: 'Tugboat and barge', alt: 'Tugboat with a barge' },
      },
    },
  ],
}

// --------------------------------------------------------------- inputs

/** `mediaKeys`: asset name -> media.id. A name that is absent just means no photo. */
export type MediaKeys = Record<string, number>
const mediaOf = (keys: MediaKeys, name: AssetName | undefined): number | null => (name ? (keys[name] ?? null) : null)

/**
 * The admin API input for one seeded list item: the same shape `itemSchemas`
 * validates. `photo` becomes `photoMediaId` (or `mediaId` for the gallery),
 * null when the asset has no media row.
 */
export function seedInput<K extends ListKind>(kind: K, item: SeedContent[K][number], keys: MediaKeys): Record<string, unknown> {
  switch (kind) {
    case 'services': {
      const { photo, ...rest } = item as SeedService
      return { ...rest, photoMediaId: mediaOf(keys, photo) }
    }
    case 'fleet': {
      const { photo, ...rest } = item as SeedFleet
      return { ...rest, photoMediaId: mediaOf(keys, photo) }
    }
    case 'gallery': {
      const { photo, ...rest } = item as SeedGallery
      return { ...rest, mediaId: mediaOf(keys, photo) }
    }
    default:
      return { ...(item as Record<string, unknown>) }
  }
}

/** Settings input as `settingsSchema` expects it. Fields the owner has not given are null. */
export function seedSettingsInput(keys: MediaKeys) {
  const s = seedContent.settings
  return {
    companyName: s.companyName,
    phone: null,
    whatsapp: s.whatsapp,
    email: s.email,
    address: null,
    socialLinks: null,
    logoMediaId: mediaOf(keys, s.logo),
    ogMediaId: null,
    translations: s.translations,
  }
}

/** About input as `aboutSchema` expects it. No founding year, legal documents or About meta. */
export function seedAboutInput(_keys: MediaKeys = {}) {
  const a = seedContent.about
  const empty = { metaTitle: null, metaDescription: null }
  return {
    foundedYear: null,
    photoMediaId: null,
    legalDocs: [] as { name: string; number?: string }[],
    translations: {
      id: { ...a.translations.id, ...empty },
      en: { ...a.translations.en, ...empty },
    },
  }
}

// ----------------------------------------------------------------- apply

/** Written to the audit log for every seeded row. */
export const SEED_ACTOR = 'seed@content.local'

/**
 * What identifies an item already in the database, per kind. Only used with `force`: by default
 * a kind that has any row at all is skipped, because slug, name and photo can all be edited in the
 * admin, and matching on them would bring back the original of an item an admin corrected.
 */
const naturalKeys: { [K in ListKind]: { seed: (item: SeedContent[K][number], keys: MediaKeys) => string | number | null; saved: (row: Record<string, unknown>) => unknown } } = {
  services: { seed: (i) => i.slug, saved: (r) => r.slug },
  fleet: { seed: (i) => i.name, saved: (r) => r.name },
  areas: { seed: (i) => i.name, saved: (r) => r.name },
  industries: { seed: (i) => i.translations.id.name, saved: (r) => (r.translations as { id: { name: string | null } }).id.name },
  clients: { seed: (i) => i.name, saved: (r) => r.name },
  // A gallery item is its photo; a photo without a media row cannot be seeded (mediaId is required).
  gallery: { seed: (i, keys) => mediaOf(keys, i.photo), saved: (r) => r.mediaId },
}

export type ApplyOptions = {
  /**
   * Match each seed item to the database by natural key (slug for services; name for fleet, areas
   * and clients; Indonesian name for industries; photo for the gallery) and create only the ones
   * missing, even in a kind that already has rows. Warning: an item whose key an admin has since
   * changed (a corrected client spelling, a new slug, a swapped photo) is not recognised and its
   * original comes back as a new draft. Meant for a deliberate top-up, never for routine runs.
   */
  force?: boolean
}

/**
 * Write the initial content as drafts. Safe to re-run:
 *  - A list kind (services, fleet, areas, industries, clients, gallery) is seeded only while it
 *    has no rows. Once it has any, the whole kind is left exactly as it is, so edits, renames,
 *    deletions of single items and new items made in the admin since are never undone or
 *    duplicated. Each kind is decided on its own. (Pass `{ force: true }` to match by natural key.)
 *  - Settings and About are written only while they have never been saved.
 *  - `mediaKeys` maps asset names (`foto1`..`foto8`, `logo`) to `media.id`. A missing name, or an
 *    id with no media row, means no photo for that item; a gallery item without its photo is
 *    skipped. Nothing here throws for that. Because a kind with rows is skipped, a first run with
 *    only some photos leaves the rest to the admin (or to `force`).
 *  - A local dev database that still holds old fixture rows (the former dev seed) is therefore not
 *    seeded for those kinds: reset it first (delete apps/web/.wrangler/state/v3/d1 and migrate).
 */
export async function applyContentSeed(db: Db, mediaKeys: Record<string, number>, options: ApplyOptions = {}): Promise<void> {
  const wanted = [...new Set(Object.values(mediaKeys))]
  const present = wanted.length ? await db.select({ id: t.media.id }).from(t.media).where(inArray(t.media.id, wanted)) : []
  const known = new Set(present.map((r) => r.id))
  const keys: MediaKeys = Object.fromEntries(Object.entries(mediaKeys).filter(([, id]) => known.has(id)))

  const settings = createSingletonService(db, 'settings')
  if ((await settings.get()).updatedAt === null) await settings.save(seedSettingsInput(keys), SEED_ACTOR)
  const about = createSingletonService(db, 'about')
  if ((await about.get()).updatedAt === null) await about.save(seedAboutInput(keys), SEED_ACTOR)

  for (const kind of listKinds) {
    const service = createAdminService(db, kind)
    const existing = await service.list()
    if (existing.length > 0 && !options.force) continue
    const rule = naturalKeys[kind] as (typeof naturalKeys)[ListKind]
    const saved = new Set(existing.map((row) => rule.saved(row)))
    for (const item of seedContent[kind] as SeedContent[ListKind]) {
      const key = (rule.seed as (i: unknown, k: MediaKeys) => string | number | null)(item, keys)
      if (key === null || saved.has(key)) continue
      await service.create(seedInput(kind, item as never, keys), SEED_ACTOR)
      saved.add(key)
    }
  }
}
