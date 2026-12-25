import { describe, expect, it } from "vitest";
import {
  absoluteUrl,
  buildMeta,
  buildRobots,
  buildSitemap,
  jsonLdScript,
  organizationJsonLd,
  sitemapPaths,
} from "./seo";

const ORIGIN = "https://srikandibatanghari.co.id";
const PROD_HOST = "srikandibatanghari.co.id";

describe("buildMeta", () => {
  const base = { path: "/layanan/sewa-tongkang", locale: "id" as const, origin: ORIGIN };

  it("builds absolute canonical, hreflang alternates and Open Graph tags", () => {
    const m = buildMeta({ ...base, title: "Sewa Tongkang | PT SBI", description: "Tongkang untuk batubara.", siteName: "PT SBI" });
    expect(m.title).toBe("Sewa Tongkang | PT SBI");
    expect(m.description).toBe("Tongkang untuk batubara.");
    expect(m.canonical).toBe(`${ORIGIN}/id/layanan/sewa-tongkang`);
    expect(m.alternates).toEqual([
      { hreflang: "id", href: `${ORIGIN}/id/layanan/sewa-tongkang` },
      { hreflang: "en", href: `${ORIGIN}/layanan/sewa-tongkang` },
      { hreflang: "x-default", href: `${ORIGIN}/layanan/sewa-tongkang` },
    ]);
    expect(m.og).toMatchObject({
      "og:type": "website",
      "og:title": "Sewa Tongkang | PT SBI",
      "og:description": "Tongkang untuk batubara.",
      "og:url": `${ORIGIN}/id/layanan/sewa-tongkang`,
      "og:site_name": "PT SBI",
      "og:locale": "id_ID",
      "og:locale:alternate": "en_US",
    });
  });

  it("canonical for en is the unprefixed url", () => {
    const m = buildMeta({ ...base, locale: "en", path: "/layanan/sewa-tongkang", title: "Barge", description: "d" });
    expect(m.canonical).toBe(`${ORIGIN}/layanan/sewa-tongkang`);
    expect(m.og["og:url"]).toBe(`${ORIGIN}/layanan/sewa-tongkang`);
    expect(m.og["og:locale"]).toBe("en_US");
    expect(m.og["og:locale:alternate"]).toBe("id_ID");
    // hreflang stays the same pair whichever language the page is in; x-default is English.
    expect(m.alternates.find((a) => a.hreflang === "x-default")?.href).toBe(`${ORIGIN}/layanan/sewa-tongkang`);
    expect(buildMeta({ ...base, locale: "en", path: "/", title: "t" }).canonical).toBe(`${ORIGIN}/`);
    expect(buildMeta({ ...base, path: "/", title: "t" }).canonical).toBe(`${ORIGIN}/id/`);
  });

  it("buildMeta falls back to settings seo when page meta empty", () => {
    const fallback = { title: "PT Srikandi Batanghari Indonesia", description: "Mitra tepercaya.", ogImage: `${ORIGIN}/api/media/og.jpg` };
    for (const empty of [undefined, null, "", "   "]) {
      const m = buildMeta({ ...base, title: empty, description: empty, fallback });
      expect(m.title).toBe("PT Srikandi Batanghari Indonesia");
      expect(m.description).toBe("Mitra tepercaya.");
      expect(m.og["og:title"]).toBe("PT Srikandi Batanghari Indonesia");
      expect(m.og["og:image"]).toBe(`${ORIGIN}/api/media/og.jpg`);
    }
    // A page value wins over the fallback.
    expect(buildMeta({ ...base, title: "Halaman", description: "Isi", fallback }).title).toBe("Halaman");
  });

  it("og:image: page photo, then the settings default, then the static 1200x630 card; always absolute", () => {
    const fallback = { ogImage: "/api/dev-media/media/2026/og.jpg" };
    expect(buildMeta({ ...base, title: "t", ogImage: "https://media.example.com/a.jpg", fallback }).og["og:image"]).toBe("https://media.example.com/a.jpg");
    expect(buildMeta({ ...base, title: "t", ogImage: "/api/dev-media/p.jpg" }).og["og:image"]).toBe(`${ORIGIN}/api/dev-media/p.jpg`);
    expect(buildMeta({ ...base, title: "t", fallback }).og["og:image"]).toBe(`${ORIGIN}/api/dev-media/media/2026/og.jpg`);
    const dflt = buildMeta({ ...base, title: "t" }).og;
    expect(dflt["og:image"]).toBe(`${ORIGIN}/og-default.png`);
    expect(dflt["og:image:width"]).toBe("1200");
    expect(dflt["og:image:height"]).toBe("630");
    // The size is only claimed for the card we know; a photo's size is not known here.
    expect(buildMeta({ ...base, title: "t", ogImage: "/x.jpg" }).og["og:image:width"]).toBeUndefined();
  });

  it("leaves out og:description and og:site_name when there is nothing to say", () => {
    const m = buildMeta({ ...base, title: "t" });
    expect(m.description).toBe("");
    expect(m.og).not.toHaveProperty("og:description");
    expect(m.og).not.toHaveProperty("og:site_name");
  });

  it("tolerates a trailing slash on the origin", () => {
    expect(buildMeta({ ...base, origin: `${ORIGIN}/`, title: "t" }).canonical).toBe(`${ORIGIN}/id/layanan/sewa-tongkang`);
  });
});

describe("absoluteUrl", () => {
  it("keeps absolute http(s) URLs and prefixes root-relative ones", () => {
    expect(absoluteUrl(ORIGIN, "https://media.example.com/a.jpg")).toBe("https://media.example.com/a.jpg");
    expect(absoluteUrl(ORIGIN, "/brand/logo.png")).toBe(`${ORIGIN}/brand/logo.png`);
    expect(absoluteUrl(`${ORIGIN}/`, "/brand/logo.png")).toBe(`${ORIGIN}/brand/logo.png`);
  });
});

describe("buildSitemap", () => {
  const xml = buildSitemap(["/", "/layanan/sewa-tongkang"], ORIGIN);

  it("sitemap lists each path in id and en with xhtml:link alternates", () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    // 2 paths x 2 languages = 4 <url>, each with 3 alternates.
    expect(xml.match(/<url>/g)).toHaveLength(4);
    expect(xml.match(/<xhtml:link /g)).toHaveLength(12);
    expect(xml).toContain(`<loc>${ORIGIN}/</loc>`);
    expect(xml).toContain(`<loc>${ORIGIN}/id/</loc>`);
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="id" href="${ORIGIN}/id/"/>`);
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="en" href="${ORIGIN}/"/>`);
    expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}/"/>`);
  });

  it("sitemap contains https://srikandibatanghari.co.id/layanan/sewa-tongkang and https://srikandibatanghari.co.id/id/layanan/sewa-tongkang", () => {
    expect(xml).toContain("<loc>https://srikandibatanghari.co.id/layanan/sewa-tongkang</loc>");
    expect(xml).toContain("<loc>https://srikandibatanghari.co.id/id/layanan/sewa-tongkang</loc>");
  });

  it("escapes XML specials in URLs", () => {
    const out = buildSitemap(["/a&b<c>"], ORIGIN);
    expect(out).not.toContain("a&b");
    expect(out).toContain("a&amp;b&lt;c&gt;");
  });

  it("is a valid empty urlset when there are no paths", () => {
    expect(buildSitemap([], ORIGIN)).toContain("</urlset>");
  });
});

describe("sitemapPaths", () => {
  const all = { about: true, services: true, fleet: true, gallery: true, contact: true };
  const none = { about: false, services: false, fleet: false, gallery: false, contact: false };

  it("lists the services it is given, and only those", () => {
    const published = ["sewa-tongkang"]; // what listPublishedSlugs returns; the draft is not in it
    const xml = buildSitemap(sitemapPaths(published, all), ORIGIN);
    expect(xml).toContain("/layanan/sewa-tongkang</loc>");
    expect(xml).not.toContain("draft-rahasia");
  });

  it("lists every page and each service when all have content", () => {
    expect(sitemapPaths(["a", "b"], all)).toEqual(["/", "/tentang", "/layanan", "/layanan/a", "/layanan/b", "/armada", "/galeri", "/kontak"]);
  });

  it("drops the pages the navigation hides (they answer 404); Beranda is always listed", () => {
    expect(sitemapPaths([], none)).toEqual(["/"]);
    expect(sitemapPaths([], { ...none, contact: true })).toEqual(["/", "/kontak"]);
    expect(sitemapPaths(["a"], { ...all, about: false, gallery: false, fleet: false })).toEqual(["/", "/layanan", "/layanan/a", "/kontak"]);
  });

  it("does not list service details when the services page itself is hidden", () => {
    expect(sitemapPaths(["a"], { ...all, services: false })).not.toContain("/layanan/a");
  });
});

describe("buildRobots", () => {
  it("robots on workers.dev host is Disallow: /", () => {
    expect(buildRobots("srikandibatanghari.example.workers.dev", "https://srikandibatanghari.example.workers.dev")).toBe("User-agent: *\nDisallow: /\n");
    // Anything that is not the production apex is closed: www, localhost, look-alikes.
    for (const host of ["www.srikandibatanghari.co.id", "localhost", "127.0.0.1", "srikandibatanghari.co.id.evil.test", "evilsrikandibatanghari.co.id", ""]) {
      expect(buildRobots(host, ORIGIN), host).toBe("User-agent: *\nDisallow: /\n");
    }
  });

  it("robots on custom domain references the sitemap", () => {
    const out = buildRobots(PROD_HOST, ORIGIN);
    expect(out).toContain("User-agent: *");
    expect(out).toContain("Disallow: /admin");
    expect(out).toContain("Disallow: /api");
    expect(out).not.toMatch(/^Disallow: \/$/m);
    expect(out).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
    expect(out.endsWith("\n")).toBe(true);
  });

  it("recognises the apex whatever the case, port or trailing dot of the host", () => {
    for (const host of ["SrikandiBatanghari.co.id", "srikandibatanghari.co.id:443", "srikandibatanghari.co.id."]) {
      expect(buildRobots(host, ORIGIN), host).toContain("Sitemap:");
    }
  });
});

describe("organizationJsonLd", () => {
  const settings = {
    companyName: "PT Srikandi Batanghari Indonesia",
    phone: "0511 1234567",
    whatsapp: "087872611698",
    email: "info@srikandibatanghari.co.id",
    address: "Banjarmasin, Kalimantan Selatan",
    socialLinks: { instagram: "https://instagram.com/sbi", facebook: "javascript:alert(1)", linkedin: "" },
    logo: null,
    og: null,
    tagline: "Mitra tepercaya Anda",
    seoTitle: null,
    seoDescription: "Jasa transportasi darat dan sungai.",
    fellBack: false,
  };

  it("carries name, url and logo", () => {
    const ld = organizationJsonLd(settings, ORIGIN, { logoUrl: `${ORIGIN}/brand/logo.png` }) as Record<string, unknown>;
    expect(ld["@context"]).toBe("https://schema.org");
    expect(ld["@type"]).toBe("Organization");
    expect(ld.name).toBe("PT Srikandi Batanghari Indonesia");
    expect(ld.url).toBe(`${ORIGIN}/`);
    expect(ld.logo).toBe(`${ORIGIN}/brand/logo.png`);
  });

  it("also names the company the way people search for it, without PT or Indonesia", () => {
    const ld = organizationJsonLd(settings, ORIGIN);
    expect(ld.alternateName).toEqual(["Srikandi Batanghari Indonesia", "Srikandi Batanghari"]);
    // Still there with no Settings yet (the name then falls back to the default).
    expect(organizationJsonLd(null, ORIGIN).alternateName).toEqual(["Srikandi Batanghari Indonesia", "Srikandi Batanghari"]);
  });

  it("makes a root-relative logo URL absolute", () => {
    const ld = organizationJsonLd(settings, ORIGIN, { logoUrl: "/api/dev-media/media/2026/logo.png" }) as Record<string, unknown>;
    expect(ld.logo).toBe(`${ORIGIN}/api/dev-media/media/2026/logo.png`);
  });

  it("takes contact from Settings through the whatsapp and mailto helpers, and only valid values", () => {
    const ld = organizationJsonLd(settings, ORIGIN, { logoUrl: `${ORIGIN}/brand/logo.png` }) as Record<string, any>;
    expect(ld.email).toBe("info@srikandibatanghari.co.id");
    expect(ld.telephone).toBe("0511 1234567");
    expect(ld.address).toBe("Banjarmasin, Kalimantan Selatan");
    expect(ld.slogan).toBe("Mitra tepercaya Anda");
    expect(ld.description).toBe("Jasa transportasi darat dan sungai.");
    expect(ld.contactPoint).toEqual([
      { "@type": "ContactPoint", contactType: "customer service", url: "https://wa.me/6287872611698", telephone: "+6287872611698", email: "info@srikandibatanghari.co.id" },
    ]);
    // Only https URLs survive in sameAs.
    expect(ld.sameAs).toEqual(["https://instagram.com/sbi"]);
  });

  it("omits every field that is empty and invents nothing", () => {
    const empty = { ...settings, companyName: null, phone: " ", whatsapp: "abc", email: "not-an-email", address: null, socialLinks: null, tagline: null, seoDescription: null };
    const ld = organizationJsonLd(empty, ORIGIN) as Record<string, unknown>;
    expect(Object.keys(ld).sort()).toEqual(["@context", "@type", "alternateName", "name", "url"]);
    expect(ld.name).toBe("PT Srikandi Batanghari Indonesia");
    for (const k of ["foundingDate", "telephone", "address", "email", "contactPoint", "sameAs", "areaServed", "logo"]) expect(ld).not.toHaveProperty(k);
  });

  it("lists the published areas as areaServed", () => {
    const ld = organizationJsonLd(settings, ORIGIN, { areas: ["Kalimantan", "  ", "Banjarmasin", "Kalimantan"] }) as Record<string, any>;
    expect(ld.areaServed).toEqual([
      { "@type": "Place", name: "Kalimantan" },
      { "@type": "Place", name: "Banjarmasin" },
    ]);
  });

  it("accepts a null Settings row (fresh database)", () => {
    expect(organizationJsonLd(null, ORIGIN)).toMatchObject({ "@type": "Organization", name: "PT Srikandi Batanghari Indonesia", url: `${ORIGIN}/` });
  });
});

describe("jsonLdScript", () => {
  it("serialises with JSON.stringify and cannot close the script element", () => {
    const out = jsonLdScript({ name: "</script><script>alert(1)</script>", note: "<!-- x" });
    expect(out).not.toContain("<");
    expect(out).toContain("\\u003c/script>");
    expect(JSON.parse(out)).toEqual({ name: "</script><script>alert(1)</script>", note: "<!-- x" });
  });
});
