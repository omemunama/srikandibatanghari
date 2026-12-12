import { describe, expect, it } from 'vitest'
import { isValidEmail, mailtoUrl, toWhatsAppDigits, whatsappUrl } from './contact'

describe('toWhatsAppDigits', () => {
  it('maps the owner number (leading 0) to the international form', () => {
    expect(toWhatsAppDigits('087872611698')).toBe('6287872611698')
  })

  it('accepts +62 with spaces and hyphens', () => {
    expect(toWhatsAppDigits('+62 878-7261-1698')).toBe('6287872611698')
  })

  it('keeps a number that is already international', () => {
    expect(toWhatsAppDigits('6287872611698')).toBe('6287872611698')
  })

  it('returns null for letters and for empty input', () => {
    expect(toWhatsAppDigits('abc')).toBeNull()
    expect(toWhatsAppDigits('')).toBeNull()
  })

  it.each([
    ['0878-7261-1698', '6287872611698'],
    ['0878 7261 1698', '6287872611698'],
    ['0878.7261.1698', '6287872611698'],
    ['(0878) 7261-1698', '6287872611698'],
    ['  0878 7261 1698  ', '6287872611698'],
    ['+6287872611698', '6287872611698'],
    ['+62-878-7261-1698', '6287872611698'],
    ['62 878 7261 1698', '6287872611698'],
    ['006287872611698', '6287872611698'],
    ['0062 878-7261-1698', '6287872611698'],
    ['+62 (0)878 7261 1698', '6287872611698'],
    ['+62 0878 7261 1698', '6287872611698'],
    ['0878\u20137261\u20131698', '6287872611698'], // en dash from a word processor
    ['0878\u00a07261\u00a01698', '6287872611698'], // no-break spaces from a web page
    ['0878\t7261 1698', '6287872611698'],
  ])('normalises %j to %j', (input, digits) => {
    expect(toWhatsAppDigits(input)).toBe(digits)
  })

  it('keeps another country code when it is explicit (+ or 00)', () => {
    expect(toWhatsAppDigits('+1 555 123 4567')).toBe('15551234567')
    expect(toWhatsAppDigits('+44 20 7946 0958')).toBe('442079460958')
    expect(toWhatsAppDigits('0015551234567')).toBe('15551234567')
  })

  it('rejects a foreign-looking number with no + or 00 (ambiguous, could be a missing 0)', () => {
    expect(toWhatsAppDigits('15551234567')).toBeNull()
    expect(toWhatsAppDigits('87872611698')).toBeNull()
  })

  it.each([
    '   ',
    '\n',
    '+',
    '0',
    '62',
    '+62',
    '00',
    '0878',
    '0878726', // 8 digits after normalisation: too short
    '12345678',
    '+0 878 7261 1698', // country code cannot start with 0
    '+62 878 7261 1698 1234 5678', // too long
    '+1234567890123456', // 16 digits
    '0878-7261-1698 ext 5',
    '0878 7261 1698 / 0812 3456 7890',
    '087872611698abc',
    '+62+878',
    '62+878 7261 1698',
    '0878#7261#1698',
    '0878\u200b7261\u200b1698', // zero-width spaces
    '\uff10\uff18\uff17\uff18\uff17\uff12\uff16\uff11\uff11\uff16\uff19\uff18', // full-width digits
    '\u0660\u0668\u0667\u0668\u0667\u0662\u0666\u0661\u0661\u0666\u0669\u0668', // Arabic-Indic digits
  ])('rejects %j', (input) => {
    expect(toWhatsAppDigits(input)).toBeNull()
  })

  it('trims surrounding whitespace including newlines', () => {
    expect(toWhatsAppDigits('0878-7261-1698\n')).toBe('6287872611698')
  })

  it('accepts the 9 and 15 digit boundaries, rejects 8 and 16', () => {
    expect(toWhatsAppDigits('+62 1234567')).toBe('621234567') // 9
    expect(toWhatsAppDigits('+62 123456')).toBeNull() // 8
    expect(toWhatsAppDigits('+123456789012345')).toBe('123456789012345') // 15
    expect(toWhatsAppDigits('+1234567890123456')).toBeNull() // 16
  })

  it('returns null for non-string input instead of throwing', () => {
    expect(toWhatsAppDigits(undefined as unknown as string)).toBeNull()
    expect(toWhatsAppDigits(null as unknown as string)).toBeNull()
    expect(toWhatsAppDigits(87872611698 as unknown as string)).toBeNull()
  })

  it('output is always plain ASCII digits starting 1-9, 9 to 15 long', () => {
    for (const input of ['087872611698', '+62 878-7261-1698', '+1 555 123 4567', '0062 21 555 1234']) {
      expect(toWhatsAppDigits(input)).toMatch(/^[1-9][0-9]{8,14}$/)
    }
  })
})

describe('whatsappUrl', () => {
  it('builds a wa.me link with an encoded message', () => {
    expect(whatsappUrl('6287872611698', 'Halo, apa kabar')).toBe(
      'https://wa.me/6287872611698?text=Halo%2C%20apa%20kabar',
    )
  })

  it('omits ?text= when the message is empty or blank', () => {
    expect(whatsappUrl('6287872611698', '')).toBe('https://wa.me/6287872611698')
    expect(whatsappUrl('6287872611698', '   ')).toBe('https://wa.me/6287872611698')
  })

  it('encodes characters that would break a query string', () => {
    const url = whatsappUrl('6287872611698', 'a&b=c#d?e\nf "g" <h> \u00e9\u{1f600}')
    expect(url).toBe(
      'https://wa.me/6287872611698?text=a%26b%3Dc%23d%3Fe%0Af%20%22g%22%20%3Ch%3E%20%C3%A9%F0%9F%98%80',
    )
    expect(new URL(url).searchParams.get('text')).toBe('a&b=c#d?e\nf "g" <h> \u00e9\u{1f600}')
  })

  it('does not throw on a lone surrogate', () => {
    expect(whatsappUrl('6287872611698', 'hai \ud800')).toBe('https://wa.me/6287872611698?text=hai%20%EF%BF%BD')
  })

  it('returns an empty string (no link) for digits that are not a valid number', () => {
    for (const bad of ['', 'abc', '0878', '6287872611698/../x', '62878?x=1', '+6287872611698', '62 878', '1234567890123456']) {
      expect(whatsappUrl(bad, 'Halo')).toBe('')
    }
  })

  it('composes with toWhatsAppDigits for a non-uniform input', () => {
    const digits = toWhatsAppDigits('(0878) 7261-1698')!
    expect(whatsappUrl(digits, 'Halo')).toBe('https://wa.me/6287872611698?text=Halo')
  })
})

describe('mailtoUrl', () => {
  it('builds a plain mailto link', () => {
    expect(mailtoUrl('a@b.co')).toBe('mailto:a@b.co')
    expect(mailtoUrl('  info@srikandibatanghari.co.id ')).toBe('mailto:info@srikandibatanghari.co.id')
    expect(mailtoUrl('first.last+tag@sub.example.com')).toBe('mailto:first.last+tag@sub.example.com')
  })

  it.each([
    'a@b.co?subject=x',
    'a@b.co&bcc=evil@x.co',
    'a@b.co,evil@x.co',
    'a@b.co;evil@x.co',
    'a@b.co\nBcc: evil@x.co',
    'a@b.co\r\nBcc: evil@x.co',
    'a%0ABcc:evil@x.co@b.co',
    'a@b.co%0Abcc=evil@x.co',
    'a b@c.co',
    'a@b co',
    '<a@b.co>',
    '"a"@b.co',
    'a@b',
    'a@@b.co',
    '@b.co',
    'a@.co',
    'a@b..co',
    'a..b@c.co',
    '.a@b.co',
    'a.@b.co',
    'a@-b.co',
    'a@b-.co',
    'a@b.c',
    'a@b.c0',
    'mailto:a@b.co',
    'javascript:alert(1)',
    '',
    '   ',
    '\u00e9@b.co',
    'a@b\u202e.co',
  ])('returns an empty string for %j', (input) => {
    expect(mailtoUrl(input)).toBe('')
  })

  it('never emits a character that could extend the mailto', () => {
    for (const input of ['a@b.co', 'x+y@z.org']) expect(mailtoUrl(input)).not.toMatch(/[?&,;%\s<>"]/)
  })

  it('returns an empty string for non-string input', () => {
    expect(mailtoUrl(undefined as unknown as string)).toBe('')
    expect(mailtoUrl(null as unknown as string)).toBe('')
  })
})

describe('isValidEmail', () => {
  it('accepts ordinary addresses and rejects the rest', () => {
    expect(isValidEmail('info@srikandibatanghari.co.id')).toBe(true)
    expect(isValidEmail('a@b.co')).toBe(true)
    expect(isValidEmail('a@b')).toBe(false)
    expect(isValidEmail('a b@c.co')).toBe(false)
    expect(isValidEmail(`${'a'.repeat(65)}@b.co`)).toBe(false) // local part over 64
    expect(isValidEmail(`a@${'b'.repeat(64)}.co`)).toBe(false) // label over 63
    expect(isValidEmail(`a@${'b.'.repeat(130)}co`)).toBe(false) // over 254 overall
  })
})
