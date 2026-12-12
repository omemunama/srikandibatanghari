import { describe, expect, it } from 'vitest'
import { fakeIdToken, googleClaims, testEnv } from '../../test/helpers'
import { callbackUrl, readGoogleIdentity } from './google'

const clientId = 'test-client-id.apps.googleusercontent.com'

describe('readGoogleIdentity', () => {
  it('returns email and email_verified from a valid Google id token', () => {
    expect(readGoogleIdentity(fakeIdToken(googleClaims()), clientId)).toEqual({
      email: 'admin@example.com',
      emailVerified: true,
    })
  })

  it('treats anything but boolean true as unverified', () => {
    for (const v of [false, 'true', 1, undefined]) {
      const id = readGoogleIdentity(fakeIdToken(googleClaims({ email_verified: v })), clientId)
      expect(id?.emailVerified).toBe(false)
    }
  })

  it('rejects wrong audience, wrong issuer, expired token, missing email, garbage', () => {
    expect(readGoogleIdentity(fakeIdToken(googleClaims({ aud: 'other' })), clientId)).toBeNull()
    expect(readGoogleIdentity(fakeIdToken(googleClaims({ iss: 'https://evil.test' })), clientId)).toBeNull()
    expect(
      readGoogleIdentity(fakeIdToken(googleClaims({ exp: Math.floor(Date.now() / 1000) - 10 })), clientId),
    ).toBeNull()
    expect(readGoogleIdentity(fakeIdToken(googleClaims({ email: undefined })), clientId)).toBeNull()
    expect(readGoogleIdentity('not-a-jwt', clientId)).toBeNull()
  })

  it('accepts the bare accounts.google.com issuer Google also uses', () => {
    expect(readGoogleIdentity(fakeIdToken(googleClaims({ iss: 'accounts.google.com' })), clientId)).not.toBeNull()
  })
})

describe('callbackUrl', () => {
  it('is derived from APP_ORIGIN', () => {
    expect(callbackUrl(testEnv())).toBe('http://localhost:4321/api/auth/google/callback')
    expect(callbackUrl(testEnv({ APP_ORIGIN: 'https://srikandibatanghari.co.id/' }))).toBe(
      'https://srikandibatanghari.co.id/api/auth/google/callback',
    )
  })
})
