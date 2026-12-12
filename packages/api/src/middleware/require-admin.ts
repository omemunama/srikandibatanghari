import type { MiddlewareHandler } from 'hono'
import { readAdminSession } from '../auth/admin-session'
import type { Env } from '../env'

/**
 * Valid, unexpired session whose email is still on ADMIN_EMAILS, otherwise 401.
 * Re-checking the allowlist means removing an email revokes access at once.
 */
export const requireAdmin: MiddlewareHandler<{ Bindings: Env; Variables: { adminEmail: string } }> = async (
  c,
  next,
) => {
  const session = await readAdminSession(c.env, c.req.header('Cookie'))
  if (!session) return c.json({ error: { code: 'unauthorized' } }, 401)
  c.set('adminEmail', session.email)
  return next()
}
