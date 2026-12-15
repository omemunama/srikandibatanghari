import type { Env } from "@sbi/api/env";
import { applyHostPolicy, withHostHeaders } from "./host-policy";
import { mediaOriginFromUrl, withSecurityHeaders } from "./security-headers";

export type Deps = {
  api: { fetch(r: Request, e: Env, c: ExecutionContext): Response | Promise<Response> };
  astro: (r: Request, e: Env, c: ExecutionContext) => Promise<Response>;
  /** CSP rewrite hook for `astro dev` only (worker.ts passes it under import.meta.env.DEV). */
  transformCsp?: (csp: string) => string;
};

function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

function hasFileExtension(pathname: string): boolean {
  const last = pathname.split("/").pop() ?? "";
  return last.includes(".");
}

// Workers Static Assets mengalihkan /admin/index.html (307) ke /admin/, jadi
// fallback meminta /admin/ yang menyajikan /admin/index.html secara langsung.
const ADMIN_INDEX = "/admin/";

async function serveAdmin(r: Request, e: Env): Promise<Response> {
  const res = await e.ASSETS.fetch(r);
  const { pathname, origin } = new URL(r.url);
  // Fallback SPA hanya untuk GET/HEAD pada rute tanpa ekstensi; aset hilang, dan metode lain,
  // tetap 404 (POST ke rute admin tak dikenal tidak boleh dijawab dengan HTML SPA).
  if (res.status === 404 && (r.method === "GET" || r.method === "HEAD") && !hasFileExtension(pathname)) {
    return e.ASSETS.fetch(new Request(new URL(ADMIN_INDEX, origin), r));
  }
  return res;
}

async function dispatch(r: Request, e: Env, c: ExecutionContext, d: Deps): Promise<Response> {
  const { pathname } = new URL(r.url);
  if (isApiPath(pathname)) return d.api.fetch(r, e, c);
  if (isAdminPath(pathname)) return serveAdmin(r, e);
  return d.astro(r, e, c);
}

/**
 * Host policy first (`www` is redirected to the apex before any handler runs), then route the
 * request, tag `*.workers.dev` responses `noindex`, and last put the security headers on whatever
 * came back: the www redirect, api, /admin assets (404s and redirects included) and Astro pages
 * (error pages included). A handler that throws
 * becomes a plain 500 that carries the headers too; only the error name is logged, never the
 * message, because messages can echo request data such as a cookie.
 */
export async function routeRequest(r: Request, e: Env, c: ExecutionContext, d: Deps): Promise<Response> {
  const url = new URL(r.url);
  let res: Response;
  try {
    res = applyHostPolicy(r, e) ?? (await dispatch(r, e, c, d));
  } catch (err) {
    console.error("unhandled error in", url.pathname, err instanceof Error ? err.name : "error");
    res = new Response("Internal Server Error", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  const response = withSecurityHeaders(withHostHeaders(r, res), {
    mediaOrigin: mediaOriginFromUrl(e.MEDIA_BASE_URL),
    surface: isAdminPath(url.pathname) ? "admin" : "public",
    secure: url.protocol === "https:",
    transformCsp: d.transformCsp,
  });
  if (response.headers.get("Content-Type")?.toLowerCase().startsWith("text/html")) {
    if (isAdminPath(url.pathname)) response.headers.set("X-Robots-Tag", "noindex");
    // Content changes immediately on publish. Keep preview's stricter private directive.
    if (!response.headers.get("Cache-Control")?.includes("no-store")) {
      response.headers.set("Cache-Control", "no-store");
    }
  }
  if (e.PRE_RELEASE_NO_INDEX === "true") response.headers.set("X-Robots-Tag", "noindex");
  return response;
}
