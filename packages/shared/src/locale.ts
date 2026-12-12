export type Locale = 'id' | 'en'
export const defaultLocale: Locale = 'id'

export type Status = 'draft' | 'published'

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

/**
 * Merge the translation rows of one entity into a single view for `locale`.
 * Indonesian is the base. For English, each field falls back to the Indonesian
 * value when the English value is empty (null, undefined, or blank).
 * `fellBack` is true when at least one field was taken from Indonesian.
 */
export function localize<T extends object>(
  rows: Array<T & { locale: Locale }>,
  locale: Locale,
): Omit<T, 'locale'> & { fellBack: boolean } {
  const base = rows.find((r) => r.locale === defaultLocale)
  const wanted = locale === defaultLocale ? base : rows.find((r) => r.locale === locale)
  const merged: Record<string, unknown> = {}
  let fellBack = false

  const { locale: _b, ...baseFields } = (base ?? {}) as Record<string, unknown>
  const { locale: _w, ...wantedFields } = (wanted ?? {}) as Record<string, unknown>

  for (const key of new Set([...Object.keys(baseFields), ...Object.keys(wantedFields)])) {
    const own = wantedFields[key]
    if (locale !== defaultLocale && isEmpty(own) && !isEmpty(baseFields[key])) {
      merged[key] = baseFields[key]
      fellBack = true
    } else {
      merged[key] = own ?? baseFields[key] ?? null
    }
  }
  return { ...merged, fellBack } as Omit<T, 'locale'> & { fellBack: boolean }
}
