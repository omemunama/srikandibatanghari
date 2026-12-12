import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { TEST_ORIGIN, testEnv } from '../../test/helpers'
import type { Env } from '../env'
import { requireSameOrigin } from './same-origin'

function app() {
  return new Hono<{ Bindings: Env }>()
    .use('*', requireSameOrigin)
    .all('/x', (c) => c.json({ ok: true }))
}

describe('requireSameOrigin', () => {
  it('requireSameOrigin POST with other Origin → 403', async () => {
    const res = await app().request('/x', { method: 'POST', headers: { Origin: 'https://evil.test' } }, testEnv())
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: { code: 'forbidden_origin' } })
  })

  it('requireSameOrigin GET without Origin passes', async () => {
    expect((await app().request('/x', {}, testEnv())).status).toBe(200)
    expect((await app().request('/x', { method: 'HEAD' }, testEnv())).status).toBe(200)
    expect((await app().request('/x', { method: 'OPTIONS' }, testEnv())).status).toBe(200)
  })

  it('rejects every mutating method without Origin, with Origin "null", or a look-alike origin', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect((await app().request('/x', { method }, testEnv())).status).toBe(403)
      expect((await app().request('/x', { method, headers: { Origin: 'null' } }, testEnv())).status).toBe(403)
      for (const origin of ['http://localhost:4322', 'https://localhost:4321', 'http://localhost:4321.evil.test']) {
        expect((await app().request('/x', { method, headers: { Origin: origin } }, testEnv())).status).toBe(403)
      }
    }
  })

  it('accepts mutating methods from APP_ORIGIN (normalised)', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const res = await app().request('/x', { method, headers: { Origin: TEST_ORIGIN } }, testEnv({ APP_ORIGIN: 'http://LOCALHOST:4321/' }))
      expect(res.status).toBe(200)
    }
  })

  it('fails closed when APP_ORIGIN is missing or invalid', async () => {
    for (const APP_ORIGIN of ['', 'not a url']) {
      const res = await app().request('/x', { method: 'POST', headers: { Origin: TEST_ORIGIN } }, testEnv({ APP_ORIGIN }))
      expect(res.status).toBe(403)
    }
  })
})
