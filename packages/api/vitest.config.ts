import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

const root = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(async () => {
  // Migrations are owned by @sbi/core; reuse them instead of keeping a copy here.
  const migrations = await readD1Migrations(path.join(root, '../core/migrations'))
  return {
    plugins: [
      cloudflareTest({
        miniflare: {
          compatibilityDate: '2026-12-01',
          compatibilityFlags: ['nodejs_compat'],
          d1Databases: ['DB'],
          r2Buckets: ['MEDIA', 'BACKUPS'],
          bindings: { TEST_MIGRATIONS: migrations },
        },
      }),
    ],
    test: {
      name: '@sbi/api',
      setupFiles: ['./test/apply-migrations.ts'],
    },
  }
})
