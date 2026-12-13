import { mailtoUrl, toWhatsAppDigits, whatsappUrl, type Locale } from '@sbi/shared'

/** Starter message of the WhatsApp chat, in the language of the page. */
const MESSAGES: Record<Locale, string> = {
  id: 'Halo PT Srikandi Batanghari Indonesia, saya ingin bertanya tentang layanan Anda.',
  en: 'Hello PT Srikandi Batanghari Indonesia, I would like to ask about your services.',
}

/**
 * The two contact links of the public site (spec 6), built from Company Settings. The raw
 * WhatsApp value is never used in a link: it goes through `toWhatsAppDigits` first, and an
 * unusable number or address gives `null`, which means "hide the button" (Review Focus 3).
 */
export function contactLinks(
  s: { whatsapp: string | null; email: string | null },
  locale: Locale,
): { whatsapp: string | null; mailto: string | null } {
  const digits = s.whatsapp ? toWhatsAppDigits(s.whatsapp) : null
  const wa = digits ? whatsappUrl(digits, MESSAGES[locale]) : ''
  const mail = s.email ? mailtoUrl(s.email) : ''
  return { whatsapp: wa || null, mailto: mail || null }
}

/**
 * `wa.me` link with a page-specific starter message (for example a fleet item), from the raw
 * Settings value. Same rule as `contactLinks`: null when the number is unusable.
 */
export function whatsappLink(whatsapp: string | null, message: string): string | null {
  const digits = whatsapp ? toWhatsAppDigits(whatsapp) : null
  return (digits && whatsappUrl(digits, message)) || null
}

/** The number as people read it (direction.md 5.6): `+62 878-7261-1698`; null when unusable. */
export function displayWhatsApp(whatsapp: string | null): string | null {
  const digits = whatsapp ? toWhatsAppDigits(whatsapp) : null
  if (!digits) return null
  if (!digits.startsWith('62')) return `+${digits}`
  const rest = digits.slice(2)
  return `+62 ${rest.slice(0, 3)}-${rest.slice(3, 7)}-${rest.slice(7)}`.replace(/-$/, '')
}
