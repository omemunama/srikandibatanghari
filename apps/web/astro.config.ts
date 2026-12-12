import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

export default defineConfig({
  output: "server",
  session: false,
  adapter: cloudflare({ imageService: "passthrough" }),
  // Indonesian at /, English at /en/. Keep in sync with src/i18n/locales.ts.
  // /admin and /api never reach Astro: routeRequest (src/router.ts) serves them first.
  i18n: {
    defaultLocale: "id",
    locales: ["id", "en"],
    routing: { prefixDefaultLocale: false },
  },
});
