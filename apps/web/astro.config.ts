import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
import tailwindcss from "@tailwindcss/vite";
import { urlDefaultLocale } from "./src/i18n/url-default";

export default defineConfig({
  output: "server",
  session: false,
  adapter: cloudflare({ imageService: "passthrough" }),
  // The public CSP (src/security-headers.ts) is `script-src 'self'; style-src 'self'`: no inline
  // script or style. Astro inlines small page <script>s and <style>s by default; these two settings
  // make it always emit external files under /_astro/ instead. Do not loosen them without also
  // changing the CSP (see docs/security-checklist.md, "Yang harus diverifikasi ulang di Task 16").
  build: { inlineStylesheets: "never" },
  vite: {
    plugins: [tailwindcss()],
    // A new Worker build must not reuse HTML from the previous deployment's Cache API entries.
    define: { __PUBLIC_CACHE_BUILD__: JSON.stringify(Date.now().toString(36)) },
    build: { assetsInlineLimit: 0 },
  },
  // English at /, Indonesian at /id/. Keep `locales` in sync with src/i18n/locales.ts.
  // /admin and /api never reach Astro: routeRequest (src/router.ts) serves them first.
  i18n: {
    defaultLocale: urlDefaultLocale,
    locales: ["en", "id"],
    routing: { prefixDefaultLocale: false },
  },
});
