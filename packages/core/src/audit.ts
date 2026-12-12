import type { Db } from './db'
import { auditLog } from './schema'

export type AuditEntry = {
  actorEmail: string
  action: 'create' | 'update' | 'delete' | 'publish' | 'unpublish' | 'upload'
  entity: string
  entityId: string | number
}

/** Append one admin action to `audit_log` (spec section 9). */
export async function recordAudit(db: Db, e: AuditEntry, now?: number): Promise<void> {
  await db.insert(auditLog).values({
    actorEmail: e.actorEmail,
    action: e.action,
    entity: e.entity,
    entityId: String(e.entityId),
    at: now ?? Date.now(),
  })
}
