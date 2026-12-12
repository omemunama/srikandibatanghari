import type { Context, MiddlewareHandler } from 'hono'
import type { Env } from '../env'

/** Cloudflare sets CF-Connecting-IP at the edge; local dev has none, so share one bucket. */
export function clientIp(c: Context): string {
  return c.req.header('CF-Connecting-IP') ?? 'local'
}

// One statement: insert the first hit, or bump the counter in the current
// window, or restart the counter when the stored window is older. SQLite runs a
// single statement atomically, so concurrent requests cannot both read a stale
// count and both slip under the limit.
const HIT_SQL = `INSERT INTO rate_limit (key, window_start, count) VALUES (?1, ?2, 1)
ON CONFLICT(key) DO UPDATE SET
  count = CASE WHEN rate_limit.window_start >= excluded.window_start THEN rate_limit.count + 1 ELSE 1 END,
  window_start = MAX(rate_limit.window_start, excluded.window_start)
RETURNING count`

/**
 * Fixed-window limiter backed by the D1 `rate_limit` table. Generic over the
 * app env so a key can use context variables (e.g. the admin email).
 */
export function rateLimit<E extends { Bindings: Env } = { Bindings: Env }>(o: {
  key: (c: Context<E>) => string
  limit: number
  windowSec: number
  /** Builds the over-limit response (default: JSON 429). `Retry-After` is set either way. */
  onLimited?: (c: Context<E>) => Response
}): MiddlewareHandler<E> {
  const windowMs = o.windowSec * 1000
  return async (c, next) => {
    const now = Date.now()
    const windowStart = Math.floor(now / windowMs) * windowMs
    const row = await c.env.DB.prepare(HIT_SQL).bind(o.key(c), windowStart).first<{ count: number }>()
    if ((row?.count ?? Infinity) > o.limit) {
      c.header('Retry-After', String(Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000))))
      return o.onLimited ? o.onLimited(c) : c.json({ error: { code: 'rate_limited' } }, 429)
    }
    return next()
  }
}
