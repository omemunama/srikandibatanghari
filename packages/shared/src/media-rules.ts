/**
 * Upload rules for media (spec section 9: MIME, size, no SVG). Pure: no DOM,
 * no Workers APIs, so the API, the public site and the admin client share it.
 *
 * The client's declared type and filename are never trusted. The type is only
 * accepted when the file's own bytes (magic number plus a minimal structural
 * walk of the header) say the same thing.
 */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

/**
 * Refuse images that would decode to more than this many pixels (decompression
 * bomb). The admin client resizes to 2400 px on the longest edge, so a real
 * upload is at most ~5.8 MP; 100 MP leaves room for anything legitimate.
 */
export const MAX_PIXELS = 100_000_000

/**
 * Bytes of the file the server reads to validate it and find its dimensions.
 * Enough for a JPEG whose frame header follows a full 64 KiB EXIF segment.
 */
export const HEAD_BYTES = 128 * 1024

export const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type AllowedMime = (typeof ALLOWED_MIMES)[number]

export type UploadCheck =
  | { ok: true; mime: 'image/jpeg' | 'image/png' | 'image/webp' }
  | { ok: false; reason: 'empty' | 'too_large' | 'type_not_allowed' | 'content_mismatch' }

export type ImageSize = { width: number; height: number }

/** Only the first bytes are searched for HTML/SVG markers (what a sniffer looks at, and then some). */
const MARKUP_SCAN_BYTES = 4096

// ------------------------------------------------------------ header parsing

type Inspection =
  | { kind: 'bad' }
  /** Well-formed as far as the head goes; `size` is null when the head ended first. */
  | { kind: 'ok'; mime: AllowedMime; size: ImageSize | null }

const be16 = (b: Uint8Array, i: number) => (b[i]! << 8) | b[i + 1]!
const be32 = (b: Uint8Array, i: number) => ((b[i]! << 24) >>> 0) + (b[i + 1]! << 16) + (b[i + 2]! << 8) + b[i + 3]!
const le16 = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8)
const le24 = (b: Uint8Array, i: number) => b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16)
const le32 = (b: Uint8Array, i: number) => (b[i]! | (b[i + 1]! << 8) | (b[i + 2]! << 16) | (b[i + 3]! << 24)) >>> 0
const ascii = (b: Uint8Array, i: number, s: string) => {
  if (i + s.length > b.length) return false
  for (let k = 0; k < s.length; k++) if (b[i + k] !== s.charCodeAt(k)) return false
  return true
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** SOFn markers carry the frame size. C4 (DHT), C8 (JPG) and CC (DAC) are not frames. */
const isSof = (m: number) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc

function inspectJpeg(b: Uint8Array): Inspection {
  // SOI is FF D8; a segment marker must follow.
  let i = 2
  for (;;) {
    if (i >= b.length) return { kind: 'ok', mime: 'image/jpeg', size: null }
    if (b[i] !== 0xff) return { kind: 'bad' }
    while (i < b.length && b[i] === 0xff) i++ // fill bytes
    if (i >= b.length) return { kind: 'ok', mime: 'image/jpeg', size: null }
    const marker = b[i]!
    i++
    // Standalone markers without a length: TEM and RST0-7.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    // 00 (stuffing), anything below C0, a second SOI, EOI or scan data before a frame header: not a JPEG we accept.
    if (marker < 0xc0 || marker === 0xd8 || marker === 0xd9 || marker === 0xda) return { kind: 'bad' }
    if (i + 2 > b.length) return { kind: 'ok', mime: 'image/jpeg', size: null }
    const len = be16(b, i)
    if (len < 2) return { kind: 'bad' }
    if (isSof(marker)) {
      if (len < 8) return { kind: 'bad' }
      if (i + 7 > b.length) return { kind: 'ok', mime: 'image/jpeg', size: null }
      return { kind: 'ok', mime: 'image/jpeg', size: { height: be16(b, i + 3), width: be16(b, i + 5) } }
    }
    i += len
  }
}

function inspectPng(b: Uint8Array): Inspection {
  // The first chunk must be IHDR with 13 data bytes.
  if (b.length < 24 || be32(b, 8) !== 13 || !ascii(b, 12, 'IHDR')) return { kind: 'bad' }
  const width = be32(b, 16)
  const height = be32(b, 20)
  // The PNG spec caps both at 2^31 - 1.
  if (width > 0x7fffffff || height > 0x7fffffff) return { kind: 'bad' }
  return { kind: 'ok', mime: 'image/png', size: { width, height } }
}

function inspectWebp(b: Uint8Array, fileSize: number): Inspection {
  // RIFF <size> WEBP <chunk>; the size counts everything after the first 8 bytes.
  if (b.length < 16 || le32(b, 4) + 8 > fileSize || le32(b, 4) < 4 + 8) return { kind: 'bad' }
  if (ascii(b, 12, 'VP8 ')) {
    // Frame tag (3 bytes), start code 9D 01 2A, then 14-bit width/height.
    if (b.length < 30 || b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return { kind: 'bad' }
    return { kind: 'ok', mime: 'image/webp', size: { width: le16(b, 26) & 0x3fff, height: le16(b, 28) & 0x3fff } }
  }
  if (ascii(b, 12, 'VP8L')) {
    if (b.length < 25 || b[20] !== 0x2f) return { kind: 'bad' }
    const b1 = b[22]!
    const b2 = b[23]!
    const b3 = b[24]!
    const width = 1 + (((b1 & 0x3f) << 8) | b[21]!)
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6))
    return { kind: 'ok', mime: 'image/webp', size: { width, height } }
  }
  if (ascii(b, 12, 'VP8X')) {
    if (b.length < 30) return { kind: 'bad' }
    return { kind: 'ok', mime: 'image/webp', size: { width: 1 + le24(b, 24), height: 1 + le24(b, 27) } }
  }
  return { kind: 'bad' }
}

/**
 * `fileSize` is the real size of the whole file; `head` its first bytes (or all
 * of it). A head that ends before the JPEG frame header is only acceptable when
 * the file goes on past the head.
 */
function inspect(head: Uint8Array, fileSize: number): Inspection | null {
  let r: Inspection | null = null
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) r = inspectJpeg(head)
  else if (head.length >= 8 && PNG_SIG.every((v, k) => head[k] === v)) r = inspectPng(head)
  else if (ascii(head, 0, 'RIFF') && ascii(head, 8, 'WEBP')) r = inspectWebp(head, fileSize)
  if (r?.kind === 'ok' && r.size === null && head.length >= fileSize) return { kind: 'bad' } // whole file, no frame: truncated
  return r
}

// ------------------------------------------------------------ markup sniffing

const MARKUP_TAGS = ['!doctype', 'html', 'head', 'body', 'script', 'svg', 'iframe', 'object', 'embed', 'style', '?xml'].map(
  (t) => Array.from(t, (ch) => ch.charCodeAt(0)),
)
const isDelimiter = (c: number | undefined) =>
  c === undefined || c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0c || c === 0x0d || c === 0x3e || c === 0x2f

/**
 * True when the first bytes contain an HTML/SVG/XML tag (`<script`, `<svg ` ...,
 * case-insensitive, followed by whitespace, `>` or `/`). An image whose header
 * hides markup is a polyglot and is refused. Requiring the delimiter keeps the
 * chance of a false hit on compressed data negligible.
 */
function containsMarkup(head: Uint8Array): boolean {
  const end = Math.min(head.length, MARKUP_SCAN_BYTES)
  for (let i = head.indexOf(0x3c); i !== -1 && i < end; i = head.indexOf(0x3c, i + 1)) {
    for (const tag of MARKUP_TAGS) {
      let k = 0
      while (k < tag.length) {
        const c = head[i + 1 + k]
        // ASCII lowercase for letters only.
        if (c === undefined || (c >= 0x41 && c <= 0x5a ? c | 0x20 : c) !== tag[k]) break
        k++
      }
      if (k === tag.length && isDelimiter(head[i + 1 + k])) return true
    }
  }
  return false
}

// ------------------------------------------------------------ public API

/** The declared type, lower-cased and without parameters, if it is one of the three rasters. */
function declaredMime(type: string): AllowedMime | null {
  const base = type.split(';', 1)[0]!.trim().toLowerCase()
  return (ALLOWED_MIMES as readonly string[]).includes(base) ? (base as AllowedMime) : null
}

/**
 * Accept a file only when it is a non-empty JPEG, PNG or WebP within
 * MAX_UPLOAD_BYTES and MAX_PIXELS, whose bytes match its declared type and
 * whose header holds no markup. `head` is the first HEAD_BYTES of the file (or
 * the whole file when smaller).
 */
export function validateUpload(f: { type: string; size: number; head: Uint8Array }): UploadCheck {
  if (!Number.isFinite(f.size) || f.size <= 0) return { ok: false, reason: 'empty' }
  if (f.size > MAX_UPLOAD_BYTES) return { ok: false, reason: 'too_large' }
  const declared = declaredMime(f.type)
  if (!declared) return { ok: false, reason: 'type_not_allowed' }
  const found = inspect(f.head, f.size)
  if (!found || found.kind === 'bad' || found.mime !== declared) return { ok: false, reason: 'content_mismatch' }
  if (containsMarkup(f.head)) return { ok: false, reason: 'content_mismatch' }
  if (found.size) {
    const { width, height } = found.size
    if (width <= 0 || height <= 0) return { ok: false, reason: 'content_mismatch' }
    if (width * height > MAX_PIXELS) return { ok: false, reason: 'too_large' }
  }
  return { ok: true, mime: declared }
}

/**
 * Natural width/height read from a JPEG (SOFn), PNG (IHDR) or WebP
 * (VP8/VP8L/VP8X) header, or null when the head does not contain it.
 */
export function imageSize(head: Uint8Array): ImageSize | null {
  const found = inspect(head, Number.POSITIVE_INFINITY)
  if (!found || found.kind === 'bad' || !found.size) return null
  return found.size.width > 0 && found.size.height > 0 ? found.size : null
}

/**
 * Scale (w, h) down so the longest edge is at most maxEdge, keeping the aspect
 * ratio; never scales up. Results are whole pixels, at least 1. Throws
 * RangeError unless all three inputs are finite and positive.
 */
export function fitWithin(w: number, h: number, maxEdge: number): { w: number; h: number } {
  for (const v of [w, h, maxEdge]) {
    if (!Number.isFinite(v) || v <= 0) throw new RangeError(`fitWithin: expected positive finite numbers, got ${w}, ${h}, ${maxEdge}`)
  }
  const scale = maxEdge / Math.max(w, h)
  if (scale >= 1) return { w, h }
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) }
}

const EXT: Record<AllowedMime, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/** File extension for an R2 key, from the sniffed type (never the client's filename). */
export function extForMime(mime: AllowedMime): string {
  return EXT[mime]
}

const MEDIA_KEY_RE = /^media\/\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp)$/

/** True for keys of the form `media/<yyyy>/<uuid>.<jpg|png|webp>` (lower-case uuid). */
export function isMediaKey(key: string): boolean {
  return MEDIA_KEY_RE.test(key)
}

/** Path of the local-only route that streams media from the R2 binding. */
export const DEV_MEDIA_PREFIX = '/api/dev-media/'

/**
 * Public URL of a media object: under MEDIA_BASE_URL (the R2 media subdomain)
 * when set, otherwise the local dev-media route. The env is structural so this
 * stays free of the API's Env type.
 */
export function mediaUrl(key: string, env: { MEDIA_BASE_URL?: string | undefined }): string {
  const base = env.MEDIA_BASE_URL?.trim().replace(/\/+$/, '')
  return base ? `${base}/${key}` : `${DEV_MEDIA_PREFIX}${key}`
}
