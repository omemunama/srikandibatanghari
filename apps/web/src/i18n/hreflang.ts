import { defaultLocale, type Locale } from '@sbi/shared'

export type AlternateLink = { hreflang: 'id' | 'en' | 'x-default'; href: string }

/**
 * Path of a page in `locale`. Indonesian (the default) has no URL prefix,
 * English lives under `/en`. `path` is the locale-free path, starting with `/`.
 */
export function localePath(locale: Locale, path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`
  if (locale === defaultLocale) return clean
  return clean === '/' ? '/en/' : `/en${clean}`
}

/** hreflang alternates for one page; `x-default` points at the Indonesian URL. */
export function alternateLinks(origin: string, pathWithoutLocale: string): AlternateLink[] {
  const base = origin.replace(/\/+$/, '')
  const id = `${base}${localePath('id', pathWithoutLocale)}`
  return [
    { hreflang: 'id', href: id },
    { hreflang: 'en', href: `${base}${localePath('en', pathWithoutLocale)}` },
    { hreflang: 'x-default', href: id },
  ]
}
