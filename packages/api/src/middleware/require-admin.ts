import { getDb } from '@sbi/core'
import type { MiddlewareHandler } from 'hono'
import { getCookie } from 'hono/cookie'
import { isAllowedAdmin } from '../auth/allowlist'
import { getSession, sessionCookieName } from '../auth/session'
import type { Env } from '../env'
import { isSecureOrigin } from './same-origin'

/**
 * Valid, unexpired session whose email is still on ADMIN_EMAILS, otherwise 401.
 * Re-checking the allowlist means removing an email revokes access at once.
 */
export const requireAdmin: MiddlewareHandler<{ Bindings: Env; Variables: { adminEmail: string } }> = async (
  c,
  next,
) => {
  const token = getCookie(c, sessionCookieName(isSecureOrigin(c.env)))
  const session = token ? await getSession(getDb(c.env.DB), token) : null
  // The session email was verified by Google when the session was created.
  if (!session || !isAllowedAdmin(session.email, true, c.env.ADMIN_EMAILS)) {
    return c.json({ error: { code: 'unauthorized' } }, 401)
  }
  c.set('adminEmail', session.email)
  return next()
}
