#!/usr/bin/env bash
# Serve the REAL build locally (strict CSP, built worker), with the same local D1/R2 state that
# `db:seed:local` and `db:seed:media:local` write (apps/web/.wrangler/state/v3).
#
#   pnpm preview:local          # build, then wrangler dev on http://localhost:8787
#
# Local only: `wrangler dev --local` never touches Cloudflare; no login or deploy is involved.
# If apps/web/.dev.vars exists (gitignored) it is copied to dist/server/.dev.vars, where Wrangler
# reads it for the built config, minus APP_ORIGIN (set below to the preview port). `--persist-to`
# is required: without it Wrangler would create a second, empty state under dist/server.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT=8787
pnpm build

if [ -f apps/web/.dev.vars ]; then
  grep -v '^APP_ORIGIN=' apps/web/.dev.vars > apps/web/dist/server/.dev.vars || true
fi

cd apps/web
exec pnpm exec wrangler dev -c dist/server/wrangler.json --local \
  --persist-to .wrangler/state --port "$PORT" --var "APP_ORIGIN:http://localhost:$PORT"
