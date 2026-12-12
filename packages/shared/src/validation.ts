import { z, type ZodType } from 'zod'
import { areaKinds, fleetCategories, galleryCategories, type ListKind } from './kinds'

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
    kind: z.enum(areaKinds, { error: 'Tipe harus city atau port' }),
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
