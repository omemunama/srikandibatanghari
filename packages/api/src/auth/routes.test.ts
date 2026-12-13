import { Google } from 'arctic'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { schema } from '@sbi/core'
import {
  TEST_ORIGIN,
  cookieHeader,
  fakeIdToken,
  googleClaims,
  resetAuthTables,
  setCookies,
  testDb,
  testEnv,
} from '../../test/helpers'
import { createApi } from '../app'
import type { Env } from '../env'
import type { GoogleClient } from './google'
import { sessionCookieName } from './session'

/** Real Arctic for building the authorization URL (no network); token exchange is mocked. */
function mockGoogle(claims: Record<string, unknown> | Error = googleClaims()) {
  const validate = vi.fn(async (_code: string, _verifier: string) => {
    if (claims instanceof Error) throw claims
    return { idToken: () => fakeIdToken(claims) }
  })
  const factory = (env: Env): GoogleClient => {
    const real = new Google(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, `${env.APP_ORIGIN}/api/auth/google/callback`)
    return {
      createAuthorizationURL: (s, v, scopes) => real.createAuthorizationURL(s, v, scopes),
      validateAuthorizationCode: validate,
    }
  }
  return { factory, validate }
}

async function startLogin(app: ReturnType<typeof createApi>, env = testEnv()) {
  const res = await app.request('/api/auth/google', {}, env)
  const location = new URL(res.headers.get('Location') ?? '')
  return { res, location, state: location.searchParams.get('state') ?? '', cookies: cookieHeader(res) }
}

function callback(app: ReturnType<typeof createApi>, q: string, cookie: string, env = testEnv()) {
  return app.request(`/api/auth/google/callback?${q}`, { headers: cookie ? { Cookie: cookie } : {} }, env)
}

describe('GET /api/auth/google', () => {
  beforeEach(() => resetAuthTables(testDb()))

  it('redirects to Google with PKCE (S256) and short-lived, path-scoped state/verifier cookies', async () => {
    const { res, location, state } = await startLogin(createApi({ google: mockGoogle().factory }))
    expect(res.status).toBe(302)
    expect(location.origin).toBe('https://accounts.google.com')
    expect(location.searchParams.get('code_challenge_method')).toBe('S256')
    expect(location.searchParams.get('code_challenge')).toBeTruthy()
    expect(location.searchParams.get('redirect_uri')).toBe(`${TEST_ORIGIN}/api/auth/google/callback`)
    expect(location.searchParams.get('scope')?.split(' ').sort()).toEqual(['email', 'openid'])
    expect(state.length).toBeGreaterThanOrEqual(32)

    const cookies = setCookies(res)
    expect(cookies).toHaveLength(2)
    for (const c of cookies) {
      const parts = c.split('; ')
      expect(parts).toContain('HttpOnly')
      expect(parts).toContain('SameSite=Lax')
      expect(parts).toContain('Path=/api/auth/google/callback')
      expect(parts).toContain('Max-Age=600')
      expect(parts).not.toContain('Secure')
    }
    // The verifier itself never appears in the URL, only its challenge.
    expect(location.toString()).not.toContain(cookies.find((c) => c.startsWith('oauth_verifier='))!.split(';')[0].split('=')[1])
  })

  it('marks the OAuth cookies Secure when APP_ORIGIN is https', async () => {
    const env = testEnv({ APP_ORIGIN: 'https://srikandibatanghari.co.id' })
    const { res } = await startLogin(createApi({ google: mockGoogle().factory }), env)
    for (const c of setCookies(res)) expect(c.split('; ')).toContain('Secure')
  })
})

/** A failed callback: 302 to a fixed same-origin login URL, uncacheable, no session cookie, state cookies cleared. */
function expectLoginError(res: Response, code: string) {
  expect(res.status).toBe(302)
  expect(res.headers.get('Location')).toBe(`/admin/login?error=${code}`)
  expect(res.headers.get('Cache-Control')).toBe('no-store')
  expect(setCookies(res).some((c) => c.startsWith(`${sessionCookieName(false)}=`) && !c.includes('Max-Age=0'))).toBe(false)
}

describe('GET /api/auth/google when OAuth is not configured', () => {
  beforeEach(() => resetAuthTables(testDb()))

  const unset: Array<[string, Partial<Env>]> = [
    ['unset', { GOOGLE_CLIENT_ID: undefined as unknown as string }],
    ['empty', { GOOGLE_CLIENT_ID: '' }],
    ['whitespace', { GOOGLE_CLIENT_ID: '   ' }],
  ]

  it('google login returns 503 when client id is missing', async () => {
    for (const [label, o] of unset) {
      const res = await createApi().request('/api/auth/google', {}, testEnv(o))
      expect(res.status, label).toBe(503)
      expect(await res.json(), label).toEqual({ error: { code: 'oauth_not_configured' } })
      expect(res.headers.get('Location'), label).toBeNull()
    }
  })

  it('google login returns 503 when client secret is missing', async () => {
    for (const v of [undefined as unknown as string, '', '  \t ']) {
      const res = await createApi().request('/api/auth/google', {}, testEnv({ GOOGLE_CLIENT_SECRET: v }))
      expect(res.status).toBe(503)
      expect(await res.json()).toEqual({ error: { code: 'oauth_not_configured' } })
      expect(res.headers.get('Location')).toBeNull()
    }
  })

  it('google login sets no cookies when not configured', async () => {
    for (const o of [{ GOOGLE_CLIENT_ID: '' }, { GOOGLE_CLIENT_SECRET: '' }]) {
      const res = await createApi().request('/api/auth/google', {}, testEnv(o))
      expect(setCookies(res)).toHaveLength(0)
      expect(res.headers.get('Set-Cookie')).toBeNull()
    }
  })

  it('fails closed with the same 503 JSON on the real client factory (no mock)', async () => {
    const res = await createApi().request('/api/auth/google', {}, testEnv({ GOOGLE_CLIENT_ID: '' }))
    expect(res.status).toBe(503)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('callback also returns 503 (no crash, no session, no redirect) when not configured', async () => {
    const db = testDb()
    for (const o of [{ GOOGLE_CLIENT_ID: '' }, { GOOGLE_CLIENT_SECRET: ' ' }]) {
      const google = mockGoogle()
      const res = await callback(createApi({ google: google.factory }), 'code=abc&state=x', 'oauth_state=x; oauth_verifier=y', testEnv(o))
      expect(res.status).toBe(503)
      expect(await res.json()).toEqual({ error: { code: 'oauth_not_configured' } })
      expect(res.headers.get('Location')).toBeNull()
      expect(setCookies(res)).toHaveLength(0)
      expect(google.validate).not.toHaveBeenCalled()
    }
    expect(await db.select().from(schema.adminSession)).toHaveLength(0)
  })
})

describe('GET /api/auth/google/callback', () => {
  const db = testDb()
  beforeEach(() => resetAuthTables(db))

  it('callback redirects a state mismatch to the login page with invalid_state', async () => {
    const google = mockGoogle()
    const app = createApi({ google: google.factory })
    const { cookies } = await startLogin(app)
    const res = await callback(app, 'code=abc&state=wrong-state', cookies)
    expectLoginError(res, 'invalid_state')
    expect(google.validate).not.toHaveBeenCalled()
    expect(await db.select().from(schema.adminSession)).toHaveLength(0)
  })

  it('failure redirects clear the state/verifier cookies and never echo request values into Location', async () => {
    const app = createApi({ google: mockGoogle().factory })
    const { cookies } = await startLogin(app)
    const res = await callback(app, 'code=abc&state=wrong&error=%2F%2Fevil.test&redirect=https%3A%2F%2Fevil.test', cookies)
    expectLoginError(res, 'invalid_state')
    expect(setCookies(res).filter((c) => c.includes('Path=/api/auth/google/callback') && c.includes('Max-Age=0'))).toHaveLength(2)
  })

  it('redirects a callback without the state/verifier cookies, without code, or with a Google error to invalid_state', async () => {
    const google = mockGoogle()
    const app = createApi({ google: google.factory })
    const { state, cookies } = await startLogin(app)
    expectLoginError(await callback(app, `code=abc&state=${state}`, ''), 'invalid_state')
    expectLoginError(await callback(app, `state=${state}`, cookies), 'invalid_state')
    expectLoginError(await callback(app, `error=access_denied&state=${state}`, cookies), 'invalid_state')
    expect(google.validate).not.toHaveBeenCalled()
  })

  it('callback redirects a non-allowlisted email to forbidden and creates no session', async () => {
    const google = mockGoogle(googleClaims({ email: 'intruder@example.com' }))
    const app = createApi({ google: google.factory })
    const { state, cookies } = await startLogin(app)
    const res = await callback(app, `code=abc&state=${state}`, cookies)
    expectLoginError(res, 'forbidden')
    expect(await db.select().from(schema.adminSession)).toHaveLength(0)
    expect(setCookies(res).some((c) => c.startsWith(`${sessionCookieName(false)}=`) && !c.includes('Max-Age=0'))).toBe(false)
  })

  it('redirects an allowlisted but unverified email to forbidden and creates no session', async () => {
    const app = createApi({ google: mockGoogle(googleClaims({ email_verified: false })).factory })
    const { state, cookies } = await startLogin(app)
    expectLoginError(await callback(app, `code=abc&state=${state}`, cookies), 'forbidden')
    expect(await db.select().from(schema.adminSession)).toHaveLength(0)
  })

  it('rejects everyone when ADMIN_EMAILS is empty', async () => {
    const env = testEnv({ ADMIN_EMAILS: '' })
    const app = createApi({ google: mockGoogle().factory })
    const { state, cookies } = await startLogin(app, env)
    expectLoginError(await callback(app, `code=abc&state=${state}`, cookies, env), 'forbidden')
    expect(await db.select().from(schema.adminSession)).toHaveLength(0)
  })

  it('rejects everyone when ADMIN_EMAILS is unset', async () => {
    const env = testEnv({ ADMIN_EMAILS: undefined as unknown as string })
    const app = createApi({ google: mockGoogle().factory })
    const { state, cookies } = await startLogin(app, env)
    expectLoginError(await callback(app, `code=abc&state=${state}`, cookies, env), 'forbidden')
    expect(await db.select().from(schema.adminSession)).toHaveLength(0)
  })

  it('redirects a failed code exchange and an id token for another client to oauth_failed', async () => {
    const failing = createApi({ google: mockGoogle(new Error('invalid_grant')).factory })
    const a = await startLogin(failing)
    expectLoginError(await callback(failing, `code=abc&state=${a.state}`, a.cookies), 'oauth_failed')

    const wrongAud = createApi({ google: mockGoogle(googleClaims({ aud: 'someone-else' })).factory })
    const b = await startLogin(wrongAud)
    expectLoginError(await callback(wrongAud, `code=abc&state=${b.state}`, b.cookies), 'oauth_failed')
    expect(await db.select().from(schema.adminSession)).toHaveLength(0)
  })

  it('logs in an allowlisted verified admin: exchanges with the cookie verifier, sets session, redirects to fixed /admin/', async () => {
    const google = mockGoogle(googleClaims({ email: 'Admin@Example.com' }))
    const app = createApi({ google: google.factory })
    const { state, cookies } = await startLogin(app)
    const verifier = cookies.split('; ').find((c) => c.startsWith('oauth_verifier='))!.split('=')[1]

    // Extra query params must not influence the redirect target (no open redirect).
    const res = await callback(app, `code=the-code&state=${state}&redirect=https://evil.test&next=//evil.test`, cookies)
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toBe('/admin/')
    expect(google.validate).toHaveBeenCalledWith('the-code', verifier)

    const set = setCookies(res)
    const session = set.find((c) => c.startsWith(`${sessionCookieName(false)}=`))!
    expect(session.split('; ')).toEqual(expect.arrayContaining(['HttpOnly', 'SameSite=Lax', 'Path=/']))
    // State/verifier cookies are cleared on the callback path.
    expect(set.filter((c) => c.includes('Path=/api/auth/google/callback') && c.includes('Max-Age=0'))).toHaveLength(2)

    const rows = await db.select().from(schema.adminSession)
    expect(rows).toHaveLength(1)
    expect(rows[0].email).toBe('admin@example.com')

    const me = await app.request('/api/auth/me', { headers: { Cookie: session.split(';')[0] } }, testEnv())
    expect(me.status).toBe(200)
    expect(await me.json()).toEqual({ email: 'admin@example.com' })
  })
})

describe('/api/auth/me and /api/auth/logout', () => {
  const db = testDb()
  beforeEach(() => resetAuthTables(db))

  async function login(app: ReturnType<typeof createApi>) {
    const { state, cookies } = await startLogin(app)
    const res = await callback(app, `code=c&state=${state}`, cookies)
    return setCookies(res).find((c) => c.startsWith(`${sessionCookieName(false)}=`))!.split(';')[0]
  }

  it('GET /api/auth/me without a session → 401', async () => {
    const res = await createApi().request('/api/auth/me', {}, testEnv())
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: { code: 'unauthorized' } })
  })

  it('POST /api/auth/logout requires same Origin', async () => {
    const app = createApi({ google: mockGoogle().factory })
    const cookie = await login(app)
    const res = await app.request('/api/auth/logout', { method: 'POST', headers: { Cookie: cookie } }, testEnv())
    expect(res.status).toBe(403)
    expect(await db.select().from(schema.adminSession)).toHaveLength(1)
  })

  it('POST /api/auth/logout deletes the session and clears the cookie', async () => {
    const app = createApi({ google: mockGoogle().factory })
    const cookie = await login(app)
    const res = await app.request('/api/auth/logout', { method: 'POST', headers: { Cookie: cookie, Origin: TEST_ORIGIN } }, testEnv())
    expect(res.status).toBe(204)
    expect(setCookies(res).some((c) => c.startsWith(`${sessionCookieName(false)}=;`) && c.includes('Max-Age=0'))).toBe(true)
    expect(await db.select().from(schema.adminSession)).toHaveLength(0)
    expect((await app.request('/api/auth/me', { headers: { Cookie: cookie } }, testEnv())).status).toBe(401)
  })

  it('login start is rate limited to 10 per minute per IP', async () => {
    const app = createApi({ google: mockGoogle().factory })
    const headers = { 'CF-Connecting-IP': '203.0.113.9' }
    for (let i = 0; i < 10; i++) expect((await app.request('/api/auth/google', { headers }, testEnv())).status).toBe(302)
    expect((await app.request('/api/auth/google', { headers }, testEnv())).status).toBe(429)
    // The callback is a browser navigation: over the limit it redirects to the login page.
    const cb = await app.request('/api/auth/google/callback', { headers }, testEnv())
    expectLoginError(cb, 'rate_limited')
    expect(cb.headers.get('Retry-After')).not.toBeNull()
  })
})
