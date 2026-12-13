import { getDb } from '@sbi/core'
import { generateCodeVerifier, generateState } from 'arctic'
import { Hono, type Context } from 'hono'
import { getCookie } from 'hono/cookie'
import type { Env } from '../env'
import { clientIp, rateLimit } from '../middleware/rate-limit'
import { requireAdmin } from '../middleware/require-admin'
import { isSecureOrigin } from '../middleware/same-origin'
import { isAllowedAdmin, normalizeEmail } from './allowlist'
import { CALLBACK_PATH, GOOGLE_SCOPES, createGoogleClient, isOAuthConfigured, readGoogleIdentity, type GoogleClientFactory } from './google'
import { SESSION_MAX_AGE_SEC, clearSessionCookie, createSession, deleteSession, sessionCookie, sessionCookieName } from './session'

const STATE_COOKIE = 'oauth_state'
const VERIFIER_COOKIE = 'oauth_verifier'
const OAUTH_COOKIE_MAX_AGE_SEC = 10 * 60
// The only post-login destination; nothing from the request can change it.
const AFTER_LOGIN = '/admin/'

export const LOGIN_RATE_LIMIT = { limit: 10, windowSec: 60 }

/** Codes the admin Login page maps to a message (apps/admin/src/pages/Login.tsx). */
type LoginErrorCode = 'forbidden' | 'invalid_state' | 'oauth_failed' | 'rate_limited'

/**
 * A failed callback is a full-page navigation from Google, so send the browser back to the
 * login screen instead of showing raw JSON. Fixed relative path plus a code from a closed
 * set: nothing from the request reaches the Location header.
 */
function loginError(c: Context, code: LoginErrorCode): Response {
  c.header('Cache-Control', 'no-store')
  return c.redirect(`/admin/login?error=${code}`, 302)
}

/** Short-lived OAuth cookie, sent back only to the callback path. */
function oauthCookie(name: string, value: string, secure: boolean, maxAgeSec = OAUTH_COOKIE_MAX_AGE_SEC): string {
  const parts = [`${name}=${value}`, `Max-Age=${maxAgeSec}`, `Path=${CALLBACK_PATH}`, 'HttpOnly', 'SameSite=Lax']
  if (secure) parts.push('Secure')
  return parts.join('; ')
}

/** Constant-time string comparison (length is not secret here). */
function timingSafeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a)
  const eb = new TextEncoder().encode(b)
  if (ea.length !== eb.length) return false
  let diff = 0
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i]
  return diff === 0
}

export function authRoutes(o: { google?: GoogleClientFactory } = {}) {
  const google = o.google ?? createGoogleClient
  const app = new Hono<{ Bindings: Env; Variables: { adminEmail: string } }>()

  // Login start + callback share one bucket per client IP.
  // The callback is a browser navigation, so its over-limit answer is a redirect to the login page.
  const loginKey = (c: Context) => `auth:login:${clientIp(c)}`
  app.use('/google', rateLimit({ key: loginKey, ...LOGIN_RATE_LIMIT }))
  app.use('/google/callback', rateLimit({ key: loginKey, ...LOGIN_RATE_LIMIT, onLimited: (c) => loginError(c, 'rate_limited') }))

  // Missing Google secrets must fail loudly (503), not crash or redirect to a broken Google URL.
  // Checked before the factory so an injected factory cannot bypass it. No cookie is set.
  const notConfigured = (c: Context) => {
    c.header('Cache-Control', 'no-store')
    return c.json({ error: { code: 'oauth_not_configured' } }, 503)
  }

  app.get('/google', (c) => {
    if (!isOAuthConfigured(c.env)) return notConfigured(c)
    const secure = isSecureOrigin(c.env)
    const state = generateState()
    const verifier = generateCodeVerifier()
    const url = google(c.env).createAuthorizationURL(state, verifier, GOOGLE_SCOPES)
    c.header('Set-Cookie', oauthCookie(STATE_COOKIE, state, secure), { append: true })
    c.header('Set-Cookie', oauthCookie(VERIFIER_COOKIE, verifier, secure), { append: true })
    return c.redirect(url.toString(), 302)
  })

  app.get('/google/callback', async (c) => {
    if (!isOAuthConfigured(c.env)) return notConfigured(c)
    const secure = isSecureOrigin(c.env)
    // Failures redirect to the login page; headers set via c.header() (cookie clearing) still apply.
    const fail = (code: LoginErrorCode) => loginError(c, code)
    // The state/verifier pair is single-use: clear it whatever the outcome.
    c.header('Set-Cookie', oauthCookie(STATE_COOKIE, '', secure, 0), { append: true })
    c.header('Set-Cookie', oauthCookie(VERIFIER_COOKIE, '', secure, 0), { append: true })

    const code = c.req.query('code')
    const state = c.req.query('state')
    const storedState = getCookie(c, STATE_COOKIE)
    const verifier = getCookie(c, VERIFIER_COOKIE)
    if (c.req.query('error') || !code || !state || !storedState || !verifier || !timingSafeEqual(state, storedState)) {
      return fail('invalid_state')
    }

    let idToken: string
    try {
      idToken = (await google(c.env).validateAuthorizationCode(code, verifier)).idToken()
    } catch {
      return fail('oauth_failed')
    }

    const identity = readGoogleIdentity(idToken, c.env.GOOGLE_CLIENT_ID.trim())
    if (!identity) return fail('oauth_failed')
    if (!isAllowedAdmin(identity.email, identity.emailVerified, c.env.ADMIN_EMAILS)) {
      return fail('forbidden')
    }

    const { token } = await createSession(getDb(c.env.DB), normalizeEmail(identity.email))
    c.header('Set-Cookie', sessionCookie(token, { secure, maxAgeSec: SESSION_MAX_AGE_SEC }), { append: true })
    return c.redirect(AFTER_LOGIN, 302)
  })

  // requireSameOrigin is applied to /api/auth/* in createApi().
  app.post('/logout', async (c) => {
    const secure = isSecureOrigin(c.env)
    const token = getCookie(c, sessionCookieName(secure))
    if (token) await deleteSession(getDb(c.env.DB), token)
    c.header('Set-Cookie', clearSessionCookie({ secure }), { append: true })
    return c.body(null, 204)
  })

  app.get('/me', requireAdmin, (c) => c.json({ email: c.get('adminEmail') }))

  return app
}
