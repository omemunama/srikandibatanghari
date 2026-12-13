import { readAdminSession, type AdminSessionEnv } from "@sbi/api/admin-session";
import { createPublicService, getDb, type PublicService } from "@sbi/core";

/** The slice of the Worker env that preview needs. The full `Env` satisfies it. */
export type PreviewEnv = AdminSessionEnv;

/**
 * Does the URL ask for preview? Exactly one `preview` parameter whose decoded
 * value is `1`. Anything else is not a preview request: `preview=true`, `=01`,
 * `=%2531` (double-encoded), `PREVIEW=1` (names are case-sensitive), and a
 * repeated parameter such as `preview=1&preview=0` (ambiguous, so refused).
 * This only says what the visitor asked for; it never grants anything.
 */
export function wantsPreview(url: string | URL): boolean {
  const values = new URL(url).searchParams.getAll("preview");
  return values.length === 1 && values[0] === "1";
}

/**
 * Preview = `?preview=1` AND a valid admin session cookie. The cookie alone does
 * nothing, and the query alone does nothing. The session is looked up only when
 * the query asks for it (no D1 read for ordinary public requests), through the
 * same check as the admin API (hashed token, expiry, email still allow-listed).
 * Fails closed: any error while checking means "not preview" (the public page),
 * never a 500 and never drafts. Reads no header other than Cookie.
 */
export async function isPreviewRequest(req: Request, env: PreviewEnv): Promise<boolean> {
  if (!wantsPreview(req.url)) return false;
  try {
    return (await readAdminSession(env, req.headers.get("Cookie"))) !== null;
  } catch (err) {
    // Fixed message on purpose: nothing from the cookie may reach the logs.
    console.error("preview session check failed; serving the public page", err instanceof Error ? err.name : "error");
    return false;
  }
}

/**
 * Published-only content service, for responses that must never depend on who asks: the sitemap
 * and robots.txt. No session, no `?preview`. This is the one place besides `getPublicService`
 * that builds a service; pages use `Astro.locals.service`.
 */
export function getPublishedService(env: Pick<PreviewEnv, "DB">): PublicService {
  return createPublicService(getDb(env.DB), { includeDrafts: false });
}

/** Public content service; drafts are included only in verified preview mode. */
export async function getPublicService(
  req: Request,
  env: PreviewEnv,
): Promise<{ service: PublicService; preview: boolean }> {
  const preview = await isPreviewRequest(req, env);
  return { service: preview ? createPublicService(getDb(env.DB), { includeDrafts: true }) : getPublishedService(env), preview };
}

/** Preview output is for one admin: no shared or browser caching, no indexing. */
export function applyPreviewHeaders(headers: Headers): void {
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Robots-Tag", "noindex");
}

/**
 * Files that crawlers read and that are the same for everyone: /sitemap.xml and /robots.txt
 * (a trailing slash is tolerated, as Astro routes it to the same endpoint).
 */
export function isSeoFilePath(pathname: string): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return p === "/sitemap.xml" || p === "/robots.txt";
}

/** What the middleware puts on `Astro.locals` for every public page. */
export type PublicLocals = { service: PublicService; preview: boolean };

/**
 * Astro middleware body. Runs once per request, before any page: decides preview,
 * exposes `locals.service` / `locals.preview` (pages never build a service
 * themselves), and stamps the preview headers on whatever response comes back,
 * including 404s and errors. Done here rather than in `Astro.response.headers`
 * because Astro does not apply headers set from a nested component once the
 * page has started streaming (seen in `wrangler dev`).
 */
export async function handlePublicRequest(
  context: { request: Request; locals: Partial<PublicLocals> },
  env: PreviewEnv,
  next: () => Promise<Response>,
): Promise<Response> {
  if (isSeoFilePath(new URL(context.request.url).pathname)) {
    // Never preview: no session lookup, no preview headers, a published-only service.
    context.locals.service = getPublishedService(env);
    context.locals.preview = false;
    return next();
  }
  const { service, preview } = await getPublicService(context.request, env);
  context.locals.service = service;
  context.locals.preview = preview;
  const response = await next();
  if (!preview) return response;
  // Rebuild so the headers are writable whatever produced the response.
  const headers = new Headers(response.headers);
  applyPreviewHeaders(headers);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/**
 * 404 for a slug the service does not return (unknown, or a draft seen by the
 * public), or for an inner page with nothing to show. Identical for all, so a
 * draft's existence is not revealed.
 *
 * Returned from a page frontmatter (`if (!view) return notFoundResponse(...)`). The
 * body is deliberately null: Astro then renders src/pages/404.astro (the themed
 * page, status 404) and merges these headers into it, so a preview 404 stays
 * `private, no-store` + `noindex` (and the middleware adds them again anyway).
 */
export function notFoundResponse(preview: boolean): Response {
  const headers = new Headers();
  if (preview) applyPreviewHeaders(headers);
  return new Response(null, { status: 404, headers });
}
