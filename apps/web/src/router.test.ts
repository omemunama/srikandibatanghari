import { describe, expect, it, vi } from "vitest";
import type { Env } from "@sbi/api/env";
import { routeRequest, type Deps } from "./router";

function setup() {
  const api = vi.fn(() => new Response("api"));
  const astro = vi.fn(async () => new Response("astro"));
  const deps: Deps = { api: { fetch: api }, astro };
  const env = {} as Env;
  const ctx = {} as ExecutionContext;
  const call = (path: string) => routeRequest(new Request(`http://localhost${path}`), env, ctx, deps);
  return { api, astro, call };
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
});
