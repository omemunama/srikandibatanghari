#!/usr/bin/env bash
# Smoke test of the public site and the API health route.
#
#   bash scripts/smoke.sh <base-url> [draft-slug]
#
#   base-url    e.g. http://127.0.0.1:8787 (local `wrangler dev`) or the production origin.
#   draft-slug  a service slug that exists as a DRAFT on that site; it must answer 404.
#               Default: sewa-tongkang-dan-transportasi-sungai (a service from the content seed,
#               packages/core/src/seed/content.ts). Locally, leave that one service as draft and
#               publish the rest; on a site where it is published, pass another draft slug.
#
# Checks (expected status):
#   200  /  /en/  /layanan  /en/layanan  /armada  /galeri  /kontak  /api/health
#   404  /layanan/<draft-slug>  and  /en/layanan/<draft-slug>  (draft: invisible to the public)
#   404  /layanan/<unknown slug>
# Prints every failing URL with expected and actual status, and `ALL OK` only when every check
# passes; exits non-zero otherwise. Talks to nothing but the given base URL (no redirects followed,
# 10 s timeout per request). Needs curl.
set -euo pipefail

if [[ $# -lt 1 || $# -gt 2 || -z "${1:-}" ]]; then
  echo "usage: bash scripts/smoke.sh <base-url> [draft-slug]" >&2
  exit 2
fi
if ! command -v curl >/dev/null 2>&1; then
  echo "smoke.sh needs curl" >&2
  exit 2
fi

base="${1%/}"
draft_slug="${2:-sewa-tongkang-dan-transportasi-sungai}"
unknown_slug="tidak-ada-smoke-$$"

case "$base" in
  http://* | https://*) ;;
  *)
    echo "base-url must start with http:// or https://" >&2
    exit 2
    ;;
esac
if [[ ! "$draft_slug" =~ ^[a-z0-9-]+$ ]]; then
  echo "draft-slug may only contain a-z, 0-9 and '-'" >&2
  exit 2
fi

failures=0

check() {
  local expected="$1" path="$2" url actual
  url="${base}${path}"
  # --max-redirs 0: a redirect is reported as its own status, never followed to another host.
  actual="$(curl --silent --output /dev/null --max-time 10 --max-redirs 0 --write-out '%{http_code}' "$url" || true)"
  if [[ "$actual" == "$expected" ]]; then
    printf 'ok    %s %s\n' "$actual" "$path"
  else
    printf 'FAIL  %s expected %s, got %s\n' "$url" "$expected" "${actual:-no response}"
    failures=$((failures + 1))
  fi
}

for path in / /en/ /layanan /en/layanan /armada /galeri /kontak /api/health; do
  check 200 "$path"
done
check 404 "/layanan/${draft_slug}"
check 404 "/en/layanan/${draft_slug}"
check 404 "/layanan/${unknown_slug}"

if [[ "$failures" -eq 0 ]]; then
  echo "ALL OK"
else
  echo "${failures} check(s) failed" >&2
  exit 1
fi
