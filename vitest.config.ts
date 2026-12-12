import { defineConfig } from 'vitest/config'

// Vitest 5 reads `test.projects`; the old vitest.workspace.ts file is ignored.
// Each package is its own project, so @sbi/core runs in the Workers runtime via
// its own vitest.config.ts while the others use plain Node.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*'],
  },
})
