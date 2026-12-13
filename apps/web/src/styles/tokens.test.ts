import { describe, expect, it } from 'vitest'
import css from './global.css?raw'

/**
 * Carry-forward (f) from the Task 5 review: the design tokens of docs/design/direction.md
 * section 2 really are in the stylesheet, mapped into Tailwind, and the colour pairs the template
 * uses meet WCAG 2.x (computed here, not copied from the doc).
 */

function rootVar(name: string): string | undefined {
  const root = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')))
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(root)?.[1]?.trim().toLowerCase()
}

function luminance(hex: string): number {
  const n = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

describe('design tokens (direction.md 2.1)', () => {
  it('has the critical colours with the approved values', () => {
    expect(rootVar('sungai-600')).toBe('#008352') // brand green
    expect(rootVar('sungai-700')).toBe('#006a41') // green text and links on light surfaces
    expect(rootVar('kuning')).toBe('#f2b600') // dark surfaces and unit labels only
    expect(rootVar('kapur')).toBe('#f5f8f3')
    expect(rootVar('kapur-2')).toBe('#e8eee6')
    expect(rootVar('tinta')).toBe('#0f2218')
    expect(rootVar('tinta-redam')).toBe('#475b50')
    expect(rootVar('sungai-900')).toBe('#06301f')
    expect(rootVar('sungai-950')).toBe('#031d12')
    expect(rootVar('kabut')).toBe('#a9c2b3')
  })

  it('maps every colour token into the Tailwind theme under the same name', () => {
    const theme = css.slice(css.indexOf('@theme inline {'))
    for (const name of ['sungai-600', 'sungai-700', 'sungai-800', 'sungai-900', 'sungai-950', 'kapur', 'kapur-2', 'tinta', 'tinta-redam', 'kabut', 'kuning', 'garis']) {
      expect(theme, name).toContain(`--color-${name}: var(--${name});`)
    }
    for (const font of ['tampilan', 'teks', 'data']) expect(theme).toContain(`--font-${font}: var(--font-${font});`)
  })

  it('declares the three self-hosted families and no remote font', () => {
    expect(css).toContain('@fontsource/marcellus/latin-400.css')
    expect(css).toContain('@fontsource/barlow/latin-400.css')
    expect(css).toContain('@fontsource/barlow-semi-condensed/latin-600.css')
    expect(css).not.toMatch(/fonts\.googleapis|fonts\.gstatic|https?:\/\//)
    expect(css).toContain('font-synthesis: none')
  })
})

describe('contrast pairs used by the template (WCAG 2.x, computed)', () => {
  const v = (n: string) => rootVar(n)!
  const white = '#ffffff'
  const textPairs: [string, string, string][] = [
    ['white on brand (hero, closing band)', white, v('sungai-600')],
    ['white on ribbon #006A41', white, v('sungai-700')],
    ['#006A41 links on kapur', v('sungai-700'), v('kapur')],
    ['#006A41 links on kapur-2', v('sungai-700'), v('kapur-2')],
    ['ink on kapur', v('tinta'), v('kapur')],
    ['ink on kapur-2', v('tinta'), v('kapur-2')],
    ['muted on kapur', v('tinta-redam'), v('kapur')],
    ['muted on kapur-2', v('tinta-redam'), v('kapur-2')],
    ['ink on yellow button / unit label', v('tinta'), v('kuning')],
    ['ink on yellow hover', v('tinta'), v('kuning-hover')],
    ['ink on white button', v('tinta'), white],
    ['white on dark', white, v('sungai-900')],
    ['kabut on dark', v('kabut'), v('sungai-900')],
    ['yellow on dark (numerals, links)', v('kuning'), v('sungai-900')],
    ['white on footer', white, v('sungai-950')],
    ['kabut on footer', v('kabut'), v('sungai-950')],
    ['yellow on footer', v('kuning'), v('sungai-950')],
    ['white on green button hover', white, v('sungai-800')],
    ['muted on white caption strip', v('tinta-redam'), white],
    ['white on skip link', white, v('sungai-900')],
  ]

  it.each(textPairs)('%s passes AA for normal text (>= 4.5)', (_label, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5)
  })

  it('green #008352 on paper is large-text only, and yellow never works on paper or brand', () => {
    expect(contrast(v('sungai-600'), v('kapur'))).toBeLessThan(4.5)
    expect(contrast(v('sungai-600'), v('kapur'))).toBeGreaterThanOrEqual(3)
    expect(contrast(v('kuning'), v('kapur'))).toBeLessThan(3)
    expect(contrast(v('kuning'), v('sungai-600'))).toBeLessThan(3)
  })

  it('the ink focus ring is visible on paper and on brand green (>= 3 for UI)', () => {
    expect(contrast(v('tinta'), v('kapur'))).toBeGreaterThanOrEqual(3)
    expect(contrast(v('tinta'), v('sungai-600'))).toBeGreaterThanOrEqual(3)
  })
})

describe('CSP-safe stylesheet', () => {
  it('uses yellow only on dark surfaces or behind ink (no yellow text rule on light surfaces)', () => {
    // Every `color: var(--kuning)` sits in a rule scoped to the dark/fleet surfaces.
    const rules = [...css.matchAll(/([^{}]+)\{[^{}]*color:\s*var\(--kuning\)[^{}]*\}/g)].map((m) => m[1]!.trim())
    expect(rules.length).toBeGreaterThan(0)
    for (const sel of rules) expect(sel).toMatch(/permukaan-gelap|plat-armada/)
  })
})
