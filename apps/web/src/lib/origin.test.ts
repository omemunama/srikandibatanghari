import { describe, expect, it } from 'vitest'
import { resolveOrigin } from './origin'

describe('resolveOrigin', () => {
  it('falls back to the local origin in dev when APP_ORIGIN is unset', () => {
    expect(resolveOrigin(undefined, { dev: true })).toBe('http://localhost:4321')
    expect(resolveOrigin('', { dev: true })).toBe('http://localhost:4321')
  })

  it('returns a configured origin without a trailing slash', () => {
    expect(resolveOrigin('https://srikandibatanghari.co.id', { dev: false })).toBe(
      'https://srikandibatanghari.co.id',
    )
    expect(resolveOrigin('https://srikandibatanghari.co.id//', { dev: false })).toBe(
      'https://srikandibatanghari.co.id',
    )
    expect(resolveOrigin('http://localhost:8787/', { dev: true })).toBe('http://localhost:8787')
  })

  it('throws naming APP_ORIGIN when it is missing outside dev', () => {
    expect(() => resolveOrigin(undefined, { dev: false })).toThrow(/APP_ORIGIN/)
    expect(() => resolveOrigin('  ', { dev: false })).toThrow(/APP_ORIGIN/)
  })

  it.each(['not a url', 'ftp://example.com', 'https://example.com/app', 'https://example.com/?v=1', 'https://user@example.com', 'https://example.com/#id', 'srikandibatanghari.co.id'])(
    'throws for the invalid value %j, even in dev',
    (value) => {
      expect(() => resolveOrigin(value, { dev: false })).toThrow(/APP_ORIGIN/)
      expect(() => resolveOrigin(value, { dev: true })).toThrow(/APP_ORIGIN/)
    },
  )
})
