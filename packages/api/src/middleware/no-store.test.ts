import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEST_ORIGIN, resetAuthTables, testDb, testEnv } from '../../test/helpers'
import { createApi } from '../app'
import { createSession, sessionCookieName } from '../auth/session'

describe('noStore', () => {
  let errorLog: ReturnType<typeof vi.spyOn>
  beforeEach(async () => {
    await resetAuthTables(testDb())
    // onError logs the real error server-side; keep test output clean.
    errorLog = vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('admin and auth responses carry Cache-Control: no-store', async () => {
    const app = createApi()
    // Throwaway admin routes for this test only; there are no admin routes yet.
    app.get('/api/admin/ping', (c) => c.json({ ok: true }))
    app.post('/api/admin/ping', (c) => c.json({ ok: true }))
    app.get('/api/admin/boom', () => {
      throw new Error('boom')
    })
    const { token } = await createSession(testDb(), 'admin@example.com')
    const auth = { Cookie: `${sessionCookieName(false)}=${token}` }

    const cases: [string, RequestInit, number][] = [
      ['/api/admin/ping', { headers: auth }, 200],
      ['/api/admin/ping', {}, 401],
      ['/api/admin/ping', { method: 'POST', headers: { ...auth, Origin: 'https://evil.test' } }, 403],
      ['/api/admin/does-not-exist', { headers: auth }, 404],
      ['/api/admin/boom', { headers: auth }, 500],
      ['/api/auth/me', {}, 401],
      ['/api/auth/me', { headers: auth }, 200],
      ['/api/auth/nope', {}, 404],
      ['/api/auth/logout', { method: 'POST', headers: { Origin: 'https://evil.test' } }, 403],
      ['/api/auth/logout', { method: 'POST', headers: { Origin: TEST_ORIGIN } }, 204],
      ['/api/auth/google', {}, 302],
      ['/api/auth/google/callback', {}, 400],
    ]
    for (const [path, init, status] of cases) {
      const res = await app.request(path, init, testEnv())
      expect([path, init.method ?? 'GET', res.status]).toEqual([path, init.method ?? 'GET', status])
      expect([path, res.headers.get('Cache-Control')]).toEqual([path, 'no-store'])
    }
  })

  it('public API responses are not forced to no-store', async () => {
    const res = await createApi().request('/api/health', {}, testEnv())
    expect(res.headers.get('Cache-Control')).toBeNull()
  })

  it('500 responses are generic JSON without the error message', async () => {
    const app = createApi()
    app.get('/api/admin/boom', () => {
      throw new Error('secret detail')
    })
    const { token } = await createSession(testDb(), 'admin@example.com')
    const res = await app.request('/api/admin/boom', { headers: { Cookie: `${sessionCookieName(false)}=${token}` } }, testEnv())
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: { code: 'internal' } })
    expect(errorLog).toHaveBeenCalled()
  })
})
