/**
 * Initial content (Task 21): the facts the owner gave in spec section 13 plus
 * generic, plain-language draft copy (Indonesian and English) for the three
 * services, the industries, the fleet and the gallery.
 *
 * Rules this file keeps (see docs/content-review.md):
 *  - Nothing invented: no founding year, statistics, certifications, legal
 *    numbers, addresses or phone numbers, vision or mission. Those stay empty.
 *    The only digits in any text are the contacts and the model name LGMG MT50;
 *    the only numbers are the two fleet quantities the owner gave (4 and 1).
 *  - Every list item is `draft` (for clients that means hidden). The owner
 *    reviews and publishes from the admin.
 *  - Settings and About have no draft state: once the public site renders them
 *    they are live, so they only hold what the spec states.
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

const TAGLINE = 'YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS'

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
  translations: Bilingual<{ specs: string }>
}
type SeedArea = { status: 'draft'; name: string; province: string | null; kind: 'city' | 'port' }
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
  about: { translations: Bilingual<{ title: string; bodyHtml: string }> }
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
        // The owner gave one English tagline; there is no Indonesian version yet.
        tagline: TAGLINE,
        seoTitle: 'PT Srikandi Batanghari Indonesia - Ekspedisi, Sewa Truk, dan Sewa Tongkang',
        seoDescription:
          'Jasa ekspedisi dan pengangkutan, sewa truk dan armada angkutan, serta sewa tongkang dan transportasi sungai.',
      },
      en: {
        tagline: TAGLINE,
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
          '<p>PT Srikandi Batanghari Indonesia menyediakan jasa ekspedisi dan pengangkutan, sewa truk dan armada angkutan, serta sewa tongkang dan transportasi sungai.</p>' +
          '<p>Kami melayani kebutuhan sektor pertambangan, perkebunan, serta perdagangan dan distribusi komoditas di Kalimantan, Jambi, Palembang, dan Pekanbaru.</p>',
      },
      en: {
        title: 'About Us',
        bodyHtml:
          '<p>PT Srikandi Batanghari Indonesia provides expedition and transportation, truck and transport fleet rental, and barge rental and river transportation services.</p>' +
          '<p>We serve the mining, plantation, and commodity trading and distribution sectors in Kalimantan, Jambi, Palembang, and Pekanbaru.</p>',
      },
    },
  },

  services: [
    {
      status: 'draft',
      slug: 'ekspedisi-dan-pengangkutan',
      photo: 'foto3',
      translations: {
        id: {
          title: 'Ekspedisi dan Pengangkutan',
          summary:
            'Jasa ekspedisi dan pengangkutan barang untuk kebutuhan pertambangan, perkebunan, serta perdagangan dan distribusi komoditas.',
          descriptionHtml:
            '<p>Kami menyediakan jasa ekspedisi dan pengangkutan untuk memindahkan barang dan muatan dari lokasi asal ke tujuan.</p>' +
            '<p>Layanan ini melayani kebutuhan sektor pertambangan, perkebunan, serta perdagangan dan distribusi komoditas di Kalimantan, Jambi, Palembang, dan Pekanbaru.</p>',
          photoAlt: 'Dump truck menurunkan muatan di tepi sungai',
        },
        en: {
          title: 'Expedition and Transportation',
          summary:
            'Expedition and transportation services for mining, plantation, and commodity trading and distribution.',
          descriptionHtml:
            '<p>We provide expedition and transportation services to move goods and cargo from origin to destination.</p>' +
            '<p>This service supports the mining, plantation, and commodity trading and distribution sectors in Kalimantan, Jambi, Palembang, and Pekanbaru.</p>',
          photoAlt: 'Dump trucks unloading at the river bank',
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
          summary: 'Jasa sewa truk dan armada angkutan untuk mengangkut material dan komoditas.',
          descriptionHtml:
            '<p>Kami menyewakan truk dan armada angkutan untuk kebutuhan pengangkutan material dan komoditas.</p>' +
            '<p>Armada kami mencakup dump truck LGMG MT50.</p>',
          photoAlt: 'Dump truck berjajar',
        },
        en: {
          title: 'Truck and Transport Fleet Rental',
          summary: 'Truck and transport fleet rental for hauling materials and commodities.',
          descriptionHtml:
            '<p>We rent out trucks and transport fleet for hauling materials and commodities.</p>' +
            '<p>Our fleet includes the LGMG MT50 dump truck.</p>',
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
          summary: 'Jasa sewa tongkang dan transportasi sungai untuk mengangkut muatan melalui jalur sungai.',
          descriptionHtml:
            '<p>Kami menyewakan tongkang dan menyediakan layanan transportasi sungai untuk mengangkut muatan melalui jalur sungai.</p>' +
            '<p>Layanan ini melengkapi pengangkutan darat untuk kebutuhan pertambangan, perkebunan, serta perdagangan dan distribusi komoditas.</p>',
          photoAlt: 'Tongkang di sungai',
        },
        en: {
          title: 'Barge Rental and River Transportation',
          summary: 'Barge rental and river transportation for carrying cargo along rivers.',
          descriptionHtml:
            '<p>We rent out barges and provide river transportation to carry cargo along rivers.</p>' +
            '<p>This service complements land transportation for mining, plantation, and commodity trading and distribution.</p>',
          photoAlt: 'A barge on the river',
        },
      },
    },
  ],

  // Only the two kinds the owner wants listed. The company also owns an excavator and a tugboat
  // (they appear in photos) but they are deliberately not fleet items; the admin can add them later.
  fleet: [
    {
      status: 'draft',
      category: 'dump_truck',
      name: 'Dump Truck LGMG MT50',
      quantity: 4,
      photo: 'foto5',
      translations: {
        id: { specs: 'Dump truck untuk mengangkut material dan komoditas.' },
        en: { specs: 'Dump truck for hauling materials and commodities.' },
      },
    },
    {
      status: 'draft',
      category: 'barge',
      name: 'Tongkang',
      quantity: 1,
      photo: 'foto4',
      translations: {
        id: { specs: 'Tongkang untuk mengangkut muatan melalui sungai.' },
        en: { specs: 'Barge for carrying cargo along rivers.' },
      },
    },
  ],

  // The spec gives names only. Province stays empty and kind is the default `city`; the owner or
  // admin sets them (Kalimantan is a region, so `city` is only a placeholder there).
  areas: ['Kalimantan', 'Jambi', 'Palembang', 'Pekanbaru'].map((name) => ({
    status: 'draft' as const,
    name,
    province: null,
    kind: 'city' as const,
  })),

  industries: [
    {
      status: 'draft',
      icon: null,
      translations: {
        id: { name: 'Pertambangan', description: 'Pengangkutan material dan muatan untuk kegiatan pertambangan.' },
        en: { name: 'Mining', description: 'Transport of materials and cargo for mining operations.' },
      },
    },
    {
      status: 'draft',
      icon: null,
      translations: {
        id: { name: 'Perkebunan', description: 'Pengangkutan hasil dan kebutuhan kegiatan perkebunan.' },
        en: { name: 'Plantation', description: 'Transport of produce and supplies for plantation operations.' },
      },
    },
    {
      status: 'draft',
      icon: null,
      translations: {
        id: {
          name: 'Perdagangan dan Distribusi Komoditas',
          description: 'Pengangkutan komoditas untuk kegiatan perdagangan dan distribusi.',
        },
        en: {
          name: 'Commodity Trading and Distribution',
          description: 'Commodity transport for trading and distribution.',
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

  // All `fleet`: there are no office photos, so nothing goes in the `office` category.
  gallery: [
    {
      status: 'draft',
      category: 'fleet',
      photo: 'foto1',
      translations: {
        id: { caption: 'Area tambang', alt: 'Ekskavator dan dump truck kuning di area tambang' },
        en: { caption: 'Mine site', alt: 'Excavator and yellow dump truck at a mine site' },
      },
    },
    {
      status: 'draft',
      category: 'fleet',
      photo: 'foto2',
      translations: {
        id: { caption: 'Pemuatan dump truck', alt: 'Ekskavator memuat dump truck' },
        en: { caption: 'Loading a dump truck', alt: 'Excavator loading a dump truck' },
      },
    },
    {
      status: 'draft',
      category: 'fleet',
      photo: 'foto3',
      translations: {
        id: { caption: 'Bongkar muatan di tepi sungai', alt: 'Dump truck menurunkan muatan di tepi sungai' },
        en: { caption: 'Unloading at the river bank', alt: 'Dump trucks unloading at the river bank' },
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
        id: { caption: 'Kapal tunda dan tongkang', alt: 'Kapal tunda menarik tongkang' },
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

/** About input as `aboutSchema` expects it. No vision, mission, founding year or legal documents. */
export function seedAboutInput(_keys: MediaKeys = {}) {
  const a = seedContent.about
  const empty = { vision: null, mission: null, metaTitle: null, metaDescription: null }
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

/** What identifies an item already in the database, per kind. Seeds never touch a matching item. */
const naturalKeys: { [K in ListKind]: { seed: (item: SeedContent[K][number], keys: MediaKeys) => string | number | null; saved: (row: Record<string, unknown>) => unknown } } = {
  services: { seed: (i) => i.slug, saved: (r) => r.slug },
  fleet: { seed: (i) => i.name, saved: (r) => r.name },
  areas: { seed: (i) => i.name, saved: (r) => r.name },
  industries: { seed: (i) => i.translations.id.name, saved: (r) => (r.translations as { id: { name: string | null } }).id.name },
  clients: { seed: (i) => i.name, saved: (r) => r.name },
  // A gallery item is its photo; a photo without a media row cannot be seeded (mediaId is required).
  gallery: { seed: (i, keys) => mediaOf(keys, i.photo), saved: (r) => r.mediaId },
}

/**
 * Write the initial content as drafts. Idempotent and safe to re-run:
 *  - A list item is created only when none with its natural key exists (slug for services, name
 *    for fleet, areas and clients, Indonesian name for industries, photo for the gallery). An
 *    existing item is left exactly as it is, so edits made in the admin since survive.
 *  - Settings and About are written only while they have never been saved.
 *  - `mediaKeys` maps asset names (`foto1`..`foto8`, `logo`) to `media.id`. A missing name, or an
 *    id with no media row, means no photo for that item; a gallery item without its photo is
 *    skipped (it is created by a later run that has the photo). Nothing here throws for that.
 */
export async function applyContentSeed(db: Db, mediaKeys: Record<string, number>): Promise<void> {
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
    const rule = naturalKeys[kind] as (typeof naturalKeys)[ListKind]
    const saved = new Set((await service.list()).map((row) => rule.saved(row)))
    for (const item of seedContent[kind] as SeedContent[ListKind]) {
      const key = (rule.seed as (i: unknown, k: MediaKeys) => string | number | null)(item, keys)
      if (key === null || saved.has(key)) continue
      await service.create(seedInput(kind, item as never, keys), SEED_ACTOR)
      saved.add(key)
    }
  }
}
