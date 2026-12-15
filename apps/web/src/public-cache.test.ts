import { describe, expect, it, vi } from "vitest";
import { cachedPublicPage } from "./public-cache";

function setup() {
  let revision = 1;
  const entries = new Map<string, Response>();
  const cache = {
    match: vi.fn(async (key: Request) => entries.get(key.url)?.clone()),
    put: vi.fn(async (key: Request, value: Response) => { entries.set(key.url, value.clone()); }),
  };
  const db = { prepare: vi.fn(() => ({ first: async () => revision })) };
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (promise: Promise<unknown>) => { pending.push(promise); } };
  const render = vi.fn(async () => new Response(`revision ${revision}`, { headers: { "Content-Type": "text/html" } }));
  const call = (url = "https://example.com/", init?: RequestInit) =>
    cachedPublicPage(new Request(url, init), { DB: db } as never, ctx, render, cache as never);
  return { call, cache, render, pending, setRevision: (n: number) => { revision = n; } };
}

describe("public HTML cache", () => {
  it("reuses a rendered page until the CMS audit revision advances", async () => {
    const s = setup();
    expect(await (await s.call()).text()).toBe("revision 1");
    await Promise.all(s.pending);
    expect(await (await s.call()).text()).toBe("revision 1");
    expect(s.render).toHaveBeenCalledTimes(1);
    s.setRevision(2);
    expect(await (await s.call()).text()).toBe("revision 2");
    expect(s.render).toHaveBeenCalledTimes(2);
  });

  it("never caches session, query, non-GET or private responses", async () => {
    const s = setup();
    await s.call("https://example.com/", { headers: { Cookie: "session=x" } });
    await s.call("https://example.com/", { headers: { Authorization: "Bearer x" } });
    await s.call("https://example.com/?preview=1");
    await s.call("https://example.com/", { method: "HEAD" });
    expect(s.cache.match).not.toHaveBeenCalled();
    expect(s.cache.put).not.toHaveBeenCalled();
    const privatePage = vi.fn(async () => new Response("draft", { headers: { "Content-Type": "text/html", "Cache-Control": "private, no-store" } }));
    await cachedPublicPage(new Request("https://example.com/"), { DB: { prepare: () => ({ first: async () => 1 }) } } as never,
      { waitUntil: () => undefined }, privatePage, s.cache as never);
    expect(s.cache.put).not.toHaveBeenCalled();
  });

  it("renders again when revision lookup fails rather than serving stale HTML", async () => {
    const s = setup();
    await s.call();
    await Promise.all(s.pending);
    s.cache.match.mockClear();
    const failedDb = { prepare: () => ({ first: async () => { throw new Error("D1 unavailable"); } }) };
    const fallback = vi.fn(async () => new Response("fresh", { headers: { "Content-Type": "text/html" } }));
    const res = await cachedPublicPage(new Request("https://example.com/"), { DB: failedDb } as never,
      { waitUntil: () => undefined }, fallback, s.cache as never);
    expect(await res.text()).toBe("fresh");
    expect(s.cache.match).not.toHaveBeenCalled();
  });
});
