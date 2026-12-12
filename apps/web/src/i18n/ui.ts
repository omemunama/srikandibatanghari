import type { Locale } from '@sbi/shared'

/** UI strings of the public site. Content (services, fleet, ...) comes from D1. */
export const ui = {
  id: {
    'home.services': 'Layanan Kami',
  },
  en: {
    'home.services': 'Our Services',
  },
} as const satisfies Record<Locale, Record<string, string>>

export type UiKey = keyof (typeof ui)['id']

export function t(locale: Locale, key: UiKey): string {
  return ui[locale][key]
}
