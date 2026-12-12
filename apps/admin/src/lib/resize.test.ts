import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SMALL_ENOUGH_BYTES, fitWithin, outputType, resizeImage } from './resize'

type Drawn = { w: number; h: number; type?: string; quality?: number }

let bitmap: { width: number; height: number; close: ReturnType<typeof vi.fn> }
let drawn: Drawn[]
let encodedType: (requested: string) => string

class FakeOffscreenCanvas {
  constructor(
    public width: number,
    public height: number,
  ) {}
  getContext() {
    return {
      imageSmoothingEnabled: false,
      imageSmoothingQuality: 'low',
      drawImage: (_img: unknown, _x: number, _y: number, w: number, h: number) => {
        drawn.push({ w, h })
      },
    }
  }
  async convertToBlob(o: { type: string; quality?: number }) {
    const last = drawn[drawn.length - 1]!
    last.type = o.type
    last.quality = o.quality
    return new Blob([new Uint8Array(10)], { type: encodedType(o.type) })
  }
}

const createImageBitmap = vi.fn(async () => bitmap)
const file = (type: string, size = 100) => new File([new Uint8Array(size)], 'IMG_0001.HEIC.jpg', { type })

beforeEach(() => {
  bitmap = { width: 4000, height: 3000, close: vi.fn() }
  drawn = []
  encodedType = (t) => t
  createImageBitmap.mockClear()
  vi.stubGlobal('createImageBitmap', createImageBitmap)
  vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas)
})
afterEach(() => vi.unstubAllGlobals())

describe('fitWithin (from @sbi/shared)', () => {
  it('fitWithin(4000,3000,2400) → {w:2400,h:1800}', () => {
    expect(fitWithin(4000, 3000, 2400)).toEqual({ w: 2400, h: 1800 })
  })
  it('fitWithin(1000,500,2400) → {w:1000,h:500}', () => {
    expect(fitWithin(1000, 500, 2400)).toEqual({ w: 1000, h: 500 })
  })
})

describe('outputType', () => {
  it('keeps PNG and WebP (transparency), turns everything else into JPEG', () => {
    expect(outputType('image/png')).toBe('image/png')
    expect(outputType('image/webp')).toBe('image/webp')
    expect(outputType('image/jpeg')).toBe('image/jpeg')
    expect(outputType('image/heic')).toBe('image/jpeg')
    expect(outputType('')).toBe('image/jpeg')
  })
})

describe('resizeImage', () => {
  it('downscales to 2400 px on the longest edge as JPEG q=0.85, honouring EXIF orientation', async () => {
    const out = await resizeImage(file('image/jpeg', 5_000_000))
    expect(createImageBitmap).toHaveBeenCalledWith(expect.any(File), { imageOrientation: 'from-image' })
    expect(drawn).toEqual([{ w: 2400, h: 1800, type: 'image/jpeg', quality: 0.85 }])
    expect(out.type).toBe('image/jpeg')
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('respects custom maxEdge and quality', async () => {
    bitmap = { width: 3000, height: 4000, close: vi.fn() }
    await resizeImage(file('image/jpeg', 5_000_000), 1200, 0.7)
    expect(drawn).toEqual([{ w: 900, h: 1200, type: 'image/jpeg', quality: 0.7 }])
  })

  it('keeps PNG as PNG', async () => {
    const out = await resizeImage(file('image/png', 5_000_000))
    expect(drawn[0]!.type).toBe('image/png')
    expect(out.type).toBe('image/png')
  })

  it('returns the original file when within bounds and already small', async () => {
    bitmap = { width: 1000, height: 500, close: vi.fn() }
    const f = file('image/jpeg', SMALL_ENOUGH_BYTES)
    expect(await resizeImage(f)).toBe(f)
    expect(drawn).toEqual([])
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('never upscales: a large-but-small-dimension file is re-encoded at its own size', async () => {
    bitmap = { width: 1000, height: 500, close: vi.fn() }
    await resizeImage(file('image/jpeg', SMALL_ENOUGH_BYTES + 1))
    expect(drawn).toEqual([{ w: 1000, h: 500, type: 'image/jpeg', quality: 0.85 }])
  })

  it('re-encodes a small file of a type the server refuses (e.g. HEIC decoded by the browser)', async () => {
    bitmap = { width: 800, height: 600, close: vi.fn() }
    const out = await resizeImage(file('image/heic', 1000))
    expect(drawn).toEqual([{ w: 800, h: 600, type: 'image/jpeg', quality: 0.85 }])
    expect(out.type).toBe('image/jpeg')
  })

  it('keeps the original when re-encoding without resizing would make it bigger', async () => {
    bitmap = { width: 1000, height: 500, close: vi.fn() }
    const f = file('image/png', SMALL_ENOUGH_BYTES + 1)
    vi.stubGlobal(
      'OffscreenCanvas',
      class extends FakeOffscreenCanvas {
        override async convertToBlob(o: { type: string; quality?: number }) {
          await super.convertToBlob(o)
          return new Blob([new Uint8Array(SMALL_ENOUGH_BYTES * 2)], { type: o.type })
        }
      },
    )
    expect(await resizeImage(f)).toBe(f)
  })

  it('falls back to JPEG when the browser cannot encode WebP (encoder returned PNG)', async () => {
    encodedType = (t) => (t === 'image/webp' ? 'image/png' : t)
    const out = await resizeImage(file('image/webp', 5_000_000))
    expect(drawn.map((d) => d.type)).toEqual(['image/webp', 'image/jpeg'])
    expect(out.type).toBe('image/jpeg')
  })

  it('closes the bitmap and rethrows when encoding fails', async () => {
    vi.stubGlobal(
      'OffscreenCanvas',
      class extends FakeOffscreenCanvas {
        override async convertToBlob(): Promise<Blob> {
          throw new Error('encode failed')
        }
      },
    )
    await expect(resizeImage(file('image/jpeg', 5_000_000))).rejects.toThrow('encode failed')
    expect(bitmap.close).toHaveBeenCalled()
  })

  it('throws on a zero-size bitmap', async () => {
    bitmap = { width: 0, height: 0, close: vi.fn() }
    await expect(resizeImage(file('image/jpeg', 5_000_000))).rejects.toThrow(RangeError)
    expect(bitmap.close).toHaveBeenCalled()
  })
})
