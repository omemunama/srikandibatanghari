/**
 * Keep an admin in preview while clicking through the site: every internal link rendered during
 * a verified preview (`Astro.locals.preview`) carries `?preview=1`. For the public it is a no-op,
 * so published pages never link to preview URLs. Only same-site paths ("/...") are touched;
 * external links, mailto:, same-page "#..." and protocol-relative "//host" are returned as is.
 * The query alone grants nothing (lib/preview.ts still needs the admin session).
 */
export function withPreview(href: string, preview: boolean): string {
  if (!preview || !href.startsWith("/") || href.startsWith("//")) return href;
  const hashAt = href.indexOf("#");
  const base = hashAt === -1 ? href : href.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : href.slice(hashAt);
  const queryAt = base.indexOf("?");
  if (queryAt !== -1 && new URLSearchParams(base.slice(queryAt + 1)).get("preview") === "1") return href;
  return `${base}${queryAt === -1 ? "?" : "&"}preview=1${hash}`;
}
