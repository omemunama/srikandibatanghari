import type { Env } from "@sbi/api/env";

/**
 * Host policy (spec section 3, "www dialihkan ke domain utama"; section 7, the workers.dev POC
 * address is `noindex`). Two small, pure pieces that `routeRequest` (router.ts) calls:
 *
 *  - `applyHostPolicy`: the production `www` host is redirected 301 to the apex, path and query kept.
 *    The old English addresses under `/en` are redirected 301 to the unprefixed page.
 *  - `withHostHeaders`: every `*.workers.dev` response gets `X-Robots-Tag: noindex`, so the POC
 *    address (and, until it is switched off, the production Worker's own workers.dev address) never
 *    ends up in a search index. The custom domain gets nothing extra.
 *
 * The apex is a constant on purpose, not `APP_ORIGIN`: `APP_ORIGIN` on the workers.dev POC is the
 * workers.dev URL, and a `www` redirect must never point there.
 */
const APEX_HOST = "srikandibatanghari.co.id";
const WWW_HOST = `www.${APEX_HOST}`;

/** `URL.hostname` is already lowercase and port-free; a fully-qualified trailing dot is not stripped. */
const normalizeHostname = (hostname: string): string => hostname.replace(/\.$/, "");

const movedTo = (location: string): Response => new Response(null, { status: 301, headers: { Location: location } });

/** A 301 for the `www` host or an old `/en` address, otherwise `null` (the request continues). */
export function applyHostPolicy(req: Request, _env: Pick<Env, "APP_ORIGIN">): Response | null {
  const url = new URL(req.url);
  if (normalizeHostname(url.hostname) === WWW_HOST) {
    return movedTo(`https://${APEX_HOST}${url.pathname}${url.search}`);
  }
  if (url.pathname === "/en" || url.pathname.startsWith("/en/")) {
    // Set on the URL, not concatenated: "/en//other.host" must stay on this host.
    url.pathname = url.pathname.slice("/en".length) || "/";
    return movedTo(url.toString());
  }
  return null;
}

function isWorkersDev(hostname: string): boolean {
  return normalizeHostname(hostname).endsWith(".workers.dev");
}

/**
 * A copy of `res` with `X-Robots-Tag: noindex` on `*.workers.dev`; `res` itself is returned for any
 * other host. A copy, because headers on responses from `ASSETS.fetch` and `Response.redirect()`
 * can be immutable.
 */
export function withHostHeaders(req: Request, res: Response): Response {
  if (!isWorkersDev(new URL(req.url).hostname)) return res;
  const out = new Response(res.body, res);
  out.headers.set("X-Robots-Tag", "noindex");
  return out;
}
