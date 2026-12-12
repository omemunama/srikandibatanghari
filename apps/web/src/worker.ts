import { handle } from "@astrojs/cloudflare/handler";
import { createApi } from "@sbi/api";
import type { Env } from "@sbi/api/env";
import { routeRequest, type Deps } from "./router";
import { runScheduledBackup } from "./scheduled";

const api = createApi();

const deps: Deps = {
  api,
  astro: (request, env, ctx) => handle(request, env, ctx) as Promise<Response>,
};

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return routeRequest(request, env, ctx, deps);
  },
  // Weekly cron (triggers.crons in wrangler.jsonc): D1 export to the BACKUPS bucket.
  scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): void {
    runScheduledBackup(controller, env, ctx);
  },
} satisfies ExportedHandler<Env>;
