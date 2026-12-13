/**
 * Security headers for every response that leaves the Worker (spec section 9, "Content Security
 * Policy"). `routeRequest` (router.ts) wraps api, /admin assets and Astro pages alike, so error
 * pages, 404s and redirects are covered too. The rationale for each source is in
 * docs/security-checklist.md; keep the two in sync.
 *
 * Two surfaces, because they need different things:
 *  - "public" (Astro pages and /api): everything is same-origin and external. No inline script,
 *    no inline style. This is the strict policy and the default.
 *  - "admin" (/admin static assets): identical, except `<style>` elements may be inline.
 *    Tiptap injects a `<style>` element at runtime (its `injectCSS` default), which `style-src
 *    'self'` blocks. Inline style *attributes* stay blocked (`style-src-attr 'none'`).
 * Neither surface allows `unsafe-eval`, inline script, or any third-party origin except the media
 * origin for images.
 */

export type Surface = "public" | "admin";

export type SecurityHeaderOptions = {
  /**
   * Origin of the media (R2) subdomain, e.g. `https://media.example.com`, or "" for none. Taken
   * from `mediaOriginFromUrl(env.MEDIA_BASE_URL)`. Re-validated here, so an arbitrary string can
   * never add CSP directives.
   */
  mediaOrigin: string;
  /** Default "public" (the strict policy). */
  surface?: Surface;
  /**
   * Was the request made over https? Only then are `Strict-Transport-Security` and
   * `upgrade-insecure-requests` sent. Default true: forgetting the flag must never silently drop
   * HSTS in production. The router passes the real value so `wrangler dev` on http://localhost
   * gets neither (browsers ignore HSTS over http anyway, but `upgrade-insecure-requests` would
   * rewrite http://localhost subresources to https and break local development).
   */
  secure?: boolean;
  /**
   * Hook that rewrites the CSP value before it is sent. Only `astro dev` provides one (worker.ts,
   * behind `import.meta.env.DEV`; see security-headers-dev.ts). Left undefined, which is always the
   * case in the built worker, the strict policy is sent unchanged.
   */
  transformCsp?: (csp: string) => string;
};

// Hostname characters only: letters, digits, dot, hyphen (IDN hosts arrive as punycode from the
// URL parser). Rejects ';', ',', quotes and anything else that could end a CSP source expression.
const HOSTNAME = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i;

/**
 * Reduce a configured media base URL to the single origin that goes into `img-src`, or "" when
 * there is none. Only the origin of a valid `https:` URL is ever used, never the raw text: a
 * malformed or hostile env value (`https://x.com; script-src *`) yields "" instead of injecting
 * directives. `http:` is refused (mixed content on an https site). When unset (local dev serves
 * media from `/api/dev-media`, same origin) the result is "" and `'self'` is enough.
 */
export function mediaOriginFromUrl(raw: string | undefined | null): string {
  const text = raw?.trim();
  if (!text) return "";
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return "";
  }
  if (url.protocol !== "https:" || url.username || url.password) return "";
  if (!HOSTNAME.test(url.hostname)) return "";
  // `origin` drops path/query and a default port; it contains only scheme://host[:port].
  return url.origin;
}

/** The CSP header value. Exported for tests and for docs/security-checklist.md. */
export function buildCsp(o: SecurityHeaderOptions): string {
  const surface = o.surface ?? "public";
  const media = mediaOriginFromUrl(o.mediaOrigin);
  const directives: string[] = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    ...(surface === "admin" ? ["style-src-elem 'self' 'unsafe-inline'", "style-src-attr 'none'"] : []),
    ["img-src 'self'", media, "data:"].filter(Boolean).join(" "),
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (o.secure ?? true) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

const HSTS = "max-age=31536000; includeSubDomains"; // no `preload`: see docs/security-checklist.md
const PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), payment=()";

/**
 * Return a copy of `res` with the security headers applied. Always a new Response: headers on
 * responses from `ASSETS.fetch`, `fetch` and `Response.redirect()` can be immutable, and
 * `new Response(body, res)` is the Workers idiom that copies status, statusText, headers and
 * `webSocket` (101) while streaming the body untouched (null-body statuses 101/204/205/304 have a
 * null body already).
 *
 * Policy for what a handler already set:
 *  - `Content-Security-Policy`: ours is always applied. A handler's own policy is kept too, as a
 *    second comma-separated policy; browsers enforce every policy, so a handler can only tighten
 *    the result, never loosen it.
 *  - everything else (HSTS, nosniff, Referrer-Policy, X-Frame-Options, Permissions-Policy, COOP):
 *    set only when absent, so a handler can choose a stricter or deliberate value.
 *  - `Cache-Control`, `X-Robots-Tag` and all other headers are never touched.
 *  - `Server` and `X-Powered-By` are removed when present.
 */
export function withSecurityHeaders(res: Response, o: SecurityHeaderOptions): Response {
  const out = new Response(res.body, res);
  const h = out.headers;
  const secure = o.secure ?? true;

  const ours = o.transformCsp ? o.transformCsp(buildCsp(o)) : buildCsp(o);
  const theirs = h.get("Content-Security-Policy");
  h.set("Content-Security-Policy", theirs ? `${theirs}, ${ours}` : ours);

  const setIfAbsent = (name: string, value: string) => {
    if (!h.has(name)) h.set(name, value);
  };
  if (secure) setIfAbsent("Strict-Transport-Security", HSTS);
  setIfAbsent("X-Content-Type-Options", "nosniff");
  setIfAbsent("Referrer-Policy", "strict-origin-when-cross-origin");
  setIfAbsent("X-Frame-Options", "DENY");
  setIfAbsent("Permissions-Policy", PERMISSIONS_POLICY);
  setIfAbsent("Cross-Origin-Opener-Policy", "same-origin");

  h.delete("Server");
  h.delete("X-Powered-By");
  return out;
}
