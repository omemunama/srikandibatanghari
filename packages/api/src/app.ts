import { Hono } from 'hono'
import type { GoogleClientFactory } from './auth/google'
import { authRoutes } from './auth/routes'
import type { Env } from './env'
import { noStore } from './middleware/no-store'
import { requireAdmin } from './middleware/require-admin'
import { requireSameOrigin } from './middleware/same-origin'
import { contentRoutes } from './routes/content'
import { devMediaRoutes, mediaRoutes } from './routes/media'

export type ApiOptions = {
  /** Override the Google OAuth client (tests); defaults to Arctic's Google. */
  google?: GoogleClientFactory
}

export function createApi(o: ApiOptions = {}): Hono<{ Bindings: Env; Variables: { adminEmail: string } }> {
  const app = new Hono<{ Bindings: Env; Variables: { adminEmail: string } }>()

  // Order matters: noStore wraps everything below it, including 401/403/404/500.
  app.use('/api/auth/*', noStore, requireSameOrigin)
  app.use('/api/admin/*', noStore, requireSameOrigin, requireAdmin)

  app.get('/api/health', (c) => c.json({ ok: true }))
  app.route('/api/auth', authRoutes({ google: o.google }))
  app.route('/api/admin', contentRoutes())
  app.route('/api/admin', mediaRoutes())
  // Local-only stand-in for the R2 media subdomain (404 unless APP_ORIGIN is http://localhost).
  app.route('/', devMediaRoutes())

  app.notFound((c) => c.json({ error: { code: 'not_found' } }, 404))
  app.onError((err, c) => {
    // Database errors may contain bind parameters, including unpublished content.
    console.error('api error', err.name)
    return c.json({ error: { code: 'internal' } }, 500)
  })
  return app
}
