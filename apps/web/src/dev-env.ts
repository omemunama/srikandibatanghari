import type { Env } from "@sbi/api/env";

/**
 * `astro dev` only (worker.ts, behind `import.meta.env.DEV`; see security-headers-dev.ts for why
 * that condition keeps this out of the built worker).
 *
 * A fresh checkout has no `.dev.vars`, so `env.APP_ORIGIN` is empty and `/api/dev-media/*` (the
 * local stand-in for the R2 media subdomain, which answers only when APP_ORIGIN is a local http
 * origin) returns 404: every photo is broken. Fill APP_ORIGIN from the request, but only when it
 * is plain http on a loopback host. A configured value always wins. Never use this in production,
 * where APP_ORIGIN must come from the environment and never from the Host header.
 */
export function withDevDefaults(env: Env, request: Request): Env {
  if (env.APP_ORIGIN?.trim()) return env;
  const url = new URL(request.url);
  if (url.protocol !== "http:" || (url.hostname !== "localhost" && url.hostname !== "127.0.0.1")) return env;
  return { ...env, APP_ORIGIN: url.origin };
}
