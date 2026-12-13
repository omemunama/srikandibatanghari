import { decodeIdToken, Google } from 'arctic'
import type { Env } from '../env'
import { normalizeOrigin } from '../middleware/same-origin'

export const CALLBACK_PATH = '/api/auth/google/callback'
export const GOOGLE_SCOPES = ['openid', 'email']

/** The two Arctic calls the routes need; injectable so tests never reach Google. */
export type GoogleClient = {
  createAuthorizationURL(state: string, codeVerifier: string, scopes: string[]): URL
  validateAuthorizationCode(code: string, codeVerifier: string): Promise<{ idToken(): string }>
}

export type GoogleClientFactory = (env: Env) => GoogleClient

export function callbackUrl(env: Pick<Env, 'APP_ORIGIN'>): string {
  const origin = normalizeOrigin(env.APP_ORIGIN)
  if (!origin) throw new Error('APP_ORIGIN is missing or invalid')
  return `${origin}${CALLBACK_PATH}`
}

/** True when both Google OAuth secrets are set to something other than blank. */
export function isOAuthConfigured(env: Partial<Pick<Env, 'GOOGLE_CLIENT_ID' | 'GOOGLE_CLIENT_SECRET'>>): boolean {
  const set = (v: unknown) => typeof v === 'string' && v.trim() !== ''
  return set(env.GOOGLE_CLIENT_ID) && set(env.GOOGLE_CLIENT_SECRET)
}

export class OAuthNotConfiguredError extends Error {
  constructor() {
    super('GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set')
    this.name = 'OAuthNotConfiguredError'
  }
}

export const createGoogleClient: GoogleClientFactory = (env) => {
  if (!isOAuthConfigured(env)) throw new OAuthNotConfiguredError()
  return new Google(env.GOOGLE_CLIENT_ID.trim(), env.GOOGLE_CLIENT_SECRET.trim(), callbackUrl(env))
}

const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com'])

/**
 * Read email + email_verified from the id token returned by Google's token
 * endpoint. The token comes straight from Google over TLS in exchange for our
 * code + PKCE verifier + client secret, so per OIDC Core 3.1.3.7 the signature
 * check may be skipped; issuer, audience and expiry are still enforced.
 */
export function readGoogleIdentity(
  idToken: string,
  clientId: string,
  now: number = Date.now(),
): { email: string; emailVerified: boolean } | null {
  let claims: Record<string, unknown>
  try {
    claims = decodeIdToken(idToken) as Record<string, unknown>
  } catch {
    return null
  }
  if (typeof claims.iss !== 'string' || !GOOGLE_ISSUERS.has(claims.iss)) return null
  const aud = claims.aud
  if (!(aud === clientId || (Array.isArray(aud) && aud.includes(clientId)))) return null
  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= now) return null
  if (typeof claims.email !== 'string' || claims.email === '') return null
  return { email: claims.email, emailVerified: claims.email_verified === true }
}
