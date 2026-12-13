import path from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(async () => {
  // Migrations are owned by @sbi/core; reuse them so preview tests run against the real schema.
  const migrations = await readD1Migrations(path.join(root, "../../packages/core/migrations"));
  return {
    plugins: [
      cloudflareTest({
        miniflare: {
          compatibilityDate: "2026-12-01",
          compatibilityFlags: ["nodejs_compat"],
          d1Databases: ["DB"],
          bindings: { TEST_MIGRATIONS: migrations },
        },
      }),
    ],
    test: {
      name: "@sbi/web",
      setupFiles: ["./test/apply-migrations.ts"],
      // Lets src/styles/tokens.test.ts read global.css with ?raw (otherwise CSS imports are empty).
      css: { include: [/global\.css/] },
    },
  };
});
