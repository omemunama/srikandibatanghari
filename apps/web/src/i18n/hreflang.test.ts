import { describe, expect, it } from 'vitest'
import { alternateLinks, localePath } from './hreflang'

describe('localePath', () => {
  it('maps the home page', () => {
    expect(localePath('en', '/')).toBe('/')
    expect(localePath('id', '/')).toBe('/id/')
  })

  it('keeps English unprefixed and prefixes Indonesian', () => {
    expect(localePath('en', '/layanan/sewa-tongkang')).toBe('/layanan/sewa-tongkang')
    expect(localePath('id', '/layanan/sewa-tongkang')).toBe('/id/layanan/sewa-tongkang')
  })
})

describe('alternateLinks', () => {
  const origin = 'https://srikandibatanghari.co.id'

  it('lists id, en and x-default for the home page', () => {
    expect(alternateLinks(origin, '/')).toEqual([
      { hreflang: 'id', href: 'https://srikandibatanghari.co.id/id/' },
      { hreflang: 'en', href: 'https://srikandibatanghari.co.id/' },
      { hreflang: 'x-default', href: 'https://srikandibatanghari.co.id/' },
    ])
  })

  it('uses the same slug for both languages on inner pages', () => {
    const links = alternateLinks(origin, '/layanan/sewa-tongkang')
    expect(links.find((l) => l.hreflang === 'id')?.href).toBe(
      'https://srikandibatanghari.co.id/id/layanan/sewa-tongkang',
    )
    expect(links.find((l) => l.hreflang === 'x-default')?.href).toBe(
      links.find((l) => l.hreflang === 'en')?.href,
    )
  })

  it('tolerates a trailing slash on the origin', () => {
    expect(alternateLinks(`${origin}/`, '/')[1]?.href).toBe('https://srikandibatanghari.co.id/')
  })
})
