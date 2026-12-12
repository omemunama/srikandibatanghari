import { env } from "cloudflare:workers";
import { resolveOrigin } from "./origin";

/** Origin of this deployment; see `resolveOrigin`. */
export function appOrigin(): string {
  return resolveOrigin(env.APP_ORIGIN, { dev: import.meta.env.DEV });
}
