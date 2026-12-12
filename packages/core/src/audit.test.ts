import { desc } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { recordAudit } from './audit'
import * as schema from './schema'
import { testDb } from '../test/helpers'

describe('recordAudit', () => {
  beforeEach(async () => {
    await testDb().delete(schema.auditLog)
  })

  it('recordAudit inserts a row with actor, action, entity, entityId and timestamp', async () => {
    const db = testDb()
    await recordAudit(db, { actorEmail: 'admin@srikandibatanghari.co.id', action: 'publish', entity: 'service', entityId: 7 }, 1_765_000_000_000)

    const rows = await db.select().from(schema.auditLog)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      actorEmail: 'admin@srikandibatanghari.co.id',
      action: 'publish',
      entity: 'service',
      entityId: '7',
      at: 1_765_000_000_000,
    })
  })

  it('stores string ids as-is and defaults the timestamp to Date.now()', async () => {
    const db = testDb()
    const before = Date.now()
    await recordAudit(db, { actorEmail: 'a@b.co', action: 'upload', entity: 'media', entityId: 'media/2026/x.webp' })
    const after = Date.now()

    const [row] = await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.id)).limit(1)
    expect(row!.entityId).toBe('media/2026/x.webp')
    expect(row!.action).toBe('upload')
    expect(row!.at).toBeGreaterThanOrEqual(before)
    expect(row!.at).toBeLessThanOrEqual(after)
  })
})
