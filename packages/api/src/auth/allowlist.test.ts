import { describe, expect, it } from 'vitest'
import { isAllowedAdmin } from './allowlist'

const list = 'admin@example.com, Second.Admin@Example.com'

describe('isAllowedAdmin', () => {
  it('rejects email not in allowlist', () => {
    expect(isAllowedAdmin('intruder@example.com', true, list)).toBe(false)
  })

  it('rejects unverified email', () => {
    expect(isAllowedAdmin('admin@example.com', false, list)).toBe(false)
  })

  it('matches case-insensitively', () => {
    expect(isAllowedAdmin('ADMIN@Example.COM', true, list)).toBe(true)
    expect(isAllowedAdmin('second.admin@example.com', true, list)).toBe(true)
  })

  it('accepts listed verified email', () => {
    expect(isAllowedAdmin('admin@example.com', true, list)).toBe(true)
  })

  it('rejects everyone when the allowlist is empty or blank', () => {
    expect(isAllowedAdmin('admin@example.com', true, '')).toBe(false)
    expect(isAllowedAdmin('admin@example.com', true, ' , ,')).toBe(false)
    expect(isAllowedAdmin('', true, '')).toBe(false)
    expect(isAllowedAdmin('', true, 'a@example.com,')).toBe(false)
  })

  it('has no wildcard and no partial matching', () => {
    expect(isAllowedAdmin('admin@example.com', true, '*')).toBe(false)
    expect(isAllowedAdmin('x.admin@example.com', true, list)).toBe(false)
    expect(isAllowedAdmin('admin@example.com.evil.test', true, list)).toBe(false)
  })
})
