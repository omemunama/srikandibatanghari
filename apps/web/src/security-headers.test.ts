import { describe, expect, it } from "vitest";
import gitignore from "../../../.gitignore?raw";
import { buildCsp, mediaOriginFromUrl, withSecurityHeaders } from "./security-headers";
import { relaxCspForDev } from "./security-headers-dev";

const MEDIA = "https://media.example.com";

/** Parse a CSP into directive -> sources, so each directive is asserted exactly. */
function parseCsp(value: string | null): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const part of (value ?? "").split(";")) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (name) {
      // A directive may appear once; a repeat would be ignored by browsers, so it is a bug here.
      expect(out.has(name), `duplicate directive ${name}`).toBe(false);
      out.set(name, sources);
    }
  }
  return out;
}

const csp = (res: Response) => parseCsp(res.headers.get("Content-Security-Policy"));
const wrap = (res: Response, o: Partial<Parameters<typeof withSecurityHeaders>[1]> = {}) =>
  withSecurityHeaders(res, { mediaOrigin: MEDIA, ...o });

describe("withSecurityHeaders", () => {
  it("adds Content-Security-Policy with frame-ancestors 'none', base-uri 'self', form-action 'self'", () => {
    const policy = csp(wrap(new Response("ok")));
    expect(policy.get("frame-ancestors")).toEqual(["'none'"]);
    expect(policy.get("base-uri")).toEqual(["'self'"]);
    expect(policy.get("form-action")).toEqual(["'self'"]);
  });

  it("img-src allows self, the media origin and data:", () => {
    const policy = csp(wrap(new Response("ok")));
    expect(policy.get("img-src")).toEqual(["'self'", MEDIA, "data:"]);
  });

  it("img-src is just self and data: when there is no media origin", () => {
    expect(csp(wrap(new Response("ok"), { mediaOrigin: "" })).get("img-src")).toEqual(["'self'", "data:"]);
  });

  it("the rest of the public policy is exact: external scripts and styles only, no eval, no third parties", () => {
    const policy = csp(wrap(new Response("ok")));
    expect(Object.fromEntries(policy)).toEqual({
      "default-src": ["'self'"],
      "script-src": ["'self'"],
      "style-src": ["'self'"],
      "img-src": ["'self'", MEDIA, "data:"],
      "font-src": ["'self'"],
      "connect-src": ["'self'"],
      "object-src": ["'none'"],
      "frame-src": ["'none'"],
      "base-uri": ["'self'"],
      "form-action": ["'self'"],
      "frame-ancestors": ["'none'"],
      "upgrade-insecure-requests": [],
    });
    const raw = wrap(new Response("ok")).headers.get("Content-Security-Policy")!;
    expect(raw).not.toContain("unsafe-eval");
    expect(raw).not.toContain("unsafe-inline");
    expect(raw).not.toContain("report-uri");
  });

  it("the admin policy differs only by allowing inline <style> elements (Tiptap), never inline attributes", () => {
    const pub = csp(wrap(new Response("ok")));
    const admin = csp(wrap(new Response("ok"), { surface: "admin" }));
    expect(admin.get("script-src")).toEqual(["'self'"]);
    expect(admin.get("style-src")).toEqual(["'self'"]);
    expect(admin.get("style-src-elem")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(admin.get("style-src-attr")).toEqual(["'none'"]);
    for (const k of ["style-src-elem", "style-src-attr"]) admin.delete(k);
    expect(admin).toEqual(pub);
  });

  it("adds X-Content-Type-Options nosniff", () => {
    expect(wrap(new Response("ok")).headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("adds Referrer-Policy strict-origin-when-cross-origin", () => {
    expect(wrap(new Response("ok")).headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("adds the remaining baseline headers", () => {
    const h = wrap(new Response("ok")).headers;
    expect(h.get("Strict-Transport-Security")).toBe("max-age=31536000; includeSubDomains");
    expect(h.get("Strict-Transport-Security")).not.toContain("preload");
    expect(h.get("X-Frame-Options")).toBe("DENY");
    expect(h.get("Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=(), payment=()");
    expect(h.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
  });

  it("sends neither HSTS nor upgrade-insecure-requests over plain http (local dev)", () => {
    const res = wrap(new Response("ok"), { secure: false });
    expect(res.headers.has("Strict-Transport-Security")).toBe(false);
    expect(csp(res).has("upgrade-insecure-requests")).toBe(false);
    expect(csp(res).get("frame-ancestors")).toEqual(["'none'"]);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("does not overwrite an existing Cache-Control", () => {
    const res = wrap(new Response("ok", { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } }));
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("does not add a Cache-Control of its own", () => {
    expect(wrap(new Response("ok")).headers.has("Cache-Control")).toBe(false);
  });

  it("keeps a handler's own non-CSP security headers", () => {
    const res = wrap(
      new Response("ok", {
        headers: { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "SAMEORIGIN", "Permissions-Policy": "camera=()" },
      }),
    );
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(res.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(res.headers.get("Permissions-Policy")).toBe("camera=()");
  });

  it("a handler's CSP can only tighten ours: both policies are sent", () => {
    const res = wrap(new Response("ok", { headers: { "Content-Security-Policy": "default-src 'none'" } }));
    const value = res.headers.get("Content-Security-Policy")!;
    const [theirs, ...ours] = value.split(", ");
    expect(theirs).toBe("default-src 'none'");
    expect(ours.join(", ")).toBe(buildCsp({ mediaOrigin: MEDIA }));
  });

  it("removes Server and X-Powered-By", () => {
    const res = wrap(new Response("ok", { headers: { Server: "nginx", "X-Powered-By": "Express" } }));
    expect(res.headers.has("Server")).toBe(false);
    expect(res.headers.has("X-Powered-By")).toBe(false);
  });

  it("keeps status, statusText, body and other headers", async () => {
    const res = wrap(new Response("<p>x</p>", { status: 404, statusText: "Nope", headers: { "Content-Type": "text/html", "Set-Cookie": "a=1; Path=/" } }));
    expect(res.status).toBe(404);
    expect(res.statusText).toBe("Nope");
    expect(res.headers.get("Content-Type")).toBe("text/html");
    expect(res.headers.get("Set-Cookie")).toBe("a=1; Path=/");
    expect(await res.text()).toBe("<p>x</p>");
  });

  it("works on responses with immutable headers (redirect) and keeps Location", () => {
    const redirect = Response.redirect("https://example.com/next", 302);
    expect(() => redirect.headers.set("X-Test", "1")).toThrow();
    const res = wrap(redirect);
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("https://example.com/next");
    expect(csp(res).get("frame-ancestors")).toEqual(["'none'"]);
  });

  it("works on null-body statuses (204, 304) and keeps the body null", () => {
    for (const status of [204, 304]) {
      const res = wrap(new Response(null, { status }));
      expect(res.status).toBe(status);
      expect(res.body).toBeNull();
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    }
  });

  it("keeps the webSocket of a 101 upgrade response", () => {
    const pair = new WebSocketPair();
    const res = wrap(new Response(null, { status: 101, webSocket: pair[0] }));
    expect(res.status).toBe(101);
    expect((res as Response & { webSocket: WebSocket | null }).webSocket).toBe(pair[0]);
  });

  it("does not mutate the input response", () => {
    const input = new Response("ok");
    wrap(input);
    expect(input.headers.has("Content-Security-Policy")).toBe(false);
  });
});

describe("mediaOriginFromUrl", () => {
  it("returns only the origin of a valid https URL", () => {
    expect(mediaOriginFromUrl("https://media.example.com")).toBe(MEDIA);
    expect(mediaOriginFromUrl("https://media.example.com/")).toBe(MEDIA);
    expect(mediaOriginFromUrl("  https://media.example.com/some/path?x=1#h  ")).toBe(MEDIA);
    expect(mediaOriginFromUrl("https://media.example.com:8443/a")).toBe("https://media.example.com:8443");
    expect(mediaOriginFromUrl("https://media.example.com:443/a")).toBe(MEDIA);
  });

  it("returns empty for unset, blank, malformed, non-https or credentialed values", () => {
    for (const bad of [undefined, null, "", "   ", "not a url", "media.example.com", "http://media.example.com", "ftp://x.example.com", "javascript:alert(1)", "data:text/html,x", "https://u:p@media.example.com", "https://"]) {
      expect(mediaOriginFromUrl(bad), String(bad)).toBe("");
    }
  });

  it("cannot be used to inject CSP directives", () => {
    const hostile = [
      "https://media.example.com; script-src *",
      "https://media.example.com;script-src",
      "https://a.com;x",
      "https://a.com,https://evil.com",
      "https://a.com'",
      "https://a.com\nscript-src *",
      "https://a.com\" onerror=\"x",
      "https://*.example.com",
    ];
    for (const raw of hostile) {
      const origin = mediaOriginFromUrl(raw);
      expect(origin, raw).not.toMatch(/[;,'"\s*]/);
      const policy = csp(wrap(new Response("ok"), { mediaOrigin: raw }));
      expect(policy.get("script-src"), raw).toEqual(["'self'"]);
      expect(policy.get("img-src"), raw).not.toContain("*");
      expect(policy.get("img-src")!.length, raw).toBeLessThanOrEqual(3);
    }
  });

  it("withSecurityHeaders ignores a hostile mediaOrigin", () => {
    const policy = csp(wrap(new Response("ok"), { mediaOrigin: "https://x.com; script-src *" }));
    expect(policy.get("img-src")).toEqual(["'self'", "data:"]);
    expect(policy.get("script-src")).toEqual(["'self'"]);
  });
});

describe("repository hygiene", () => {
  it(".gitignore contains .dev.vars", () => {
    const lines = gitignore.split(/\r?\n/).map((l) => l.trim());
    expect(lines).toContain(".dev.vars");
  });

  it(".gitignore also covers per-environment .dev.vars.* but keeps the committed example", () => {
    const lines = gitignore.split(/\r?\n/).map((l) => l.trim());
    expect(lines).toContain(".dev.vars.*");
    expect(lines).toContain("!.dev.vars.example");
    expect(lines.indexOf("!.dev.vars.example")).toBeGreaterThan(lines.indexOf(".dev.vars.*"));
  });
});

describe("production CSP invariant (Task 24: dev relaxation must never leak into the strict policy)", () => {
  // Every combination a deployment can produce: both surfaces, https or http (wrangler dev),
  // with and without a media origin, and a hostile one.
  const combos = (["public", "admin"] as const).flatMap((surface) =>
    [true, false].flatMap((secure) =>
      [MEDIA, "", "https://x.com; script-src *"].map((mediaOrigin) => ({ surface, secure, mediaOrigin })),
    ),
  );

  it("never contains unsafe-eval, ws:/wss: or a wildcard, whatever the options", () => {
    for (const o of combos) {
      const raw = buildCsp(o);
      expect(raw, JSON.stringify(o)).not.toContain("unsafe-eval");
      expect(raw, JSON.stringify(o)).not.toMatch(/\bwss?:/);
      expect(raw, JSON.stringify(o)).not.toMatch(/\*/);
    }
  });

  it("script-src and style-src are exactly 'self' on both surfaces; 'unsafe-inline' exists only as the admin style-src-elem", () => {
    for (const o of combos) {
      const policy = parseCsp(buildCsp(o));
      expect(policy.get("script-src"), JSON.stringify(o)).toEqual(["'self'"]);
      expect(policy.get("style-src"), JSON.stringify(o)).toEqual(["'self'"]);
      expect(policy.get("connect-src"), JSON.stringify(o)).toEqual(["'self'"]);
      const inline = [...policy].filter(([, sources]) => sources.includes("'unsafe-inline'")).map(([name]) => name);
      expect(inline, JSON.stringify(o)).toEqual(o.surface === "admin" ? ["style-src-elem"] : []);
    }
  });

  it("withSecurityHeaders without a dev hook is the strict policy (what the built worker always does)", () => {
    for (const o of combos) {
      expect(wrap(new Response("ok"), o).headers.get("Content-Security-Policy")).toBe(buildCsp(o));
    }
  });
});

describe("relaxCspForDev (astro dev only)", () => {
  const strict = buildCsp({ mediaOrigin: "", secure: false });
  const dev = parseCsp(relaxCspForDev(strict));

  it("lets Vite's inline <style> and <script> run, and the HMR websocket connect to localhost only", () => {
    expect(dev.get("script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(dev.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(dev.get("connect-src")).toEqual(["'self'", "ws://localhost:*", "ws://127.0.0.1:*"]);
  });

  it("changes nothing else, and never adds unsafe-eval, a bare ws:/wss:, or a wildcard host", () => {
    const base = parseCsp(strict);
    for (const k of ["script-src", "style-src", "connect-src"]) {
      dev.delete(k);
      base.delete(k);
    }
    expect(dev).toEqual(base);
    const raw = relaxCspForDev(strict);
    expect(raw).not.toContain("unsafe-eval");
    expect(raw).not.toMatch(/\bwss?: /);
    expect(raw).not.toMatch(/\bwss?:;/);
    expect(raw).not.toMatch(/ \* /);
  });

  it("keeps the admin's style-src-elem exception and style-src-attr 'none' as they are", () => {
    const admin = parseCsp(relaxCspForDev(buildCsp({ mediaOrigin: "", secure: false, surface: "admin" })));
    expect(admin.get("style-src-elem")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(admin.get("style-src-attr")).toEqual(["'none'"]);
  });

  it("drops upgrade-insecure-requests, which would break http://localhost subresources", () => {
    expect(relaxCspForDev(buildCsp({ mediaOrigin: "" }))).not.toContain("upgrade-insecure-requests");
  });

  it("through withSecurityHeaders, the hook replaces the strict policy on the response", () => {
    const res = wrap(new Response("ok"), { secure: false, transformCsp: relaxCspForDev });
    expect(csp(res).get("script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(csp(res).get("frame-ancestors")).toEqual(["'none'"]);
  });
});
