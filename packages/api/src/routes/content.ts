import {
  NotFoundError,
  ValidationError,
  createAdminService,
  createSingletonService,
  getDb,
  listKinds,
  singletonKinds,
  type ListKind,
} from '@sbi/core'
import { Hono, type Context } from 'hono'
import type { Env } from '../env'
import { capBody } from './cap-body'

type AppEnv = { Bindings: Env; Variables: { adminEmail: string } }
type Ctx = Context<AppEnv>

/** Largest request body accepted. Two 100,000-character rich-text fields fit with room to spare. */
const MAX_BODY_BYTES = 1_048_576

const json = (c: Ctx, body: unknown, status: 200 | 201 | 400 | 404 | 413 | 415 | 422) => c.json(body, status)
const notFound = (c: Ctx) => json(c, { error: { code: 'not_found' } }, 404)

/** The body as parsed JSON, or the error response to return. */
async function readJson(c: Ctx): Promise<{ value: unknown } | { error: Response }> {
  const type = c.req.header('Content-Type') ?? ''
  if (!/^application\/json\s*(;|$)/i.test(type)) {
    return { error: json(c, { error: { code: 'unsupported_media_type' } }, 415) }
  }
  const declared = Number(c.req.header('Content-Length') ?? 0)
  if (declared > MAX_BODY_BYTES) return { error: json(c, { error: { code: 'payload_too_large' } }, 413) }
  const capped = capBody(c.req.raw.body ?? new Blob([]).stream(), MAX_BODY_BYTES)
  try {
    return { value: await new Response(capped.stream).json() }
  } catch {
    if (capped.exceeded()) return { error: json(c, { error: { code: 'payload_too_large' } }, 413) }
    return { error: json(c, { error: { code: 'bad_json' } }, 400) }
  }
}

/** Ids are positive integers; anything else cannot exist, so it is a plain 404. */
export function parseId(raw: string): number | null {
  if (!/^[1-9]\d{0,14}$/.test(raw)) return null
  return Number(raw)
}

/** Domain errors become JSON responses; anything else is left to the app's error handler. */
async function guard(c: Ctx, run: () => Promise<Response>): Promise<Response> {
  try {
    return await run()
  } catch (err) {
    if (err instanceof ValidationError) {
      return json(c, { error: { code: 'validation', fields: err.fields } }, 422)
    }
    if (err instanceof NotFoundError) return notFound(c)
    throw err
  }
}

/**
 * CRUD and reorder for the six list content types, from one registry, plus the
 * two singletons (`/settings` and `/about`: GET and PUT only). The `:kind`
 * segment only matches a name in `listKinds`, so it does not shadow the
 * singletons, and any other path (an unknown kind, or another `/api/admin/...`
 * route added later) falls through to the app's JSON 404. Mounted under
 * `/api/admin`, behind requireAdmin.
 */
export function contentRoutes(): Hono<AppEnv> {
  const app = new Hono<AppEnv>()
  const base = `/:kind{${listKinds.join('|')}}`
  const service = (c: Ctx) => createAdminService(getDb(c.env.DB), c.req.param('kind') as ListKind)

  // Singletons have no id, no status and no create/delete: GET reads (an empty
  // default before the first save) and PUT replaces the record.
  for (const name of singletonKinds) {
    const singleton = (c: Ctx) => createSingletonService(getDb(c.env.DB), name)
    app.get(`/${name}`, (c) => guard(c, async () => json(c, { item: await singleton(c).get() }, 200)))
    app.put(`/${name}`, (c) =>
      guard(c, async () => {
        const body = await readJson(c)
        if ('error' in body) return body.error
        return json(c, { item: await singleton(c).save(body.value, c.get('adminEmail')) }, 200)
      }),
    )
  }

  app.get(base, (c) => guard(c, async () => json(c, { items: await service(c).list() }, 200)))

  app.post(base, (c) =>
    guard(c, async () => {
      const body = await readJson(c)
      if ('error' in body) return body.error
      const item = await service(c).create(body.value, c.get('adminEmail'))
      return json(c, { item }, 201)
    }),
  )

  // Registered before `/:id`, which would otherwise take "reorder" as an id.
  app.put(`${base}/reorder`, (c) =>
    guard(c, async () => {
      const body = await readJson(c)
      if ('error' in body) return body.error
      const ids = (body.value as { ids?: unknown } | null)?.ids
      await service(c).reorder(ids as number[], c.get('adminEmail'))
      return json(c, { ok: true }, 200)
    }),
  )

  app.get(`${base}/:id`, (c) =>
    guard(c, async () => {
      const id = parseId(c.req.param('id'))
      const item = id === null ? null : await service(c).get(id)
      return item ? json(c, { item }, 200) : notFound(c)
    }),
  )

  app.put(`${base}/:id`, (c) =>
    guard(c, async () => {
      const id = parseId(c.req.param('id'))
      if (id === null) return notFound(c)
      const body = await readJson(c)
      if ('error' in body) return body.error
      return json(c, { item: await service(c).update(id, body.value, c.get('adminEmail')) }, 200)
    }),
  )

  app.delete(`${base}/:id`, (c) =>
    guard(c, async () => {
      const id = parseId(c.req.param('id'))
      if (id === null) return notFound(c)
      await service(c).remove(id, c.get('adminEmail'))
      return json(c, { ok: true }, 200)
    }),
  )

  return app
}
