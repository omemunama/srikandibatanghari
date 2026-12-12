import type { Env } from "@sbi/api/env";
import { mediaOriginFromUrl, withSecurityHeaders } from "./security-headers";

export type Deps = {
  api: { fetch(r: Request, e: Env, c: ExecutionContext): Response | Promise<Response> };
  astro: (r: Request, e: Env, c: ExecutionContext) => Promise<Response>;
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
  // Fallback SPA hanya untuk rute tanpa ekstensi; aset hilang tetap 404.
  if (res.status === 404 && !hasFileExtension(pathname)) {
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
 * Route the request, then put the security headers on whatever came back: api, /admin assets
 * (404s and redirects included) and Astro pages (error pages included). A handler that throws
 * becomes a plain 500 that carries the headers too; only the error name is logged, never the
 * message, because messages can echo request data such as a cookie.
 */
export async function routeRequest(r: Request, e: Env, c: ExecutionContext, d: Deps): Promise<Response> {
  const url = new URL(r.url);
  let res: Response;
  try {
    res = await dispatch(r, e, c, d);
  } catch (err) {
    console.error("unhandled error in", url.pathname, err instanceof Error ? err.name : "error");
    res = new Response("Internal Server Error", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  return withSecurityHeaders(res, {
    mediaOrigin: mediaOriginFromUrl(e.MEDIA_BASE_URL),
    surface: isAdminPath(url.pathname) ? "admin" : "public",
    secure: url.protocol === "https:",
  });
}
