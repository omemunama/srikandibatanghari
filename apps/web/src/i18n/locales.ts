import { defaultLocale, type Locale } from '@sbi/shared'

export const locales = ['id', 'en'] as const satisfies readonly Locale[]
export { defaultLocale }
export type { Locale }
