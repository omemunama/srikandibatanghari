import type { Env } from "@sbi/api/env";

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

export function routeRequest(r: Request, e: Env, c: ExecutionContext, d: Deps): Promise<Response> {
  const { pathname } = new URL(r.url);
  if (isApiPath(pathname)) return Promise.resolve(d.api.fetch(r, e, c));
  if (isAdminPath(pathname)) return serveAdmin(r, e);
  return d.astro(r, e, c);
}
