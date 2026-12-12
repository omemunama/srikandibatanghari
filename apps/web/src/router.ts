import type { Env } from "@sbi/api/env";

export type Deps = {
  api: { fetch(r: Request, e: Env, c: ExecutionContext): Response | Promise<Response> };
  astro: (r: Request, e: Env, c: ExecutionContext) => Promise<Response>;
};

function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

export function routeRequest(r: Request, e: Env, c: ExecutionContext, d: Deps): Promise<Response> {
  const { pathname } = new URL(r.url);
  if (isApiPath(pathname)) return Promise.resolve(d.api.fetch(r, e, c));
  return d.astro(r, e, c);
}
