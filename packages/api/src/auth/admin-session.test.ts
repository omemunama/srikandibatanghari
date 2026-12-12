import { beforeEach, describe, expect, it } from 'vitest'
import { resetAuthTables, testDb, testEnv } from '../../test/helpers'
import { readAdminSession, readCookie } from './admin-session'
import { createSession, sessionCookieName } from './session'

describe('readCookie', () => {
  it('reads one cookie by exact name', () => {
    expect(readCookie('a=1; b=2; c=3', 'b')).toBe('2')
    expect(readCookie('a=1; b=2', 'B')).toBeUndefined()
    expect(readCookie('xb=9; b=2', 'b')).toBe('2')
    expect(readCookie(null, 'b')).toBeUndefined()
    expect(readCookie('', 'b')).toBeUndefined()
  })
  it('uses the first cookie when a name repeats and keeps "=" inside values', () => {
    expect(readCookie('b=1; b=2', 'b')).toBe('1')
    expect(readCookie('b=x=y', 'b')).toBe('x=y')
  })
})

describe('readAdminSession', () => {
  const db = testDb()
  beforeEach(() => resetAuthTables(db))
  const name = sessionCookieName(false)

  it('returns the email for a valid cookie header', async () => {
    const { token } = await createSession(db, 'admin@example.com')
    expect(await readAdminSession(testEnv(), `x=1; ${name}=${token}`)).toEqual({ email: 'admin@example.com' })
  })

  it('uses the __Host- cookie name on https and ignores the plain name there', async () => {
    const { token } = await createSession(db, 'admin@example.com')
    const env = testEnv({ APP_ORIGIN: 'https://srikandibatanghari.co.id' })
    expect(await readAdminSession(env, `${name}=${token}`)).toBeNull()
    expect(await readAdminSession(env, `${sessionCookieName(true)}=${token}`)).toEqual({ email: 'admin@example.com' })
  })

  it('returns null without a cookie, with garbage, or for an unknown token', async () => {
    expect(await readAdminSession(testEnv(), null)).toBeNull()
    expect(await readAdminSession(testEnv(), `${name}=nope`)).toBeNull()
    expect(await readAdminSession(testEnv(), `${name}=${'A'.repeat(43)}`)).toBeNull()
  })

  it('returns null for a session whose email left the allowlist', async () => {
    const { token } = await createSession(db, 'former@example.com')
    expect(await readAdminSession(testEnv(), `${name}=${token}`)).toBeNull()
  })

  it('matches the allowlist case-insensitively like requireAdmin', async () => {
    const { token } = await createSession(db, 'second.admin@example.com')
    expect(await readAdminSession(testEnv(), `${name}=${token}`)).toEqual({ email: 'second.admin@example.com' })
  })
})
