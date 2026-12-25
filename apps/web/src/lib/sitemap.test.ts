import { env as workerEnv } from "cloudflare:workers";
import { createSession, sessionCookieName } from "@sbi/api/session";
import { getDb, schema } from "@sbi/core";
import { beforeEach, describe, expect, it } from "vitest";
import { GET as sitemapGET } from "../pages/sitemap.xml";
import { GET as robotsGET } from "../pages/robots.txt";
import { loadSitemapPaths, robotsResponse, sitemapResponse } from "./sitemap";
import { getPublishedService } from "./preview";

const ORIGIN = "https://srikandibatanghari.co.id";
const db = () => getDb(workerEnv.DB);

async function reset() {
  const d = db();
  await d.batch([
    d.delete(schema.adminSession),
    d.delete(schema.service),
    d.delete(schema.fleetItem),
    d.delete(schema.galleryItem),
    d.delete(schema.media),
    d.delete(schema.about),
    d.delete(schema.settings),
  ]);
}

async function addService(slug: string, status: "published" | "draft") {
  const [row] = await db().insert(schema.service).values({ slug, status }).returning();
  await db().insert(schema.serviceTranslation).values({ entityId: row!.id, locale: "id", title: `T-${slug}` });
}

async function addPhoto(status: "published" | "draft", alt: string | null) {
  const [m] = await db().insert(schema.media).values({ key: `media/2026/${crypto.randomUUID()}.jpg`, mime: "image/jpeg", size: 1, width: 10, height: 10 }).returning();
  const [g] = await db().insert(schema.galleryItem).values({ status, mediaId: m!.id, category: "fleet" }).returning();
  if (alt !== null) await db().insert(schema.galleryItemTranslation).values({ entityId: g!.id, locale: "id", alt });
}

beforeEach(reset);

describe("loadSitemapPaths", () => {
  it("an empty site lists Beranda only (every other page answers 404)", async () => {
    expect(await loadSitemapPaths(getPublishedService(workerEnv))).toEqual(["/"]);
  });

  it("lists published services and never a draft", async () => {
    await addService("terbit", "published");
    await addService("draft-rahasia", "draft");
    const paths = await loadSitemapPaths(getPublishedService(workerEnv));
    expect(paths).toContain("/layanan");
    expect(paths).toContain("/layanan/terbit");
    expect(paths.join()).not.toContain("draft-rahasia");
  });

  it("drops Armada while it has no published item, lists it once there is one", async () => {
    await db().insert(schema.fleetItem).values({ status: "draft", name: "F-draft", category: "barge" });
    expect(await loadSitemapPaths(getPublishedService(workerEnv))).not.toContain("/armada");
    await db().insert(schema.fleetItem).values({ status: "published", name: "F-pub", category: "barge" });
    expect(await loadSitemapPaths(getPublishedService(workerEnv))).toContain("/armada");
  });

  it("lists Galeri only when the page would render a photo (a photo without alt or caption does not count)", async () => {
    await addPhoto("published", null);
    await addPhoto("draft", "Tongkang di sungai");
    expect(await loadSitemapPaths(getPublishedService(workerEnv))).not.toContain("/galeri");
    await addPhoto("published", "Truk di jalan tambang");
    expect(await loadSitemapPaths(getPublishedService(workerEnv))).toContain("/galeri");
  });

  it("lists Tentang only when About has content", async () => {
    await db().insert(schema.about).values({ id: 1 });
    await db().insert(schema.aboutTranslation).values({ entityId: 1, locale: "id", bodyHtml: "<p></p>" });
    expect(await loadSitemapPaths(getPublishedService(workerEnv))).not.toContain("/tentang");
    await db().update(schema.aboutTranslation).set({ vision: "Menjadi mitra terbaik" });
    expect(await loadSitemapPaths(getPublishedService(workerEnv))).toContain("/tentang");
  });

  it("lists Kontak once Settings has a usable contact", async () => {
    expect(await loadSitemapPaths(getPublishedService(workerEnv))).not.toContain("/kontak");
    await db().insert(schema.settings).values({ id: 1, whatsapp: "087872611698" });
    expect(await loadSitemapPaths(getPublishedService(workerEnv))).toContain("/kontak");
  });
});

describe("sitemap endpoint", () => {
  const NAME = sessionCookieName(false);
  async function adminCookie() {
    const { token } = await createSession(db(), "admin@example.com", Date.now());
    return `${NAME}=${token}`;
  }

  const call = (url: string, cookie?: string) =>
    sitemapGET({ request: new Request(url, { headers: cookie ? { Cookie: cookie } : {} }) } as Parameters<typeof sitemapGET>[0]);

  beforeEach(async () => {
    await addService("terbit", "published");
    await addService("draft-rahasia", "draft");
  });

  it("serves XML that lists the published slug in both languages", async () => {
    const res = await call("http://localhost:4321/sitemap.xml");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toMatch(/^application\/xml/);
    const body = await res.text();
    expect(body).toContain("/layanan/terbit</loc>");
    expect(body).toContain("/id/layanan/terbit</loc>");
  });

  // A real draft row in D1 ("draft-rahasia", seeded in beforeEach): the endpoint must leave it out.
  it("sitemap never contains a draft slug", async () => {
    const draft = await db().query.service.findFirst({ where: (t, { eq }) => eq(t.slug, "draft-rahasia") });
    expect(draft?.status).toBe("draft");
    const body = await (await call("http://localhost:4321/sitemap.xml")).text();
    expect(body).toContain("/layanan/terbit</loc>");
    expect(body).not.toContain("draft-rahasia");
  });

  it("ignores ?preview=1 and an admin session: the body and headers are identical", async () => {
    const plain = await call("http://localhost:4321/sitemap.xml");
    const withPreview = await call("http://localhost:4321/sitemap.xml?preview=1", await adminCookie());
    expect(await withPreview.text()).toBe(await plain.text());
    expect(withPreview.headers.get("Content-Type")).toBe(plain.headers.get("Content-Type"));
    expect(withPreview.headers.get("Cache-Control")).toBe(plain.headers.get("Cache-Control"));
    expect(withPreview.headers.has("X-Robots-Tag")).toBe(false);
  });

  it("uses APP_ORIGIN for every URL, not the request host", async () => {
    const res = await sitemapResponse(workerEnv, "https://example.test");
    const body = await res.text();
    expect(body).toContain("<loc>https://example.test/</loc>");
    expect(body).not.toContain("localhost");
  });
});

describe("robots endpoint", () => {
  it("answers from the request host for the open/closed decision and APP_ORIGIN for the sitemap line", async () => {
    const closed = await robotsResponse("https://x.workers.dev/robots.txt", ORIGIN).text();
    expect(closed).toBe("User-agent: *\nDisallow: /\n");
    const open = await robotsResponse(`${ORIGIN}/robots.txt`, ORIGIN).text();
    expect(open).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
    expect(open).toContain("Disallow: /admin");
  });

  it("the route handler builds both from the request URL and APP_ORIGIN", async () => {
    // Under test APP_ORIGIN is unset and import.meta.env.DEV is true, so the local origin applies.
    const res = await robotsGET({ request: new Request("http://localhost:4321/robots.txt") } as Parameters<typeof robotsGET>[0]);
    expect(await res.text()).toBe("User-agent: *\nDisallow: /\n");
  });
});
