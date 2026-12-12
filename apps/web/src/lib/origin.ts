import { env } from "cloudflare:workers";

const LOCAL_ORIGIN = "http://localhost:4321";

/** Site origin for absolute URLs (hreflang, canonical). From `APP_ORIGIN`, local default otherwise. */
export function appOrigin(): string {
  const value = (env as { APP_ORIGIN?: string }).APP_ORIGIN;
  return (value || LOCAL_ORIGIN).replace(/\/+$/, "");
}
