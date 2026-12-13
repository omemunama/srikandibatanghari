import type { PublicService } from "@sbi/core";
import { aboutHasContent } from "./about";
import { contactLinks } from "./contact-links";
import { galleryModel } from "./gallery";
import { navPresence } from "./nav";
import { getPublishedService, type PreviewEnv } from "./preview";
import { buildRobots, buildSitemap, sitemapPaths } from "./seo";

/**
 * Locale-free paths of the pages that answer 200 for the public. `service` must be the
 * published-only service (`getPublishedService`).
 *
 * The page set is the navigation's rule (lib/nav.ts) so the two cannot drift. Two pages decide a
 * little more strictly than the navigation's SQL presence flag, so the flag is replaced by what
 * the page itself checks before it answers 404: Tentang by `aboutHasContent`, Galeri by whether
 * `galleryModel` keeps at least one photo (one without alt text or caption is left out).
 */
export async function loadSitemapPaths(service: PublicService): Promise<string[]> {
  const [shell, about, slugs] = await Promise.all([
    service.getGalleryPage("id"),
    service.getAbout("id"),
    service.listPublishedSlugs(),
  ]);
  const links = contactLinks({ whatsapp: shell.settings?.whatsapp ?? null, email: shell.settings?.email ?? null }, "id");
  const presence = {
    ...navPresence(shell, links),
    about: aboutHasContent(about),
    gallery: galleryModel(shell.gallery, null).cells.length > 0,
  };
  return sitemapPaths(slugs, presence);
}

/**
 * /sitemap.xml. Always built from the published-only service: no preview, no session, whatever the
 * query or cookies say. `no-cache` because the content changes without a deploy (the HTML is not
 * cached either).
 */
export async function sitemapResponse(env: Pick<PreviewEnv, "DB">, origin: string): Promise<Response> {
  const xml = buildSitemap(await loadSitemapPaths(getPublishedService(env)), origin);
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-cache" },
  });
}

/** /robots.txt: open or closed by the request's host, absolute sitemap URL from `origin`. */
export function robotsResponse(requestUrl: string, origin: string): Response {
  return new Response(buildRobots(new URL(requestUrl).hostname, origin), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" },
  });
}
