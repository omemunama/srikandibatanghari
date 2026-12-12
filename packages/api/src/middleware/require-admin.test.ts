import { Hono } from 'hono'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetAuthTables, testDb, testEnv } from '../../test/helpers'
import { createSession, sessionCookieName } from '../auth/session'
import type { Env } from '../env'
import { requireAdmin } from './require-admin'

function app() {
  return new Hono<{ Bindings: Env; Variables: { adminEmail: string } }>()
    .use('/api/admin/*', requireAdmin)
    .get('/api/admin/ping', (c) => c.json({ email: c.get('adminEmail') }))
}

describe('requireAdmin', () => {
  const db = testDb()
  beforeEach(() => resetAuthTables(db))

  it('requireAdmin without cookie → 401 json', async () => {
    const res = await app().request('/api/admin/ping', {}, testEnv())
    expect(res.status).toBe(401)
    expect(res.headers.get('content-type')).toContain('application/json')
    expect(await res.json()).toEqual({ error: { code: 'unauthorized' } })
  })

  it('rejects an unknown token with 401', async () => {
    const res = await app().request(
      '/api/admin/ping',
      { headers: { Cookie: `${sessionCookieName(false)}=${'A'.repeat(43)}` } },
      testEnv(),
    )
    expect(res.status).toBe(401)
  })

  it('rejects an expired session with 401', async () => {
    const { token } = await createSession(db, 'admin@example.com', Date.now() - 8 * 24 * 60 * 60 * 1000)
    const res = await app().request(
      '/api/admin/ping',
      { headers: { Cookie: `${sessionCookieName(false)}=${token}` } },
      testEnv(),
    )
    expect(res.status).toBe(401)
  })

  it('accepts a valid session and exposes adminEmail', async () => {
    const { token } = await createSession(db, 'admin@example.com')
    const res = await app().request(
      '/api/admin/ping',
      { headers: { Cookie: `${sessionCookieName(false)}=${token}` } },
      testEnv(),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ email: 'admin@example.com' })
  })

  it('reads the __Host- cookie when APP_ORIGIN is https', async () => {
    const { token } = await createSession(db, 'admin@example.com')
    const env = testEnv({ APP_ORIGIN: 'https://srikandibatanghari.co.id' })
    const plain = await app().request(
      '/api/admin/ping',
      { headers: { Cookie: `${sessionCookieName(false)}=${token}` } },
      env,
    )
    expect(plain.status).toBe(401)
    const host = await app().request(
      '/api/admin/ping',
      { headers: { Cookie: `${sessionCookieName(true)}=${token}` } },
      env,
    )
    expect(host.status).toBe(200)
  })

  it('rejects a live session whose email was removed from ADMIN_EMAILS', async () => {
    const { token } = await createSession(db, 'admin@example.com')
    const headers = { Cookie: `${sessionCookieName(false)}=${token}` }
    expect((await app().request('/api/admin/ping', { headers }, testEnv({ ADMIN_EMAILS: 'other@example.com' }))).status).toBe(401)
    expect((await app().request('/api/admin/ping', { headers }, testEnv({ ADMIN_EMAILS: '' }))).status).toBe(401)
  })
})
