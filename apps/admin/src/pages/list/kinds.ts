import { MAX_SLUG, type ListKind, type Locale, type Status } from '@sbi/shared'

/**
 * One typed description of the six list content types. ListPage and ItemForm
 * are driven only by this file, so a new kind needs no new screen.
 *
 * Every payload is built from these field definitions. The API replaces the
 * whole item on PUT: a field left out is cleared and an unknown key is dropped
 * silently, so a typo here would erase data without any error. kinds.test.ts
 * checks every name against the shared schemas for that reason.
 */

export type FieldType = 'text' | 'textarea' | 'rich' | 'number' | 'select' | 'media'

export type FieldDef = {
  /** Scalar key on the item, or (when `translatable`) the key inside `translations.<locale>`. */
  name: string
  label: string
  type: FieldType
  /** True for ID/EN fields; false for fields stored once. */
  translatable: boolean
  /** 'id': the Indonesian value is needed to publish. 'always': needed to save at all. */
  required?: 'id' | 'always'
}

export type KindConfig = { label: string; path: string; fields: FieldDef[] }

export const kindConfigs: Record<ListKind, KindConfig> = {
  services: {
    label: 'Layanan',
    path: 'layanan',
    fields: [
      { name: 'slug', label: 'Slug (alamat halaman)', type: 'text', translatable: false, required: 'always' },
      { name: 'photoMediaId', label: 'Foto utama', type: 'media', translatable: false },
      { name: 'title', label: 'Judul', type: 'text', translatable: true, required: 'id' },
      { name: 'summary', label: 'Ringkasan', type: 'textarea', translatable: true },
      { name: 'descriptionHtml', label: 'Deskripsi', type: 'rich', translatable: true },
      { name: 'photoAlt', label: 'Teks alternatif foto', type: 'text', translatable: true },
      { name: 'metaTitle', label: 'Judul meta (SEO)', type: 'text', translatable: true },
      { name: 'metaDescription', label: 'Deskripsi meta (SEO)', type: 'textarea', translatable: true },
    ],
  },
  fleet: {
    label: 'Armada',
    path: 'armada',
    fields: [
      { name: 'category', label: 'Kategori', type: 'select', translatable: false, required: 'always' },
      { name: 'name', label: 'Nama / model', type: 'text', translatable: false, required: 'always' },
      { name: 'quantity', label: 'Jumlah (unit)', type: 'number', translatable: false },
      { name: 'photoMediaId', label: 'Foto', type: 'media', translatable: false },
      { name: 'specs', label: 'Spesifikasi', type: 'textarea', translatable: true },
    ],
  },
  areas: {
    label: 'Area Layanan',
    path: 'area-layanan',
    fields: [
      { name: 'name', label: 'Nama tempat', type: 'text', translatable: false, required: 'always' },
      { name: 'province', label: 'Provinsi', type: 'text', translatable: false },
      { name: 'kind', label: 'Tipe', type: 'select', translatable: false, required: 'always' },
    ],
  },
  industries: {
    label: 'Industri yang Dilayani',
    path: 'industri',
    fields: [
      { name: 'icon', label: 'Ikon (nama)', type: 'text', translatable: false },
      { name: 'name', label: 'Nama', type: 'text', translatable: true, required: 'id' },
      { name: 'description', label: 'Deskripsi singkat', type: 'textarea', translatable: true },
    ],
  },
  clients: {
    label: 'Klien',
    path: 'klien',
    fields: [
      { name: 'name', label: 'Nama klien', type: 'text', translatable: false, required: 'always' },
      { name: 'logoMediaId', label: 'Logo (opsional)', type: 'media', translatable: false },
    ],
  },
  gallery: {
    label: 'Galeri',
    path: 'galeri',
    fields: [
      { name: 'mediaId', label: 'Foto', type: 'media', translatable: false, required: 'always' },
      { name: 'category', label: 'Kategori', type: 'select', translatable: false, required: 'always' },
      { name: 'caption', label: 'Keterangan', type: 'textarea', translatable: true },
      { name: 'alt', label: 'Teks alternatif', type: 'text', translatable: true, required: 'id' },
    ],
  },
}

// ------------------------------------------------------------------ extras

export type AdminItem = {
  id: number
  status: Status
  sortOrder: number
  createdAt: number
  updatedAt: number
} & Record<string, unknown>

type Option = { value: string; label: string }

export type StatusLabels = {
  /** Badge text. */
  draft: string
  published: string
  /** Buttons that save with that status. */
  saveDraft: string
  publish: string
  /** Published item: save and stay published / switch off. */
  saveChanges: string
  unpublish: string
  /** Sentence used in confirmations and notices. */
  draftNotice: string
  publishedNotice: string
}

const publishLabels: StatusLabels = {
  draft: 'Draf',
  published: 'Terbit',
  saveDraft: 'Simpan Draf',
  publish: 'Terbitkan',
  saveChanges: 'Simpan Perubahan',
  unpublish: 'Jadikan Draf',
  draftNotice: 'Tersimpan sebagai draf (belum tampil di situs).',
  publishedNotice: 'Tersimpan dan tayang di situs.',
}

/** For clients, status means "shown on the site" or "hidden" (spec 5.1). */
const visibilityLabels: StatusLabels = {
  draft: 'Disembunyikan',
  published: 'Tampil',
  saveDraft: 'Simpan & Sembunyikan',
  publish: 'Simpan & Tampilkan',
  saveChanges: 'Simpan Perubahan',
  unpublish: 'Sembunyikan',
  draftNotice: 'Tersimpan dan disembunyikan dari situs.',
  publishedNotice: 'Tersimpan dan tampil di situs.',
}

/** Where the public site shows a kind. Services alone have a page per item. */
type PreviewTarget = { path: (item: AdminItem) => string; hash?: string }

export type KindMeta = {
  /** Singular noun for buttons ("Tambah layanan"). */
  singular: string
  statusLabels: StatusLabels
  preview: PreviewTarget
  /** Options of `select` fields, by field name. */
  options: Record<string, Option[]>
  /** Help text under a field, by field name. */
  hints: Record<string, string>
  /** Optional input attributes, by field name. */
  placeholders: Record<string, string>
  /** Row title (plain text) in the list. */
  titleOf: (item: AdminItem) => string
  /** Small secondary line in the list. */
  subtitleOf: (item: AdminItem) => string
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const tr = (item: AdminItem, locale: Locale, key: string): string => {
  const translations = item.translations as Record<string, Record<string, unknown> | null> | undefined
  return str(translations?.[locale]?.[key])
}
const optionLabel = (options: Option[], value: unknown): string => options.find((o) => o.value === value)?.label ?? ''

const fleetOptions: Option[] = [
  { value: 'dump_truck', label: 'Dump truck' },
  { value: 'excavator', label: 'Ekskavator' },
  { value: 'barge', label: 'Tongkang' },
  { value: 'tugboat', label: 'Kapal tunda' },
  { value: 'other', label: 'Lainnya' },
]
const areaOptions: Option[] = [
  { value: 'city', label: 'Kota' },
  { value: 'port', label: 'Pelabuhan' },
  { value: 'island', label: 'Pulau' },
]
const galleryOptions: Option[] = [
  { value: 'fleet', label: 'Armada' },
  { value: 'office', label: 'Kantor' },
]

export const kindMeta: Record<ListKind, KindMeta> = {
  services: {
    singular: 'layanan',
    statusLabels: publishLabels,
    preview: { path: (item) => `/layanan/${encodeURIComponent(str(item.slug))}` },
    options: {},
    hints: {
      slug: 'Dipakai di alamat halaman, sama untuk Indonesia dan English. Huruf kecil, angka, dan tanda hubung. Contoh: sewa-tongkang',
      descriptionHtml: 'Gunakan tombol di atas editor untuk huruf tebal, miring, daftar, judul, dan tautan.',
    },
    placeholders: { slug: 'sewa-tongkang' },
    titleOf: (item) => tr(item, 'id', 'title') || str(item.slug),
    subtitleOf: (item) => (str(item.slug) ? `/layanan/${str(item.slug)}` : ''),
  },
  fleet: {
    singular: 'armada',
    statusLabels: publishLabels,
    preview: { path: () => '/armada' },
    options: { category: fleetOptions },
    hints: {
      specs: 'Tulis satu spesifikasi per baris dengan format "Label: nilai". Contoh:\nMuatan: 50 ton\nMesin: Cummins 6 silinder',
    },
    placeholders: { name: 'LGMG MT50' },
    titleOf: (item) => str(item.name),
    subtitleOf: (item) => {
      const category = optionLabel(fleetOptions, item.category)
      const quantity = typeof item.quantity === 'number' ? `${item.quantity} unit` : ''
      return [category, quantity].filter(Boolean).join(' · ')
    },
  },
  areas: {
    singular: 'area layanan',
    statusLabels: publishLabels,
    preview: { path: () => '/', hash: '#area-layanan' },
    options: { kind: areaOptions },
    hints: {},
    placeholders: { name: 'Jambi' },
    titleOf: (item) => str(item.name),
    subtitleOf: (item) => [optionLabel(areaOptions, item.kind), str(item.province)].filter(Boolean).join(' · '),
  },
  industries: {
    singular: 'industri',
    statusLabels: publishLabels,
    preview: { path: () => '/', hash: '#industri' },
    options: {},
    hints: { icon: 'Nama ikon yang dikenali template situs (opsional).' },
    placeholders: {},
    titleOf: (item) => tr(item, 'id', 'name'),
    subtitleOf: () => '',
  },
  clients: {
    singular: 'klien',
    statusLabels: visibilityLabels,
    preview: { path: () => '/', hash: '#klien' },
    options: {},
    hints: {},
    placeholders: {},
    titleOf: (item) => str(item.name),
    subtitleOf: () => '',
  },
  gallery: {
    singular: 'foto galeri',
    statusLabels: publishLabels,
    preview: { path: () => '/galeri' },
    options: { category: galleryOptions },
    hints: { alt: 'Jelaskan isi foto singkat untuk pembaca layar dan mesin pencari. Wajib untuk menerbitkan.' },
    placeholders: {},
    titleOf: (item) => tr(item, 'id', 'caption') || tr(item, 'id', 'alt') || `Foto #${item.id}`,
    subtitleOf: (item) => optionLabel(galleryOptions, item.category),
  },
}

/** Public URL of an item with `?preview=1`; English lives under `/en`. */
export function previewUrl(kind: ListKind, item: AdminItem, locale: Locale): string {
  const { path, hash } = kindMeta[kind].preview
  const raw = path(item)
  const localized = locale === 'en' ? `/en${raw === '/' ? '/' : raw}` : raw
  return `${localized}?preview=1${hash ?? ''}`
}

// ------------------------------------------------------------------ derived

export const LOCALES: readonly Locale[] = ['id', 'en']

export const scalarFields = (kind: ListKind): FieldDef[] => kindConfigs[kind].fields.filter((f) => !f.translatable)
export const translatableFields = (kind: ListKind): FieldDef[] => kindConfigs[kind].fields.filter((f) => f.translatable)
export const hasTranslations = (kind: ListKind): boolean => translatableFields(kind).length > 0

/** Translated field whose Indonesian value is required to publish, or null. */
export function publishFieldOf(kind: ListKind): string | null {
  return kindConfigs[kind].fields.find((f) => f.required === 'id')?.name ?? null
}

// ------------------------------------------------------------------ values

export type TranslationValues = Record<string, string>
export type FormValues = {
  status: Status
  translations?: { id: TranslationValues; en: TranslationValues }
} & Record<string, unknown>

function emptyScalar(field: FieldDef): unknown {
  return field.type === 'number' || field.type === 'media' ? null : ''
}

/** A new, empty item: Draft, texts empty, numbers and media null. */
export function emptyValues(kind: ListKind): FormValues {
  const values: FormValues = { status: 'draft' }
  for (const field of scalarFields(kind)) values[field.name] = emptyScalar(field)
  const translated = translatableFields(kind)
  if (translated.length) {
    const blank = () => Object.fromEntries(translated.map((f) => [f.name, ''])) as TranslationValues
    values.translations = { id: blank(), en: blank() }
  }
  return values
}

/** Form values for a stored item: null texts become '' so inputs stay controlled. */
export function toFormValues(kind: ListKind, item: AdminItem): FormValues {
  const values = emptyValues(kind)
  values.status = item.status
  for (const field of scalarFields(kind)) {
    const stored = item[field.name]
    values[field.name] = stored === null || stored === undefined ? emptyScalar(field) : stored
  }
  if (values.translations) {
    const stored = item.translations as Record<Locale, Record<string, unknown> | null> | undefined
    for (const locale of LOCALES) {
      for (const field of translatableFields(kind)) {
        const v = stored?.[locale]?.[field.name]
        values.translations[locale][field.name] = typeof v === 'string' ? v : ''
      }
    }
  }
  return values
}

const textOrNull = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

function scalarPayload(field: FieldDef, v: unknown): unknown {
  if (field.type === 'number' || field.type === 'media') return typeof v === 'number' && Number.isFinite(v) ? v : null
  // Required text fields stay strings so the server reports "Wajib diisi" itself.
  if (field.required === 'always') return typeof v === 'string' ? v : ''
  return textOrNull(v)
}

/**
 * The full PUT/POST body: status, every scalar and every translated field of
 * both locales, built from the field definitions (never from whatever keys the
 * form happens to hold). Empty optional values go out as null.
 */
export function buildPayload(kind: ListKind, values: FormValues): Record<string, unknown> {
  const payload: Record<string, unknown> = { status: values.status }
  for (const field of scalarFields(kind)) payload[field.name] = scalarPayload(field, values[field.name])
  const translated = translatableFields(kind)
  if (translated.length) {
    const block = (locale: Locale) =>
      Object.fromEntries(translated.map((f) => [f.name, textOrNull(values.translations?.[locale]?.[f.name])]))
    payload.translations = { id: block('id'), en: block('en') }
  }
  return payload
}

/** True when an Indonesian field that has text has no English text (so the public EN page falls back). */
export function isTranslationIncomplete(kind: ListKind, item: AdminItem): boolean {
  const translated = translatableFields(kind)
  if (translated.length === 0) return false
  const translations = item.translations as Record<Locale, Record<string, unknown> | null> | undefined
  return translated.some((f) => str(translations?.id?.[f.name]) !== '' && str(translations?.en?.[f.name]) === '')
}

/** Kebab-case slug suggestion from a title; always matches the shared slug rule or is ''. */
export function slugify(text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG)
  return slug.replace(/-+$/, '')
}
