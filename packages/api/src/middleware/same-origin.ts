import type { MiddlewareHandler } from 'hono'
import type { Env } from '../env'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** `scheme://host[:port]` of a URL string, or null when it does not parse. */
export function normalizeOrigin(value: string | undefined | null): string | null {
  if (!value || value === 'null') return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.origin
  } catch {
    return null
  }
}

/** Cookies get `Secure` exactly when the site is served over https. */
export function isSecureOrigin(env: Pick<Env, 'APP_ORIGIN'>): boolean {
  return normalizeOrigin(env.APP_ORIGIN)?.startsWith('https://') ?? false
}

/**
 * CSRF defence (spec section 9): every mutating request must carry an Origin
 * equal to APP_ORIGIN. Missing/invalid APP_ORIGIN fails closed.
 */
export const requireSameOrigin: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  if (SAFE_METHODS.has(c.req.method)) return next()
  const expected = normalizeOrigin(c.env.APP_ORIGIN)
  const actual = normalizeOrigin(c.req.header('Origin'))
  if (!expected || !actual || actual !== expected) {
    return c.json({ error: { code: 'forbidden_origin' } }, 403)
  }
  return next()
}
