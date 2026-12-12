import { getDb } from '@sbi/core'
import type { Env } from '../env'
import { isSecureOrigin } from '../middleware/same-origin'
import { isAllowedAdmin } from './allowlist'
import { getSession, sessionCookieName } from './session'

/** The part of the Worker env the check reads. A missing allowlist rejects everyone. */
export type AdminSessionEnv = Pick<Env, 'DB'> & { APP_ORIGIN?: string; ADMIN_EMAILS?: string }

/** Value of the first cookie called `name` in a Cookie header, or undefined. */
export function readCookie(header: string | null | undefined, name: string): string | undefined {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq === -1) continue
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim()
  }
  return undefined
}

/**
 * The admin session behind a raw Cookie header, or null. Pure of any framework
 * request object, so the Astro pages (draft preview) and the Hono `requireAdmin`
 * middleware share one check: hashed-token lookup, 7-day expiry, and the email
 * must still be on ADMIN_EMAILS (removing an email revokes access at once).
 * Never throws on bad input; a D1 failure propagates so callers decide how to
 * fail (preview fails closed).
 */
export async function readAdminSession(
  env: AdminSessionEnv,
  cookieHeader: string | null | undefined,
  now: number = Date.now(),
): Promise<{ email: string } | null> {
  const token = readCookie(cookieHeader, sessionCookieName(isSecureOrigin(env)))
  if (!token) return null
  const session = await getSession(getDb(env.DB), token, now)
  // The session email was verified by Google when the session was created.
  if (!session || !isAllowedAdmin(session.email, true, env.ADMIN_EMAILS ?? '')) return null
  return session
}
