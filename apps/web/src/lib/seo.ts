import type { SettingsView } from "@sbi/core";
import { mailtoUrl, toWhatsAppDigits, whatsappUrl, type Locale } from "@sbi/shared";
import { alternateLinks, localePath, type AlternateLink } from "../i18n/hreflang";
import { visibleNavItems, type NavPresence } from "./nav";

/**
 * SEO building blocks (spec section 6 "SEO", plan Task 18). Pure: no DOM, no D1, no env. Every
 * absolute URL is built from the `origin` argument, which callers take from APP_ORIGIN
 * (lib/app-origin.ts), never from the request Host header.
 */

/** Used when Settings has no company name yet. Same fallback as the page layouts. */
export const DEFAULT_COMPANY_NAME = "PT Srikandi Batanghari Indonesia";

/** The shorter names people type into a search box; search engines read them as the same company. */
const ALTERNATE_NAMES = ["Srikandi Batanghari Indonesia", "Srikandi Batanghari"];

/** Production apex. `www` is redirected to it at the edge, so only the apex is ever indexed. */
export const PRODUCTION_HOST = "srikandibatanghari.co.id";

/** Static fallback card: brand green, white logo (apps/web/public/og-default.png). */
export const DEFAULT_OG_IMAGE = { path: "/og-default.png", width: 1200, height: 630 } as const;

const trimmed = (v: string | null | undefined): string => v?.trim() ?? "";
const withoutSlash = (origin: string): string => origin.replace(/\/+$/, "");

/** `/path` -> `origin/path`; an absolute http(s) URL (the media origin) is kept as is. */
export function absoluteUrl(origin: string, url: string): string {
  return /^https?:\/\//i.test(url) ? url : `${withoutSlash(origin)}${url.startsWith("/") ? "" : "/"}${url}`;
}

export type MetaInput = {
  /** Empty or missing: the settings fallback applies. */
  title?: string | null;
  description?: string | null;
  /** Primary photo of the page (absolute, or root-relative such as `/api/dev-media/...`). */
  ogImage?: string | null;
  /** Path without the locale prefix, e.g. "/" or "/layanan/sewa-tongkang". */
  path: string;
  locale: Locale;
  origin: string;
  siteName?: string | null;
  /** Company Settings defaults: SEO title and description, and the default OG image. */
  fallback?: { title?: string | null; description?: string | null; ogImage?: string | null };
};

export type Meta = {
  title: string;
  /** "" when there is nothing to say; callers then leave the tag out. */
  description: string;
  canonical: string;
  og: Record<string, string>;
  alternates: AlternateLink[];
};

const OG_LOCALE: Record<Locale, string> = { id: "id_ID", en: "en_US" };

/**
 * Meta for one page. The canonical is the page's own URL: unprefixed for EN, under `/id` for ID
 * (two real translations, not duplicates). hreflang lists both languages plus an
 * `x-default` pointing at the English URL. `og:image` falls back page photo -> Settings default
 * image -> the static brand card.
 */
export function buildMeta(i: MetaInput): Meta {
  const origin = withoutSlash(i.origin);
  const title = trimmed(i.title) || trimmed(i.fallback?.title);
  const description = trimmed(i.description) || trimmed(i.fallback?.description);
  const canonical = `${origin}${localePath(i.locale, i.path)}`;
  const pageImage = trimmed(i.ogImage) || trimmed(i.fallback?.ogImage);

  const og: Record<string, string> = {
    "og:type": "website",
    "og:title": title,
    ...(description && { "og:description": description }),
    "og:url": canonical,
    ...(trimmed(i.siteName) && { "og:site_name": trimmed(i.siteName) }),
    "og:locale": OG_LOCALE[i.locale],
    "og:locale:alternate": OG_LOCALE[i.locale === "id" ? "en" : "id"],
  };
  if (pageImage) {
    og["og:image"] = absoluteUrl(origin, pageImage);
  } else {
    og["og:image"] = `${origin}${DEFAULT_OG_IMAGE.path}`;
    og["og:image:width"] = String(DEFAULT_OG_IMAGE.width);
    og["og:image:height"] = String(DEFAULT_OG_IMAGE.height);
  }

  return { title, description, canonical, og, alternates: alternateLinks(origin, i.path) };
}

const xmlEscape = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * Sitemap with one `<url>` per page per language, each carrying the full hreflang set as
 * `xhtml:link` (Google's two-language sitemap format). `paths` are locale-free ("/" or
 * "/layanan/x"). No `lastmod`: nothing in the data records when a page last changed.
 */
export function buildSitemap(paths: string[], origin: string): string {
  const base = withoutSlash(origin);
  const urls = paths.flatMap((path) => {
    const links = alternateLinks(base, path)
      .map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${xmlEscape(a.href)}"/>`)
      .join("\n");
    return (["id", "en"] as const).map(
      (locale) => `  <url>\n    <loc>${xmlEscape(`${base}${localePath(locale, path)}`)}</loc>\n${links}\n  </url>`,
    );
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

/**
 * Locale-free paths for the sitemap: the pages the navigation shows (lib/nav.ts, so a page that
 * answers 404 for lack of content is not listed; Beranda is always there) and one detail page per
 * published service slug (`PublicService.listPublishedSlugs`, which never returns a draft).
 * Details follow the services page and disappear with it.
 */
export function sitemapPaths(publishedSlugs: readonly string[], presence: NavPresence): string[] {
  return visibleNavItems(presence).flatMap((item) =>
    item.path === "/layanan" ? [item.path, ...publishedSlugs.map((slug) => `/layanan/${slug}`)] : [item.path],
  );
}

/** `Host` / URL hostname -> bare lowercase hostname (no port, no trailing dot). */
function bareHost(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

/**
 * robots.txt. Any host other than the production apex (workers.dev, localhost, www) is closed to
 * crawlers entirely; production is open except /admin and /api, and names the sitemap. The
 * sitemap URL comes from `origin` (APP_ORIGIN), only the open/closed decision looks at `host`.
 */
export function buildRobots(host: string, origin: string): string {
  if (bareHost(host) !== PRODUCTION_HOST) return "User-agent: *\nDisallow: /\n";
  return `User-agent: *\nDisallow: /admin\nDisallow: /api\n\nSitemap: ${withoutSlash(origin)}/sitemap.xml\n`;
}

export type OrganizationExtras = {
  /** Logo URL; a root-relative one (local dev media) is made absolute. Omitted when not given. */
  logoUrl?: string | null;
  /** Names of the published service areas. */
  areas?: readonly string[];
};

/**
 * schema.org Organization from Company Settings. Only facts that are in Settings: an empty or
 * invalid field is left out, nothing is invented (no founding year, address or phone of our own).
 * Contact goes through the same helpers as the page buttons: the WhatsApp number must survive
 * `toWhatsAppDigits` and the address `mailtoUrl`.
 */
export function organizationJsonLd(s: SettingsView | null, origin: string, extra: OrganizationExtras = {}): Record<string, unknown> {
  const base = withoutSlash(origin);
  const digits = s?.whatsapp ? toWhatsAppDigits(s.whatsapp) : null;
  const wa = digits ? whatsappUrl(digits, "") : "";
  // mailtoUrl is the validity gate for the address; schema.org wants the bare address.
  const mail = s?.email ? mailtoUrl(s.email).replace(/^mailto:/, "") : "";

  const contactPoint = wa || mail
    ? [{ "@type": "ContactPoint", contactType: "customer service", ...(wa && { url: wa, telephone: `+${digits}` }), ...(mail && { email: mail }) }]
    : [];
  const sameAs = Object.values(s?.socialLinks ?? {}).filter((u): u is string => typeof u === "string" && /^https:\/\//i.test(u.trim())).map((u) => u.trim());
  const areas = [...new Set((extra.areas ?? []).map((a) => a.trim()).filter(Boolean))];

  const fields: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: trimmed(s?.companyName) || DEFAULT_COMPANY_NAME,
    alternateName: ALTERNATE_NAMES,
    url: `${base}/`,
    logo: trimmed(extra.logoUrl) ? absoluteUrl(base, trimmed(extra.logoUrl)) : "",
    description: trimmed(s?.seoDescription),
    slogan: trimmed(s?.tagline),
    email: mail,
    telephone: trimmed(s?.phone),
    address: trimmed(s?.address),
    contactPoint,
    sameAs,
    areaServed: areas.map((name) => ({ "@type": "Place", name })),
  };
  // Drop empty strings and empty lists.
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => !(v === "" || (Array.isArray(v) && v.length === 0))));
}

/**
 * Body of `<script type="application/ld+json">`. `<` becomes the escape `\u003c`, so no string in the data
 * can end the element or open a comment; the result is still the same JSON.
 */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
