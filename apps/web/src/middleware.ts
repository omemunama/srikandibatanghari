import { env } from "cloudflare:workers";
import { defineMiddleware } from "astro:middleware";
import { handlePublicRequest } from "./lib/preview";

// Every page request gets `Astro.locals.service` (published-only, or drafts included in
// verified preview mode) and the preview headers. /api and /admin never reach Astro.
export const onRequest = defineMiddleware((context, next) => handlePublicRequest(context, env, next));
