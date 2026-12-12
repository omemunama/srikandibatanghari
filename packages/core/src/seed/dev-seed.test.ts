import { beforeEach, describe, expect, it } from 'vitest'
import { createPublicService } from '../public-service'
import { resetDb, testDb } from '../../test/helpers'
import { applySeed } from './dev-seed'

beforeEach(async () => {
  await resetDb(testDb())
})

describe('applySeed (dev fixture)', () => {
  it('fills the home page with published content in both locales', async () => {
    await applySeed(testDb())
    const service = createPublicService(testDb())

    const id = await service.getHome('id')
    const en = await service.getHome('en')

    expect(id.settings?.companyName).toBe('PT Srikandi Batanghari Indonesia')
    expect(id.settings?.tagline).toBe('YOUR TRUSTED PARTNER IN MINING, TRANSPORTATION & LOGISTICS')
    expect(id.services.map((s) => s.title)).toEqual([
      'Ekspedisi dan Pengangkutan',
      'Sewa Truk dan Armada Angkutan',
      'Sewa Tongkang dan Transportasi Sungai',
    ])
    expect(en.services.map((s) => s.title)).toEqual([
      'Expedition and Transportation',
      'Truck and Transport Fleet Rental',
      'Barge Rental and River Transportation',
    ])
    expect(id.fleet.map((f) => [f.name, f.quantity])).toEqual([
      ['Dump Truck LGMG MT50', 4],
      ['Tongkang', 1],
    ])
    expect(id.clients.length).toBeGreaterThanOrEqual(2)
  })

  it('is idempotent', async () => {
    await applySeed(testDb())
    const first = await createPublicService(testDb()).getHome('id')

    await applySeed(testDb())
    const second = await createPublicService(testDb()).getHome('id')

    expect(second.services).toHaveLength(3)
    expect(second.fleet).toHaveLength(2)
    expect(second.clients).toHaveLength(first.clients.length)
    expect(second.services.map((s) => s.id)).toEqual(first.services.map((s) => s.id))
  })
})
