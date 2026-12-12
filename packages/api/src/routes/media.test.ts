import { env } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { schema } from '@sbi/core'
import { MAX_UPLOAD_BYTES } from '@sbi/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEST_ORIGIN, resetAuthTables, resetContent, testDb, testEnv } from '../../test/helpers'
import { createApi } from '../app'
import { createSession, sessionCookieName } from '../auth/session'
import type { Env } from '../env'
import { UPLOAD_RATE_LIMIT } from './media'

const db = testDb()
const app = createApi()
const KEY_RE = /^media\/\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/

// ------------------------------------------------------------ fixtures

const u8 = (...parts: (number[] | string | Uint8Array)[]) => {
  const out: number[] = []
  for (const p of parts) {
    if (typeof p === 'string') for (const ch of p) out.push(ch.charCodeAt(0))
    else out.push(...p)
  }
  return new Uint8Array(out)
}
const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff]
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
const png = (w = 800, h = 600) =>
  u8([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], be32(13), 'IHDR', be32(w), be32(h), [8, 6, 0, 0, 0], be32(1), be32(0), 'IEND', be32(0xae426082))
const jpeg = (w = 640, h = 480) =>
  u8([0xff, 0xd8], [0xff, 0xc0], be16(17), [8], be16(h), be16(w), [3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1], [0xff, 0xda], be16(8), [1, 1, 0, 0, 0x3f, 0], [0xff, 0xd9])
const SVG = u8('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')

const fileOf = (data: Uint8Array, type: string, name = 'photo.png') => new File([data], name, { type })

// ------------------------------------------------------------ helpers

let cookie = ''
async function login(email = 'admin@example.com') {
  const { token } = await createSession(db, email)
  cookie = `${sessionCookieName(false)}=${token}`
}

type Init = { method?: string; body?: BodyInit | null; headers?: Record<string, string>; auth?: boolean; env?: Partial<Env> }
function call(path: string, init: Init = {}) {
  const headers: Record<string, string> = { Origin: TEST_ORIGIN, ...init.headers }
  if (init.auth !== false) headers.Cookie = cookie
  return app.request(path, { method: init.method ?? 'GET', headers, body: init.body ?? null }, testEnv(init.env))
}

function form(...entries: [string, string | File][]) {
  const f = new FormData()
  for (const [k, v] of entries) f.append(k, v)
  return f
}
const upload = (body: BodyInit, init: Omit<Init, 'body' | 'method'> = {}) => call('/api/admin/media', { ...init, method: 'POST', body })
const uploadFile = (file: File, init: Omit<Init, 'body' | 'method'> = {}) => upload(form(['file', file]), init)

async function r2Keys(): Promise<string[]> {
  return (await env.MEDIA.list()).objects.map((o) => o.key)
}
async function clearR2() {
  const keys = await r2Keys()
  if (keys.length) await env.MEDIA.delete(keys)
}

type Item = { id: number; key: string; mime: string; size: number; width: number | null; height: number | null; url: string; inUse?: boolean }

async function expectNothingStored() {
  expect(await r2Keys()).toEqual([])
  expect(await db.select().from(schema.media)).toHaveLength(0)
  expect(await db.select().from(schema.auditLog)).toHaveLength(0)
}

beforeEach(async () => {
  await resetAuthTables(db)
  await resetContent(db)
  await clearR2()
  await login()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

// ------------------------------------------------------------ upload

describe('POST /api/admin/media', () => {
  it('upload stores object and media row and writes audit', async () => {
    const data = png(800, 600)
    const res = await uploadFile(fileOf(data, 'image/png', '<img src=x onerror=alert(1)>.svg'))
    expect(res.status).toBe(201)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    const text = await res.text()
    expect(text).not.toContain('onerror') // the client filename is never echoed or stored
    const { item } = JSON.parse(text) as { item: Item }
    expect(item.key).toMatch(KEY_RE)
    expect(item.key.startsWith(`media/${new Date().getUTCFullYear()}/`)).toBe(true)
    expect(item.key.endsWith('.png')).toBe(true)
    expect(item).toMatchObject({ mime: 'image/png', size: data.length, width: 800, height: 600, url: `/api/dev-media/${item.key}` })

    const obj = await env.MEDIA.get(item.key)
    expect(obj).not.toBeNull()
    expect(obj!.httpMetadata?.contentType).toBe('image/png')
    expect(new Uint8Array(await obj!.arrayBuffer())).toEqual(data)

    const rows = await db.select().from(schema.media)
    expect(rows).toEqual([expect.objectContaining({ id: item.id, key: item.key, mime: 'image/png', size: data.length, width: 800, height: 600 })])
    expect(await db.select().from(schema.auditLog)).toEqual([
      expect.objectContaining({ actorEmail: 'admin@example.com', action: 'upload', entity: 'media', entityId: String(item.id) }),
    ])
  })

  it('upload with bad file → 422 and nothing stored', async () => {
    const res = await uploadFile(fileOf(SVG, 'image/png', 'logo.png'))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: { code: 'validation', fields: { file: 'content_mismatch' } } })
    await expectNothingStored()
  })

  it('the key extension and stored type come from the bytes, not the filename', async () => {
    const res = await uploadFile(fileOf(jpeg(), 'image/jpeg', 'page.html'))
    expect(res.status).toBe(201)
    const { item } = (await res.json()) as { item: Item }
    expect(item.key.endsWith('.jpg')).toBe(true)
    expect((await env.MEDIA.head(item.key))!.httpMetadata?.contentType).toBe('image/jpeg')
  })

  it.each([
    ['svg declared as svg', fileOf(SVG, 'image/svg+xml', 'a.svg'), 'type_not_allowed'],
    ['GIF', fileOf(u8('GIF89a', [1, 0, 1, 0, 0x80, 0, 0], new Uint8Array(20)), 'image/gif', 'a.gif'), 'type_not_allowed'],
    ['GIF bytes declared as png', fileOf(u8('GIF89a', [1, 0, 1, 0, 0x80, 0, 0], new Uint8Array(20)), 'image/png'), 'content_mismatch'],
    ['HTML declared as jpeg', fileOf(u8('<!doctype html><script>alert(1)</script>'), 'image/jpeg'), 'content_mismatch'],
    ['polyglot jpeg + <script>', fileOf(u8([0xff, 0xd8, 0xff], '<script>alert(1)</script>', new Uint8Array(200)), 'image/jpeg'), 'content_mismatch'],
    ['truncated png header', fileOf(png().subarray(0, 12), 'image/png'), 'content_mismatch'],
    ['zero bytes', fileOf(new Uint8Array(0), 'image/png'), 'empty'],
    ['no declared type', fileOf(png(), ''), 'type_not_allowed'],
  ])('%s → 422 and nothing stored', async (_name, file, reason) => {
    const res = await uploadFile(file)
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: { code: 'validation', fields: { file: reason } } })
    await expectNothingStored()
  })

  it('a decompression bomb header → 413 and nothing stored', async () => {
    const res = await uploadFile(fileOf(png(50_000, 50_000), 'image/png'))
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ error: { code: 'payload_too_large' } })
    await expectNothingStored()
  })

  it('a file of 10 MB + 1 → 413 and nothing stored', async () => {
    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1)
    big.set(png())
    const res = await uploadFile(fileOf(big, 'image/png'))
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ error: { code: 'payload_too_large' } })
    await expectNothingStored()
  })

  it('a declared Content-Length over the limit → 413 before the body is read', async () => {
    let pulled = 0
    const body = new ReadableStream<Uint8Array>({
      pull(ctl) {
        pulled++
        ctl.enqueue(new Uint8Array(1024))
      },
    })
    const res = await upload(body, {
      headers: { 'Content-Type': 'multipart/form-data; boundary=x', 'Content-Length': String(MAX_UPLOAD_BYTES * 2) },
    })
    expect(res.status).toBe(413)
    expect(pulled).toBeLessThanOrEqual(1) // at most the stream's initial pull
    await expectNothingStored()
  })

  it('a body larger than the limit without (or with a lying) Content-Length → 413, nothing stored', async () => {
    // A multipart stream that never ends: only the byte counter can stop it.
    const enc = new TextEncoder()
    let sent = 0
    const body = new ReadableStream<Uint8Array>({
      pull(ctl) {
        if (sent === 0) ctl.enqueue(enc.encode('--x\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n'))
        ctl.enqueue(new Uint8Array(256 * 1024))
        sent++
        if (sent > 200) ctl.close() // 50 MB hard stop for the test itself
      },
    })
    const res = await upload(body, { headers: { 'Content-Type': 'multipart/form-data; boundary=x', 'Content-Length': '100' } })
    expect(res.status).toBe(413)
    expect(sent).toBeLessThan(200)
    await expectNothingStored()
  })

  it('multipart without a file field → 422', async () => {
    const res = await upload(form(['alt', 'Foto armada']))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: { code: 'validation', fields: { file: 'required' } } })
    await expectNothingStored()
  })

  it('a string in the file field → 422', async () => {
    const res = await upload(form(['file', 'not a file']))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: { code: 'validation', fields: { file: 'required' } } })
  })

  it('two files (same or different field) → 422 and nothing stored', async () => {
    for (const f of [
      form(['file', fileOf(png(), 'image/png')], ['file', fileOf(png(), 'image/png')]),
      form(['file', fileOf(png(), 'image/png')], ['other', fileOf(png(), 'image/png')]),
    ]) {
      const res = await upload(f)
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ error: { code: 'validation', fields: { file: 'single_file_only' } } })
    }
    await expectNothingStored()
  })

  it('a non-multipart Content-Type → 415', async () => {
    for (const type of ['application/json', 'image/png', 'multipart/form-data', 'text/plain']) {
      const res = await upload(png(), { headers: { 'Content-Type': type } })
      expect(res.status, type).toBe(415)
      expect(await res.json()).toEqual({ error: { code: 'unsupported_media_type' } })
    }
    await expectNothingStored()
  })

  it('a malformed multipart body → 400', async () => {
    const res = await upload('garbage without boundaries', { headers: { 'Content-Type': 'multipart/form-data; boundary=zzz' } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: { code: 'bad_multipart' } })
    await expectNothingStored()
  })

  it('unauthenticated → 401 and nothing stored', async () => {
    const res = await uploadFile(fileOf(png(), 'image/png'), { auth: false })
    expect(res.status).toBe(401)
    await expectNothingStored()
  })

  it('a foreign Origin → 403 and nothing stored', async () => {
    const res = await uploadFile(fileOf(png(), 'image/png'), { headers: { Origin: 'https://evil.example' } })
    expect(res.status).toBe(403)
    await expectNothingStored()
  })

  it('rate limit: the 31st upload in a minute → 429 with Retry-After; per admin', async () => {
    expect(UPLOAD_RATE_LIMIT).toEqual({ limit: 30, windowSec: 60 })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-12T10:00:05Z'))
    await login()
    // Rejected uploads count too: every attempt costs one counter write.
    for (let i = 0; i < 30; i++) {
      expect((await uploadFile(fileOf(SVG, 'image/svg+xml'))).status).toBe(422)
    }
    const res = await uploadFile(fileOf(png(), 'image/png'))
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: { code: 'rate_limited' } })
    expect(res.headers.get('Retry-After')).toBe('55')
    expect(await r2Keys()).toEqual([])

    await login('second.admin@example.com')
    expect((await uploadFile(fileOf(png(), 'image/png'))).status).toBe(201)

    vi.setSystemTime(new Date('2026-12-12T10:01:00Z'))
    await login()
    expect((await uploadFile(fileOf(png(), 'image/png'))).status).toBe(201)
  })

  it('GET and DELETE do not touch the rate limiter', async () => {
    await call('/api/admin/media')
    await call('/api/admin/media/1', { method: 'DELETE' })
    expect(await db.select().from(schema.rateLimit)).toEqual([])
  })

  it('a DB failure after the R2 write removes the object again', async () => {
    const failingDb = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'batch') return () => Promise.reject(new Error('D1 down'))
        const v = Reflect.get(target, prop, target)
        return typeof v === 'function' ? v.bind(target) : v
      },
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await uploadFile(fileOf(png(), 'image/png'), { env: { DB: failingDb } })
    expect(res.status).toBe(500)
    await expectNothingStored()
  })

  it('an R2 failure → 500 and no row', async () => {
    const failingBucket = new Proxy(env.MEDIA, {
      get(target, prop) {
        if (prop === 'put') return () => Promise.reject(new Error('R2 down'))
        const v = Reflect.get(target, prop, target)
        return typeof v === 'function' ? v.bind(target) : v
      },
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await uploadFile(fileOf(png(), 'image/png'), { env: { MEDIA: failingBucket } })
    expect(res.status).toBe(500)
    await expectNothingStored()
  })
})

// ------------------------------------------------------------ list

describe('GET /api/admin/media', () => {
  it('lists newest first with url and inUse; uses MEDIA_BASE_URL when set', async () => {
    const a = ((await (await uploadFile(fileOf(png(), 'image/png'))).json()) as { item: Item }).item
    const b = ((await (await uploadFile(fileOf(jpeg(), 'image/jpeg'))).json()) as { item: Item }).item
    await db.insert(schema.fleetItem).values({ name: 'Tug', photoMediaId: a.id })

    const res = await call('/api/admin/media', { env: { MEDIA_BASE_URL: 'https://media.srikandibatanghari.co.id' } })
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    const { items } = (await res.json()) as { items: Item[] }
    expect(items.map((i) => [i.id, i.inUse, i.url])).toEqual([
      [b.id, false, `https://media.srikandibatanghari.co.id/${b.key}`],
      [a.id, true, `https://media.srikandibatanghari.co.id/${a.key}`],
    ])
    expect(Object.keys(items[0]!).sort()).toEqual(['createdAt', 'height', 'id', 'inUse', 'key', 'mime', 'size', 'url', 'width'])
  })

  it('unauthenticated → 401', async () => {
    expect((await call('/api/admin/media', { auth: false })).status).toBe(401)
  })
})

// ------------------------------------------------------------ delete

describe('DELETE /api/admin/media/:id', () => {
  const create = async () => ((await (await uploadFile(fileOf(png(), 'image/png'))).json()) as { item: Item }).item

  it('deletes the row and the R2 object and writes audit', async () => {
    const m = await create()
    await db.delete(schema.auditLog)
    const res = await call(`/api/admin/media/${m.id}`, { method: 'DELETE' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(await db.select().from(schema.media)).toHaveLength(0)
    expect(await r2Keys()).toEqual([])
    expect(await db.select().from(schema.auditLog)).toEqual([
      expect.objectContaining({ action: 'delete', entity: 'media', entityId: String(m.id) }),
    ])
  })

  it('delete in-use media → 409', async () => {
    const fleetPhoto = await create()
    const galleryPhoto = await create()
    const logo = await create()
    await db.insert(schema.fleetItem).values({ name: 'Tug', photoMediaId: fleetPhoto.id })
    await db.insert(schema.galleryItem).values({ mediaId: galleryPhoto.id })
    await db.insert(schema.settings).values({ id: 1, logoMediaId: logo.id })
    await db.delete(schema.auditLog)

    for (const m of [fleetPhoto, galleryPhoto, logo]) {
      const res = await call(`/api/admin/media/${m.id}`, { method: 'DELETE' })
      expect(res.status).toBe(409)
      expect(await res.json()).toEqual({ error: { code: 'in_use' } })
    }
    expect(await db.select().from(schema.media)).toHaveLength(3)
    expect(await db.select().from(schema.galleryItem)).toHaveLength(1)
    expect((await r2Keys()).sort()).toEqual([fleetPhoto.key, galleryPhoto.key, logo.key].sort())
    expect(await db.select().from(schema.auditLog)).toHaveLength(0)
  })

  it('unknown or malformed id → 404', async () => {
    for (const id of ['999999', 'abc', '0', '-1', '1.5']) {
      const res = await call(`/api/admin/media/${id}`, { method: 'DELETE' })
      expect(res.status, id).toBe(404)
      expect(await res.json()).toEqual({ error: { code: 'not_found' } })
    }
  })

  it('an R2 delete failure still deletes the row (orphan object is logged)', async () => {
    const m = await create()
    const failingBucket = new Proxy(env.MEDIA, {
      get(target, prop) {
        if (prop === 'delete') return () => Promise.reject(new Error('R2 down'))
        const v = Reflect.get(target, prop, target)
        return typeof v === 'function' ? v.bind(target) : v
      },
    })
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await call(`/api/admin/media/${m.id}`, { method: 'DELETE', env: { MEDIA: failingBucket } })
    expect(res.status).toBe(200)
    expect(await db.select().from(schema.media)).toHaveLength(0)
    expect(err).toHaveBeenCalled()
  })

  it('a foreign Origin → 403 and nothing deleted', async () => {
    const m = await create()
    const res = await call(`/api/admin/media/${m.id}`, { method: 'DELETE', headers: { Origin: 'https://evil.example' } })
    expect(res.status).toBe(403)
    expect(await db.select().from(schema.media)).toHaveLength(1)
  })
})

// ------------------------------------------------------------ dev media

describe('GET /api/dev-media/*', () => {
  const key = 'media/2026/0f8fad5b-d9cb-469f-a165-70867728950e.png'
  const seed = async (storedMime = 'image/png', objectType = 'image/png') => {
    await env.MEDIA.put(key, png(), { httpMetadata: { contentType: objectType } })
    await db.insert(schema.media).values({ key, mime: storedMime, size: png().length })
  }

  it('streams the object locally with the stored mime and safe headers', async () => {
    await seed('image/png', 'text/html')
    const res = await call(`/api/dev-media/${key}`, { auth: false })
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.headers.get('Content-Disposition')).toBe('inline')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(png())
  })

  it('also works with APP_ORIGIN on 127.0.0.1', async () => {
    await seed()
    expect((await call(`/api/dev-media/${key}`, { env: { APP_ORIGIN: 'http://127.0.0.1:8787' } })).status).toBe(200)
  })

  it('outside localhost → 404 json', async () => {
    await seed()
    for (const origin of ['https://srikandibatanghari.co.id', 'https://localhost:4321', 'http://localhost.evil.example', 'http://evil.example/http://localhost', '', 'not a url']) {
      const res = await call(`/api/dev-media/${key}`, { env: { APP_ORIGIN: origin } })
      expect(res.status, origin).toBe(404)
      expect(await res.json()).toEqual({ error: { code: 'not_found' } })
    }
  })

  it('key traversal or odd keys → 404', async () => {
    await seed()
    await env.MEDIA.put('secret.txt', 'top secret')
    for (const path of [
      '/api/dev-media/secret.txt',
      '/api/dev-media/media/2026/..%2F..%2Fsecret.txt',
      '/api/dev-media/media/2026/%2e%2e/secret.txt',
      `/api/dev-media/${key.replace('.png', '.PNG')}`,
      `/api/dev-media/${key}/`,
      `/api/dev-media/${key}%00`,
      '/api/dev-media/',
    ]) {
      const res = await call(path)
      expect(res.status, path).toBe(404)
    }
  })

  it('a well-formed key with no row or no object → 404', async () => {
    expect((await call(`/api/dev-media/${key}`)).status).toBe(404)
    await db.insert(schema.media).values({ key, mime: 'image/png', size: 1 })
    expect((await call(`/api/dev-media/${key}`)).status).toBe(404)
    await db.delete(schema.media).where(eq(schema.media.key, key))
    await env.MEDIA.put(key, png())
    expect((await call(`/api/dev-media/${key}`)).status).toBe(404)
  })
})
