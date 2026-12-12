import { describe, expect, it } from 'vitest'
import {
  HEAD_BYTES,
  MAX_PIXELS,
  MAX_UPLOAD_BYTES,
  extForMime,
  fitWithin,
  imageSize,
  isMediaKey,
  mediaUrl,
  validateUpload,
} from './media-rules'

// ------------------------------------------------------------ fixtures

const bytes = (...parts: (number[] | string | Uint8Array)[]): Uint8Array => {
  const out: number[] = []
  for (const p of parts) {
    if (typeof p === 'string') for (const ch of p) out.push(ch.charCodeAt(0) & 0xff)
    else out.push(...p)
  }
  return new Uint8Array(out)
}
const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff]
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
const le16 = (n: number) => [n & 0xff, (n >> 8) & 0xff]
const le24 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff]
const le32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff]

/** SOI, an APP0 (JFIF) segment, then a baseline SOF0 with the given size, then SOS. */
const jpeg = (w = 640, h = 480, app1 = 0) =>
  bytes(
    [0xff, 0xd8],
    [0xff, 0xe0], be16(16), 'JFIF', [0, 1, 1, 0, 0, 1, 0, 1, 0, 0],
    app1 ? bytes([0xff, 0xe1], be16(app1 + 2), new Uint8Array(app1)) : [],
    [0xff, 0xc0], be16(17), [8], be16(h), be16(w), [3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1],
    [0xff, 0xda], be16(12), [3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0],
    [0x12, 0x34, 0xff, 0xd9],
  )

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const png = (w = 800, h = 600) =>
  bytes(PNG_SIG, be32(13), 'IHDR', be32(w), be32(h), [8, 6, 0, 0, 0], be32(0xdeadbeef), be32(0), 'IEND', be32(0xae426082))

const webpLossy = (w = 1024, h = 768) => {
  const body = bytes('WEBP', 'VP8 ', le32(10), [0x10, 0x02, 0x00], [0x9d, 0x01, 0x2a], le16(w), le16(h))
  return bytes('RIFF', le32(body.length), body)
}
const webpLossless = (w = 300, h = 200) => {
  const W = w - 1
  const H = h - 1
  const b0 = W & 0xff
  const b1 = ((W >> 8) & 0x3f) | ((H & 0x3) << 6)
  const b2 = (H >> 2) & 0xff
  const b3 = (H >> 10) & 0x0f
  const body = bytes('WEBP', 'VP8L', le32(5), [0x2f, b0, b1, b2, b3])
  return bytes('RIFF', le32(body.length), body)
}
const webpExtended = (w = 4000, h = 3000) => {
  const body = bytes('WEBP', 'VP8X', le32(10), [0x10, 0, 0, 0], le24(w - 1), le24(h - 1))
  return bytes('RIFF', le32(body.length), body)
}

const SVG = bytes('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')

const file = (type: string, head: Uint8Array, size = head.length) => ({ type, size, head })

// ------------------------------------------------------------ validateUpload

describe('validateUpload', () => {
  it('0 bytes → empty', () => {
    expect(validateUpload(file('image/jpeg', new Uint8Array(0), 0))).toEqual({ ok: false, reason: 'empty' })
  })

  it('10 MB + 1 → too_large', () => {
    expect(validateUpload(file('image/jpeg', jpeg(), MAX_UPLOAD_BYTES + 1))).toEqual({ ok: false, reason: 'too_large' })
    expect(MAX_UPLOAD_BYTES).toBe(10 * 1024 * 1024)
  })

  it('exactly 10 MB is still allowed', () => {
    const head = jpeg()
    expect(validateUpload(file('image/jpeg', head, MAX_UPLOAD_BYTES))).toEqual({ ok: true, mime: 'image/jpeg' })
  })

  it('svg content with image/svg+xml → type_not_allowed', () => {
    expect(validateUpload(file('image/svg+xml', SVG))).toEqual({ ok: false, reason: 'type_not_allowed' })
  })

  it('svg content declared as image/png → content_mismatch', () => {
    expect(validateUpload(file('image/png', SVG))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('jpeg bytes (FFD8FF) with image/jpeg ok', () => {
    expect(validateUpload(file('image/jpeg', jpeg()))).toEqual({ ok: true, mime: 'image/jpeg' })
  })

  it('png magic bytes ok', () => {
    expect(validateUpload(file('image/png', png()))).toEqual({ ok: true, mime: 'image/png' })
  })

  it('webp (RIFF....WEBP) ok', () => {
    expect(validateUpload(file('image/webp', webpLossy()))).toEqual({ ok: true, mime: 'image/webp' })
    expect(validateUpload(file('image/webp', webpLossless()))).toEqual({ ok: true, mime: 'image/webp' })
    expect(validateUpload(file('image/webp', webpExtended()))).toEqual({ ok: true, mime: 'image/webp' })
  })

  it('png declared but jpeg bytes → content_mismatch', () => {
    expect(validateUpload(file('image/png', jpeg()))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  // ---- adversarial

  it('declared type is matched case-insensitively and parameters are ignored', () => {
    expect(validateUpload(file('IMAGE/JPEG', jpeg()))).toEqual({ ok: true, mime: 'image/jpeg' })
    expect(validateUpload(file('image/png; charset=binary', png()))).toEqual({ ok: true, mime: 'image/png' })
  })

  it('types outside the three rasters are refused whatever the content', () => {
    for (const type of ['image/gif', 'text/html', 'application/octet-stream', '', 'image/jpg', 'image/avif', 'image/svg']) {
      expect(validateUpload(file(type, jpeg())), type).toEqual({ ok: false, reason: 'type_not_allowed' })
    }
  })

  it('GIF bytes declared as an allowed type → content_mismatch', () => {
    const gif = bytes('GIF89a', le16(1), le16(1), [0x80, 0, 0], new Uint8Array(20))
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(validateUpload(file(type, gif)), type).toEqual({ ok: false, reason: 'content_mismatch' })
    }
  })

  it('HTML declared as an image → content_mismatch', () => {
    expect(validateUpload(file('image/jpeg', bytes('<!doctype html><script>alert(1)</script>')))).toEqual({
      ok: false,
      reason: 'content_mismatch',
    })
  })

  it('polyglot: JPEG magic followed directly by <script> → content_mismatch', () => {
    const poly = bytes([0xff, 0xd8, 0xff], '<script>alert(document.cookie)</script>', new Uint8Array(64))
    expect(validateUpload(file('image/jpeg', poly, 10_000))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('polyglot: well-formed JPEG with HTML hidden in a comment segment → content_mismatch', () => {
    const html = '<html><body><script>alert(1)</script></body></html>'
    const poly = bytes([0xff, 0xd8], [0xff, 0xfe], be16(html.length + 2), html, jpeg().subarray(2))
    expect(validateUpload(file('image/jpeg', poly))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('polyglot: PNG with an SVG payload right after IHDR → content_mismatch', () => {
    const poly = bytes(png().subarray(0, 33), be32(80), 'tEXt', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')
    expect(validateUpload(file('image/png', poly, 100_000))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('binary that merely contains "<" bytes is not mistaken for HTML', () => {
    const noisy = bytes(png().subarray(0, 33), '<<< <sv <htm <scrip', new Uint8Array(32))
    expect(validateUpload(file('image/png', noisy, 100_000))).toEqual({ ok: true, mime: 'image/png' })
  })

  it('magic-byte prefix only (truncated header) → content_mismatch', () => {
    expect(validateUpload(file('image/jpeg', bytes([0xff, 0xd8, 0xff])))).toEqual({ ok: false, reason: 'content_mismatch' })
    expect(validateUpload(file('image/png', bytes(PNG_SIG)))).toEqual({ ok: false, reason: 'content_mismatch' })
    expect(validateUpload(file('image/png', png().subarray(0, 20)))).toEqual({ ok: false, reason: 'content_mismatch' })
    expect(validateUpload(file('image/webp', bytes('RIFF', le32(4), 'WEBP')))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('a whole small JPEG that ends before any frame header → content_mismatch', () => {
    const noFrame = bytes([0xff, 0xd8], [0xff, 0xe0], be16(16), 'JFIF', [0, 1, 1, 0, 0, 1, 0, 1, 0, 0], [0xff, 0xd9])
    expect(validateUpload(file('image/jpeg', noFrame))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('a JPEG whose frame header lies beyond the head is accepted (dimensions unknown)', () => {
    const big = jpeg(640, 480, 65_000) // SOF after ~65 KB of APP1
    const head = big.subarray(0, 1024)
    expect(validateUpload(file('image/jpeg', head, big.length))).toEqual({ ok: true, mime: 'image/jpeg' })
    expect(imageSize(head)).toBeNull()
    expect(imageSize(big)).toEqual({ width: 640, height: 480 })
  })

  it('RIFF with WAVE instead of WEBP → content_mismatch', () => {
    const wave = bytes('RIFF', le32(36), 'WAVE', 'fmt ', le32(16), new Uint8Array(16))
    expect(validateUpload(file('image/webp', wave))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('RIFF/WEBP with an unknown chunk → content_mismatch', () => {
    const odd = bytes('RIFF', le32(22), 'WEBP', 'ALPH', le32(10), new Uint8Array(10))
    expect(validateUpload(file('image/webp', odd))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('WebP whose RIFF size claims more bytes than the file has → content_mismatch', () => {
    const w = webpLossy()
    expect(validateUpload(file('image/webp', w))).toEqual({ ok: true, mime: 'image/webp' })
    w.set(le32(1000), 4) // RIFF says 1008 bytes; the file has 30
    expect(validateUpload(file('image/webp', w))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('JPEG with a malformed segment length → content_mismatch', () => {
    const bad = bytes([0xff, 0xd8], [0xff, 0xe0], be16(1), new Uint8Array(40))
    expect(validateUpload(file('image/jpeg', bad, 5000))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('zero width or height in the header → content_mismatch', () => {
    expect(validateUpload(file('image/png', png(0, 10)))).toEqual({ ok: false, reason: 'content_mismatch' })
    expect(validateUpload(file('image/jpeg', jpeg(10, 0)))).toEqual({ ok: false, reason: 'content_mismatch' })
  })

  it('decompression bomb: more than MAX_PIXELS declared in the header → too_large', () => {
    expect(MAX_PIXELS).toBe(100_000_000)
    expect(validateUpload(file('image/png', png(20_000, 20_000)))).toEqual({ ok: false, reason: 'too_large' })
    expect(validateUpload(file('image/webp', webpExtended(16_383, 16_383)))).toEqual({ ok: false, reason: 'too_large' })
    expect(validateUpload(file('image/jpeg', jpeg(65_535, 65_535)))).toEqual({ ok: false, reason: 'too_large' })
    expect(validateUpload(file('image/png', png(10_000, 10_000)))).toEqual({ ok: true, mime: 'image/png' })
  })

  it('negative or non-integer sizes are refused', () => {
    expect(validateUpload(file('image/png', png(), -1))).toEqual({ ok: false, reason: 'empty' })
    expect(validateUpload(file('image/png', png(), Number.NaN))).toEqual({ ok: false, reason: 'empty' })
  })

  it('HEAD_BYTES covers a JPEG with a full-size EXIF segment', () => {
    expect(HEAD_BYTES).toBeGreaterThanOrEqual(65_536 + 1024)
  })
})

// ------------------------------------------------------------ imageSize

describe('imageSize', () => {
  it('reads JPEG, PNG and the three WebP variants', () => {
    expect(imageSize(jpeg(640, 480))).toEqual({ width: 640, height: 480 })
    expect(imageSize(png(800, 600))).toEqual({ width: 800, height: 600 })
    expect(imageSize(webpLossy(1024, 768))).toEqual({ width: 1024, height: 768 })
    expect(imageSize(webpLossless(300, 200))).toEqual({ width: 300, height: 200 })
    expect(imageSize(webpExtended(4000, 3000))).toEqual({ width: 4000, height: 3000 })
  })

  it('reads progressive JPEG (SOF2) and skips fill bytes and standalone markers', () => {
    const prog = bytes([0xff, 0xd8], [0xff, 0xff, 0xd0], [0xff, 0xc2], be16(17), [8], be16(90), be16(120), new Uint8Array(10))
    expect(imageSize(prog)).toEqual({ width: 120, height: 90 })
  })

  it('does not take DHT (C4) or DAC (CC) for a frame header', () => {
    const dht = bytes([0xff, 0xd8], [0xff, 0xc4], be16(6), [0, 1, 2, 3], [0xff, 0xc0], be16(17), [8], be16(5), be16(7), new Uint8Array(10))
    expect(imageSize(dht)).toEqual({ width: 7, height: 5 })
  })

  it('returns null for anything else', () => {
    expect(imageSize(new Uint8Array(0))).toBeNull()
    expect(imageSize(SVG)).toBeNull()
    expect(imageSize(bytes([0xff, 0xd8, 0xff]))).toBeNull()
  })
})

// ------------------------------------------------------------ fitWithin

describe('fitWithin', () => {
  it('fitWithin(4000,3000,2400) → {w:2400,h:1800}', () => {
    expect(fitWithin(4000, 3000, 2400)).toEqual({ w: 2400, h: 1800 })
  })

  it('fitWithin(1000,500,2400) → {w:1000,h:500}', () => {
    expect(fitWithin(1000, 500, 2400)).toEqual({ w: 1000, h: 500 })
  })

  it('portrait, exact edge and extreme ratios', () => {
    expect(fitWithin(3000, 4000, 2400)).toEqual({ w: 1800, h: 2400 })
    expect(fitWithin(2400, 2400, 2400)).toEqual({ w: 2400, h: 2400 })
    expect(fitWithin(10_000, 3, 2400)).toEqual({ w: 2400, h: 1 })
  })

  it('throws RangeError on zero, negative, NaN or infinite input', () => {
    for (const args of [
      [0, 100, 2400],
      [100, -1, 2400],
      [Number.NaN, 100, 2400],
      [100, 100, 0],
      [Number.POSITIVE_INFINITY, 100, 2400],
    ] as const) {
      expect(() => fitWithin(args[0], args[1], args[2]), args.join(',')).toThrow(RangeError)
    }
  })
})

// ------------------------------------------------------------ keys and URLs

describe('media keys and URLs', () => {
  const key = 'media/2026/0f8fad5b-d9cb-469f-a165-70867728950e.webp'

  it('extForMime maps the three types', () => {
    expect(extForMime('image/jpeg')).toBe('jpg')
    expect(extForMime('image/png')).toBe('png')
    expect(extForMime('image/webp')).toBe('webp')
  })

  it('isMediaKey accepts only media/<yyyy>/<uuid>.<ext>', () => {
    expect(isMediaKey(key)).toBe(true)
    for (const bad of [
      'media/2026/../secret.webp',
      '../media/2026/0f8fad5b-d9cb-469f-a165-70867728950e.webp',
      'media/2026/0f8fad5b-d9cb-469f-a165-70867728950e.svg',
      'media/26/0f8fad5b-d9cb-469f-a165-70867728950e.png',
      'media/2026/0F8FAD5B-D9CB-469F-A165-70867728950E.png',
      'media/2026/0f8fad5b-d9cb-469f-a165-70867728950e.png/x',
      'backups/2026/0f8fad5b-d9cb-469f-a165-70867728950e.png',
      `${key}\n`,
      '',
    ]) {
      expect(isMediaKey(bad), bad).toBe(false)
    }
  })

  it('mediaUrl uses MEDIA_BASE_URL when set, without doubling slashes', () => {
    expect(mediaUrl(key, { MEDIA_BASE_URL: 'https://media.srikandibatanghari.co.id' })).toBe(
      `https://media.srikandibatanghari.co.id/${key}`,
    )
    expect(mediaUrl(key, { MEDIA_BASE_URL: 'https://media.srikandibatanghari.co.id/' })).toBe(
      `https://media.srikandibatanghari.co.id/${key}`,
    )
  })

  it('mediaUrl falls back to the dev-media route when MEDIA_BASE_URL is empty or missing', () => {
    expect(mediaUrl(key, { MEDIA_BASE_URL: '' })).toBe(`/api/dev-media/${key}`)
    expect(mediaUrl(key, { MEDIA_BASE_URL: '   ' })).toBe(`/api/dev-media/${key}`)
    expect(mediaUrl(key, {})).toBe(`/api/dev-media/${key}`)
  })
})
