import { describe, expect, it, vi } from "vitest";
import type { Env } from "@sbi/api/env";
import { createApi } from "@sbi/api";
import { routeRequest, type Deps } from "./router";

const ADMIN_INDEX = '<html><body><div id="root">Admin</div></body></html>';

function setup() {
  const api = vi.fn(() => new Response("api"));
  const astro = vi.fn(async () => new Response("astro"));
  const deps: Deps = { api: { fetch: api }, astro };
  // Stub ASSETS meniru Workers Static Assets (html_handling auto-trailing-slash):
  // /admin/ menyajikan index.html, sedangkan /admin/index.html dialihkan (307) ke /admin/.
  const assets = vi.fn(async (input: Request | string | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
    if (url.pathname === "/admin/") {
      return new Response(ADMIN_INDEX, { headers: { "content-type": "text/html" } });
    }
    if (url.pathname === "/admin/index.html") {
      return new Response(null, { status: 307, headers: { location: "/admin/" } });
    }
    if (url.pathname === "/admin/assets/app.js") return new Response("console.log(1)");
    return new Response("Not Found", { status: 404 });
  });
  const env = { ASSETS: { fetch: assets } } as unknown as Env;
  const ctx = {} as ExecutionContext;
  const call = (path: string) => routeRequest(new Request(`http://localhost${path}`), env, ctx, deps);
  return { api, astro, assets, call };
}

describe("routeRequest", () => {
  it("routes /api/health to api", async () => {
    const { api, astro, call } = setup();
    expect(await (await call("/api/health")).text()).toBe("api");
    expect(api).toHaveBeenCalledTimes(1);
    expect(astro).not.toHaveBeenCalled();
  });

  it("routes /api (tanpa sub-path) to api", async () => {
    const { api, astro, call } = setup();
    expect(await (await call("/api")).text()).toBe("api");
    expect(api).toHaveBeenCalledTimes(1);
    expect(astro).not.toHaveBeenCalled();
  });

  it("routes / to astro", async () => {
    const { api, astro, call } = setup();
    expect(await (await call("/")).text()).toBe("astro");
    expect(astro).toHaveBeenCalledTimes(1);
    expect(api).not.toHaveBeenCalled();
  });

  it("admin deep link falls back to index.html", async () => {
    const { astro, call } = setup();
    const res = await call("/admin/layanan/3");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('id="root"');
    expect(astro).not.toHaveBeenCalled();
  });

  it("admin missing asset stays 404", async () => {
    const { call } = setup();
    const res = await call("/admin/assets/missing.js");
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain('id="root"');
  });

  it("public path unaffected", async () => {
    const { astro, assets, call } = setup();
    expect(await (await call("/tentang")).text()).toBe("astro");
    expect(astro).toHaveBeenCalledTimes(1);
    expect(assets).not.toHaveBeenCalled();
  });

  it("path starting with /admin but not under it goes to astro", async () => {
    const { astro, assets, call } = setup();
    expect(await (await call("/administrator")).text()).toBe("astro");
    expect(astro).toHaveBeenCalledTimes(1);
    expect(assets).not.toHaveBeenCalled();
  });

  it("unknown api path returns json 404", async () => {
    const { astro, assets } = setup();
    const deps: Deps = { api: createApi(), astro };
    const res = await routeRequest(
      new Request("http://localhost/api/nope"),
      { ASSETS: { fetch: assets } } as unknown as Env,
      {} as ExecutionContext,
      deps,
    );
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.json()).toEqual({ error: { code: "not_found" } });
  });
});
