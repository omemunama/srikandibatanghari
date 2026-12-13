/**
 * Shared by the local seed scripts. LOCAL ONLY: `getPlatformProxy` runs the D1 and R2
 * bindings from Wrangler's on-disk simulator (apps/web/.wrangler/state/v3, the same state
 * `astro dev` and `wrangler d1 migrations apply --local` use). Remote bindings are disabled,
 * so none of this can reach a Cloudflare account.
 */
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getPlatformProxy } from 'wrangler'
import { getDb, type Db } from '../src/db'
import type { AssetFile, R2Like } from '../src/seed/media'

const here = path.dirname(fileURLToPath(import.meta.url))
const webDir = path.resolve(here, '../../../apps/web')
export const stagingDir = path.resolve(here, '../../../.local-assets')

export async function withLocalEnv<T>(run: (env: { db: Db; media: R2Like }) => Promise<T>): Promise<T> {
  const proxy = await getPlatformProxy<{ DB: D1Database; MEDIA: R2Bucket }>({
    configPath: path.join(webDir, 'wrangler.jsonc'),
    persist: { path: path.join(webDir, '.wrangler/state/v3') },
    remoteBindings: false,
  })
  try {
    return await run({ db: getDb(proxy.env.DB), media: proxy.env.MEDIA as unknown as R2Like })
  } finally {
    await proxy.dispose()
  }
}

const types: Record<string, string> = { '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png' }

/**
 * foto1..foto8 and logo from `.local-assets/` (made by `bash scripts/prepare-assets.sh`).
 * The file name without extension is the asset name the content seed uses.
 */
export async function readStagedAssets(dir: string = stagingDir): Promise<AssetFile[]> {
  let names: string[]
  try {
    names = (await readdir(dir)).sort()
  } catch {
    return []
  }
  const files: AssetFile[] = []
  for (const file of names) {
    const ext = path.extname(file).toLowerCase()
    if (!types[ext]) continue
    files.push({
      name: path.basename(file, path.extname(file)),
      type: types[ext]!,
      bytes: new Uint8Array(await readFile(path.join(dir, file))),
    })
  }
  return files
}
