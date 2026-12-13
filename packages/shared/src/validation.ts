import { z, type ZodType } from 'zod'
import { isValidEmail, toWhatsAppDigits } from './contact'
import { areaKinds, fleetCategories, galleryCategories, type ListKind, type SingletonKind } from './kinds'

/**
 * Input schemas for the six list content types (spec section 5.1).
 *
 * The database has no CHECK constraints on enum-like columns, so these schemas
 * are the only guard for status, slug format, categories and text lengths.
 * Every text field has a hard cap: rich text is sanitised on the server and that
 * costs CPU roughly in proportion to its size (Workers Free has 10 ms), so the
 * cap is enforced here, before any sanitising.
 */

/** Longest rich-text (Tiptap HTML) field, in characters, before sanitising. */
export const MAX_RICH_TEXT = 100_000
export const MAX_SLUG = 80
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

type TextRule = { max: number; rich?: true }

export type KindSpec = {
  /** Non-translated fields stored on the item row, besides status. */
  scalars: readonly string[]
  /** Translated fields (Indonesian and optional English) and their limits. */
  translation: Readonly<Record<string, TextRule>>
  /** Translated field that must be non-empty (Indonesian) to publish. */
  requiredForPublish?: string
}

export const kindSpecs = {
  services: {
    scalars: ['slug', 'photoMediaId'],
    translation: {
      title: { max: 200 },
      summary: { max: 500 },
      descriptionHtml: { max: MAX_RICH_TEXT, rich: true },
      photoAlt: { max: 200 },
      metaTitle: { max: 200 },
      metaDescription: { max: 500 },
    },
    requiredForPublish: 'title',
  },
  fleet: {
    scalars: ['category', 'name', 'quantity', 'photoMediaId'],
    translation: { specs: { max: 1000 } },
  },
  areas: {
    scalars: ['name', 'province', 'kind'],
    translation: {},
  },
  industries: {
    scalars: ['icon'],
    translation: { name: { max: 200 }, description: { max: 500 } },
    requiredForPublish: 'name',
  },
  clients: {
    scalars: ['name', 'logoMediaId'],
    translation: {},
  },
  gallery: {
    scalars: ['mediaId', 'category'],
    translation: { caption: { max: 500 }, alt: { max: 300 } },
    // Every image needs alternative text (spec 5.2, Media).
    requiredForPublish: 'alt',
  },
} as const satisfies Record<ListKind, KindSpec>

/** Singleton content (spec 5.1): no status, so no `requiredForPublish`. */
export const singletonSpecs = {
  settings: {
    scalars: ['companyName', 'phone', 'whatsapp', 'email', 'address', 'socialLinks', 'logoMediaId', 'ogMediaId'],
    translation: {
      tagline: { max: 200 },
      seoTitle: { max: 200 },
      seoDescription: { max: 500 },
    },
  },
  about: {
    scalars: ['foundedYear', 'photoMediaId', 'legalDocs'],
    translation: {
      title: { max: 200 },
      bodyHtml: { max: MAX_RICH_TEXT, rich: true },
      vision: { max: 2000 },
      mission: { max: 2000 },
      metaTitle: { max: 200 },
      metaDescription: { max: 500 },
    },
  },
} as const satisfies Record<SingletonKind, Omit<KindSpec, 'requiredForPublish'>>

export const MAX_LEGAL_DOCS = 20
export const socialPlatforms = ['instagram', 'facebook', 'linkedin', 'youtube', 'tiktok', 'x'] as const

// ---------------------------------------------------------------- building blocks

const textError = 'Harus berupa teks'
const tooLong = (max: number) => `Maksimal ${max} karakter`

/** Optional text: trimmed, and empty or missing becomes null. */
const optionalText = (max: number) =>
  z
    .string({ error: textError })
    .max(max, { error: tooLong(max) })
    .nullish()
    .transform((v) => {
      const t = v?.trim()
      return t ? t : null
    })

const requiredText = (max: number) =>
  z
    .string({ error: 'Wajib diisi' })
    .trim()
    .min(1, { error: 'Wajib diisi' })
    .max(max, { error: tooLong(max) })

const mediaId = z
  .number({ error: 'Harus berupa angka' })
  .int({ error: 'Harus berupa bilangan bulat' })
  .positive({ error: 'Harus berupa id yang valid' })

const optionalMediaId = mediaId.nullish().transform((v) => v ?? null)

const status = z.enum(['draft', 'published'], { error: 'Status harus draft atau published' })

const slug = z
  .string({ error: 'Wajib diisi' })
  .max(MAX_SLUG, { error: tooLong(MAX_SLUG) })
  .regex(SLUG_PATTERN, { error: 'Hanya huruf kecil, angka, dan tanda hubung (contoh: sewa-tongkang)' })

function translationObject(spec: KindSpec['translation']) {
  return z.object(
    Object.fromEntries(Object.entries(spec).map(([key, rule]) => [key, optionalText(rule.max)])),
    { error: 'Harus berupa objek' },
  )
}

/** `{ id: {...}, en?: {...} | null }`: Indonesian is required, English is optional. */
function translations(spec: KindSpec['translation']) {
  const tr = translationObject(spec)
  return z.object({ id: tr, en: tr.nullish() }, { error: 'Terjemahan wajib berupa objek dengan kunci id' })
}

type Publishable = { status: 'draft' | 'published'; translations?: { id: Record<string, unknown> } }

/** Publishing needs the Indonesian value of the kind's required translated field. */
function publishRule(requiredField: string | undefined) {
  return (value: Publishable, ctx: z.RefinementCtx) => {
    if (!requiredField || value.status !== 'published') return
    const v = value.translations?.id?.[requiredField]
    if (typeof v !== 'string' || v.trim() === '') {
      ctx.addIssue({
        code: 'custom',
        path: ['translations', 'id', requiredField],
        message: 'Wajib diisi dalam Bahasa Indonesia untuk menerbitkan',
      })
    }
  }
}

// ---------------------------------------------------------------- schemas

export const itemSchemas = {
  services: z
    .object({
      status,
      slug,
      photoMediaId: optionalMediaId,
      translations: translations(kindSpecs.services.translation),
    })
    .superRefine(publishRule(kindSpecs.services.requiredForPublish)),

  fleet: z.object({
    status,
    category: z.enum(fleetCategories, { error: 'Kategori tidak dikenal' }),
    name: requiredText(200),
    quantity: z
      .number({ error: 'Harus berupa angka' })
      .int({ error: 'Harus berupa bilangan bulat' })
      .min(0, { error: 'Tidak boleh negatif' })
      .max(1_000_000, { error: 'Terlalu besar' })
      .nullish()
      .transform((v) => v ?? null),
    photoMediaId: optionalMediaId,
    translations: translations(kindSpecs.fleet.translation),
  }),

  areas: z.object({
    status,
    name: requiredText(200),
    province: optionalText(100),
    kind: z.enum(areaKinds, { error: 'Tipe harus city, port, atau island' }),
  }),

  industries: z
    .object({
      status,
      icon: optionalText(50),
      translations: translations(kindSpecs.industries.translation),
    })
    .superRefine(publishRule(kindSpecs.industries.requiredForPublish)),

  // For clients, status means visible (published) or hidden (draft).
  clients: z.object({
    status,
    name: requiredText(200),
    logoMediaId: optionalMediaId,
  }),

  gallery: z
    .object({
      status,
      mediaId: mediaId,
      category: z.enum(galleryCategories, { error: 'Kategori harus fleet atau office' }),
      translations: translations(kindSpecs.gallery.translation),
    })
    .superRefine(publishRule(kindSpecs.gallery.requiredForPublish)),
} satisfies Record<ListKind, ZodType>

export type ItemInputs = { [K in ListKind]: z.output<(typeof itemSchemas)[K]> }

// ------------------------------------------------------------ singletons

/** An http(s) address with a host. Anything else (javascript:, data:, relative) is refused. */
function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname !== ''
  } catch {
    return false
  }
}

const optionalUrl = (max: number) =>
  optionalText(max).refine((v) => v === null || isHttpUrl(v), { error: 'Harus berupa alamat http:// atau https:// yang valid' })

/** Known platforms only (others are dropped); empty entries are dropped; none left stores null. */
const socialLinks = z
  .object(
    Object.fromEntries(socialPlatforms.map((p) => [p, optionalUrl(300)])) as Record<
      (typeof socialPlatforms)[number],
      ReturnType<typeof optionalUrl>
    >,
    { error: 'Harus berupa objek' },
  )
  .nullish()
  .transform((links) => {
    const kept = Object.entries(links ?? {}).filter(([, v]) => v !== null) as [string, string][]
    return kept.length ? (Object.fromEntries(kept) as Partial<Record<(typeof socialPlatforms)[number], string>>) : null
  })

/** Company settings. `whatsapp` is stored as entered; it only has to be a number `toWhatsAppDigits` understands. */
export const settingsSchema = z.object({
  companyName: requiredText(200),
  phone: optionalText(50),
  whatsapp: optionalText(50).refine((v) => v === null || toWhatsAppDigits(v) !== null, {
    error: 'Nomor WhatsApp tidak valid (contoh: 0878 7261 1698 atau +62 878-7261-1698)',
  }),
  email: optionalText(254).refine((v) => v === null || isValidEmail(v), { error: 'Alamat email tidak valid' }),
  address: optionalText(500),
  socialLinks,
  logoMediaId: optionalMediaId,
  ogMediaId: optionalMediaId,
  translations: translations(singletonSpecs.settings.translation),
})

/**
 * One legal document row. A row with neither field is a blank row left in the
 * form and is dropped; a number without a name is an error.
 */
const legalDoc = z
  .object({ name: optionalText(200), number: optionalText(100) }, { error: 'Harus berupa objek' })
  .superRefine((row, ctx) => {
    if (row.name === null && row.number !== null) {
      ctx.addIssue({ code: 'custom', path: ['name'], message: 'Nama dokumen wajib diisi bila nomor diisi' })
    }
  })

const legalDocs = z
  .array(legalDoc, { error: 'Harus berupa daftar' })
  // The cap counts the rows sent, blank ones included, so the request size stays bounded.
  .max(MAX_LEGAL_DOCS, { error: `Maksimal ${MAX_LEGAL_DOCS} dokumen` })
  .nullish()
  .transform((rows) =>
    (rows ?? []).flatMap((r) => (r.name === null ? [] : [r.number === null ? { name: r.name } : { name: r.name, number: r.number }])),
  )

const foundedYear = z
  .number({ error: 'Harus berupa angka' })
  .int({ error: 'Harus berupa bilangan bulat' })
  .min(1800, { error: 'Tahun tidak valid' })
  .refine((y) => y <= new Date().getFullYear(), { error: 'Tahun tidak boleh di masa depan' })
  .nullish()
  .transform((v) => v ?? null)

/** About page. `translations.id.bodyHtml` is sanitised by the service after this passes. */
export const aboutSchema = z.object({
  foundedYear,
  photoMediaId: optionalMediaId,
  legalDocs,
  translations: translations(singletonSpecs.about.translation),
})

export const singletonSchemas = { settings: settingsSchema, about: aboutSchema } satisfies Record<SingletonKind, ZodType>
