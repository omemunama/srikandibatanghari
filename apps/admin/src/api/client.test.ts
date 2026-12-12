import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiFetch } from './client'

const fetchMock = vi.fn()

function unexpectedSuccess(): never {
  throw new Error('expected apiFetch to reject')
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('apiFetch', () => {
  it('maps 401 to ApiError unauthorized and emits session-expired', async () => {
    fetchMock.mockResolvedValue(json({ error: { code: 'unauthorized' } }, 401))
    const listener = vi.fn()
    window.addEventListener('session-expired', listener)
    try {
      const err = await apiFetch('/api/admin/services').then(unexpectedSuccess, (e: ApiError) => e)
      expect(err).toBeInstanceOf(ApiError)
      expect(err.status).toBe(401)
      expect(err.code).toBe('unauthorized')
      expect(listener).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener('session-expired', listener)
    }
  })

  it('returns parsed JSON and sends same-origin credentials', async () => {
    fetchMock.mockResolvedValue(json({ email: 'a@b.id' }))
    await expect(apiFetch<{ email: string }>('/api/auth/me')).resolves.toEqual({ email: 'a@b.id' })
    expect(fetchMock.mock.calls[0][1].credentials).toBe('same-origin')
  })

  it('returns undefined for 204 responses', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    await expect(apiFetch('/api/auth/logout', { method: 'POST' })).resolves.toBeUndefined()
  })

  it('parses a 422 into ApiError with fields', async () => {
    fetchMock.mockResolvedValue(json({ error: { code: 'validation', fields: { title_id: 'required', n: 3 } } }, 422))
    const err = await apiFetch('/api/admin/services', { method: 'POST', body: '{}' }).then(unexpectedSuccess, (e: ApiError) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(422)
    expect(err.code).toBe('validation')
    expect(err.fields).toEqual({ title_id: 'required' })
  })

  it('turns a non-JSON 500 into a generic ApiError without crashing', async () => {
    fetchMock.mockResolvedValue(new Response('<html>boom</html>', { status: 500 }))
    const err = await apiFetch('/api/admin/services').then(unexpectedSuccess, (e: ApiError) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(500)
    expect(err.code).toBe('server_error')
    expect(err.fields).toBeUndefined()
  })

  it('turns an unparsable 200 body into ApiError invalid_response', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 200 }))
    const err = await apiFetch('/api/x').then(unexpectedSuccess, (e: ApiError) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.code).toBe('invalid_response')
  })

  it('maps a network failure to ApiError network', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const err = await apiFetch('/api/x').then(unexpectedSuccess, (e: ApiError) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.code).toBe('network')
    expect(err.status).toBe(0)
  })

  it('rethrows aborts untouched', async () => {
    const abort = new DOMException('aborted', 'AbortError')
    fetchMock.mockRejectedValue(abort)
    await expect(apiFetch('/api/x')).rejects.toBe(abort)
  })

  it('sets the JSON Content-Type only for JSON string bodies', async () => {
    fetchMock.mockResolvedValue(json({}))
    await apiFetch('/api/x', { method: 'POST', body: JSON.stringify({ a: 1 }) })
    expect(new Headers(fetchMock.mock.calls[0][1].headers).get('Content-Type')).toBe('application/json')
  })

  it('leaves Content-Type alone for FormData so the browser adds the boundary', async () => {
    fetchMock.mockResolvedValue(json({}))
    const form = new FormData()
    form.set('file', new Blob(['x']), 'x.png')
    await apiFetch('/api/admin/media', { method: 'POST', body: form })
    expect(new Headers(fetchMock.mock.calls[0][1].headers).has('Content-Type')).toBe(false)
  })

  it('does not set Content-Type on requests without a body', async () => {
    fetchMock.mockResolvedValue(json({}))
    await apiFetch('/api/x')
    expect(new Headers(fetchMock.mock.calls[0][1].headers).has('Content-Type')).toBe(false)
  })

  it('keeps a Content-Type the caller chose', async () => {
    fetchMock.mockResolvedValue(json({}))
    await apiFetch('/api/x', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/merge-patch+json' } })
    expect(new Headers(fetchMock.mock.calls[0][1].headers).get('Content-Type')).toBe('application/merge-patch+json')
  })

  it('exposes Retry-After (seconds) on a 429', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'rate_limited' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '17' },
      }),
    )
    const err = await apiFetch('/api/admin/media', { method: 'POST' }).then(unexpectedSuccess, (e: ApiError) => e)
    expect(err.status).toBe(429)
    expect(err.retryAfter).toBe(17)
  })
})
