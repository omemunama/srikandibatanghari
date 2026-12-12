import { and, desc, eq, getTableName, is, not, sql, type SQL } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { SQLiteTable, getTableConfig, type SQLiteColumn } from 'drizzle-orm/sqlite-core'
import { auditStatement } from './audit'
import type { Db } from './db'
import * as t from './schema'

export type MediaRow = typeof t.media.$inferSelect
export type MediaInput = Pick<MediaRow, 'key' | 'mime' | 'size' | 'width' | 'height'>
export type MediaListItem = MediaRow & { inUse: boolean }
export type RemoveResult = { status: 'deleted'; key: string } | { status: 'not_found' } | { status: 'in_use' }

/**
 * Every column that references media.id, read from the schema's foreign keys
 * so a reference added later is covered by the in-use check automatically.
 */
export const mediaReferences: { table: SQLiteTable; column: SQLiteColumn; tableName: string; columnName: string }[] =
  (Object.values(t) as unknown[])
    .filter((v): v is SQLiteTable => is(v, SQLiteTable))
    .flatMap((table) =>
      getTableConfig(table)
        .foreignKeys.map((fk) => fk.reference())
        .filter((ref) => ref.foreignTable === t.media)
        .map((ref) => {
          const column = ref.columns[0]!
          return { table, column, tableName: getTableName(table), columnName: column.name }
        }),
    )

/** SQL that is true when the media id is referenced anywhere. */
function inUse(id: SQL | SQLiteColumn): SQL {
  // Parenthesised: it is combined with `and`/`not` by callers.
  const any = sql.join(
    mediaReferences.map((r) => sql`exists (select 1 from ${r.table} where ${r.column} = ${id})`),
    sql` or `,
  )
  return sql`(${any})`
}

/**
 * Media rows (the R2 objects themselves are handled by the API). Every write
 * goes into one `db.batch` with its audit entry.
 */
export function createMediaService(db: Db) {
  const batch = (stmts: BatchItem<'sqlite'>[]) => db.batch(stmts as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])

  return {
    /** Newest first, each with whether something still references it. */
    async list(): Promise<MediaListItem[]> {
      const rows = await db
        .select({
          id: t.media.id,
          key: t.media.key,
          mime: t.media.mime,
          size: t.media.size,
          width: t.media.width,
          height: t.media.height,
          createdAt: t.media.createdAt,
          inUse: sql<number>`${inUse(t.media.id)}`,
        })
        .from(t.media)
        .orderBy(desc(t.media.createdAt), desc(t.media.id))
      return rows.map((r) => ({ ...r, inUse: Boolean(r.inUse) }))
    },

    async get(id: number): Promise<MediaRow | null> {
      const [row] = await db.select().from(t.media).where(eq(t.media.id, id)).limit(1)
      return row ?? null
    },

    async getByKey(key: string): Promise<MediaRow | null> {
      const [row] = await db.select().from(t.media).where(eq(t.media.key, key)).limit(1)
      return row ?? null
    },

    /** Insert the row and its `upload` audit entry atomically. Throws on a duplicate key. */
    async create(input: MediaInput, actor: string): Promise<MediaRow> {
      const now = Date.now()
      const [rows] = (await batch([
        db
          .insert(t.media)
          .values({ ...input, createdAt: now })
          .returning() as unknown as BatchItem<'sqlite'>,
        auditStatement(
          db,
          { actorEmail: actor, action: 'upload', entity: 'media', entityId: sql`(select ${t.media.id} from ${t.media} where ${t.media.key} = ${input.key})` },
          now,
        ) as unknown as BatchItem<'sqlite'>,
      ])) as unknown as [MediaRow[]]
      return rows[0]!
    },

    /**
     * Delete the row unless something references it. The audit insert and the
     * delete carry the same condition and run in one transaction, so a
     * reference added concurrently cannot slip between a check and the delete
     * (gallery_item would otherwise be cascade-deleted, the others nulled).
     */
    async remove(id: number, actor: string): Promise<RemoveResult> {
      const free = and(eq(t.media.id, id), not(inUse(sql`${id}`)))
      // Both statements are prepared by Drizzle and run in one D1 batch. The audit insert names
      // its columns (`insert into audit_log (actor_email, ...) select ...`): Drizzle's own
      // insert-select emits every table column positionally, so a column added to audit_log
      // later would break this DELETE. Its row exists only if the delete below will run.
      const pick = db
        .select({ actor: sql`${actor}`, action: sql`'delete'`, entity: sql`'media'`, entityId: sql`${String(id)}`, at: sql`${Date.now()}` })
        .from(t.media)
        .where(free)
        .toSQL()
      const audit = db.$client.prepare(`insert into audit_log (actor_email, action, entity, entity_id, at) ${pick.sql}`)
      const del = db.delete(t.media).where(free).returning({ key: t.media.key }).toSQL()
      const [, deleteResult] = await db.$client.batch<{ key: string }>([
        audit.bind(...pick.params),
        db.$client.prepare(del.sql).bind(...del.params),
      ])
      const deleted = deleteResult!.results
      if (deleted[0]) return { status: 'deleted', key: deleted[0].key }
      return (await this.get(id)) ? { status: 'in_use' } : { status: 'not_found' }
    },
  }
}

export type MediaService = ReturnType<typeof createMediaService>
