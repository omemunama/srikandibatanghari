/**
 * Development-only relaxation of the Content-Security-Policy, for `astro dev`.
 *
 * Why it exists: `astro dev` runs the real worker entry (src/worker.ts) inside workerd through
 * `@cloudflare/vite-plugin` (the adapter reads `main` from wrangler.jsonc), so `routeRequest` and
 * the strict production policy apply to dev responses too. But the Vite dev server serves CSS as
 * inline `<style data-vite-dev-id>` elements and adds inline scripts and an HMR websocket. Under
 * `script-src 'self'; style-src 'self'` the page is unstyled and the console fills with
 * violations.
 *
 * The production policy is NOT touched. This module is imported only by worker.ts and only used
 * behind `import.meta.env.DEV`, which Vite replaces with `false` in the build, so the bundler
 * drops this code and its strings from dist (checked by grep, see docs/local-development.md).
 * `pnpm preview:local` runs the real build with the strict policy. Do not call this from router.ts
 * or security-headers.ts: that would put the relaxation into the built worker.
 */

// HMR websocket of the Vite dev server. Loopback hosts only; any port, since the dev port varies.
// No `ws://[::1]:*`: Chrome rejects it as an invalid source expression, and `localhost` covers it.
const HMR_SOURCES = ["ws://localhost:*", "ws://127.0.0.1:*"];

/**
 * Take the strict policy (`buildCsp`) and allow what Vite dev needs: `'unsafe-inline'` for
 * script-src and style-src, loopback websockets for connect-src. Never `unsafe-eval`. Everything
 * else, including `frame-ancestors`, stays as it is; `upgrade-insecure-requests` is dropped
 * because it rewrites http://localhost subresources to https and breaks local development.
 */
export function relaxCspForDev(strict: string): string {
  return strict
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part && part !== "upgrade-insecure-requests")
    .map((part) => {
      const [name] = part.split(/\s+/);
      if (name === "script-src" || name === "style-src") return `${part} 'unsafe-inline'`;
      if (name === "connect-src") return `${part} ${HMR_SOURCES.join(" ")}`;
      return part;
    })
    .join("; ");
}
