import { describe, expect, it } from 'vitest'
import { localize } from './locale'

type Row = { locale: 'id' | 'en'; title: string | null; summary: string | null }

const idRow: Row = { locale: 'id', title: 'Sewa Tongkang', summary: 'Ringkasan ID' }

describe('localize', () => {
  it('en falls back per field to id when en empty', () => {
    const enRow: Row = { locale: 'en', title: 'Barge Rental', summary: '' }
    const out = localize([idRow, enRow], 'en')
    expect(out.title).toBe('Barge Rental')
    expect(out.summary).toBe('Ringkasan ID')
  })

  it('en uses en when present', () => {
    const enRow: Row = { locale: 'en', title: 'Barge Rental', summary: 'Summary EN' }
    const out = localize([idRow, enRow], 'en')
    expect(out).toEqual({ title: 'Barge Rental', summary: 'Summary EN', fellBack: false })
    expect('locale' in out).toBe(false)
  })

  it('id ignores en', () => {
    const enRow: Row = { locale: 'en', title: 'Barge Rental', summary: 'Summary EN' }
    const out = localize([enRow, idRow], 'id')
    expect(out).toEqual({ title: 'Sewa Tongkang', summary: 'Ringkasan ID', fellBack: false })
  })

  it('marks fellBack true only when any field fell back', () => {
    const full: Row = { locale: 'en', title: 'A', summary: 'B' }
    const partial: Row = { locale: 'en', title: 'A', summary: null }
    expect(localize([idRow, full], 'en').fellBack).toBe(false)
    expect(localize([idRow, partial], 'en').fellBack).toBe(true)
    expect(localize([idRow], 'en').fellBack).toBe(true)
    expect(localize([idRow, partial], 'id').fellBack).toBe(false)
  })
})
