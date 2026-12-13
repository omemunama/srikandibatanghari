import { MAX_LEGAL_DOCS, socialPlatforms, type Locale, type SingletonKind } from '@sbi/shared'

/**
 * One typed description of the two singleton content types (Pengaturan Perusahaan,
 * Tentang Kami). SingletonForm is driven only by this file.
 *
 * The API replaces the whole record on PUT: a field left out is cleared and an unknown
 * key is dropped silently, so a typo here would erase data without any error.
 * singletons.test.ts checks every name against the shared schemas for that reason.
 * There is no status: a save is live on the site at once.
 */

export type SingletonFieldType =
  | 'text'
  | 'textarea'
  | 'rich'
  | 'number'
  | 'media'
  /** Phone number with a wa.me preview. */
  | 'whatsapp'
  /** Email address with a mailto preview. */
  | 'email'
  /** One address per platform in `socialPlatforms`. */
  | 'social'
  /** Rows of {name, number}, see LegalDocsField. */
  | 'legalDocs'

export type SingletonFieldDef = {
  /** Scalar key on the record, or (when `translatable`) the key inside `translations.<locale>`. */
  name: string
  label: string
  type: SingletonFieldType
  translatable: boolean
  required?: 'always'
  /** Heading of the block of the form this field is drawn in. */
  section: string
  hint?: string
  placeholder?: string
}

export type SingletonConfig = {
  label: string
  path: string
  /** Opening paragraph of the screen. */
  intro: string
  fields: SingletonFieldDef[]
}

export const LIVE_NOTICE = 'Perubahan langsung tampil di situs setelah disimpan. Halaman ini tidak memiliki status draf.'

export const singletonConfigs: Record<SingletonKind, SingletonConfig> = {
  settings: {
    label: 'Pengaturan Perusahaan',
    path: 'pengaturan',
    intro: 'Nama, kontak, dan tautan perusahaan yang dipakai di seluruh situs.',
    fields: [
      { name: 'companyName', label: 'Nama perusahaan', type: 'text', translatable: false, required: 'always', section: 'Identitas' },
      { name: 'logoMediaId', label: 'Logo', type: 'media', translatable: false, section: 'Identitas' },
      { name: 'phone', label: 'Telepon', type: 'text', translatable: false, section: 'Kontak', placeholder: '0741 123456' },
      {
        name: 'whatsapp',
        label: 'Nomor WhatsApp',
        type: 'whatsapp',
        translatable: false,
        section: 'Kontak',
        placeholder: '0878 7261 1698',
        hint: 'Boleh ditulis 0878…, +62 878-7261-1698, dengan spasi atau tanda hubung. Kosong = tombol WhatsApp disembunyikan di situs.',
      },
      {
        name: 'email',
        label: 'Email',
        type: 'email',
        translatable: false,
        section: 'Kontak',
        placeholder: 'info@contoh.co.id',
        hint: 'Kosong = tautan email disembunyikan di situs.',
      },
      { name: 'address', label: 'Alamat', type: 'textarea', translatable: false, section: 'Kontak' },
      {
        name: 'socialLinks',
        label: 'Media sosial',
        type: 'social',
        translatable: false,
        section: 'Media sosial',
        hint: 'Alamat lengkap diawali https://. Kosong = ikon platform itu disembunyikan.',
      },
      {
        name: 'ogMediaId',
        label: 'Gambar pratinjau tautan (Open Graph)',
        type: 'media',
        translatable: false,
        section: 'SEO',
        hint: 'Gambar yang muncul saat tautan situs dibagikan. Kosong = situs memakai gambar bawaan.',
      },
      { name: 'tagline', label: 'Slogan', type: 'text', translatable: true, section: 'Teks' },
      { name: 'seoTitle', label: 'Judul SEO', type: 'text', translatable: true, section: 'Teks' },
      { name: 'seoDescription', label: 'Deskripsi SEO', type: 'textarea', translatable: true, section: 'Teks' },
    ],
  },
  about: {
    label: 'Halaman Tentang Kami',
    path: 'tentang',
    intro: 'Isi halaman Tentang Kami: profil, visi dan misi, serta legalitas perusahaan.',
    fields: [
      { name: 'foundedYear', label: 'Tahun berdiri', type: 'number', translatable: false, section: 'Profil', placeholder: '2015' },
      { name: 'photoMediaId', label: 'Foto', type: 'media', translatable: false, section: 'Profil' },
      {
        name: 'legalDocs',
        label: 'Dokumen legalitas',
        type: 'legalDocs',
        translatable: false,
        section: 'Legalitas',
        hint: 'Contoh: NIB, NPWP, atau SIUP beserta nomornya. Baris kosong diabaikan.',
      },
      { name: 'title', label: 'Judul', type: 'text', translatable: true, section: 'Teks' },
      { name: 'bodyHtml', label: 'Isi halaman', type: 'rich', translatable: true, section: 'Teks', hint: 'Gunakan tombol di atas editor untuk huruf tebal, miring, daftar, judul, dan tautan.' },
      { name: 'vision', label: 'Visi', type: 'textarea', translatable: true, section: 'Teks' },
      { name: 'mission', label: 'Misi', type: 'textarea', translatable: true, section: 'Teks', hint: 'Satu poin per baris' },
      { name: 'metaTitle', label: 'Judul meta (SEO)', type: 'text', translatable: true, section: 'Teks' },
      { name: 'metaDescription', label: 'Deskripsi meta (SEO)', type: 'textarea', translatable: true, section: 'Teks' },
    ],
  },
}

export const SOCIAL_LABELS: Record<(typeof socialPlatforms)[number], string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  x: 'X',
}

// ------------------------------------------------------------------ derived

export const LOCALES: readonly Locale[] = ['id', 'en']

export const singletonScalars = (kind: SingletonKind): SingletonFieldDef[] => singletonConfigs[kind].fields.filter((f) => !f.translatable)
export const singletonTranslated = (kind: SingletonKind): SingletonFieldDef[] => singletonConfigs[kind].fields.filter((f) => f.translatable)

// ------------------------------------------------------------------ values

export type LegalDocRow = { name: string; number: string }
export type SocialValues = Record<(typeof socialPlatforms)[number], string>
export type TranslationValues = Record<string, string>
export type SingletonFormValues = { translations: { id: TranslationValues; en: TranslationValues } } & Record<string, unknown>

/** What GET /api/admin/<kind> returns. Settings also carry `whatsappDigits` (read-only, derived by the server). */
export type SingletonItem = {
  updatedAt: number | null
  translations: { id: Record<string, string | null>; en: Record<string, string | null> | null }
} & Record<string, unknown>

const emptySocial = (): SocialValues => Object.fromEntries(socialPlatforms.map((p) => [p, ''])) as SocialValues

function emptyScalar(field: SingletonFieldDef): unknown {
  switch (field.type) {
    case 'number':
    case 'media':
      return null
    case 'social':
      return emptySocial()
    case 'legalDocs':
      return [] as LegalDocRow[]
    default:
      return ''
  }
}

/** A never-saved record: texts empty, numbers and media null. */
export function emptySingletonValues(kind: SingletonKind): SingletonFormValues {
  const values: SingletonFormValues = { translations: { id: {}, en: {} } }
  for (const field of singletonScalars(kind)) values[field.name] = emptyScalar(field)
  for (const field of singletonTranslated(kind)) {
    values.translations.id[field.name] = ''
    values.translations.en[field.name] = ''
  }
  return values
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Form values for the stored record: null texts become '' so inputs stay controlled. */
export function toSingletonFormValues(kind: SingletonKind, item: SingletonItem): SingletonFormValues {
  const values = emptySingletonValues(kind)
  for (const field of singletonScalars(kind)) {
    const stored = item[field.name]
    if (field.type === 'social') {
      const links = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>
      values[field.name] = Object.fromEntries(socialPlatforms.map((p) => [p, text(links[p])]))
    } else if (field.type === 'legalDocs') {
      const rows = Array.isArray(stored) ? (stored as Record<string, unknown>[]) : []
      values[field.name] = rows.map((r) => ({ name: text(r?.name), number: text(r?.number) }))
    } else if (field.type === 'number' || field.type === 'media') {
      values[field.name] = typeof stored === 'number' ? stored : null
    } else {
      values[field.name] = text(stored)
    }
  }
  for (const locale of LOCALES) {
    for (const field of singletonTranslated(kind)) {
      values.translations[locale][field.name] = text(item.translations?.[locale]?.[field.name])
    }
  }
  return values
}

const textOrNull = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

/** Rows with a name or a number, trimmed. Blank rows are dropped (the server drops them too). */
export function cleanLegalDocs(rows: unknown): { name: string; number: string | null }[] {
  if (!Array.isArray(rows)) return []
  return rows
    .map((r) => ({ name: text((r as LegalDocRow | undefined)?.name).trim(), number: text((r as LegalDocRow | undefined)?.number).trim() }))
    .filter((r) => r.name !== '' || r.number !== '')
    .map((r) => ({ name: r.name, number: r.number === '' ? null : r.number }))
}

/** For each row sent, its position in the form: a server error at `legalDocs.<sent>.x` belongs to row `<form>`. */
export function sentLegalDocIndexes(rows: unknown): number[] {
  if (!Array.isArray(rows)) return []
  return rows.flatMap((r, i) => (text((r as LegalDocRow | undefined)?.name).trim() !== '' || text((r as LegalDocRow | undefined)?.number).trim() !== '' ? [i] : []))
}

function scalarPayload(field: SingletonFieldDef, v: unknown): unknown {
  switch (field.type) {
    case 'number':
    case 'media':
      return typeof v === 'number' && Number.isFinite(v) ? v : null
    case 'social': {
      const links = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
      return Object.fromEntries(socialPlatforms.map((p) => [p, textOrNull(links[p])?.trim() ?? null]))
    }
    case 'legalDocs':
      return cleanLegalDocs(v)
    default:
      // The required name stays a string so the server reports "Wajib diisi" itself.
      return field.required === 'always' ? text(v) : textOrNull(v)
  }
}

/**
 * The full PUT body: every scalar and every translated field of both locales, built
 * from the field definitions (never from whatever keys the form happens to hold).
 * Empty optional values go out as null; an English block with nothing in it removes
 * the English row on the server.
 */
export function buildSingletonPayload(kind: SingletonKind, values: SingletonFormValues): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  for (const field of singletonScalars(kind)) payload[field.name] = scalarPayload(field, values[field.name])
  const translated = singletonTranslated(kind)
  const block = (locale: Locale) => Object.fromEntries(translated.map((f) => [f.name, textOrNull(values.translations?.[locale]?.[f.name])]))
  payload.translations = { id: block('id'), en: block('en') }
  return payload
}

export { MAX_LEGAL_DOCS }
