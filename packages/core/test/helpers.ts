import { env } from 'cloudflare:workers'
import { getDb, type Db } from '../src/db'
import * as schema from '../src/schema'

/** Remove every content row so each test starts from an empty database. */
export async function resetDb(db: Db): Promise<void> {
  // Child rows go with their parents (ON DELETE CASCADE).
  await db.batch([
    db.delete(schema.service),
    db.delete(schema.fleetItem),
    db.delete(schema.serviceArea),
    db.delete(schema.industry),
    db.delete(schema.client),
    db.delete(schema.galleryItem),
    db.delete(schema.settings),
    db.delete(schema.about),
    db.delete(schema.media),
  ])
}

export function testDb(): Db {
  return getDb(env.DB)
}

export type D1CallCounts = { batch: number; prepare: number; exec: number; direct: number }

/**
 * Wrap a D1 binding so every call is counted. `direct` counts statements that
 * were executed on their own (`first/all/run/raw`) instead of through `batch`.
 */
export function countD1Calls(d1: D1Database): { d1: D1Database; counts: D1CallCounts } {
  const counts: D1CallCounts = { batch: 0, prepare: 0, exec: 0, direct: 0 }
  const direct = new Set(['first', 'all', 'run', 'raw'])

  // Native `batch()` needs the real statement objects, not our proxies.
  const originals = new WeakMap<object, D1PreparedStatement>()

  const wrapStatement = (stmt: D1PreparedStatement): D1PreparedStatement => {
    const wrapped = new Proxy(stmt, {
      get(target, prop) {
        const value = Reflect.get(target, prop, target)
        if (typeof value !== 'function') return value
        return (...args: unknown[]) => {
          if (typeof prop === 'string' && direct.has(prop)) counts.direct++
          const result = value.apply(target, args)
          return prop === 'bind' ? wrapStatement(result as D1PreparedStatement) : result
        }
      },
    })
    originals.set(wrapped, stmt)
    return wrapped
  }

  const proxy = new Proxy(d1, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target)
      if (typeof value !== 'function') return value
      return (...args: unknown[]) => {
        if (prop === 'batch') {
          counts.batch++
          const stmts = (args[0] as D1PreparedStatement[]).map((s) => originals.get(s) ?? s)
          return value.call(target, stmts)
        }
        if (prop === 'exec') counts.exec++
        if (prop === 'prepare') {
          counts.prepare++
          return wrapStatement(value.apply(target, args) as D1PreparedStatement)
        }
        return value.apply(target, args)
      }
    },
  })
  return { d1: proxy, counts }
}
