import { describe, expect, it } from "vitest";
import { applyHostPolicy, withHostHeaders } from "./host-policy";

const env = { APP_ORIGIN: "https://srikandibatanghari.co.id" };

describe("applyHostPolicy", () => {
  it("www host redirects 301 preserving path and query", () => {
    const res = applyHostPolicy(new Request("https://www.srikandibatanghari.co.id/layanan?a=1"), env);
    expect(res).not.toBeNull();
    expect(res!.status).toBe(301);
    expect(res!.headers.get("Location")).toBe("https://srikandibatanghari.co.id/layanan?a=1");
  });

  it("www redirect keeps the root, a trailing slash, the English prefix and a multi-parameter query", () => {
    const loc = (url: string) => applyHostPolicy(new Request(url), env)!.headers.get("Location");
    expect(loc("https://www.srikandibatanghari.co.id/")).toBe("https://srikandibatanghari.co.id/");
    expect(loc("https://www.srikandibatanghari.co.id/en/layanan/")).toBe("https://srikandibatanghari.co.id/en/layanan/");
    expect(loc("https://www.srikandibatanghari.co.id/en/?a=1&b=x%20y")).toBe("https://srikandibatanghari.co.id/en/?a=1&b=x%20y");
  });

  it("www redirect is always https, even if the request arrived over http, and ignores APP_ORIGIN", () => {
    const res = applyHostPolicy(new Request("http://www.srikandibatanghari.co.id/kontak"), { APP_ORIGIN: "https://elsewhere.workers.dev" });
    expect(res!.headers.get("Location")).toBe("https://srikandibatanghari.co.id/kontak");
  });

  it("www host matching is case-insensitive via URL parsing and exact (no look-alike hosts)", () => {
    expect(applyHostPolicy(new Request("https://WWW.SRIKANDIBATANGHARI.CO.ID/x"), env)?.status).toBe(301);
    expect(applyHostPolicy(new Request("https://www.srikandibatanghari.co.id.evil.com/x"), env)).toBeNull();
    expect(applyHostPolicy(new Request("https://notwww.srikandibatanghari.co.id/x"), env)).toBeNull();
  });

  it("www host with a trailing dot, uppercase or an explicit port still redirects to the apex", () => {
    const loc = (url: string) => applyHostPolicy(new Request(url), env)?.headers.get("Location");
    expect(loc("https://www.srikandibatanghari.co.id./layanan?a=1")).toBe("https://srikandibatanghari.co.id/layanan?a=1");
    expect(loc("https://WWW.SRIKANDIBATANGHARI.CO.ID./x")).toBe("https://srikandibatanghari.co.id/x");
    expect(loc("https://www.srikandibatanghari.co.id:443/x")).toBe("https://srikandibatanghari.co.id/x");
    expect(loc("https://www.srikandibatanghari.co.id:8443/x")).toBe("https://srikandibatanghari.co.id/x");
    expect(loc("https://www.srikandibatanghari.co.id.:8443/x")).toBe("https://srikandibatanghari.co.id/x");
  });

  it("apex host (also with trailing dot, uppercase, port) and look-alikes with a trailing dot pass through", () => {
    for (const url of [
      "https://srikandibatanghari.co.id./",
      "https://SRIKANDIBATANGHARI.CO.ID/",
      "https://srikandibatanghari.co.id:8443/",
      "https://www.srikandibatanghari.co.id.evil.com./x",
    ]) {
      expect(applyHostPolicy(new Request(url), env), url).toBeNull();
    }
  });

  it("apex host passes through", () => {
    expect(applyHostPolicy(new Request("https://srikandibatanghari.co.id/layanan?a=1"), env)).toBeNull();
  });

  it("workers.dev and localhost pass through", () => {
    expect(applyHostPolicy(new Request("https://sbi-poc.example.workers.dev/"), env)).toBeNull();
    expect(applyHostPolicy(new Request("http://localhost:4321/"), env)).toBeNull();
  });
});

describe("applyHostPolicy: old /en addresses", () => {
  const loc = (url: string) => applyHostPolicy(new Request(url), env)?.headers.get("Location");

  it("redirects 301 to the same page without the prefix, keeping the query", () => {
    expect(applyHostPolicy(new Request("https://srikandibatanghari.co.id/en/"), env)?.status).toBe(301);
    expect(loc("https://srikandibatanghari.co.id/en")).toBe("https://srikandibatanghari.co.id/");
    expect(loc("https://srikandibatanghari.co.id/en/")).toBe("https://srikandibatanghari.co.id/");
    expect(loc("https://srikandibatanghari.co.id/en/kontak")).toBe("https://srikandibatanghari.co.id/kontak");
    expect(loc("https://srikandibatanghari.co.id/en/layanan/x?preview=1")).toBe("https://srikandibatanghari.co.id/layanan/x?preview=1");
    expect(loc("http://localhost:8787/en/armada")).toBe("http://localhost:8787/armada");
  });

  it("never redirects to another host, and leaves look-alike paths alone", () => {
    expect(loc("https://srikandibatanghari.co.id/en//evil.com/x")).toBe("https://srikandibatanghari.co.id//evil.com/x");
    for (const path of ["/energi", "/id/en", "/id/"]) {
      expect(applyHostPolicy(new Request(`https://srikandibatanghari.co.id${path}`), env), path).toBeNull();
    }
  });
});

describe("withHostHeaders", () => {
  it("workers.dev host adds X-Robots-Tag noindex", () => {
    const res = withHostHeaders(new Request("https://sbi-poc.example.workers.dev/"), new Response("ok"));
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("custom domain has no X-Robots-Tag", () => {
    for (const host of ["https://srikandibatanghari.co.id/", "https://www.srikandibatanghari.co.id/"]) {
      const res = withHostHeaders(new Request(host), new Response("ok"));
      expect(res.headers.has("X-Robots-Tag"), host).toBe(false);
    }
  });

  it("workers.dev host with a trailing dot, uppercase or an explicit port still gets noindex", () => {
    for (const url of ["https://x.workers.dev./", "https://X.WORKERS.DEV/", "https://x.workers.dev:8443/", "https://x.workers.dev.:8443/p?q=1"]) {
      const res = withHostHeaders(new Request(url), new Response("ok"));
      expect(res.headers.get("X-Robots-Tag"), url).toBe("noindex");
    }
  });

  it("custom domain with a trailing dot, uppercase or a port gets no X-Robots-Tag", () => {
    for (const url of ["https://srikandibatanghari.co.id./", "https://SRIKANDIBATANGHARI.CO.ID/", "https://srikandibatanghari.co.id:8443/", "https://workers.dev.evil.com./"]) {
      expect(withHostHeaders(new Request(url), new Response("ok")).headers.has("X-Robots-Tag"), url).toBe(false);
    }
  });

  it("does not match look-alike hosts and leaves localhost alone", () => {
    for (const url of ["https://workers.dev.evil.com/", "https://evilworkers.dev/", "http://localhost:8787/"]) {
      expect(withHostHeaders(new Request(url), new Response("ok")).headers.has("X-Robots-Tag"), url).toBe(false);
    }
  });

  it("keeps status, body and other headers, and works on an immutable-header response", async () => {
    const redirect = Response.redirect("https://x.workers.dev/b", 302);
    const res = withHostHeaders(new Request("https://x.workers.dev/a"), redirect);
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("https://x.workers.dev/b");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");

    const page = new Response("hello", { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "text/html" } });
    const out = withHostHeaders(new Request("https://x.workers.dev/"), page);
    expect(out.status).toBe(404);
    expect(out.headers.get("Cache-Control")).toBe("no-store");
    expect(await out.text()).toBe("hello");
  });

  it("replaces a weaker X-Robots-Tag a handler set", () => {
    const res = withHostHeaders(new Request("https://x.workers.dev/"), new Response("ok", { headers: { "X-Robots-Tag": "all" } }));
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
  });
});
