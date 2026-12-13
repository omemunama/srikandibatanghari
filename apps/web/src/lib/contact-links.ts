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
