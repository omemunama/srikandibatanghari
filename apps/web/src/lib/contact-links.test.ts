import { describe, expect, it } from 'vitest'
import { contactLinks } from './contact-links'

const settings = { whatsapp: '087872611698', email: 'srikandibatanghariindonesia@gmail.com' }

describe('contactLinks', () => {
  it('id link equals https://wa.me/6287872611698?text=Halo%20PT%20Srikandi%20Batanghari%20Indonesia%2C%20saya%20ingin%20bertanya%20tentang%20layanan%20Anda.', () => {
    expect(contactLinks(settings, 'id').whatsapp).toBe(
      'https://wa.me/6287872611698?text=Halo%20PT%20Srikandi%20Batanghari%20Indonesia%2C%20saya%20ingin%20bertanya%20tentang%20layanan%20Anda.',
    )
  })

  it('en link uses the English message', () => {
    expect(contactLinks(settings, 'en').whatsapp).toBe(
      'https://wa.me/6287872611698?text=' +
        encodeURIComponent('Hello PT Srikandi Batanghari Indonesia, I would like to ask about your services.'),
    )
  })

  it('invalid whatsapp yields null (button hidden)', () => {
    for (const whatsapp of [null, '', '   ', '12345', 'not a number', '87872611698']) {
      expect(contactLinks({ ...settings, whatsapp }, 'id').whatsapp).toBeNull()
    }
  })

  it('empty email yields null mailto', () => {
    for (const email of [null, '', '  ', 'not-an-email', 'a@b.co?bcc=x@y.co']) {
      expect(contactLinks({ ...settings, email }, 'en').mailto).toBeNull()
    }
    expect(contactLinks(settings, 'en').mailto).toBe('mailto:srikandibatanghariindonesia@gmail.com')
  })
})
