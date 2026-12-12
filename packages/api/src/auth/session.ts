import { schema, type Db } from '@sbi/core'
import { eq, lte } from 'drizzle-orm'

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const SESSION_MAX_AGE_SEC = SESSION_TTL_MS / 1000

const TOKEN_BYTES = 32
// base64url of 32 bytes without padding is exactly 43 characters.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

/**
 * The cookie is `__Host-` prefixed in production (requires Secure, Path=/, no
 * Domain), so a sibling subdomain cannot plant or overwrite it. Browsers reject
 * `__Host-` without Secure, so plain http://localhost uses an unprefixed name.
 */
export function sessionCookieName(secure: boolean): string {
  return secure ? '__Host-sbi_session' : 'sbi_session'
}

function base64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** New session; only the SHA-256 of the token is stored. Expired rows are purged on the way. */
export async function createSession(
  db: Db,
  email: string,
  now: number = Date.now(),
): Promise<{ token: string; expiresAt: number }> {
  const token = base64url(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)))
  const expiresAt = now + SESSION_TTL_MS
  const idHash = await hashToken(token)
  await db.batch([
    db.delete(schema.adminSession).where(lte(schema.adminSession.expiresAt, now)),
    db.insert(schema.adminSession).values({ idHash, email, expiresAt }),
  ])
  return { token, expiresAt }
}

/**
 * Look a session up by the hash of the presented token. The lookup is an
 * equality match on a SHA-256 digest, so response timing cannot leak a usable
 * prefix of any stored token. Expired rows are deleted and reported as null.
 */
export async function getSession(
  db: Db,
  token: string,
  now: number = Date.now(),
): Promise<{ email: string } | null> {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return null
  const idHash = await hashToken(token)
  const row = await db.query.adminSession.findFirst({ where: eq(schema.adminSession.idHash, idHash) })
  if (!row) return null
  if (row.expiresAt <= now) {
    await db.delete(schema.adminSession).where(eq(schema.adminSession.idHash, idHash))
    return null
  }
  return { email: row.email }
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return
  await db.delete(schema.adminSession).where(eq(schema.adminSession.idHash, await hashToken(token)))
}

export function sessionCookie(token: string, o: { secure: boolean; maxAgeSec: number }): string {
  const parts = [`${sessionCookieName(o.secure)}=${token}`, `Max-Age=${o.maxAgeSec}`, 'Path=/', 'HttpOnly', 'SameSite=Lax']
  if (o.secure) parts.push('Secure')
  return parts.join('; ')
}

export function clearSessionCookie(o: { secure: boolean }): string {
  return sessionCookie('', { secure: o.secure, maxAgeSec: 0 })
}
