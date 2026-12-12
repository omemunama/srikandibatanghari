import { createMediaService, getDb, type MediaRow } from '@sbi/core'
import {
  ALLOWED_MIMES,
  DEV_MEDIA_PREFIX,
  HEAD_BYTES,
  MAX_UPLOAD_BYTES,
  extForMime,
  imageSize,
  isMediaKey,
  mediaUrl,
  validateUpload,
} from '@sbi/shared'
import { Hono, type Context } from 'hono'
import type { Env } from '../env'
import { rateLimit } from '../middleware/rate-limit'
import { parseId } from './content'

type AppEnv = { Bindings: Env; Variables: { adminEmail: string } }
type Ctx = Context<AppEnv>

/** Spec section 9: uploads are rate limited, per admin account. */
export const UPLOAD_RATE_LIMIT = { limit: 30, windowSec: 60 }

/** Room for the multipart boundaries and part headers around one file. */
const MULTIPART_OVERHEAD = 64 * 1024
const MAX_MULTIPART_BYTES = MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD

/** Objects never change under a key (a new upload gets a new uuid). */
const OBJECT_CACHE_CONTROL = 'public, max-age=31536000, immutable'

type ErrorStatus = 400 | 404 | 409 | 413 | 415 | 422
const fail = (c: Context, status: ErrorStatus, error: Record<string, unknown>) => c.json({ error }, status)
const tooLarge = (c: Context) => fail(c, 413, { code: 'payload_too_large' })
const invalidFile = (c: Context, reason: string) => fail(c, 422, { code: 'validation', fields: { file: reason } })

const toItem = (row: MediaRow, env: Env) => ({
  id: row.id,
  key: row.key,
  mime: row.mime,
  size: row.size,
  width: row.width,
  height: row.height,
  createdAt: row.createdAt,
  url: mediaUrl(row.key, env),
})

/**
 * The request body with a hard byte cap. Content-Length is checked up front
 * by the caller, but it can be absent or wrong, so the bytes are counted as
 * they stream in and the parse fails as soon as the cap is passed.
 */
function capBody(body: ReadableStream<Uint8Array>, max: number) {
  let seen = 0
  let exceeded = false
  const stream = body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctl) {
        seen += chunk.byteLength
        if (seen > max) {
          exceeded = true
          ctl.error(new Error('body too large'))
          return
        }
        ctl.enqueue(chunk)
      },
    }),
  )
  return { stream, exceeded: () => exceeded }
}

type Parsed = { file: File } | { error: Response }

async function readUpload(c: Ctx): Promise<Parsed> {
  const type = c.req.header('Content-Type') ?? ''
  if (!/^multipart\/form-data\s*;(.*;)?\s*boundary=/i.test(type)) {
    return { error: fail(c, 415, { code: 'unsupported_media_type' }) }
  }
  const declared = c.req.header('Content-Length')
  if (declared !== undefined && Number(declared) > MAX_MULTIPART_BYTES) return { error: tooLarge(c) }

  const capped = capBody(c.req.raw.body ?? new Blob([]).stream(), MAX_MULTIPART_BYTES)
  let form: FormData
  try {
    form = await new Response(capped.stream, { headers: { 'Content-Type': type } }).formData()
  } catch {
    if (capped.exceeded()) return { error: tooLarge(c) }
    return { error: fail(c, 400, { code: 'bad_multipart' }) }
  }

  // Exactly one file, in the `file` field. Other text fields are ignored.
  const files = [...form.values()].filter((v): v is File => typeof v !== 'string')
  const field = form.getAll('file')
  if (files.length > 1 || field.length > 1) return { error: invalidFile(c, 'single_file_only') }
  const file = field[0]
  if (!file || typeof file === 'string') return { error: invalidFile(c, 'required') }
  return { file }
}

/** `/api/admin/media`: upload, list and delete. Mounted behind requireAdmin and requireSameOrigin. */
export function mediaRoutes(): Hono<AppEnv> {
  const app = new Hono<AppEnv>()
  const service = (c: Ctx) => createMediaService(getDb(c.env.DB))

  // One counter write per upload attempt (valid or not); GET and DELETE do not count.
  const uploadLimit = rateLimit<AppEnv>({ key: (c) => `media:upload:${c.get('adminEmail').toLowerCase()}`, ...UPLOAD_RATE_LIMIT })

  app.post('/media', uploadLimit, async (c) => {
    const parsed = await readUpload(c)
    if ('error' in parsed) return parsed.error
    const { file } = parsed

    if (file.size > MAX_UPLOAD_BYTES) return tooLarge(c)
    // Only the head is read for validation; the file itself goes to R2 as-is (no second buffer).
    const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer())
    const check = validateUpload({ type: file.type, size: file.size, head })
    if (!check.ok) return check.reason === 'too_large' ? tooLarge(c) : invalidFile(c, check.reason)

    // Name and type come from the sniffed content; nothing from the client filename is kept.
    const key = `media/${new Date().getUTCFullYear()}/${crypto.randomUUID()}.${extForMime(check.mime)}`
    const dims = imageSize(head)

    // R2 first, then the row + audit in one batch. If the batch fails the
    // object is removed again, so a row never points at a missing object.
    await c.env.MEDIA.put(key, file, {
      httpMetadata: { contentType: check.mime, contentDisposition: 'inline', cacheControl: OBJECT_CACHE_CONTROL },
    })
    let row: MediaRow
    try {
      row = await service(c).create(
        { key, mime: check.mime, size: file.size, width: dims?.width ?? null, height: dims?.height ?? null },
        c.get('adminEmail'),
      )
    } catch (err) {
      try {
        await c.env.MEDIA.delete(key)
      } catch (cleanupErr) {
        console.error('media upload: could not remove R2 object after DB failure', key, cleanupErr)
      }
      throw err
    }
    return c.json({ item: toItem(row, c.env) }, 201)
  })

  app.get('/media', async (c) => {
    const items = await service(c).list()
    return c.json({ items: items.map((m) => ({ ...toItem(m, c.env), inUse: m.inUse })) }, 200)
  })

  app.delete('/media/:id', async (c) => {
    const id = parseId(c.req.param('id'))
    if (id === null) return fail(c, 404, { code: 'not_found' })
    const result = await service(c).remove(id, c.get('adminEmail'))
    if (result.status === 'not_found') return fail(c, 404, { code: 'not_found' })
    if (result.status === 'in_use') return fail(c, 409, { code: 'in_use' })
    // The row is gone; a failed R2 delete only leaves an unreachable orphan object.
    try {
      await c.env.MEDIA.delete(result.key)
    } catch (err) {
      console.error('media delete: R2 object left behind', result.key, err)
    }
    return c.json({ ok: true }, 200)
  })

  return app
}

/** True only for an http origin on localhost or 127.0.0.1 (local dev). */
export function isLocalDevOrigin(appOrigin: string | undefined): boolean {
  if (!appOrigin) return false
  try {
    const url = new URL(appOrigin)
    return url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  } catch {
    return false
  }
}

/**
 * `GET /api/dev-media/<key>`: local stand-in for the R2 media subdomain. 404
 * unless APP_ORIGIN is a local http origin, and only for keys shaped like the
 * ones uploads create. The Content-Type is the stored mime from the media row.
 */
export function devMediaRoutes(): Hono<{ Bindings: Env }> {
  const app = new Hono<{ Bindings: Env }>()
  app.get(`${DEV_MEDIA_PREFIX}*`, async (c) => {
    const notFound = () => c.json({ error: { code: 'not_found' } }, 404)
    if (!isLocalDevOrigin(c.env.APP_ORIGIN)) return notFound()
    // Raw (undecoded) path: an encoded `/`, `.` or NUL cannot pass the key pattern.
    const key = new URL(c.req.url).pathname.slice(DEV_MEDIA_PREFIX.length)
    if (!isMediaKey(key)) return notFound()
    const row = await createMediaService(getDb(c.env.DB)).getByKey(key)
    // Rows only ever hold a sniffed raster type; anything else is not served.
    if (!row || !(ALLOWED_MIMES as readonly string[]).includes(row.mime)) return notFound()
    const obj = await c.env.MEDIA.get(key)
    if (!obj) return notFound()
    return new Response(obj.body, {
      headers: {
        'Content-Type': row.mime,
        'Content-Length': String(obj.size),
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'inline',
        'Cache-Control': 'no-store',
      },
    })
  })
  return app
}
