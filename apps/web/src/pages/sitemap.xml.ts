import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { appOrigin } from "../lib/app-origin";
import { sitemapResponse } from "../lib/sitemap";

// Not a page: no Astro.locals.service. The sitemap builds its own published-only service
// (the middleware skips preview for this path as well), so it can never list a draft.
export const GET: APIRoute = () => sitemapResponse(env, appOrigin());
