import { areaKinds, fleetCategories, galleryCategories, itemSchemas, kindSpecs, listKinds, type ListKind } from '@sbi/shared'
import { describe, expect, it } from 'vitest'
import { menuItems } from '@/layout/menu'
import {
  buildPayload,
  emptyValues,
  isTranslationIncomplete,
  kindConfigs,
  kindMeta,
  previewUrl,
  publishFieldOf,
  slugify,
  toFormValues,
} from './kinds'

type Shape = Record<string, { shape?: Record<string, unknown> }>
const schemaShape = (kind: ListKind) => (itemSchemas[kind] as unknown as { shape: Shape }).shape
const translationKeys = (kind: ListKind): string[] => {
  const tr = schemaShape(kind).translations
  const id = (tr?.shape as Shape | undefined)?.id
  return id?.shape ? Object.keys(id.shape) : []
}

describe.each(listKinds)('kindConfigs.%s', (kind) => {
  const config = kindConfigs[kind]
  const shape = schemaShape(kind)

  it('uses the admin menu path and a label', () => {
    expect(config.path).toBe(menuItems.find((m) => m.kind === kind)!.path)
    expect(config.label).toBe(menuItems.find((m) => m.kind === kind)!.label)
  })

  it('names only keys that exist in the shared schema (a typo would clear data on PUT)', () => {
    const trKeys = translationKeys(kind)
    for (const field of config.fields) {
      if (field.translatable) expect(trKeys, `${kind}.${field.name}`).toContain(field.name)
      else expect(Object.keys(shape), `${kind}.${field.name}`).toContain(field.name)
    }
  })

  it('covers every field of the shared kind spec', () => {
    const spec = kindSpecs[kind]
    const scalars = config.fields.filter((f) => !f.translatable).map((f) => f.name)
    const translated = config.fields.filter((f) => f.translatable).map((f) => f.name)
    expect([...scalars].sort()).toEqual([...spec.scalars].sort())
    expect([...translated].sort()).toEqual(Object.keys(spec.translation).sort())
  })

  it('has unique field names and a kindMeta entry', () => {
    const names = config.fields.map((f) => f.name)
    expect(new Set(names).size).toBe(names.length)
    expect(kindMeta[kind].singular).toBeTruthy()
  })

  it('marks the required-for-publish translated field as required "id"', () => {
    const required = (kindSpecs[kind] as { requiredForPublish?: string }).requiredForPublish
    const ids = config.fields.filter((f) => f.required === 'id').map((f) => f.name)
    expect(ids).toEqual(required ? [required] : [])
    expect(publishFieldOf(kind)).toBe(required ?? null)
  })

  it('builds a payload with every field of the kind, for an empty form', () => {
    const payload = buildPayload(kind, emptyValues(kind)) as Record<string, unknown> & {
      translations?: { id: Record<string, unknown>; en: Record<string, unknown> }
    }
    expect(payload.status).toBe('draft')
    for (const key of kindSpecs[kind].scalars) expect(payload, key).toHaveProperty(key)
    const trKeys = Object.keys(kindSpecs[kind].translation)
    if (trKeys.length) {
      for (const key of trKeys) {
        expect(payload.translations!.id, key).toHaveProperty(key)
        expect(payload.translations!.en, key).toHaveProperty(key)
      }
    } else {
      expect(payload).not.toHaveProperty('translations')
    }
    expect(Object.keys(payload).sort()).toEqual(
      ['status', ...kindSpecs[kind].scalars, ...(trKeys.length ? ['translations'] : [])].sort(),
    )
  })
})

describe('form values and payload', () => {
  it('maps a stored item to form values, using empty strings for null texts', () => {
    const values = toFormValues('services', {
      id: 3,
      status: 'published',
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 2,
      slug: 'sewa-tongkang',
      photoMediaId: 9,
      translations: {
        id: { title: 'Sewa Tongkang', summary: null, descriptionHtml: '<p>x</p>', photoAlt: null, metaTitle: null, metaDescription: null },
        en: null,
      },
    }) as { translations: { id: Record<string, string>; en: Record<string, string> } } & Record<string, unknown>
    expect(values.slug).toBe('sewa-tongkang')
    expect(values.photoMediaId).toBe(9)
    expect(values.translations.id.title).toBe('Sewa Tongkang')
    expect(values.translations.id.summary).toBe('')
    expect(values.translations.en.title).toBe('')
  })

  it('sends empty optional values as null and a full English block', () => {
    const values = { ...emptyValues('services'), slug: 'a', photoMediaId: null } as ReturnType<typeof emptyValues> & {
      translations: { id: Record<string, string>; en: Record<string, string> }
    }
    values.translations.id.title = '  Judul  '
    const payload = buildPayload('services', values) as { translations: { id: Record<string, unknown>; en: Record<string, unknown> } }
    expect(payload.translations.id.title).toBe('  Judul  ')
    expect(payload.translations.id.summary).toBeNull()
    expect(payload.translations.en.title).toBeNull()
  })

  it('keeps a numeric quantity and turns an empty one into null', () => {
    const base = emptyValues('fleet')
    expect((buildPayload('fleet', { ...base, quantity: 4 }) as { quantity: unknown }).quantity).toBe(4)
    expect((buildPayload('fleet', { ...base, quantity: null }) as { quantity: unknown }).quantity).toBeNull()
  })
})

describe('isTranslationIncomplete', () => {
  const item = (en: unknown, id: Record<string, string | null> = { title: 'Judul', summary: null }) =>
    ({ id: 1, status: 'draft', sortOrder: 0, createdAt: 0, updatedAt: 0, slug: 's', translations: { id, en } }) as never

  it('is true when English is missing or empty', () => {
    expect(isTranslationIncomplete('services', item(null))).toBe(true)
    expect(isTranslationIncomplete('services', item({ title: null, summary: null }))).toBe(true)
    expect(isTranslationIncomplete('services', item({ title: '  ', summary: null }))).toBe(true)
  })

  it('is true when an Indonesian field has no English counterpart', () => {
    expect(isTranslationIncomplete('services', item({ title: 'Title', summary: null }, { title: 'Judul', summary: 'Ringkas' }))).toBe(true)
  })

  it('is false when every filled Indonesian field has English', () => {
    expect(isTranslationIncomplete('services', item({ title: 'Title', summary: null }))).toBe(false)
  })

  it('is false for kinds without translations', () => {
    expect(isTranslationIncomplete('areas', { id: 1, status: 'draft', sortOrder: 0, createdAt: 0, updatedAt: 0, name: 'Jambi' } as never)).toBe(false)
    expect(isTranslationIncomplete('clients', { id: 1, status: 'draft', sortOrder: 0, createdAt: 0, updatedAt: 0, name: 'PT A' } as never)).toBe(false)
  })
})

describe('previewUrl', () => {
  const base = { id: 1, status: 'draft', sortOrder: 0, createdAt: 0, updatedAt: 0 }

  it('opens the service detail page with ?preview=1', () => {
    expect(previewUrl('services', { ...base, slug: 'sewa-tongkang' } as never, 'id')).toBe('/id/layanan/sewa-tongkang?preview=1')
    expect(previewUrl('services', { ...base, slug: 'sewa-tongkang' } as never, 'en')).toBe('/layanan/sewa-tongkang?preview=1')
  })

  it('opens list pages and homepage sections for the kinds without a detail page', () => {
    expect(previewUrl('fleet', base as never, 'id')).toBe('/id/armada?preview=1')
    expect(previewUrl('gallery', base as never, 'en')).toBe('/galeri?preview=1')
    expect(previewUrl('clients', base as never, 'id')).toBe('/id/?preview=1#klien')
    expect(previewUrl('areas', base as never, 'en')).toBe('/?preview=1#area-layanan')
    expect(previewUrl('industries', base as never, 'id')).toBe('/id/?preview=1#industri')
  })

  it('encodes an odd slug instead of building a broken path', () => {
    expect(previewUrl('services', { ...base, slug: 'a/b?c' } as never, 'id')).toBe('/id/layanan/a%2Fb%3Fc?preview=1')
  })
})

describe('slugify', () => {
  it('makes a kebab slug that passes the shared rule', () => {
    expect(slugify('Jasa Sewa Tongkang & Transportasi Sungai')).toBe('jasa-sewa-tongkang-transportasi-sungai')
    expect(slugify('  Ékspedisi   Pengangkutan!! ')).toBe('ekspedisi-pengangkutan')
    expect(slugify('***')).toBe('')
    expect(slugify('a'.repeat(120)).length).toBeLessThanOrEqual(80)
  })
})

describe('select options', () => {
  it('match the shared enums exactly', () => {
    const values = (kind: ListKind, field: string) => kindMeta[kind].options[field]!.map((o) => o.value)
    expect(values('fleet', 'category')).toEqual([...fleetCategories])
    expect(values('areas', 'kind')).toEqual([...areaKinds])
    expect(values('gallery', 'category')).toEqual([...galleryCategories])
  })

  it('offers Pulau for the island area type and shows it in the list subtitle', () => {
    const island = kindMeta.areas.options.kind!.find((o) => o.value === 'island')
    expect(island?.label).toBe('Pulau')
    const item = { id: 1, status: 'draft', sortOrder: 0, createdAt: 0, updatedAt: 0, name: 'Kalimantan', province: null, kind: 'island' }
    expect(kindMeta.areas.subtitleOf(item as never)).toBe('Pulau')
  })
})
