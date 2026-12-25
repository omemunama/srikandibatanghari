import { describe, expect, it } from 'vitest'
import { iconFor } from './icons'

describe('iconFor', () => {
  it('prefers the icon field', () => expect(iconFor('truck', 'Perkebunan')).toBe('truk'))
  it('falls back to a word of the name when the field is empty', () => {
    expect(iconFor(null, 'Pertambangan')).toBe('tambang')
    expect(iconFor(null, 'Commodity Trading and Distribution')).toBe('dagang')
  })
  it('gives nothing for an unknown name', () => expect(iconFor('', 'Manufaktur')).toBeUndefined())
})
