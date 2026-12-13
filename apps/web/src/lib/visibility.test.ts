import { describe, expect, it } from 'vitest'
import { hasContent, shouldAnimate } from './visibility'

describe('hasContent', () => {
  it('hasContent([]) false', () => expect(hasContent([])).toBe(false))
  it('hasContent([{a:1}]) true', () => expect(hasContent([{ a: 1 }])).toBe(true))
  it("hasContent('') false", () => expect(hasContent('')).toBe(false))
  it("hasContent('  ') false", () => expect(hasContent('  ')).toBe(false))
  it('hasContent(null) false', () => expect(hasContent(null)).toBe(false))
  it("hasContent('x') true", () => expect(hasContent('x')).toBe(true))

  it('treats undefined, empty objects and arrays of empties as empty', () => {
    expect(hasContent(undefined)).toBe(false)
    expect(hasContent({})).toBe(false)
    expect(hasContent([null, '', '  ', []])).toBe(false)
    expect(hasContent({ a: null, b: ' ' })).toBe(false)
  })

  it('counts numbers (including 0) and booleans true as content', () => {
    expect(hasContent(0)).toBe(true)
    expect(hasContent(4)).toBe(true)
    expect(hasContent(Number.NaN)).toBe(false)
    expect(hasContent(true)).toBe(true)
    expect(hasContent(false)).toBe(false)
  })

  it('an object with one filled field has content', () => {
    expect(hasContent({ a: null, b: 'x' })).toBe(true)
  })
})

describe('shouldAnimate', () => {
  it('shouldAnimate false when prefers-reduced-motion: reduce matches', () => {
    const mq = (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' })
    expect(shouldAnimate(mq)).toBe(false)
  })

  it('shouldAnimate true otherwise', () => {
    expect(shouldAnimate(() => ({ matches: false }))).toBe(true)
  })
})
