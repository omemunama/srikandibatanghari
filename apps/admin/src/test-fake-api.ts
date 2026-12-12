import { itemSchemas, kindSpecs, listKinds, type ListKind } from '@sbi/shared'
import { vi } from 'vitest'
import type { MediaItem } from '@/fields/MediaPicker'
import type { AdminItem } from '@/pages/list/kinds'

/**
 * In-memory stand-in for /api/admin/* used by the screen tests. Shapes and rules
 * mirror packages/core/src/admin-service.ts and packages/api/src/routes/content.ts
 * (and media.ts): the real zod schemas validate, 422 bodies are
 * `{ error: { code: 'validation', fields } }` with one message per dotted path,
 * `translations.en` is null without an English row, reorder needs every id once.
 * It is a test double, not the server: nothing here proves the API behaves so.
 */

type Row = Record<string, unknown>
type Handler = (body: unknown, init: RequestInit | undefined) => Response | Promise<Response>

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

function issuesToFields(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.') || '_'
    if (!(key in fields)) fields[key] = issue.message
  }
  return fields
}

const validation = (fields: Record<string, string>) => json({ error: { code: 'validation', fields } }, 422)
const notFound = () => json({ error: { code: 'not_found' } }, 404)

export function seedItem(kind: ListKind, id: number, fields: Row, sortOrder = id - 1): AdminItem {
  const base: Row = { id, status: 'draft', sortOrder, createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000 }
  for (const key of kindSpecs[kind].scalars) base[key] = null
  const translation = Object.keys(kindSpecs[kind].translation)
  if (translation.length) {
    const blank = Object.fromEntries(translation.map((k) => [k, null]))
    base.translations = { id: blank, en: null }
  }
  const { translations, ...scalars } = fields as { translations?: { id?: Row; en?: Row | null } }
  const merged: Row = { ...base, ...scalars }
  if (translations && base.translations) {
    const t = base.translations as { id: Row; en: Row | null }
    const blank = Object.fromEntries(translation.map((k) => [k, null]))
    merged.translations = {
      id: { ...t.id, ...translations.id },
      en: translations.en === undefined || translations.en === null ? null : { ...blank, ...translations.en },
    }
  }
  return merged as AdminItem
}

export function seedMedia(id: number): MediaItem {
  return {
    id,
    key: `media/2026/m${id}.jpg`,
    mime: 'image/jpeg',
    size: 1000,
    width: 800,
    height: 600,
    createdAt: 1_700_000_000_000,
    url: `/api/dev-media/media/2026/m${id}.jpg`,
    inUse: false,
  }
}

export type FakeApi = ReturnType<typeof createFakeApi>

export function createFakeApi(initial: { items?: Partial<Record<ListKind, AdminItem[]>>; media?: MediaItem[]; email?: string } = {}) {
  const items: Record<ListKind, AdminItem[]> = Object.fromEntries(listKinds.map((k) => [k, [...(initial.items?.[k] ?? [])]])) as never
  const media: MediaItem[] = [...(initial.media ?? [])]
  const calls: { method: string; path: string; body: unknown }[] = []
  const overrides = new Map<string, Handler>()
  let clock = 1_700_000_100_000

  const nextId = (kind: ListKind) => Math.max(0, ...items[kind].map((i) => i.id)) + 1
  const sorted = (kind: ListKind) => [...items[kind]].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)

  function checkReferences(kind: ListKind, data: Row, selfId?: number): Response | null {
    const fields: Record<string, string> = {}
    if ((kindSpecs[kind].scalars as readonly string[]).includes('slug')) {
      if (items[kind].some((i) => i.slug === data.slug && i.id !== selfId)) fields.slug = 'Slug sudah dipakai'
    }
    for (const key of ['photoMediaId', 'logoMediaId', 'mediaId']) {
      const ref = data[key]
      if (typeof ref === 'number' && !media.some((m) => m.id === ref)) fields[key] = 'Media tidak ditemukan'
    }
    return Object.keys(fields).length ? validation(fields) : null
  }

  function write(kind: ListKind, body: unknown, previous?: AdminItem): { item: AdminItem } | { response: Response } {
    const parsed = itemSchemas[kind].safeParse(body)
    if (!parsed.success) return { response: validation(issuesToFields(parsed.error.issues)) }
    const data = parsed.data as Row & { translations?: { id: Row; en?: Row | null } }
    const refs = checkReferences(kind, data, previous?.id)
    if (refs) return { response: refs }

    const item: Row = {
      id: previous?.id ?? nextId(kind),
      status: data.status,
      sortOrder: previous?.sortOrder ?? Math.max(-1, ...items[kind].map((i) => i.sortOrder)) + 1,
      createdAt: previous?.createdAt ?? clock,
      updatedAt: (clock += 1000),
    }
    for (const key of kindSpecs[kind].scalars) item[key] = data[key] ?? null
    if (data.translations) {
      const keys = Object.keys(kindSpecs[kind].translation)
      const fieldsOf = (src: Row | null | undefined) => Object.fromEntries(keys.map((k) => [k, (src?.[k] as string | null | undefined) ?? null]))
      const before = (previous?.translations as { en: Row | null } | undefined)?.en ?? null
      const en = data.translations.en
      const nextEn = en === undefined ? before : en === null ? null : Object.values(fieldsOf(en)).every((v) => v === null) ? null : fieldsOf(en)
      item.translations = { id: fieldsOf(data.translations.id), en: nextEn }
    }
    return { item: item as AdminItem }
  }

  const route = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = String(input)
    const bodyText = typeof init?.body === 'string' ? init.body : undefined
    const body: unknown = init?.body instanceof FormData ? init.body : bodyText ? JSON.parse(bodyText) : undefined
    calls.push({ method, path, body })

    const override = overrides.get(`${method} ${path}`)
    if (override) return override(body, init)

    if (method === 'GET' && path === '/api/auth/me') return json({ email: initial.email ?? 'admin@example.com' })

    if (path === '/api/admin/media') {
      if (method === 'GET') return json({ items: [...media].reverse() })
      if (method === 'POST') {
        const file = (body as FormData).get('file')
        if (!(file instanceof Blob) || file.size === 0) return validation({ file: 'empty' })
        const item = seedMedia(Math.max(0, ...media.map((m) => m.id)) + 1)
        media.push(item)
        return json({ item }, 201)
      }
    }

    const match = path.match(new RegExp(`^/api/admin/(${listKinds.join('|')})(?:/(reorder|[1-9][0-9]*))?$`))
    if (!match) throw new Error(`fake api: unexpected request ${method} ${path}`)
    const kind = match[1] as ListKind
    const rest = match[2]

    if (!rest) {
      if (method === 'GET') return json({ items: sorted(kind) })
      if (method === 'POST') {
        const result = write(kind, body)
        if ('response' in result) return result.response
        items[kind].push(result.item)
        return json({ item: result.item }, 201)
      }
    } else if (rest === 'reorder') {
      if (method === 'PUT') {
        const ids = (body as { ids?: unknown } | null)?.ids
        if (!Array.isArray(ids) || !ids.every((n) => Number.isSafeInteger(n) && n > 0)) return validation({ ids: 'Harus berupa daftar id bilangan bulat positif (maksimal 1000)' })
        const known = new Set(items[kind].map((i) => i.id))
        if (new Set(ids).size !== ids.length) return validation({ ids: 'Id tidak boleh berulang' })
        if (known.size !== ids.length || ids.some((n) => !known.has(n))) return validation({ ids: 'Daftar id harus memuat semua item tepat satu kali' })
        ids.forEach((id, order) => {
          items[kind].find((i) => i.id === id)!.sortOrder = order
        })
        return json({ ok: true })
      }
    } else {
      const id = Number(rest)
      const current = items[kind].find((i) => i.id === id)
      if (method === 'GET') return current ? json({ item: current }) : notFound()
      if (method === 'PUT') {
        if (!current) return notFound()
        const result = write(kind, body, current)
        if ('response' in result) return result.response
        items[kind] = items[kind].map((i) => (i.id === id ? result.item : i))
        return json({ item: result.item })
      }
      if (method === 'DELETE') {
        if (!current) return notFound()
        items[kind] = items[kind].filter((i) => i.id !== id)
        return json({ ok: true })
      }
    }
    throw new Error(`fake api: unhandled ${method} ${path}`)
  }

  const fetchMock = vi.fn(route)
  return {
    items,
    media,
    calls,
    fetchMock,
    /** Replace the answer to one request, e.g. `api.override('PUT /api/admin/services/reorder', () => json({...}, 500))`. */
    override(key: string, handler: Handler) {
      overrides.set(key, handler)
    },
    clearOverride(key: string) {
      overrides.delete(key)
    },
    install() {
      vi.stubGlobal('fetch', fetchMock)
    },
    callsTo: (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path),
  }
}
