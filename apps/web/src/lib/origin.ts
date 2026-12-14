const LOCAL_ORIGIN = "http://localhost:4321";

/**
 * Site origin for absolute URLs (hreflang, canonical), from the `APP_ORIGIN` setting.
 * The local default applies in dev only: a production deployment without a valid
 * `APP_ORIGIN` fails loudly instead of publishing localhost URLs. The origin never
 * comes from the request Host header.
 */
export function resolveOrigin(value: string | undefined, opts: { dev: boolean }): string {
  const raw = value?.trim();
  if (!raw) {
    if (opts.dev) return LOCAL_ORIGIN;
    throw new Error("APP_ORIGIN is not set: set it to the public site origin, e.g. https://srikandibatanghari.co.id");
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("APP_ORIGIN is not a valid URL");
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") ||
      url.username || url.password || url.search || url.hash || !/^\/+$/u.test(url.pathname)) {
    throw new Error("APP_ORIGIN must be an HTTP(S) origin without credentials, path, query or fragment");
  }
  return url.origin;
}
