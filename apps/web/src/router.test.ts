import { describe, expect, it, vi } from "vitest";
import type { Env } from "@sbi/api/env";
import { createApi } from "@sbi/api";
import { routeRequest, type Deps } from "./router";

const ADMIN_INDEX = '<html><body><div id="root">Admin</div></body></html>';

function setup(extraEnv: Record<string, unknown> = {}) {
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
  const env = { ASSETS: { fetch: assets }, ...extraEnv } as unknown as Env;
  const ctx = {} as ExecutionContext;
  const call = (path: string, origin = "http://localhost") => routeRequest(new Request(`${origin}${path}`), env, ctx, deps);
  return { api, astro, assets, call, deps, env, ctx };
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

describe("routeRequest security headers", () => {
  const parse = (res: Response) =>
    new Map((res.headers.get("Content-Security-Policy") ?? "").split(";").map((p) => p.trim().split(/\s+/)).map(([n, ...v]) => [n, v] as const));

  it("wraps api, admin assets, admin fallback, 404, redirect and astro responses alike", async () => {
    const { call } = setup();
    for (const path of ["/api/health", "/admin/", "/admin/layanan/3", "/admin/assets/app.js", "/admin/assets/missing.js", "/admin/index.html", "/", "/en/"]) {
      const res = await call(path);
      expect(res.headers.get("Content-Security-Policy"), path).toContain("frame-ancestors 'none'");
      expect(res.headers.get("X-Content-Type-Options"), path).toBe("nosniff");
      expect(res.headers.get("Referrer-Policy"), path).toBe("strict-origin-when-cross-origin");
      expect(res.headers.get("X-Frame-Options"), path).toBe("DENY");
    }
  });

  it("keeps the redirect status and Location while adding headers", async () => {
    const { call } = setup();
    const res = await call("/admin/index.html");
    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toBe("/admin/");
  });

  it("api 404 keeps its JSON body and gets headers", async () => {
    const { astro, assets } = setup();
    const res = await routeRequest(
      new Request("http://localhost/api/nope"),
      { ASSETS: { fetch: assets } } as unknown as Env,
      {} as ExecutionContext,
      { api: createApi(), astro },
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found" } });
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("only /admin gets the admin policy (inline <style> elements); api and pages stay strict", async () => {
    const { call } = setup();
    expect(parse(await call("/admin/")).get("style-src-elem")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(parse(await call("/admin")).get("style-src-elem")).toEqual(["'self'", "'unsafe-inline'"]);
    for (const path of ["/", "/en/", "/api/health", "/administrator"]) {
      const policy = parse(await call(path));
      expect(policy.has("style-src-elem"), path).toBe(false);
      expect(policy.get("style-src"), path).toEqual(["'self'"]);
    }
  });

  it("uses the origin of MEDIA_BASE_URL for img-src, and nothing when it is unset or malformed", async () => {
    expect(parse(await setup({ MEDIA_BASE_URL: "https://media.example.com/" }).call("/")).get("img-src")).toEqual(["'self'", "https://media.example.com", "data:"]);
    expect(parse(await setup({ MEDIA_BASE_URL: "" }).call("/")).get("img-src")).toEqual(["'self'", "data:"]);
    expect(parse(await setup().call("/")).get("img-src")).toEqual(["'self'", "data:"]);
    const hostile = parse(await setup({ MEDIA_BASE_URL: "https://x.com; script-src *" }).call("/"));
    expect(hostile.get("img-src")).toEqual(["'self'", "data:"]);
    expect(hostile.get("script-src")).toEqual(["'self'"]);
  });

  it("sends HSTS and upgrade-insecure-requests over https only", async () => {
    const { call } = setup();
    const https = await call("/", "https://srikandibatanghari.co.id");
    expect(https.headers.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");
    expect(parse(https).has("upgrade-insecure-requests")).toBe(true);
    const http = await call("/", "http://localhost:4321");
    expect(http.headers.has("Strict-Transport-Security")).toBe(false);
    expect(parse(http).has("upgrade-insecure-requests")).toBe(false);
  });

  it("does not overwrite the Cache-Control a handler set", async () => {
    const { api, call } = setup();
    api.mockImplementation(() => new Response("x", { headers: { "Cache-Control": "no-store" } }));
    expect((await call("/api/x")).headers.get("Cache-Control")).toBe("no-store");
  });

  it("turns a thrown handler error into a 500 with headers, without leaking the message", async () => {
    const { astro, call } = setup();
    astro.mockImplementation(async () => {
      throw new Error("db password=hunter2");
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call("/");
    expect(res.status).toBe(500);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await res.text()).not.toContain("hunter2");
    expect(JSON.stringify(log.mock.calls)).not.toContain("hunter2");
    log.mockRestore();
  });
});
