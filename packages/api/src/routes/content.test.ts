import { asc } from 'drizzle-orm'
import { schema } from '@sbi/core'
import { beforeEach, describe, expect, it } from 'vitest'
import { TEST_ORIGIN, resetAuthTables, resetContent, testDb, testEnv } from '../../test/helpers'
import { createApi } from '../app'
import { createSession, sessionCookieName } from '../auth/session'

const db = testDb()
const app = createApi()

let cookie = ''

async function login(email = 'admin@example.com') {
  const { token } = await createSession(db, email)
  cookie = `${sessionCookieName(false)}=${token}`
}

type Init = { method?: string; body?: unknown; raw?: string; headers?: Record<string, string>; auth?: boolean }

function call(path: string, init: Init = {}) {
  const headers: Record<string, string> = { Origin: TEST_ORIGIN, ...init.headers }
  if (init.auth !== false) headers.Cookie = cookie
  let body: string | undefined
  if (init.raw !== undefined) body = init.raw
  else if (init.body !== undefined && (init.method ?? 'GET') !== 'GET') {
    body = JSON.stringify(init.body)
    headers['Content-Type'] ??= 'application/json'
  }
  return app.request(path, { method: init.method ?? 'GET', headers, body }, testEnv())
}

const service = (over: Record<string, unknown> = {}) => ({
  status: 'draft',
  slug: 'sewa-tongkang',
  translations: { id: { title: 'Sewa Tongkang' } },
  ...over,
})

const create = async (over: Record<string, unknown> = {}) => {
  const res = await call('/api/admin/services', { method: 'POST', body: service(over) })
  expect(res.status).toBe(201)
  return ((await res.json()) as { item: { id: number } }).item
}

beforeEach(async () => {
  await resetAuthTables(db)
  await resetContent(db)
  await login()
})

describe('admin content routes', () => {
  it('unauthenticated → 401', async () => {
    for (const [method, path] of [
      ['GET', '/api/admin/services'],
      ['POST', '/api/admin/services'],
      ['GET', '/api/admin/services/1'],
      ['PUT', '/api/admin/services/1'],
      ['DELETE', '/api/admin/services/1'],
      ['PUT', '/api/admin/services/reorder'],
    ] as const) {
      const res = await call(path, { method, auth: false, body: service() })
      expect(res.status, `${method} ${path}`).toBe(401)
      expect(await res.json()).toEqual({ error: { code: 'unauthorized' } })
    }
    expect(await db.select().from(schema.service)).toHaveLength(0)
  })

  it('a mutating request without a matching Origin is refused', async () => {
    const res = await call('/api/admin/services', { method: 'POST', body: service(), headers: { Origin: 'https://evil.example' } })
    expect(res.status).toBe(403)
    expect(await db.select().from(schema.service)).toHaveLength(0)
  })

  it('unknown kind → 404 json', async () => {
    for (const [method, path] of [
      ['GET', '/api/admin/nope'],
      ['POST', '/api/admin/nope'],
      ['GET', '/api/admin/nope/1'],
      ['PUT', '/api/admin/nope/reorder'],
      ['DELETE', '/api/admin/nope/1'],
    ] as const) {
      const res = await call(path, { method, body: {} })
      expect(res.status, `${method} ${path}`).toBe(404)
      expect(res.headers.get('content-type')).toContain('application/json')
      expect(await res.json()).toEqual({ error: { code: 'not_found' } })
    }
  })

  it('invalid body → 422 with fields', async () => {
    const res = await call('/api/admin/services', { method: 'POST', body: service({ slug: 'Sewa Tongkang!', status: 'archived' }) })
    expect(res.status).toBe(422)
    expect(res.headers.get('content-type')).toContain('application/json')
    const json = (await res.json()) as { error: { code: string; fields: Record<string, string> } }
    expect(json.error.code).toBe('validation')
    expect(Object.keys(json.error.fields).sort()).toEqual(['slug', 'status'])
    expect(await db.select().from(schema.service)).toHaveLength(0)
  })

  it('valid create → 201', async () => {
    const res = await call('/api/admin/services', {
      method: 'POST',
      body: service({ status: 'published', translations: { id: { title: 'Sewa Tongkang' }, en: { title: 'Barge rental' } } }),
    })
    expect(res.status).toBe(201)
    const { item } = (await res.json()) as { item: Record<string, any> }
    expect(item).toMatchObject({ slug: 'sewa-tongkang', status: 'published', sortOrder: 0 })
    expect(item.translations.en.title).toBe('Barge rental')

    const rows = await db.select().from(schema.service)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.id).toBe(item.id)
    expect(await db.select().from(schema.serviceTranslation)).toHaveLength(2)
    const [audit] = await db.select().from(schema.auditLog)
    expect(audit).toMatchObject({ actorEmail: 'admin@example.com', action: 'create', entity: 'service', entityId: String(item.id) })
  })

  it('no-store applies to success and error responses', async () => {
    for (const res of [await call('/api/admin/services'), await call('/api/admin/nope'), await call('/api/admin/services', { method: 'POST', body: {} })]) {
      expect(res.headers.get('cache-control')).toContain('no-store')
    }
  })

  it('lists, reads, updates and deletes an item', async () => {
    const a = await create({ slug: 'a' })
    const b = await create({ slug: 'b' })

    const list = (await (await call('/api/admin/services')).json()) as { items: { id: number }[] }
    expect(list.items.map((i) => i.id)).toEqual([a.id, b.id])

    const got = await call(`/api/admin/services/${a.id}`)
    expect(got.status).toBe(200)
    expect(((await got.json()) as any).item.slug).toBe('a')

    const put = await call(`/api/admin/services/${a.id}`, {
      method: 'PUT',
      body: service({ slug: 'a2', status: 'published', translations: { id: { title: 'Baru' } } }),
    })
    expect(put.status).toBe(200)
    expect(((await put.json()) as any).item).toMatchObject({ slug: 'a2', status: 'published' })
    const [stored] = await db.select().from(schema.service).orderBy(asc(schema.service.id))
    expect(stored).toMatchObject({ slug: 'a2', status: 'published' })
    expect((await db.select().from(schema.auditLog)).map((r) => r.action)).toContain('publish')

    const del = await call(`/api/admin/services/${a.id}`, { method: 'DELETE' })
    expect(del.status).toBe(200)
    expect(await db.select().from(schema.service)).toHaveLength(1)
    expect(await db.select().from(schema.serviceTranslation)).toHaveLength(1)
  })

  it('unknown id → 404 json for get, put and delete', async () => {
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const res = await call('/api/admin/services/987654', { method, body: service() })
      expect(res.status, method).toBe(404)
      expect(await res.json()).toEqual({ error: { code: 'not_found' } })
    }
  })

  it('a non-numeric or non-positive :id is a JSON 404, never a 500', async () => {
    for (const id of ['abc', '0', '-1', '1.5', '1e3', '%20', '99999999999999999999', '007x']) {
      for (const method of ['GET', 'PUT', 'DELETE']) {
        const res = await call(`/api/admin/services/${id}`, { method, body: service() })
        expect(res.status, `${method} ${id}`).toBe(404)
        expect(res.headers.get('content-type')).toContain('application/json')
      }
    }
  })

  it('PUT /reorder is not shadowed by /:id', async () => {
    const [a, b, c] = [await create({ slug: 'a' }), await create({ slug: 'b' }), await create({ slug: 'c' })]
    const res = await call('/api/admin/services/reorder', { method: 'PUT', body: { ids: [c.id, a.id, b.id] } })
    expect(res.status).toBe(200)
    const rows = await db.select().from(schema.service).orderBy(asc(schema.service.sortOrder))
    expect(rows.map((r) => [r.id, r.sortOrder])).toEqual([[c.id, 0], [a.id, 1], [b.id, 2]])
    const audits = await db.select().from(schema.auditLog)
    expect(audits.at(-1)).toMatchObject({ action: 'update', entity: 'service', entityId: 'reorder', actorEmail: 'admin@example.com' })
    // GET on the same path is not an item
    expect((await call('/api/admin/services/reorder')).status).toBe(404)
  })

  it('reorder with bad ids → 422 on ids, and nothing changes', async () => {
    const a = await create({ slug: 'a' })
    const b = await create({ slug: 'b' })
    for (const body of [{ ids: [a.id, a.id] }, { ids: [a.id] }, { ids: [a.id, b.id, 999] }, { ids: ['x'] }, { ids: 'a' }, {}, [], null, 'x']) {
      const res = await call('/api/admin/services/reorder', { method: 'PUT', body })
      expect(res.status, JSON.stringify(body)).toBe(422)
      const json = (await res.json()) as any
      expect(json.error.code).toBe('validation')
      expect(json.error.fields).toHaveProperty('ids')
    }
    const rows = await db.select().from(schema.service).orderBy(asc(schema.service.id))
    expect(rows.map((r) => r.sortOrder)).toEqual([0, 1])
  })

  it('duplicate slug → 422 on slug', async () => {
    await create({ slug: 'a' })
    const res = await call('/api/admin/services', { method: 'POST', body: service({ slug: 'a' }) })
    expect(res.status).toBe(422)
    expect(((await res.json()) as any).error.fields).toHaveProperty('slug')
  })

  it('publishing with empty Indonesian title → 422 naming the field', async () => {
    const res = await call('/api/admin/services', {
      method: 'POST',
      body: service({ status: 'published', translations: { id: { title: '' } } }),
    })
    expect(res.status).toBe(422)
    expect(((await res.json()) as any).error.fields).toHaveProperty(['translations.id.title'])
  })

  it('oversize rich text → 422 naming the field, nothing stored', async () => {
    const res = await call('/api/admin/services', {
      method: 'POST',
      body: service({ translations: { id: { descriptionHtml: `<p>${'a'.repeat(100_000)}</p>` } } }),
    })
    expect(res.status).toBe(422)
    expect(((await res.json()) as any).error.fields).toHaveProperty(['translations.id.descriptionHtml'])
    expect(await db.select().from(schema.service)).toHaveLength(0)
  })

  it('stores sanitised HTML', async () => {
    await create({ translations: { id: { title: 'x', descriptionHtml: '<p>Hai</p><script>alert(1)</script><a href="javascript:x">l</a>' } } })
    const [row] = await db.select().from(schema.serviceTranslation)
    expect(row!.descriptionHtml).not.toMatch(/script|javascript/i)
    expect(row!.descriptionHtml).toContain('<p>Hai</p>')
  })

  it('malformed JSON → 400, wrong content type → 415, oversize body → 413', async () => {
    const bad = await call('/api/admin/services', { method: 'POST', raw: '{"status":', headers: { 'Content-Type': 'application/json' } })
    expect(bad.status).toBe(400)
    expect(await bad.json()).toEqual({ error: { code: 'bad_json' } })

    const noType = await call('/api/admin/services', { method: 'POST', raw: JSON.stringify(service()), headers: { 'Content-Type': 'text/plain' } })
    expect(noType.status).toBe(415)
    const noHeader = await call('/api/admin/services', { method: 'POST', raw: JSON.stringify(service()) })
    expect(noHeader.status).toBe(415)

    const huge = await call('/api/admin/services', {
      method: 'POST',
      raw: JSON.stringify(service({ translations: { id: { summary: 'x'.repeat(1_100_000) } } })),
      headers: { 'Content-Type': 'application/json' },
    })
    expect(huge.status).toBe(413)
    expect(await db.select().from(schema.service)).toHaveLength(0)
  })

  it('accepts a content type with a charset parameter', async () => {
    const res = await call('/api/admin/services', {
      method: 'POST',
      raw: JSON.stringify(service()),
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    })
    expect(res.status).toBe(201)
  })

  it('a JSON body that is not an object → 422', async () => {
    for (const body of [null, [], 'x', 5]) {
      const res = await call('/api/admin/services', { method: 'POST', body })
      expect(res.status).toBe(422)
    }
  })

  it('serves every list kind from one registry', async () => {
    const [media] = await db.insert(schema.media).values({ key: 'k', mime: 'image/webp', size: 1 }).returning()
    const bodies: Record<string, unknown> = {
      services: service(),
      fleet: { status: 'draft', category: 'barge', name: 'T1', translations: { id: { specs: 's' } } },
      areas: { status: 'draft', name: 'Jakarta', kind: 'city' },
      industries: { status: 'draft', translations: { id: { name: 'Tambang' } } },
      clients: { status: 'published', name: 'PT A' },
      gallery: { status: 'draft', mediaId: media!.id, category: 'fleet', translations: { id: { alt: 'a' } } },
    }
    for (const [kind, body] of Object.entries(bodies)) {
      const res = await call(`/api/admin/${kind}`, { method: 'POST', body })
      expect(res.status, kind).toBe(201)
      const list = (await (await call(`/api/admin/${kind}`)).json()) as { items: unknown[] }
      expect(list.items, kind).toHaveLength(1)
      const bad = await call(`/api/admin/${kind}`, { method: 'POST', body: { status: 'nope' } })
      expect(bad.status, kind).toBe(422)
    }
    expect((await db.select().from(schema.auditLog)).map((r) => r.entity).sort()).toEqual(
      ['client', 'fleet_item', 'gallery_item', 'industry', 'service', 'service_area'],
    )
  })

  it('does not swallow other /api/admin routes', async () => {
    const res = await call('/api/admin/settings')
    expect(res.status).toBe(404)
  })
})
