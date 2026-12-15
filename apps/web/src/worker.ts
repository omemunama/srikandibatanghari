import { handle } from "@astrojs/cloudflare/handler";
import { createApi } from "@sbi/api";
import type { Env } from "@sbi/api/env";
import { routeRequest, type Deps } from "./router";
import { runScheduledBackup } from "./scheduled";
import { withDevDefaults } from "./dev-env";
import { relaxCspForDev } from "./security-headers-dev";
import { cachedPublicPage } from "./public-cache";

const api = createApi();

const deps: Deps = {
  api,
  astro: (request, env, ctx) => import.meta.env.DEV
    ? handle(request, env, ctx) as Promise<Response>
    : cachedPublicPage(request, env, ctx, () => handle(request, env, ctx) as Promise<Response>),
  // `astro dev` only: Vite's inline <style>/<script> and HMR need a relaxed CSP. `import.meta.env.DEV`
  // is replaced by `false` at build time, so the built worker has no relaxation and the bundler
  // drops security-headers-dev.ts and dev-env.ts. Never replace these conditions with a runtime check.
  ...(import.meta.env.DEV ? { transformCsp: relaxCspForDev } : {}),
};

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return routeRequest(request, import.meta.env.DEV ? withDevDefaults(env, request) : env, ctx, deps);
  },
  // Weekly cron (triggers.crons in wrangler.jsonc): D1 export to the BACKUPS bucket.
  scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): void {
    runScheduledBackup(controller, env, ctx);
  },
} satisfies ExportedHandler<Env>;
