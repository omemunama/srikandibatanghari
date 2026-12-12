import { fitWithin } from '@sbi/shared/media-rules'

export { fitWithin }

/** A file within bounds and at most this size is uploaded untouched. */
export const SMALL_ENOUGH_BYTES = 1024 * 1024

/**
 * PNG and WebP keep their type (they may carry transparency, e.g. logos);
 * everything else, including formats the browser can decode but the server
 * refuses (HEIC, GIF, AVIF ...), becomes JPEG.
 */
export function outputType(inputType: string): 'image/jpeg' | 'image/png' | 'image/webp' {
  if (inputType === 'image/png' || inputType === 'image/webp') return inputType
  return 'image/jpeg'
}

const KEEP_AS_IS = new Set(['image/jpeg', 'image/png', 'image/webp'])

async function encode(source: ImageBitmap, w: number, h: number, type: string, quality: number): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(w, h)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('resizeImage: 2d context unavailable')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, w, h)
    return canvas.convertToBlob({ type, quality })
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('resizeImage: 2d context unavailable')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, w, h)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('resizeImage: encoding failed'))), type, quality),
  )
}

/**
 * Shrink an image in the browser before upload so its longest edge is at most
 * `maxEdge` (never upscales). EXIF orientation is applied while decoding, so
 * the output is upright and carries no EXIF (GPS included). Returns the
 * original file when it is already within bounds, small, and of a type the
 * server accepts, or when re-encoding would only make it bigger.
 * Throws RangeError for an image with no pixels.
 */
export async function resizeImage(file: File, maxEdge = 2400, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const { w, h } = fitWithin(bitmap.width, bitmap.height, maxEdge)
    const resized = w !== bitmap.width || h !== bitmap.height
    const acceptable = KEEP_AS_IS.has(file.type)
    if (!resized && acceptable && file.size <= SMALL_ENOUGH_BYTES) return file

    const type = outputType(file.type)
    let blob = await encode(bitmap, w, h, type, quality)
    // Browsers without a WebP encoder silently return PNG; JPEG is far smaller.
    if (blob.type !== type) blob = await encode(bitmap, w, h, 'image/jpeg', quality)

    if (!resized && acceptable && blob.size >= file.size) return file
    return blob
  } finally {
    bitmap.close()
  }
}
