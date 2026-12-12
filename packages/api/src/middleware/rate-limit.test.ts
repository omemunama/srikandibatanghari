import { Hono } from 'hono'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetAuthTables, testDb, testEnv } from '../../test/helpers'
import type { Env } from '../env'
import { clientIp, rateLimit } from './rate-limit'

function app() {
  return new Hono<{ Bindings: Env }>()
    .use('/login', rateLimit({ key: (c) => `login:${clientIp(c)}`, limit: 10, windowSec: 60 }))
    .get('/login', (c) => c.json({ ok: true }))
}

const ip = (v: string) => ({ headers: { 'CF-Connecting-IP': v } })

describe('rateLimit', () => {
  beforeEach(async () => {
    await resetAuthTables(testDb())
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-12T10:00:05Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('rateLimit 11th request in a minute → 429', async () => {
    const a = app()
    for (let i = 0; i < 10; i++) {
      expect((await a.request('/login', ip('203.0.113.7'), testEnv())).status).toBe(200)
    }
    const res = await a.request('/login', ip('203.0.113.7'), testEnv())
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: { code: 'rate_limited' } })
    expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(0)
  })

  it('counts each client IP separately', async () => {
    const a = app()
    for (let i = 0; i < 11; i++) await a.request('/login', ip('203.0.113.7'), testEnv())
    expect((await a.request('/login', ip('198.51.100.1'), testEnv())).status).toBe(200)
  })

  it('starts a fresh window after the minute ends', async () => {
    const a = app()
    for (let i = 0; i < 11; i++) await a.request('/login', ip('203.0.113.7'), testEnv())
    vi.setSystemTime(new Date('2026-12-12T10:01:00Z'))
    expect((await a.request('/login', ip('203.0.113.7'), testEnv())).status).toBe(200)
  })

  it('falls back to a constant key when CF-Connecting-IP is absent (dev)', async () => {
    const a = app()
    for (let i = 0; i < 10; i++) expect((await a.request('/login', {}, testEnv())).status).toBe(200)
    expect((await a.request('/login', {}, testEnv())).status).toBe(429)
  })
})
