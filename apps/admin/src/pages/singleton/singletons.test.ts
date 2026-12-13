import { MAX_LEGAL_DOCS, aboutSchema, settingsSchema, singletonKinds, singletonSpecs, socialPlatforms, type SingletonKind } from '@sbi/shared'
import { describe, expect, it } from 'vitest'
import { menuItems } from '@/layout/menu'
import { seedSingleton } from '@/test-fake-api'
import {
  buildSingletonPayload,
  cleanLegalDocs,
  emptySingletonValues,
  sentLegalDocIndexes,
  singletonConfigs,
  toSingletonFormValues,
} from './singletons'

type Shape = Record<string, { shape?: Record<string, unknown> }>
const schemas = { settings: settingsSchema, about: aboutSchema }
const shapeOf = (kind: SingletonKind) => (schemas[kind] as unknown as { shape: Shape }).shape

describe.each(singletonKinds)('singletonConfigs.%s', (kind) => {
  const config = singletonConfigs[kind]

  it('uses the admin menu path and label', () => {
    expect(config.path).toBe(menuItems.find((m) => m.kind === kind)!.path)
    expect(config.label).toBe(menuItems.find((m) => m.kind === kind)!.label)
  })

  it('covers every field of the shared spec and names only keys the schema knows (a typo would clear data on PUT)', () => {
    const spec = singletonSpecs[kind]
    const scalars = config.fields.filter((f) => !f.translatable).map((f) => f.name)
    const translated = config.fields.filter((f) => f.translatable).map((f) => f.name)
    expect([...scalars].sort()).toEqual([...spec.scalars].sort())
    expect([...translated].sort()).toEqual(Object.keys(spec.translation).sort())
    const shape = shapeOf(kind)
    for (const name of scalars) expect(Object.keys(shape)).toContain(name)
    const id = (shape.translations!.shape as Shape).id!.shape!
    for (const name of translated) expect(Object.keys(id)).toContain(name)
  })

  it('has unique names and no status field', () => {
    const names = config.fields.map((f) => f.name)
    expect(new Set(names).size).toBe(names.length)
    expect(names).not.toContain('status')
  })

  it('builds a payload the shared schema accepts from a never-saved record, when the required name is set', () => {
    const values = emptySingletonValues(kind)
    if (kind === 'settings') values.companyName = 'PT Contoh'
    const parsed = schemas[kind].safeParse(buildSingletonPayload(kind, values))
    expect(parsed.success).toBe(true)
  })
})

describe('payload', () => {
  it('sends every key of the record (a PUT replaces everything), empty optional values as null', () => {
    const payload = buildSingletonPayload('settings', toSingletonFormValues('settings', seedSingleton('settings', { companyName: 'PT Srikandi' })))
    expect(payload).toEqual({
      companyName: 'PT Srikandi',
      phone: null,
      whatsapp: null,
      email: null,
      address: null,
      socialLinks: Object.fromEntries(socialPlatforms.map((p) => [p, null])),
      logoMediaId: null,
      ogMediaId: null,
      translations: {
        id: { tagline: null, seoTitle: null, seoDescription: null },
        en: { tagline: null, seoTitle: null, seoDescription: null },
      },
    })
  })

  it('round-trips the stored record into form values and back', () => {
    const item = seedSingleton('about', {
      foundedYear: 2015,
      photoMediaId: 4,
      legalDocs: [{ name: 'NIB', number: '123' }, { name: 'NPWP' }],
      translations: { id: { title: 'Tentang', bodyHtml: '<p>Isi</p>' }, en: { title: 'About' } },
    })
    const values = toSingletonFormValues('about', item)
    expect(values.legalDocs).toEqual([{ name: 'NIB', number: '123' }, { name: 'NPWP', number: '' }])
    expect(values.foundedYear).toBe(2015)
    expect(buildSingletonPayload('about', values)).toEqual({
      foundedYear: 2015,
      photoMediaId: 4,
      legalDocs: [{ name: 'NIB', number: '123' }, { name: 'NPWP', number: null }],
      translations: {
        id: { title: 'Tentang', bodyHtml: '<p>Isi</p>', vision: null, mission: null, metaTitle: null, metaDescription: null },
        en: { title: 'About', bodyHtml: null, vision: null, mission: null, metaTitle: null, metaDescription: null },
      },
    })
  })

  it('trims legal doc rows and drops blank ones, remembering where the kept rows were', () => {
    const rows = [{ name: '  NIB ', number: ' 1 ' }, { name: ' ', number: '' }, { name: 'NPWP', number: '  ' }]
    expect(cleanLegalDocs(rows)).toEqual([{ name: 'NIB', number: '1' }, { name: 'NPWP', number: null }])
    expect(sentLegalDocIndexes(rows)).toEqual([0, 2])
    // A number without a name is kept (and reported by validation), not silently dropped.
    expect(cleanLegalDocs([{ name: '', number: '9' }])).toEqual([{ name: '', number: '9' }])
  })

  it('exposes the shared cap', () => {
    expect(MAX_LEGAL_DOCS).toBe(20)
  })
})

describe('about mission field', () => {
  it('tells the editor to write one point per line (the public page shows a list)', () => {
    const mission = singletonConfigs.about.fields.find((f) => f.name === 'mission')!
    expect(mission.hint).toBe('Satu poin per baris')
  })
})
