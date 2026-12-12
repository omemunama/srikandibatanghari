/**
 * Contact helpers (spec section 6): WhatsApp and email links only.
 *
 * Pure functions with no DOM or database access. Both link builders return an
 * empty string when the input is not usable, so a caller can write
 * `const href = whatsappUrl(...); if (href) render the button` and an invalid
 * number or address hides the button instead of producing a broken link.
 */

/** Country code Indonesia, used for numbers written in the domestic `08xx` form. */
const INDONESIA = '62'

/** E.164 allows at most 15 digits; the shortest number we accept is 62 + 7 digits. */
const WHATSAPP_DIGITS = /^[1-9][0-9]{8,14}$/

/**
 * Characters that may sit between the digits of a phone number as typed by a
 * person: whitespace (including no-break space and tab), hyphens (and the
 * dashes a word processor substitutes), dots and parentheses.
 */
const SEPARATORS = /[\s\-.()\u2010-\u2015]/g

/**
 * Normalise a phone number as typed by an admin to the digits `wa.me` wants:
 * international format, digits only, no `+`. Returns null when the input is not
 * a plausible WhatsApp number.
 *
 * Accepted:
 * - Indonesian domestic form: `0878...` becomes `62878...`.
 * - Indonesian international form: `62878...`, `+62878...`, `0062878...`, and
 *   the `+62 (0)878...` form with a redundant trunk zero (the zero is dropped).
 * - Another country code only when it is explicit: `+1 555...` or `001 555...`.
 *   A bare number that starts neither with `0` nor `62` (for example
 *   `87872611698`, which is probably a missing leading zero) is ambiguous and is
 *   rejected rather than guessed, so the admin gets an error when saving.
 * - Spaces, hyphens, dots and parentheses between the digits.
 *
 * Rejected (null): anything with letters or other symbols, a `+` anywhere but
 * the start, digits other than ASCII 0-9 (full-width and Arabic-Indic digits are
 * not converted: a number typed that way is more likely a mistake than intent),
 * and results shorter than 9 or longer than 15 digits.
 */
export function toWhatsAppDigits(input: string): string | null {
  if (typeof input !== 'string') return null
  let text = input.trim()
  if (text === '') return null

  const plus = text.startsWith('+')
  if (plus) text = text.slice(1)
  text = text.replace(SEPARATORS, '')
  if (!/^[0-9]+$/.test(text)) return null

  let digits: string
  if (plus) {
    // A country code never starts with 0 ("+0..." and "+00..." are not numbers).
    digits = text
  } else if (text.startsWith('00')) {
    digits = text.slice(2) // international call prefix
  } else if (text.startsWith('0')) {
    digits = INDONESIA + text.slice(1) // domestic: trunk 0 becomes the country code
  } else if (text.startsWith(INDONESIA)) {
    digits = text
  } else {
    return null // no 0, no 62, no + or 00: cannot tell what country this is
  }

  // "+62 (0)878 ..." and "+62 0878 ...": no Indonesian number has a 0 after 62.
  if (digits.startsWith(INDONESIA + '0')) digits = INDONESIA + digits.slice(3)

  return WHATSAPP_DIGITS.test(digits) ? digits : null
}

/** Unpaired surrogates make encodeURIComponent throw; replace them first. */
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g

/**
 * `https://wa.me/<digits>?text=<message>`. `digits` must be the output of
 * `toWhatsAppDigits`; anything else returns '' (no link). The message is
 * percent-encoded, and `?text=` is left out when the message is empty.
 */
export function whatsappUrl(digits: string, message: string): string {
  if (typeof digits !== 'string' || !WHATSAPP_DIGITS.test(digits)) return ''
  const base = `https://wa.me/${digits}`
  if (typeof message !== 'string' || message.trim() === '') return base
  return `${base}?text=${encodeURIComponent(message.replace(LONE_SURROGATE, '\ufffd'))}`
}

const LOCAL_PART = /^[A-Za-z0-9_+-](?:[A-Za-z0-9._+-]*[A-Za-z0-9_+-])?$/
const DOMAIN_LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/
const TLD = /^[A-Za-z]{2,63}$/

/**
 * A deliberately conservative address check: ASCII only, a plain dotted local
 * part (letters, digits and `._+-`), and a domain of at least two labels ending
 * in a letters-only TLD. Quoted local parts, comments, IP literals and
 * non-ASCII (IDN) addresses are rejected; every character accepted is also safe
 * to put in a `mailto:` link unescaped (no `? & , ; % < >` and no whitespace).
 */
export function isValidEmail(input: string): boolean {
  if (typeof input !== 'string' || input.length > 254) return false
  const at = input.indexOf('@')
  if (at < 1 || at !== input.lastIndexOf('@')) return false
  const local = input.slice(0, at)
  const labels = input.slice(at + 1).split('.')
  if (local.length > 64 || local.includes('..') || !LOCAL_PART.test(local)) return false
  if (labels.length < 2) return false
  const tld = labels[labels.length - 1]!
  return TLD.test(tld) && labels.every((l) => l.length <= 63 && DOMAIN_LABEL.test(l))
}

/**
 * `mailto:<email>` for a valid plain address, otherwise ''. Nothing else is ever
 * appended: an input carrying `?subject=`, `&bcc=`, a comma list, a newline or a
 * `%0A` is not a valid address, so it cannot extend the link or inject headers.
 */
export function mailtoUrl(email: string): string {
  if (typeof email !== 'string') return ''
  const address = email.trim()
  return isValidEmail(address) ? `mailto:${address}` : ''
}
