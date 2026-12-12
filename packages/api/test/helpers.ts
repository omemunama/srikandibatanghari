import { env } from 'cloudflare:workers'
import { getDb, schema, type Db } from '@sbi/core'
import type { Env } from '../src/env'

export const TEST_ORIGIN = 'http://localhost:4321'

/** Env for app.request(): the real test D1 plus placeholder auth settings. */
export function testEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: env.DB,
    MEDIA: env.MEDIA,
    BACKUPS: env.BACKUPS,
    GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-client-secret',
    ADMIN_EMAILS: 'admin@example.com, Second.Admin@Example.com',
    APP_ORIGIN: TEST_ORIGIN,
    MEDIA_BASE_URL: '',
    ...overrides,
  } as Env
}

export function testDb(): Db {
  return getDb(env.DB)
}

export async function resetAuthTables(db: Db = testDb()): Promise<void> {
  await db.batch([db.delete(schema.adminSession), db.delete(schema.rateLimit)])
}

function b64url(s: string): string {
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** An unsigned JWT-shaped id token; Arctic's decodeIdToken only parses it. */
export function fakeIdToken(claims: Record<string, unknown>): string {
  return `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claims))}.sig`
}

export function googleClaims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    iss: 'https://accounts.google.com',
    aud: 'test-client-id.apps.googleusercontent.com',
    sub: '1234567890',
    email: 'admin@example.com',
    email_verified: true,
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
    ...overrides,
  }
}

/** All Set-Cookie headers of a response. */
export function setCookies(res: Response): string[] {
  return res.headers.getSetCookie()
}

/** Turn Set-Cookie headers into a Cookie request header (name=value pairs). */
export function cookieHeader(res: Response): string {
  return setCookies(res)
    .map((c) => c.split(';')[0])
    .join('; ')
}

/** Empty the list-content tables and the audit log so each test starts clean. */
export async function resetContent(db: Db = testDb()): Promise<void> {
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
    db.delete(schema.auditLog),
  ])
}
