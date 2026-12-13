import { describe, expect, it } from "vitest";
import type { Env } from "@sbi/api/env";
import { withDevDefaults } from "./dev-env";

const req = (url: string) => new Request(url);
const base = { DB: { tag: "db" }, MEDIA: { tag: "r2" } } as unknown as Env;

describe("withDevDefaults (astro dev only)", () => {
  it("fills a missing APP_ORIGIN from a loopback request, so /api/dev-media and the origin check work without .dev.vars", () => {
    expect(withDevDefaults(base, req("http://localhost:4321/")).APP_ORIGIN).toBe("http://localhost:4321");
    expect(withDevDefaults(base, req("http://127.0.0.1:4322/x?y=1")).APP_ORIGIN).toBe("http://127.0.0.1:4322");
  });

  it("keeps every other binding", () => {
    const out = withDevDefaults(base, req("http://localhost:4321/"));
    expect(out.DB).toBe(base.DB);
    expect(out.MEDIA).toBe(base.MEDIA);
  });

  it("never overrides a configured APP_ORIGIN (.dev.vars wins), blank counts as missing", () => {
    const set = { ...base, APP_ORIGIN: "http://localhost:9999" } as Env;
    expect(withDevDefaults(set, req("http://localhost:4321/"))).toBe(set);
    const blank = { ...base, APP_ORIGIN: "  " } as Env;
    expect(withDevDefaults(blank, req("http://localhost:4321/")).APP_ORIGIN).toBe("http://localhost:4321");
  });

  it("never derives an origin from a non-loopback host, a LAN address or https", () => {
    for (const url of ["https://localhost/", "http://example.com/", "http://192.168.1.5:4321/", "http://localhost.evil.test/"]) {
      expect(withDevDefaults(base, req(url)), url).toBe(base);
    }
  });
});
