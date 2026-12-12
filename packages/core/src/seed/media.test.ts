import { beforeEach, describe, expect, it } from 'vitest'
import { isMediaKey } from '@sbi/shared'
import { resetDb, testDb } from '../../test/helpers'
import * as t from '../schema'
import { applyContentSeed } from './content'
import { seedLocalMedia, type AssetFile, type R2Like } from './media'

const db = testDb()

const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff]
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))

/** SOI, SOF0 with the given size, SOS, EOI: a minimal JPEG whose header says w x h. */
const jpeg = (w: number, h: number, salt = 0) =>
  new Uint8Array([
    0xff, 0xd8, 0xff, 0xc0, ...be16(17), 8, ...be16(h), ...be16(w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1,
    0xff, 0xda, ...be16(12), 3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0, 0x12, salt, 0xff, 0xd9,
  ])
const png = (w: number, h: number) =>
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...be32(13), ...ascii('IHDR'), ...be32(w), ...be32(h), 8, 6, 0, 0, 0, ...be32(1), ...be32(0), ...ascii('IEND'), ...be32(0)])

class FakeR2 implements R2Like {
  objects = new Map<string, { size: number; contentType?: string }>()
  async put(key: string, value: ArrayBuffer | Uint8Array, options?: { httpMetadata?: { contentType?: string } }) {
    this.objects.set(key, { size: value.byteLength, contentType: options?.httpMetadata?.contentType })
  }
}

const files = (): AssetFile[] => [
  { name: 'foto1', type: 'image/jpeg', bytes: jpeg(657, 434) },
  { name: 'foto2', type: 'image/jpeg', bytes: jpeg(644, 637, 1) },
  { name: 'logo', type: 'image/png', bytes: png(1200, 208) },
]

beforeEach(async () => {
  await resetDb(db)
})

describe('seedLocalMedia', () => {
  it('writes each file to R2 and a media row with the sniffed mime and size, returning the id map', async () => {
    const r2 = new FakeR2()
    const map = await seedLocalMedia(db, r2, files())

    expect(Object.keys(map).sort()).toEqual(['foto1', 'foto2', 'logo'])
    const rows = await db.select().from(t.media)
    expect(rows).toHaveLength(3)
    const foto1 = rows.find((r) => r.id === map.foto1)!
    expect(foto1).toMatchObject({ mime: 'image/jpeg', width: 657, height: 434 })
    expect(rows.find((r) => r.id === map.logo)).toMatchObject({ mime: 'image/png', width: 1200, height: 208 })
    for (const row of rows) {
      expect(isMediaKey(row.key)).toBe(true)
      expect(r2.objects.get(row.key)).toMatchObject({ size: row.size, contentType: row.mime })
    }
  })

  it('is idempotent: a second run reuses the same rows and ids', async () => {
    const r2 = new FakeR2()
    const first = await seedLocalMedia(db, r2, files())
    const second = await seedLocalMedia(db, r2, files())
    expect(second).toEqual(first)
    expect(await db.select().from(t.media)).toHaveLength(3)
    expect(r2.objects.size).toBe(3)
  })

  it('re-puts the R2 object when the row exists but the bucket was wiped', async () => {
    const r2 = new FakeR2()
    await seedLocalMedia(db, r2, files())
    r2.objects.clear()
    await seedLocalMedia(db, r2, files())
    expect(r2.objects.size).toBe(3)
  })

  it('refuses a file whose bytes do not match its type', async () => {
    const bad: AssetFile[] = [{ name: 'foto1', type: 'image/png', bytes: jpeg(10, 10) }]
    await expect(seedLocalMedia(db, new FakeR2(), bad)).rejects.toThrow(/foto1/)
    expect(await db.select().from(t.media)).toHaveLength(0)
  })

  it('refuses an empty file and SVG', async () => {
    await expect(seedLocalMedia(db, new FakeR2(), [{ name: 'a', type: 'image/jpeg', bytes: new Uint8Array() }])).rejects.toThrow(/a/)
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')
    await expect(seedLocalMedia(db, new FakeR2(), [{ name: 'logo', type: 'image/svg+xml', bytes: svg }])).rejects.toThrow(/logo/)
  })

  it('feeds applyContentSeed end to end', async () => {
    const map = await seedLocalMedia(db, new FakeR2(), files())
    await applyContentSeed(db, map)
    const services = await db.select().from(t.service)
    expect(services.find((s) => s.slug === 'ekspedisi-dan-pengangkutan')?.photoMediaId).toBeNull() // foto3 not provided
    expect((await db.select().from(t.galleryItem)).map((g) => g.mediaId).sort()).toEqual([map.foto1, map.foto2].sort())
    expect((await db.select().from(t.settings))[0]?.logoMediaId).toBe(map.logo)
  })
})
