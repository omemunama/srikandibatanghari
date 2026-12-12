import type { MiddlewareHandler } from 'hono'

/**
 * Admin/auth responses must never be cached. Applied after `next()`, so it also
 * covers responses produced by inner middleware (401/403/429), app.notFound and
 * app.onError.
 */
export const noStore: MiddlewareHandler = async (c, next) => {
  await next()
  c.header('Cache-Control', 'no-store')
}
