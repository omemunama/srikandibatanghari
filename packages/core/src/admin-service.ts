import { and, asc, eq, getTableColumns, ne, sql, type SQL } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import type { AnySQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core'
import {
  itemSchemas,
  kindSpecs,
  singletonSchemas,
  singletonSpecs,
  toWhatsAppDigits,
  type ListKind,
  type SingletonKind,
  type Status,
} from '@sbi/shared'
import { auditStatement, type AuditEntry } from './audit'
import type { Db } from './db'
import { hasRichText, sanitizeRichText } from './sanitize'
import * as t from './schema'

/** Input did not pass validation. `fields` maps a dotted field path to a message. */
export class ValidationError extends Error {
  fields: Record<string, string>
  constructor(fields: Record<string, string>) {
    super(`Validation failed: ${Object.keys(fields).join(', ')}`)
    this.name = 'ValidationError'
    this.fields = fields
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Not found') {
    super(message)
    this.name = 'NotFoundError'
  }
}

export type AdminItem = {
  id: number
  status: Status
  sortOrder: number
  createdAt: number
  updatedAt: number
} & Record<string, unknown>

export type AdminService = {
  list(): Promise<AdminItem[]>
  get(id: number): Promise<AdminItem | null>
  create(input: unknown, actor: string): Promise<AdminItem>
  update(id: number, input: unknown, actor: string): Promise<AdminItem>
  remove(id: number, actor: string): Promise<void>
  reorder(ids: number[], actor: string): Promise<void>
}

/** Per-kind wiring. One entry per kind; everything else is shared code. */
type Config = {
  /** Value written to `audit_log.entity`. */
  entity: string
  table: SQLiteTable
  translationTable?: SQLiteTable
  /** Scalar fields that reference `media.id`. */
  mediaRefs: readonly string[]
  hasSlug?: true
}

const configs: Record<ListKind, Config> = {
  services: {
    entity: 'service',
    table: t.service,
    translationTable: t.serviceTranslation,
    mediaRefs: ['photoMediaId'],
    hasSlug: true,
  },
  fleet: { entity: 'fleet_item', table: t.fleetItem, translationTable: t.fleetItemTranslation, mediaRefs: ['photoMediaId'] },
  areas: { entity: 'service_area', table: t.serviceArea, mediaRefs: [] },
  industries: { entity: 'industry', table: t.industry, translationTable: t.industryTranslation, mediaRefs: [] },
  clients: { entity: 'client', table: t.client, mediaRefs: ['logoMediaId'] },
  gallery: { entity: 'gallery_item', table: t.galleryItem, translationTable: t.galleryItemTranslation, mediaRefs: ['mediaId'] },
}

/** Longest id list reorder accepts; keeps the single UPDATE well under D1's SQL size limit. */
const MAX_REORDER = 1000

type Row = Record<string, unknown>
type Fields = Record<string, string | null>
type EnChange = 'keep' | 'remove' | Fields
type Prepared = {
  status: Status
  scalars: Row
  idFields?: Fields
  en: EnChange
}

type Cols = Record<string, AnySQLiteColumn>
const colsOf = (table: SQLiteTable) => getTableColumns(table) as Cols

type TranslationRules = [string, { rich?: true }][]

/**
 * Turn the validated `{ id, en? }` object into column values: texts that are
 * rich get sanitised (only now, after the length cap), and English becomes
 * `keep` (absent), `remove` (null or all empty) or the fields to write.
 */
function prepareTranslations(rules: TranslationRules, input: { id: Row; en?: Row | null }): { idFields: Fields; en: EnChange } {
  const toFields = (src: Row | null | undefined): Fields => {
    const out: Fields = {}
    for (const [key, rule] of rules) {
      let v = (src?.[key] as string | null | undefined) ?? null
      // Lengths were capped by the schema; only now is it cheap enough to sanitise.
      if (v !== null && rule.rich) {
        const clean = sanitizeRichText(v)
        v = hasRichText(clean) ? clean : null
      }
      out[key] = v
    }
    return out
  }
  const idFields = toFields(input.id)
  let en: EnChange = 'keep'
  if (input.en === null) en = 'remove'
  else if (input.en !== undefined) {
    const fields = toFields(input.en)
    // An English row with nothing in it is the same as no English row.
    en = Object.values(fields).every((v) => v === null) ? 'remove' : fields
  }
  return { idFields, en }
}

function errorText(err: unknown): string {
  const parts: string[] = []
  for (let e: unknown = err, i = 0; e && i < 5; i++) {
    parts.push(e instanceof Error ? e.message : String(e))
    e = (e as { cause?: unknown }).cause
  }
  return parts.join(' | ')
}

function issuesToFields(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of issues) {
    const key = issue.path.map(String).join('.') || '_'
    if (!(key in fields)) fields[key] = issue.message
  }
  return fields
}

export function createAdminService(db: Db, kind: ListKind): AdminService {
  const cfg = configs[kind]
  const spec = kindSpecs[kind]
  const { table, translationTable, entity } = cfg
  const c = colsOf(table)
  const tc = translationTable ? colsOf(translationTable) : undefined
  const translationRules = Object.entries(spec.translation) as TranslationRules

  // The drizzle builders are generic over the table; the per-kind column sets
  // differ, so values are typed loosely here and validated by the zod schema.
  const insertInto = (tbl: SQLiteTable) => db.insert(tbl) as ReturnType<typeof db.insert<SQLiteTable>>
  const batch = (stmts: BatchItem<'sqlite'>[]) =>
    db.batch(stmts as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])

  const maxId = sql`(select max(${c.id}) from ${table})`

  function prepare(input: unknown): Prepared {
    const parsed = itemSchemas[kind].safeParse(input)
    if (!parsed.success) throw new ValidationError(issuesToFields(parsed.error.issues))
    const data = parsed.data as Row & {
      status: Status
      translations?: { id: Row; en?: Row | null }
    }

    const scalars: Row = {}
    for (const key of spec.scalars) scalars[key] = data[key] ?? null

    const prepared: Prepared = { status: data.status, scalars, en: 'keep' }
    if (data.translations) {
      const t = prepareTranslations(translationRules, data.translations)
      prepared.idFields = t.idFields
      prepared.en = t.en
    }
    return prepared
  }

  /** Checks that need the database: slug uniqueness and that referenced media exist. */
  async function checkReferences(scalars: Row, selfId?: number): Promise<void> {
    const fields: Record<string, string> = {}
    if (cfg.hasSlug) {
      const [taken] = await db
        .select({ id: c.id })
        .from(table)
        .where(and(eq(c.slug!, scalars.slug as string), selfId === undefined ? undefined : ne(c.id, selfId)))
        .limit(1)
      if (taken) fields.slug = 'Slug sudah dipakai'
    }
    for (const key of cfg.mediaRefs) {
      const ref = scalars[key]
      if (typeof ref !== 'number') continue
      const [found] = await db.select({ id: t.media.id }).from(t.media).where(eq(t.media.id, ref)).limit(1)
      if (!found) fields[key] = 'Media tidak ditemukan'
    }
    if (Object.keys(fields).length) throw new ValidationError(fields)
  }

  /** Turn a constraint failure that lost a race with another writer into a normal error. */
  async function rethrow(err: unknown, id?: number): Promise<never> {
    const text = errorText(err)
    if (cfg.hasSlug && /UNIQUE constraint failed:\s*\w+\.slug/i.test(text)) {
      throw new ValidationError({ slug: 'Slug sudah dipakai' })
    }
    if (/FOREIGN KEY constraint failed/i.test(text)) {
      if (id !== undefined && !(await existing(id))) throw new NotFoundError()
      throw new ValidationError({ _: 'Referensi tidak valid (media atau item sudah dihapus)' })
    }
    throw err
  }

  async function existing(id: number): Promise<{ id: number; status: Status } | undefined> {
    const [row] = await db.select({ id: c.id, status: c.status }).from(table).where(eq(c.id, id)).limit(1)
    return row as { id: number; status: Status } | undefined
  }

  function toItem(row: Row, translationRows: Row[]): AdminItem {
    const item: Row = {
      id: row.id,
      status: row.status,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }
    for (const key of spec.scalars) item[key] = row[key] ?? null
    if (translationTable) {
      const fieldsOf = (r: Row | undefined) =>
        Object.fromEntries(translationRules.map(([key]) => [key, (r?.[key] as string | null | undefined) ?? null]))
      const en = translationRows.find((r) => r.locale === 'en')
      item.translations = { id: fieldsOf(translationRows.find((r) => r.locale === 'id')), en: en ? fieldsOf(en) : null }
    }
    return item as AdminItem
  }

  function translationStatements(entityId: number | SQL, p: Prepared, upsert: boolean): BatchItem<'sqlite'>[] {
    if (!translationTable || !tc || !p.idFields) return []
    const write = (locale: 'id' | 'en', fields: Fields) => {
      const q = insertInto(translationTable).values({ entityId, locale, ...fields } as never)
      return (upsert
        ? q.onConflictDoUpdate({ target: [tc.entityId!, tc.locale!], set: fields as never })
        : q) as unknown as BatchItem<'sqlite'>
    }
    const stmts = [write('id', p.idFields)]
    if (p.en === 'remove') {
      if (upsert) stmts.push(db.delete(translationTable).where(and(eq(tc.entityId!, entityId as number), eq(tc.locale!, 'en'))))
    } else if (p.en !== 'keep') {
      stmts.push(write('en', p.en))
    }
    return stmts
  }

  const audit = (e: Omit<AuditEntry, 'entityId'> & { entityId: string | number | SQL }) =>
    auditStatement(db, e) as unknown as BatchItem<'sqlite'>

  const service: AdminService = {
    async list() {
      const queries: BatchItem<'sqlite'>[] = [db.select().from(table).orderBy(asc(c.sortOrder!), asc(c.id!))]
      if (translationTable) queries.push(db.select().from(translationTable))
      const [rows, trRows = []] = (await batch(queries)) as unknown as [Row[], Row[]?]
      const byEntity = new Map<number, Row[]>()
      for (const r of trRows) {
        const list = byEntity.get(r.entityId as number) ?? []
        list.push(r)
        byEntity.set(r.entityId as number, list)
      }
      return rows.map((row) => toItem(row, byEntity.get(row.id as number) ?? []))
    },

    async get(id) {
      const queries: BatchItem<'sqlite'>[] = [db.select().from(table).where(eq(c.id!, id)).limit(1)]
      if (translationTable) queries.push(db.select().from(translationTable).where(eq(tc!.entityId!, id)))
      const [rows, trRows = []] = (await batch(queries)) as unknown as [Row[], Row[]?]
      return rows[0] ? toItem(rows[0], trRows) : null
    },

    async create(input, actor) {
      const p = prepare(input)
      await checkReferences(p.scalars)
      const now = Date.now()
      let id: number
      try {
        const results = (await batch([
          insertInto(table)
            .values({
              ...p.scalars,
              status: p.status,
              // Appended after the current last item, decided inside the batch.
              sortOrder: sql`(select coalesce(max(${c.sortOrder}) + 1, 0) from ${table})`,
              createdAt: now,
              updatedAt: now,
            } as never)
            .returning({ id: c.id! }) as unknown as BatchItem<'sqlite'>,
          // Statements run in order inside one D1 transaction, so the newest id
          // is the row just inserted.
          ...translationStatements(maxId, p, false),
          audit({ actorEmail: actor, action: 'create', entity, entityId: maxId }),
        ])) as unknown as [{ id: number }[]]
        id = results[0][0]!.id
      } catch (err) {
        return rethrow(err)
      }
      return (await service.get(id))!
    },

    async update(id, input, actor) {
      const p = prepare(input)
      const current = await existing(id)
      if (!current) throw new NotFoundError()
      await checkReferences(p.scalars, id)

      const action: AuditEntry['action'] =
        current.status !== p.status ? (p.status === 'published' ? 'publish' : 'unpublish') : 'update'
      try {
        await batch([
          db
            .update(table)
            .set({ ...p.scalars, status: p.status, updatedAt: Date.now() } as never)
            .where(eq(c.id!, id)),
          ...translationStatements(id, p, true),
          audit({ actorEmail: actor, action, entity, entityId: id }),
        ])
      } catch (err) {
        return rethrow(err, id)
      }
      return (await service.get(id))!
    },

    async remove(id, actor) {
      if (!(await existing(id))) throw new NotFoundError()
      // Translations go with the row (ON DELETE CASCADE).
      await batch([
        db.delete(table).where(eq(c.id!, id)),
        audit({ actorEmail: actor, action: 'delete', entity, entityId: id }),
      ])
    },

    async reorder(ids, actor) {
      const valid =
        Array.isArray(ids) &&
        ids.length <= MAX_REORDER &&
        ids.every((n) => typeof n === 'number' && Number.isSafeInteger(n) && n > 0)
      if (!valid) throw new ValidationError({ ids: `Harus berupa daftar id bilangan bulat positif (maksimal ${MAX_REORDER})` })
      if (new Set(ids).size !== ids.length) throw new ValidationError({ ids: 'Id tidak boleh berulang' })

      // The list must be exactly the kind's current set of ids, so the new
      // order is complete and sortOrder ends up as 0..n-1 with no gaps.
      const all = (await db.select({ id: c.id! }).from(table)) as { id: number }[]
      const known = new Set(all.map((r) => r.id))
      if (known.size !== ids.length || ids.some((n) => !known.has(n))) {
        throw new ValidationError({ ids: 'Daftar id harus memuat semua item tepat satu kali' })
      }
      if (ids.length === 0) return

      // One statement however long the list is (D1 caps bound parameters at
      // 100). The numbers were validated as safe integers above, so inlining
      // them is injection-safe.
      const whens = ids.map((id, i) => sql`when ${sql.raw(String(id))} then ${sql.raw(String(i))}`)
      const newOrder = sql.join([sql`case ${c.id}`, ...whens, sql`end`], sql` `)
      await batch([
        db
          .update(table)
          .set({ sortOrder: newOrder } as never)
          .where(sql`${c.id} in (${sql.raw(ids.join(','))})`),
        audit({ actorEmail: actor, action: 'update', entity, entityId: 'reorder' }),
      ])
    },
  }
  return service
}

// ------------------------------------------------------------ singletons

/**
 * The one record of `settings` or `about`, as the admin edits it. There is no
 * `status`: a save is live at once. `translations.en` is null when there is no
 * English row. `updatedAt` is null until the first save.
 */
export type SingletonItem = {
  updatedAt: number | null
  translations: { id: Fields; en: Fields | null }
} & Record<string, unknown>

export type SingletonService = {
  /** The saved record, or an empty default (nothing is created by reading). */
  get(): Promise<SingletonItem>
  /** Full replace: fields left out are cleared, except `translations.en` (omitted keeps it, null clears it). */
  save(input: unknown, actor: string): Promise<SingletonItem>
}

type SingletonConfig = {
  entity: string
  table: SQLiteTable
  translationTable: SQLiteTable
  /** Scalar fields that reference `media.id`. */
  mediaRefs: readonly string[]
  /** What a never-saved record looks like for the scalar fields. */
  empty: Row
}

const singletonConfigs: Record<SingletonKind, SingletonConfig> = {
  settings: {
    entity: 'settings',
    table: t.settings,
    translationTable: t.settingsTranslation,
    mediaRefs: ['logoMediaId', 'ogMediaId'],
    empty: { socialLinks: {} },
  },
  about: {
    entity: 'about',
    table: t.about,
    translationTable: t.aboutTranslation,
    mediaRefs: ['photoMediaId'],
    empty: { legalDocs: [] },
  },
}

/** The only row id either singleton table accepts (CHECK id = 1). */
const SINGLETON_ID = 1

export function createSingletonService(db: Db, which: SingletonKind): SingletonService {
  const cfg = singletonConfigs[which]
  const spec = singletonSpecs[which]
  const { table, translationTable, entity } = cfg
  const c = colsOf(table)
  const tc = colsOf(translationTable)
  const rules = Object.entries(spec.translation) as TranslationRules

  const insertInto = (tbl: SQLiteTable) => db.insert(tbl) as ReturnType<typeof db.insert<SQLiteTable>>
  const batch = (stmts: BatchItem<'sqlite'>[]) =>
    db.batch(stmts as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])

  const fieldsOf = (r: Row | undefined): Fields =>
    Object.fromEntries(rules.map(([key]) => [key, (r?.[key] as string | null | undefined) ?? null]))

  function toItem(row: Row | undefined, translationRows: Row[]): SingletonItem {
    const item: Row = { updatedAt: (row?.updatedAt as number | undefined) ?? null }
    for (const key of spec.scalars) item[key] = row?.[key] ?? cfg.empty[key] ?? null
    if (which === 'settings') item.whatsappDigits = toWhatsAppDigits((item.whatsapp as string | null) ?? '')
    const en = translationRows.find((r) => r.locale === 'en')
    item.translations = { id: fieldsOf(translationRows.find((r) => r.locale === 'id')), en: en ? fieldsOf(en) : null }
    return item as SingletonItem
  }

  async function get(): Promise<SingletonItem> {
    const [rows, trRows] = (await batch([
      db.select().from(table).where(eq(c.id!, SINGLETON_ID)).limit(1),
      db.select().from(translationTable).where(eq(tc.entityId!, SINGLETON_ID)),
    ])) as unknown as [Row[], Row[]]
    return toItem(rows[0], trRows)
  }

  async function checkMedia(scalars: Row): Promise<void> {
    const fields: Record<string, string> = {}
    for (const key of cfg.mediaRefs) {
      const ref = scalars[key]
      if (typeof ref !== 'number') continue
      const [found] = await db.select({ id: t.media.id }).from(t.media).where(eq(t.media.id, ref)).limit(1)
      if (!found) fields[key] = 'Media tidak ditemukan'
    }
    if (Object.keys(fields).length) throw new ValidationError(fields)
  }

  return {
    get,

    async save(input, actor) {
      const parsed = singletonSchemas[which].safeParse(input)
      if (!parsed.success) throw new ValidationError(issuesToFields(parsed.error.issues))
      const data = parsed.data as Row & { translations: { id: Row; en?: Row | null } }

      const scalars: Row = {}
      for (const key of spec.scalars) scalars[key] = data[key] ?? null
      // An empty list of legal documents is stored as no value, like an empty set of links.
      if (which === 'about' && Array.isArray(scalars.legalDocs) && scalars.legalDocs.length === 0) scalars.legalDocs = null
      const tr = prepareTranslations(rules, data.translations)
      await checkMedia(scalars)

      const write = (locale: 'id' | 'en', fields: Fields) =>
        insertInto(translationTable)
          .values({ entityId: SINGLETON_ID, locale, ...fields } as never)
          .onConflictDoUpdate({ target: [tc.entityId!, tc.locale!], set: fields as never }) as unknown as BatchItem<'sqlite'>

      const now = Date.now()
      const stmts: BatchItem<'sqlite'>[] = [
        // The row is created by the first save, so the translation rows below always have a parent.
        insertInto(table)
          .values({ id: SINGLETON_ID, ...scalars, updatedAt: now } as never)
          .onConflictDoUpdate({ target: c.id!, set: { ...scalars, updatedAt: now } as never }) as unknown as BatchItem<'sqlite'>,
        write('id', tr.idFields),
      ]
      if (tr.en === 'remove') {
        stmts.push(db.delete(translationTable).where(and(eq(tc.entityId!, SINGLETON_ID), eq(tc.locale!, 'en'))))
      } else if (tr.en !== 'keep') {
        stmts.push(write('en', tr.en))
      }
      stmts.push(auditStatement(db, { actorEmail: actor, action: 'update', entity, entityId: SINGLETON_ID }) as unknown as BatchItem<'sqlite'>)

      try {
        await batch(stmts)
      } catch (err) {
        // A referenced media row was deleted after the check above.
        if (/FOREIGN KEY constraint failed/i.test(errorText(err))) {
          throw new ValidationError({ _: 'Referensi tidak valid (media sudah dihapus)' })
        }
        throw err
      }
      return get()
    },
  }
}

export { isListKind, listKinds, singletonKinds, type ListKind, type SingletonKind } from '@sbi/shared'
