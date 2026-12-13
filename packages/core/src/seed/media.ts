/**
 * Local-only media seeding (Task 21): put the staged photos into an R2 bucket
 * and create their `media` rows, so `applyContentSeed` has ids to point at.
 *
 * Production images are uploaded through the admin UI (it resizes them in the
 * browser first); this is only for populating a LOCAL database. Nothing here
 * talks to Cloudflare: the caller passes the local R2 binding.
 *
 * Idempotent without a side file: the object key is derived from the file's
 * name and content (a UUID-shaped SHA-256 slice), so the same file always maps
 * to the same key and therefore the same `media` row.
 */
import { extForMime, imageSize, isMediaKey, validateUpload, HEAD_BYTES } from '@sbi/shared'
import type { Db } from '../db'
import { createMediaService } from '../media-service'

export type AssetFile = { name: string; type: string; bytes: Uint8Array }

/** The part of an R2 bucket binding this needs. */
export type R2Like = {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string; contentDisposition?: string; cacheControl?: string } },
  ): Promise<unknown>
}

export const MEDIA_SEED_ACTOR = 'seed@content.local'
/** Fixed so a re-run in another calendar year still finds the same keys. */
const KEY_YEAR = 2026
/** Same cache policy the admin upload route sets on its objects. */
const CACHE_CONTROL = 'public, max-age=31536000, immutable'

/** `8-4-4-4-12` lower-case hex with the version-4 and variant bits set, from the file name and bytes. */
async function stableUuid(name: string, bytes: Uint8Array): Promise<string> {
  const data = new Uint8Array([...new TextEncoder().encode(`${name}\0`), ...bytes])
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  const hex = [...digest.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('')
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

/** A staged file after the admin-upload checks: its content-derived key and sniffed type and size. */
export type PreparedAsset = {
  name: string
  key: string
  mime: string
  size: number
  width: number | null
  height: number | null
  bytes: Uint8Array
}

/**
 * Validate one file with the admin upload rules and derive its object key. Shared by the local
 * and the remote seed, so both always produce the same key for the same file. Throws on a file
 * that would not pass the admin upload checks.
 */
export async function prepareAsset(file: AssetFile): Promise<PreparedAsset> {
  const head = file.bytes.subarray(0, HEAD_BYTES)
  const check = validateUpload({ type: file.type, size: file.bytes.byteLength, head })
  if (!check.ok) throw new Error(`seed media "${file.name}" rejected: ${check.reason}`)

  const key = `media/${KEY_YEAR}/${await stableUuid(file.name, file.bytes)}.${extForMime(check.mime)}`
  if (!isMediaKey(key)) throw new Error(`seed media "${file.name}": derived key is not a media key: ${key}`)
  const dims = imageSize(head)
  return {
    name: file.name,
    key,
    mime: check.mime,
    size: file.bytes.byteLength,
    width: dims?.width ?? null,
    height: dims?.height ?? null,
    bytes: file.bytes,
  }
}

/** The cache policy the seed puts on every object (the admin upload route sets the same). */
export const MEDIA_CACHE_CONTROL = CACHE_CONTROL

/** Returns `{ name: media.id }` for every file. Throws on a file that would not pass the admin upload checks. */
export async function seedLocalMedia(db: Db, r2: R2Like, files: readonly AssetFile[]): Promise<Record<string, number>> {
  const media = createMediaService(db)
  const ids: Record<string, number> = {}
  for (const file of files) {
    const { key, mime, size, width, height } = await prepareAsset(file)

    // Always (re)write the object: the bucket may have been wiped while the row survived.
    await r2.put(key, file.bytes, {
      httpMetadata: { contentType: mime, contentDisposition: 'inline', cacheControl: CACHE_CONTROL },
    })
    const existing = await media.getByKey(key)
    if (existing) {
      ids[file.name] = existing.id
      continue
    }
    const row = await media.create({ key, mime, size, width, height }, MEDIA_SEED_ACTOR)
    ids[file.name] = row.id
  }
  return ids
}
