import { beforeEach, describe, expect, it } from 'vitest'
import { schema } from '@sbi/core'
import { resetAuthTables, testDb } from '../../test/helpers'
import {
  SESSION_TTL_MS,
  clearSessionCookie,
  createSession,
  deleteSession,
  getSession,
  sessionCookie,
  sessionCookieName,
} from './session'

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

describe('session', () => {
  const db = testDb()
  beforeEach(() => resetAuthTables(db))

  it('creates a 32-byte base64url token that lasts 7 days', async () => {
    const now = 1_800_000_000_000
    const { token, expiresAt } = await createSession(db, 'admin@example.com', now)
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(expiresAt).toBe(now + 7 * 24 * 60 * 60 * 1000)
    expect(SESSION_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000)
    expect(await getSession(db, token, now + 1000)).toEqual({ email: 'admin@example.com' })
  })

  it('expired session returns null', async () => {
    const now = 1_800_000_000_000
    const { token, expiresAt } = await createSession(db, 'admin@example.com', now)
    expect(await getSession(db, token, expiresAt)).toBeNull()
    // The expired row is removed, not just ignored.
    expect(await db.select().from(schema.adminSession)).toHaveLength(0)
  })

  it('stored session id is hashed (no plaintext token in db)', async () => {
    const { token } = await createSession(db, 'admin@example.com')
    const rows = await db.select().from(schema.adminSession)
    expect(rows).toHaveLength(1)
    expect(rows[0].idHash).not.toBe(token)
    expect(rows[0].idHash).not.toContain(token)
    expect(rows[0].idHash).toBe(await sha256Hex(token))
  })

  it('unknown or malformed tokens return null', async () => {
    await createSession(db, 'admin@example.com')
    expect(await getSession(db, '')).toBeNull()
    expect(await getSession(db, 'x'.repeat(43))).toBeNull()
    expect(await getSession(db, "' OR 1=1 --")).toBeNull()
  })

  it('deleteSession removes the row', async () => {
    const { token } = await createSession(db, 'admin@example.com')
    await deleteSession(db, token)
    expect(await getSession(db, token)).toBeNull()
  })
})

describe('sessionCookie', () => {
  const maxAgeSec = 7 * 24 * 60 * 60

  it('contains HttpOnly, SameSite=Lax, Path=/', () => {
    const c = sessionCookie('tok', { secure: false, maxAgeSec })
    const parts = c.split('; ')
    expect(parts[0]).toBe(`${sessionCookieName(false)}=tok`)
    expect(parts).toContain('HttpOnly')
    expect(parts).toContain('SameSite=Lax')
    expect(parts).toContain('Path=/')
    expect(parts).toContain(`Max-Age=${maxAgeSec}`)
  })

  it('has Secure when secure=true', () => {
    const c = sessionCookie('tok', { secure: true, maxAgeSec })
    expect(c.split('; ')).toContain('Secure')
    // __Host- prefix: Secure, Path=/, no Domain, so subdomains cannot plant it.
    expect(c.startsWith('__Host-')).toBe(true)
    expect(c).not.toMatch(/Domain=/i)
  })

  it('has no Secure when secure=false', () => {
    const c = sessionCookie('tok', { secure: false, maxAgeSec })
    expect(c.split('; ')).not.toContain('Secure')
    expect(c.startsWith('__Host-')).toBe(false)
  })

  it('clearSessionCookie expires the cookie', () => {
    const c = clearSessionCookie({ secure: true })
    expect(c.split('; ')).toContain('Max-Age=0')
    expect(c.startsWith(`${sessionCookieName(true)}=;`)).toBe(true)
  })
})
