import { describe, expect, it } from 'vitest'
import { areaKinds } from './kinds'
import { itemSchemas } from './validation'

describe('areaKinds', () => {
  it('has city, port and island (Kalimantan is an island, owner decision 2026-12-13)', () => {
    expect([...areaKinds]).toEqual(['city', 'port', 'island'])
  })

  it('the area schema accepts island and rejects an unknown kind with the Indonesian message', () => {
    const base = { status: 'draft', name: 'Kalimantan', province: null }
    expect(itemSchemas.areas.safeParse({ ...base, kind: 'island' }).success).toBe(true)
    const bad = itemSchemas.areas.safeParse({ ...base, kind: 'region' })
    expect(bad.success).toBe(false)
    expect(bad.error?.issues[0]?.message).toBe('Tipe harus city, port, atau island')
  })
})
