import { asc } from 'drizzle-orm'
import { createPublicService, schema } from '@sbi/core'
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
    const multibyte = await call('/api/admin/services', {
      method: 'POST',
      raw: JSON.stringify(service({ translations: { id: { summary: '界'.repeat(360_000) } } })),
      headers: { 'Content-Type': 'application/json' },
    })
    expect(multibyte.status).toBe(413)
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

  it('the :kind registry does not shadow settings and about, and they do not leak into it', async () => {
    for (const path of ['/api/admin/settings', '/api/admin/about']) {
      const res = await call(path)
      expect(res.status, path).toBe(200)
      expect(await res.json()).toHaveProperty('item')
    }
    // only the list kinds have ids, creation and reorder
    for (const [method, path] of [
      ['GET', '/api/admin/settings/1'],
      ['PUT', '/api/admin/settings/1'],
      ['PUT', '/api/admin/settings/reorder'],
      ['POST', '/api/admin/settings'],
      ['DELETE', '/api/admin/settings'],
      ['GET', '/api/admin/about/1'],
      ['POST', '/api/admin/about'],
      ['DELETE', '/api/admin/about'],
      ['GET', '/api/admin/settingsx'],
    ] as const) {
      const res = await call(path, { method, body: {} })
      expect(res.status, `${method} ${path}`).toBe(404)
      expect(await res.json()).toEqual({ error: { code: 'not_found' } })
    }
  })
})

const settingsBody = (over: Record<string, unknown> = {}) => ({
  companyName: 'PT Srikandi Batanghari Indonesia',
  whatsapp: '0878-7261-1698',
  email: 'info@srikandibatanghari.co.id',
  translations: { id: { tagline: 'Logistik tambang' }, en: { tagline: 'Mining logistics' } },
  ...over,
})
const aboutBody = (over: Record<string, unknown> = {}) => ({
  foundedYear: 2012,
  legalDocs: [{ name: ' NIB ', number: ' 123 ' }],
  translations: { id: { title: 'Tentang Kami', bodyHtml: '<p>Isi</p>' } },
  ...over,
})

describe('admin settings and about routes', () => {
  const singletons = [
    ['settings', settingsBody, schema.settings] as const,
    ['about', aboutBody, schema.about] as const,
  ]

  it('unauthenticated → 401, and nothing is written', async () => {
    for (const [name, body] of singletons) {
      for (const method of ['GET', 'PUT']) {
        const res = await call(`/api/admin/${name}`, { method, auth: false, body: body() })
        expect(res.status, `${method} ${name}`).toBe(401)
        expect(await res.json()).toEqual({ error: { code: 'unauthorized' } })
      }
    }
    expect(await db.select().from(schema.settings)).toHaveLength(0)
    expect(await db.select().from(schema.about)).toHaveLength(0)
  })

  it('a PUT without a matching Origin → 403, and nothing is written', async () => {
    for (const [name, body] of singletons) {
      for (const origin of ['https://evil.example', undefined]) {
        const headers: Record<string, string> = { Origin: origin as string }
        if (origin === undefined) delete (headers as any).Origin
        const res = await app.request(
          `/api/admin/${name}`,
          { method: 'PUT', headers: { ...headers, Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body()) },
          testEnv(),
        )
        expect(res.status, `${name} ${origin}`).toBe(403)
      }
    }
    expect(await db.select().from(schema.settings)).toHaveLength(0)
    expect(await db.select().from(schema.about)).toHaveLength(0)
    expect(await db.select().from(schema.auditLog)).toHaveLength(0)
  })

  it('GET on a never-saved singleton → 200 with an empty default (not 404 or 500)', async () => {
    const s = (await (await call('/api/admin/settings')).json()) as { item: Record<string, any> }
    expect(s.item).toMatchObject({ companyName: null, whatsappDigits: null, updatedAt: null, translations: { en: null } })
    const a = (await (await call('/api/admin/about')).json()) as { item: Record<string, any> }
    expect(a.item).toMatchObject({ foundedYear: null, legalDocs: [], updatedAt: null })
  })

  it('PUT saves, returns the item with normalized digits, and GET returns the same', async () => {
    const res = await call('/api/admin/settings', { method: 'PUT', body: settingsBody() })
    expect(res.status).toBe(200)
    const { item } = (await res.json()) as { item: Record<string, any> }
    expect(item).toMatchObject({
      companyName: 'PT Srikandi Batanghari Indonesia',
      whatsapp: '0878-7261-1698',
      whatsappDigits: '6287872611698',
      email: 'info@srikandibatanghari.co.id',
    })
    expect(item.translations.en.tagline).toBe('Mining logistics')
    expect(await (await call('/api/admin/settings')).json()).toEqual({ item })

    const [row] = await db.select().from(schema.settings)
    expect(row).toMatchObject({ id: 1, whatsapp: '0878-7261-1698' })
    const [audit] = await db.select().from(schema.auditLog)
    expect(audit).toMatchObject({ actorEmail: 'admin@example.com', action: 'update', entity: 'settings', entityId: '1' })
  })

  it('PUT is immediately visible to the public service, in both languages', async () => {
    const pub = createPublicService(db)
    expect(await pub.getSettings('id')).toBeNull()
    expect((await call('/api/admin/settings', { method: 'PUT', body: settingsBody() })).status).toBe(200)
    expect((await call('/api/admin/about', { method: 'PUT', body: aboutBody({ translations: { id: { title: 'Tentang Kami' }, en: { title: 'About Us' } } }) })).status).toBe(200)
    expect(await pub.getSettings('id')).toMatchObject({ companyName: 'PT Srikandi Batanghari Indonesia', tagline: 'Logistik tambang' })
    expect(await pub.getSettings('en')).toMatchObject({ tagline: 'Mining logistics' })
    expect(await pub.getAbout('en')).toMatchObject({ title: 'About Us', foundedYear: 2012, legalDocs: [{ name: 'NIB', number: '123' }] })
    expect(await pub.getAbout('id')).toMatchObject({ title: 'Tentang Kami' })
  })

  it('PUT replaces the whole record (a second PUT without a field clears it)', async () => {
    await call('/api/admin/settings', { method: 'PUT', body: settingsBody({ phone: '021 555 1234' }) })
    const res = await call('/api/admin/settings', { method: 'PUT', body: { companyName: 'PT B', translations: { id: {} } } })
    expect(((await res.json()) as any).item).toMatchObject({ companyName: 'PT B', phone: null, whatsapp: null, email: null })
    expect(await db.select().from(schema.settings)).toHaveLength(1)
  })

  it('invalid PUT → 422 {error:{code:validation,fields}} and nothing is stored', async () => {
    const res = await call('/api/admin/settings', {
      method: 'PUT',
      body: settingsBody({ companyName: '', whatsapp: 'abc', email: 'nope' }),
    })
    expect(res.status).toBe(422)
    const json = (await res.json()) as { error: { code: string; fields: Record<string, string> } }
    expect(json.error.code).toBe('validation')
    expect(Object.keys(json.error.fields).sort()).toEqual(['companyName', 'email', 'whatsapp'])
    expect(await db.select().from(schema.settings)).toHaveLength(0)
    expect(await db.select().from(schema.auditLog)).toHaveLength(0)
  })

  it.each(['abc', '12345', '+62', 'Hubungi kami'])('whatsapp %j → 422', async (whatsapp) => {
    const res = await call('/api/admin/settings', { method: 'PUT', body: settingsBody({ whatsapp }) })
    expect(res.status).toBe(422)
    expect(((await res.json()) as any).error.fields).toHaveProperty('whatsapp')
  })

  it('an oversize bodyHtml → 422 and nothing is stored', async () => {
    const res = await call('/api/admin/about', {
      method: 'PUT',
      body: aboutBody({ translations: { id: { title: 'T', bodyHtml: `<p>${'a'.repeat(100_001)}</p>` } } }),
    })
    expect(res.status).toBe(422)
    expect(((await res.json()) as any).error.fields).toHaveProperty(['translations.id.bodyHtml'])
    expect(await db.select().from(schema.about)).toHaveLength(0)
  })

  it('21 legalDocs → 422, 20 → 200', async () => {
    const docs = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `D${i}`, number: String(i) }))
    const bad = await call('/api/admin/about', { method: 'PUT', body: aboutBody({ legalDocs: docs(21) }) })
    expect(bad.status).toBe(422)
    expect(((await bad.json()) as any).error.fields).toHaveProperty('legalDocs')
    expect(await db.select().from(schema.about)).toHaveLength(0)
    expect((await call('/api/admin/about', { method: 'PUT', body: aboutBody({ legalDocs: docs(20) }) })).status).toBe(200)
  })

  it('a script in bodyHtml is removed from the stored row, not only from the response', async () => {
    const res = await call('/api/admin/about', {
      method: 'PUT',
      body: aboutBody({
        translations: { id: { title: 'T', bodyHtml: '<p onmouseover="x()">Halo</p><script>alert(1)</script><a href="javascript:alert(2)">x</a>' } },
      }),
    })
    expect(res.status).toBe(200)
    const [row] = await db.select().from(schema.aboutTranslation)
    expect(row!.bodyHtml).toContain('Halo')
    expect(row!.bodyHtml).not.toMatch(/script|onmouseover|javascript:/i)
    expect(JSON.stringify(await res.json())).not.toMatch(/<script|onmouseover|javascript:/i)
  })

  it('shares the JSON handling of the list routes: 415, 400, 413, and non-object bodies', async () => {
    const wrongType = await call('/api/admin/settings', { method: 'PUT', raw: '{}', headers: { 'Content-Type': 'text/plain' } })
    expect(wrongType.status).toBe(415)
    const noType = await app.request(
      '/api/admin/about',
      { method: 'PUT', headers: { Origin: TEST_ORIGIN, Cookie: cookie }, body: '{}' },
      testEnv(),
    )
    expect(noType.status).toBe(415)
    const bad = await call('/api/admin/settings', { method: 'PUT', raw: '{nope', headers: { 'Content-Type': 'application/json' } })
    expect(bad.status).toBe(400)
    expect(await bad.json()).toEqual({ error: { code: 'bad_json' } })
    const big = await call('/api/admin/about', { method: 'PUT', raw: JSON.stringify({ pad: 'x'.repeat(1_048_577) }), headers: { 'Content-Type': 'application/json' } })
    expect(big.status).toBe(413)
    for (const raw of ['null', '[]', '"x"', '5']) {
      const res = await call('/api/admin/settings', { method: 'PUT', raw, headers: { 'Content-Type': 'application/json' } })
      expect(res.status, raw).toBe(422)
      expect(((await res.json()) as any).error.fields).toHaveProperty('_')
    }
    expect(await db.select().from(schema.settings)).toHaveLength(0)
    expect(await db.select().from(schema.about)).toHaveLength(0)
  })

  it('no-store applies to success and error responses', async () => {
    for (const res of [
      await call('/api/admin/settings'),
      await call('/api/admin/about'),
      await call('/api/admin/settings', { method: 'PUT', body: settingsBody() }),
      await call('/api/admin/about', { method: 'PUT', body: {} }),
      await call('/api/admin/settings', { auth: false }),
    ]) {
      expect(res.headers.get('cache-control')).toContain('no-store')
    }
  })

  it('records the logged-in admin as the actor', async () => {
    await login('Second.Admin@Example.com')
    await call('/api/admin/about', { method: 'PUT', body: aboutBody() })
    const [audit] = await db.select().from(schema.auditLog)
    expect(audit).toMatchObject({ entity: 'about', actorEmail: expect.stringMatching(/second\.admin@example\.com/i) })
  })
})
