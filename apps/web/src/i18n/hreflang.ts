import type { Locale } from '@sbi/shared'

export type AlternateLink = { hreflang: 'id' | 'en' | 'x-default'; href: string }

/**
 * The language a visitor gets without choosing one. Not the same thing as `defaultLocale` in
 * @sbi/shared, which stays Indonesian: that is the language the content is written in and the one
 * an empty English field falls back to.
 */
const unprefixedLocale: Locale = 'en'

/**
 * Path of a page in `locale`. English has no URL prefix, Indonesian lives under `/id`.
 * `path` is the locale-free path, starting with `/`.
 */
export function localePath(locale: Locale, path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`
  if (locale === unprefixedLocale) return clean
  return clean === '/' ? `/${locale}/` : `/${locale}${clean}`
}

/** hreflang alternates for one page; `x-default` points at the English URL. */
export function alternateLinks(origin: string, pathWithoutLocale: string): AlternateLink[] {
  const base = origin.replace(/\/+$/, '')
  const en = `${base}${localePath('en', pathWithoutLocale)}`
  return [
    { hreflang: 'id', href: `${base}${localePath('id', pathWithoutLocale)}` },
    { hreflang: 'en', href: en },
    { hreflang: 'x-default', href: en },
  ]
}
