import { env as workerEnv } from "cloudflare:workers";
import { createSession, sessionCookieName } from "@sbi/api/session";
import type { Env } from "@sbi/api/env";
import { getDb, schema } from "@sbi/core";
import { beforeEach, describe, expect, it } from "vitest";
import {
  applyPreviewHeaders,
  handlePublicRequest,
  getPublicService,
  getPublishedService,
  isPreviewRequest,
  notFoundResponse,
  type PublicLocals,
} from "./preview";

const ORIGIN = "http://localhost:4321";
const NAME = sessionCookieName(false);
const db = () => getDb(workerEnv.DB);

function testEnv(over: Partial<Env> = {}): Env {
  return { DB: workerEnv.DB, APP_ORIGIN: ORIGIN, ADMIN_EMAILS: "admin@example.com", ...over } as Env;
}

function req(path: string, cookie?: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  if (cookie) headers.set("Cookie", cookie);
  return new Request(`${ORIGIN}${path}`, { ...init, headers });
}

async function adminCookie(email = "admin@example.com", now = Date.now()): Promise<string> {
  const { token } = await createSession(db(), email, now);
  return `${NAME}=${token}`;
}

async function seed() {
  const d = db();
  for (const [slug, status] of [["terbit", "published"], ["rahasia", "draft"]] as const) {
    const [row] = await d.insert(schema.service).values({ slug, status }).returning();
    await d.insert(schema.serviceTranslation).values({ entityId: row!.id, locale: "id", title: `T-${slug}` });
  }
  await d.insert(schema.fleetItem).values({ status: "draft", name: "F-draft", category: "barge" });
  await d.insert(schema.fleetItem).values({ status: "published", name: "F-pub", category: "barge" });
}

beforeEach(async () => {
  const d = db();
  await d.batch([
    d.delete(schema.adminSession),
    d.delete(schema.service),
    d.delete(schema.fleetItem),
  ]);
  await seed();
});

const slugs = async (r: Request, e = testEnv()) => {
  const { service, preview } = await getPublicService(r, e);
  return { preview, slugs: (await service.listServices("id")).map((s) => s.slug), fleet: (await service.listFleet("id")).map((f) => f.name) };
};

/** What a page does behind the middleware: 404 when the slug is unknown, else render. */
async function detailRoute(r: Request, slug: string, locale: "id" | "en", e = testEnv()): Promise<Response> {
  const context = { request: r, locals: {} as Partial<PublicLocals> };
  return handlePublicRequest(context, e, async () => {
    const view = await context.locals.service!.getService(slug, locale);
    if (!view) return notFoundResponse(context.locals.preview!);
    return new Response(view.title, { status: 200 });
  });
}

describe("preview", () => {
  it("preview=1 without session behaves as public", async () => {
    const out = await slugs(req("/?preview=1"));
    expect(out).toEqual({ preview: false, slugs: ["terbit"], fleet: ["F-pub"] });
    expect(await isPreviewRequest(req("/?preview=1"), testEnv())).toBe(false);
  });

  it("preview=1 with valid session includes drafts", async () => {
    const out = await slugs(req("/?preview=1", await adminCookie()));
    expect(out.preview).toBe(true);
    expect(out.slugs.sort()).toEqual(["rahasia", "terbit"]);
    expect(out.fleet.sort()).toEqual(["F-draft", "F-pub"]);
    expect(await isPreviewRequest(req("/en/?preview=1", await adminCookie()), testEnv())).toBe(true);
  });

  it("valid session without preview=1 still excludes drafts", async () => {
    const cookie = await adminCookie();
    for (const path of ["/", "/en/", "/?preview=0", "/?preview="]) {
      const out = await slugs(req(path, cookie));
      expect(out, path).toEqual({ preview: false, slugs: ["terbit"], fleet: ["F-pub"] });
    }
  });

  it("draft slug is 404 for public and 200 in preview", async () => {
    const cookie = await adminCookie();
    expect((await detailRoute(req("/layanan/rahasia"), "rahasia", "id")).status).toBe(404);
    expect((await detailRoute(req("/layanan/rahasia?preview=1"), "rahasia", "id")).status).toBe(404);
    // a valid session without ?preview=1 changes nothing
    expect((await detailRoute(req("/layanan/rahasia", cookie), "rahasia", "id")).status).toBe(404);
    const ok = await detailRoute(req("/layanan/rahasia?preview=1", cookie), "rahasia", "id");
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("T-rahasia");
    // the published item is 200 for everyone
    expect((await detailRoute(req("/layanan/terbit"), "terbit", "id")).status).toBe(200);
  });

  it("draft slug requested through the English route is 404 for public too", async () => {
    const cookie = await adminCookie();
    expect((await detailRoute(req("/en/services/rahasia"), "rahasia", "en")).status).toBe(404);
    expect((await detailRoute(req("/en/services/rahasia", cookie), "rahasia", "en")).status).toBe(404);
    expect((await detailRoute(req("/en/services/rahasia?preview=1", cookie), "rahasia", "en")).status).toBe(200);
  });

  it("preview responses set Cache-Control private, no-store and noindex", async () => {
    const cookie = await adminCookie();
    const res = await detailRoute(req("/layanan/rahasia?preview=1", cookie), "rahasia", "id");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(res.headers.has("Set-Cookie")).toBe(false);

    // A preview 404 (unknown slug) is private too.
    const miss = await detailRoute(req("/layanan/nope?preview=1", cookie), "nope", "id");
    expect(miss.status).toBe(404);
    expect(miss.headers.get("Cache-Control")).toBe("private, no-store");
    expect(miss.headers.get("X-Robots-Tag")).toBe("noindex");

    const h = new Headers({ "Cache-Control": "public, max-age=60" });
    applyPreviewHeaders(h);
    expect(h.get("Cache-Control")).toBe("private, no-store");
  });

  it("public responses never get the preview headers", async () => {
    for (const r of [req("/layanan/terbit"), req("/layanan/terbit?preview=1"), req("/layanan/terbit", await adminCookie())]) {
      const res = await detailRoute(r, "terbit", "id");
      expect(res.headers.has("Cache-Control")).toBe(false);
      expect(res.headers.has("X-Robots-Tag")).toBe(false);
    }
    const nf = notFoundResponse(false);
    expect(nf.status).toBe(404);
    expect(nf.headers.has("Cache-Control")).toBe(false);
    expect(nf.headers.has("X-Robots-Tag")).toBe(false);
  });
});

describe("notFoundResponse", () => {
  // Astro re-renders an empty-bodied 404 from a page as src/pages/404.astro (the themed page) and
  // merges this response's headers into it; a body would be sent as-is instead.
  it("has no body, so Astro renders the themed 404 page", () => {
    for (const preview of [false, true]) {
      const res = notFoundResponse(preview);
      expect(res.status).toBe(404);
      expect(res.body).toBeNull();
      expect(res.headers.has("Content-Type")).toBe(false);
    }
  });

  it("carries the preview headers only in preview", () => {
    const pre = notFoundResponse(true);
    expect(pre.headers.get("Cache-Control")).toBe("private, no-store");
    expect(pre.headers.get("X-Robots-Tag")).toBe("noindex");
    const pub = notFoundResponse(false);
    expect([...pub.headers.keys()]).toEqual([]);
  });
});

describe("handlePublicRequest", () => {
  it("sets locals, keeps the page response intact and overrides a public Cache-Control in preview", async () => {
    const cookie = await adminCookie();
    const context = { request: req("/?preview=1", cookie), locals: {} as Partial<PublicLocals> };
    const res = await handlePublicRequest(context, testEnv(), async () =>
      new Response("page", { status: 201, headers: { "Content-Type": "text/html", "Cache-Control": "public, max-age=600" } }),
    );
    expect(context.locals.preview).toBe(true);
    expect(context.locals.service).toBeDefined();
    expect(res.status).toBe(201);
    expect(await res.text()).toBe("page");
    expect(res.headers.get("Content-Type")).toBe("text/html");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("returns the very same response, untouched, when not in preview", async () => {
    const context = { request: req("/?preview=1"), locals: {} as Partial<PublicLocals> };
    const original = new Response("page");
    const res = await handlePublicRequest(context, testEnv(), async () => original);
    expect(context.locals.preview).toBe(false);
    expect(res).toBe(original);
  });
});

describe("sitemap and robots bypass preview", () => {
  it("getPublishedService never includes drafts", async () => {
    const service = getPublishedService(testEnv());
    expect((await service.listServices("id")).map((s) => s.slug)).toEqual(["terbit"]);
  });

  it.each(["/sitemap.xml", "/robots.txt", "/sitemap.xml/"])("%s: no session lookup, public service, no preview headers", async (path) => {
    const cookie = await adminCookie();
    const context = { request: req(`${path}?preview=1`, cookie), locals: {} as Partial<PublicLocals> };
    const original = new Response("file");
    const res = await handlePublicRequest(context, testEnv(), async () => original);
    expect(context.locals.preview).toBe(false);
    expect((await context.locals.service!.listServices("id")).map((s) => s.slug)).toEqual(["terbit"]);
    expect(res).toBe(original);
    expect(res.headers.has("X-Robots-Tag")).toBe(false);
  });

  it("other paths still honour preview", async () => {
    const context = { request: req("/sitemap.xml.html?preview=1", await adminCookie()), locals: {} as Partial<PublicLocals> };
    await handlePublicRequest(context, testEnv(), async () => new Response("x"));
    expect(context.locals.preview).toBe(true);
  });
});

describe("preview parsing is exact", () => {
  it.each([
    "/?preview=true",
    "/?preview=01",
    "/?preview=1x",
    "/?preview=%2031",
    "/?preview=%2531",
    "/?preview=%25%33%31",
    "/?PREVIEW=1",
    "/?Preview=1",
    "/?preview[]=1",
    "/?preview=1&preview=0",
    "/?preview=0&preview=1",
    "/?preview=1&preview=1",
    "/?preview",
    "/?preview=",
    "/?xpreview=1",
    "/?preview=1;preview=1",
  ])("%s with a valid session is not preview", async (path) => {
    const cookie = await adminCookie();
    expect(await isPreviewRequest(req(path, cookie), testEnv())).toBe(false);
    expect((await slugs(req(path, cookie))).slugs).toEqual(["terbit"]);
  });

  it("accepts ?preview=1 among other parameters and with a percent-encoded 1", async () => {
    const cookie = await adminCookie();
    expect(await isPreviewRequest(req("/?a=b&preview=1&c=d", cookie), testEnv())).toBe(true);
    expect(await isPreviewRequest(req("/?preview=%31", cookie), testEnv())).toBe(true);
    expect(await isPreviewRequest(req("/?preview=1#frag", cookie), testEnv())).toBe(true);
  });

  it("a client cannot ask for preview with a header", async () => {
    const cookie = await adminCookie();
    const r = req("/", cookie, { headers: { "X-Preview": "1", "X-Forwarded-Preview": "1", Preview: "1" } });
    expect(await isPreviewRequest(r, testEnv())).toBe(false);
  });

  it("HEAD behaves like GET", async () => {
    const cookie = await adminCookie();
    expect(await isPreviewRequest(req("/?preview=1", cookie, { method: "HEAD" }), testEnv())).toBe(true);
    expect(await isPreviewRequest(req("/?preview=1", undefined, { method: "HEAD" }), testEnv())).toBe(false);
  });
});

describe("preview needs a genuinely valid admin session", () => {
  const preview = (cookie?: string, e = testEnv()) => isPreviewRequest(req("/?preview=1", cookie), e);

  it("rejects an expired session", async () => {
    const old = await adminCookie("admin@example.com", Date.now() - 8 * 24 * 60 * 60 * 1000);
    expect(await preview(old)).toBe(false);
  });

  it("rejects an unknown, forged or malformed token", async () => {
    expect(await preview(`${NAME}=${"A".repeat(43)}`)).toBe(false);
    expect(await preview(`${NAME}=forged`)).toBe(false);
    expect(await preview(`${NAME}=`)).toBe(false);
    expect(await preview(`${NAME}=${"A".repeat(43)}'; DROP TABLE service;--`)).toBe(false);
    expect(await preview(`other=${(await adminCookie()).split("=")[1]}`)).toBe(false);
  });

  it("rejects a revoked (deleted) session", async () => {
    const cookie = await adminCookie();
    expect(await preview(cookie)).toBe(true);
    await db().delete(schema.adminSession);
    expect(await preview(cookie)).toBe(false);
  });

  it("rejects a session whose email is no longer on the allowlist", async () => {
    const cookie = await adminCookie("former@example.com");
    expect(await preview(cookie)).toBe(false);
    const cookie2 = await adminCookie("admin@example.com");
    expect(await preview(cookie2, testEnv({ ADMIN_EMAILS: "" }))).toBe(false);
  });

  it("uses the __Host- cookie on https and ignores the plain name there", async () => {
    const e = testEnv({ APP_ORIGIN: "https://srikandibatanghari.co.id" });
    const plain = await adminCookie();
    expect(await preview(plain, e)).toBe(false);
    const { token } = await createSession(db(), "admin@example.com");
    expect(await preview(`${sessionCookieName(true)}=${token}`, e)).toBe(true);
  });

  it("fails closed when D1 errors: public page, no throw, no drafts", async () => {
    const cookie = await adminCookie();
    const broken = testEnv({
      DB: { prepare: () => { throw new Error("D1 down"); }, batch: () => { throw new Error("D1 down"); } } as unknown as D1Database,
    });
    expect(await preview(cookie, broken)).toBe(false);
    const { preview: p } = await getPublicService(req("/?preview=1", cookie), broken);
    expect(p).toBe(false);
  });

  it("does not touch D1 for public requests, nor for ?preview=1 without a cookie", async () => {
    let calls = 0;
    const counting = testEnv({
      DB: new Proxy({}, { get: () => { calls++; throw new Error("unexpected D1 access"); } }) as unknown as D1Database,
    });
    expect(await isPreviewRequest(req("/"), counting)).toBe(false);
    expect(await isPreviewRequest(req("/", "sbi_session=" + "A".repeat(43)), counting)).toBe(false);
    expect(await isPreviewRequest(req("/?preview=1"), counting)).toBe(false);
    expect(await isPreviewRequest(req("/?preview=1", "x=y"), counting)).toBe(false);
    expect(calls).toBe(0);
  });

  it("does not log the token when the lookup fails", async () => {
    const cookie = await adminCookie();
    const logged: unknown[][] = [];
    const orig = [console.log, console.warn, console.error];
    console.log = console.warn = console.error = (...a: unknown[]) => void logged.push(a);
    try {
      const broken = testEnv({ DB: { prepare: () => { throw new Error("D1 down"); } } as unknown as D1Database });
      await preview(cookie, broken);
    } finally {
      [console.log, console.warn, console.error] = orig;
    }
    expect(JSON.stringify(logged)).not.toContain(cookie.split("=")[1]);
  });
});
