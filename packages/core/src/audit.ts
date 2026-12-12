import type { SQL } from 'drizzle-orm'
import type { Db } from './db'
import { auditLog } from './schema'

export type AuditEntry = {
  actorEmail: string
  action: 'create' | 'update' | 'delete' | 'publish' | 'unpublish' | 'upload'
  entity: string
  entityId: string | number
}

/**
 * The audit insert, built but not run, so a service can put it in the same
 * `db.batch` as the change it records. `entityId` may be a SQL expression for
 * an id that is only known inside the batch (a row inserted by an earlier
 * statement).
 */
export function auditStatement(db: Db, e: Omit<AuditEntry, 'entityId'> & { entityId: string | number | SQL }, now?: number) {
  return db.insert(auditLog).values({
    actorEmail: e.actorEmail,
    action: e.action,
    entity: e.entity,
    entityId: typeof e.entityId === 'object' ? e.entityId : String(e.entityId),
    at: now ?? Date.now(),
  })
}

/** Append one admin action to `audit_log` (spec section 9). */
export async function recordAudit(db: Db, e: AuditEntry, now?: number): Promise<void> {
  await auditStatement(db, e, now)
}
