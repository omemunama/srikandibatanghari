import type { Env } from "@sbi/api/env";

type PageCache = Pick<Cache, "match" | "put">;

// The admin service appends an audit row for every content mutation. Using its latest id in the
// key makes a publish visible globally on the next request, even though Cache API is per colo.
const REVISION_SQL = "select coalesce(max(id), 0) as id from audit_log";
declare const __PUBLIC_CACHE_BUILD__: string;
const buildId = typeof __PUBLIC_CACHE_BUILD__ === "string" ? __PUBLIC_CACHE_BUILD__ : "test";

export async function cachedPublicPage(
  request: Request,
  env: Pick<Env, "DB">,
  ctx: Pick<ExecutionContext, "waitUntil">,
  render: () => Promise<Response>,
  cache: PageCache | undefined = typeof caches === "undefined" ? undefined : caches.default,
): Promise<Response> {
  const url = new URL(request.url);
  // Preview requires a session cookie. Query strings may carry preview or other private state.
  // Only cache ordinary anonymous page requests; API/admin never call this function.
  if (request.method !== "GET" || url.search || request.headers.has("Cookie") ||
      request.headers.has("Authorization") || !cache) return render();

  let revision: number;
  try {
    revision = (await env.DB.prepare(REVISION_SQL).first<number>("id")) ?? 0;
  } catch {
    // A failed version check must never expose an old page after an edit.
    return render();
  }

  url.searchParams.set("__sbi_revision", `${buildId}-${revision}`);
  const key = new Request(url.toString());
  try {
    const hit = await cache.match(key);
    if (hit) return hit;
  } catch {
    return render();
  }

  const response = await render();
  if (response.status !== 200 || !response.headers.get("Content-Type")?.toLowerCase().startsWith("text/html") ||
      response.headers.has("Set-Cookie") || response.headers.get("Cache-Control")?.includes("no-store") ||
      response.headers.get("Cache-Control")?.includes("private")) return response;

  const stored = new Response(response.clone().body, response);
  stored.headers.set("Cache-Control", "public, max-age=300");
  ctx.waitUntil(cache.put(key, stored).catch(() => undefined));
  return response;
}
