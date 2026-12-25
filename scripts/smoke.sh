#!/usr/bin/env bash
# Smoke test of the public site and the API health route.
#
#   bash scripts/smoke.sh <base-url> [draft-slug|--drafts|--published]
#
#   base-url    e.g. http://127.0.0.1:8787 (local `wrangler dev`) or the production origin.
#   draft-slug  a service slug that exists as a DRAFT on that site; it must answer 404.
#               Default: sewa-tongkang-dan-transportasi-sungai (a service from the content seed,
#               packages/core/src/seed/content.ts). Locally, leave that one service as draft and
#               publish the rest; on a site where it is published, pass another draft slug.
#
#   --drafts     fresh seed: all list pages hidden, default service still a draft
#   --published  live site: all list pages visible, check the published service URLs in the sitemap
# Checks (expected status):
#   200  /  /id/  /kontak  /id/kontak  /api/health
#   301  /en/  /en/kontak (old English addresses)
#   404  draft details in both languages, including unauthenticated preview
#   404  /layanan/<unknown slug>
#   200  /sitemap.xml (Content-Type application/xml) and /robots.txt (Content-Type text/plain)
#   /sitemap.xml lists the home page in both languages, never the draft slug, and is byte-for-byte
#   the same with ?preview=1 (a sitemap never changes with preview)
# Prints every failing URL with expected and actual status, and `ALL OK` only when every check
# passes; exits non-zero otherwise. Talks to nothing but the given base URL (no redirects followed,
# 10 s timeout per request). Needs curl.
set -euo pipefail

if [[ $# -lt 1 || $# -gt 2 || -z "${1:-}" ]]; then
  echo "usage: bash scripts/smoke.sh <base-url> [draft-slug|--drafts|--published]" >&2
  exit 2
fi
if ! command -v curl >/dev/null 2>&1; then
  echo "smoke.sh needs curl" >&2
  exit 2
fi

base="${1%/}"
draft_slug="sewa-tongkang-dan-transportasi-sungai"
list_status=200
case "${2:-}" in
  --drafts) list_status=404 ;;
  --published) draft_slug="" ;;
  "") ;;
  *) draft_slug="$2" ;;
esac
unknown_slug="tidak-ada-smoke-$$"

case "$base" in
  http://* | https://*) ;;
  *)
    echo "base-url must start with http:// or https://" >&2
    exit 2
    ;;
esac
if [[ -n "$draft_slug" && ! "$draft_slug" =~ ^[a-z0-9][a-z0-9-]*$ ]]; then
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

for path in / /id/ /kontak /id/kontak /api/health; do
  check 200 "$path"
done
for path in /en/ /en/kontak; do
  check 301 "$path"
done
for prefix in "" /id; do
  for path in /layanan /armada /galeri; do
    check "$list_status" "$prefix$path"
  done
  if [[ -n "$draft_slug" ]]; then
    check 404 "$prefix/layanan/$draft_slug"
    check 404 "$prefix/layanan/$draft_slug?preview=1"
  fi
  check 404 "$prefix/layanan/$unknown_slug"
done

# --- SEO files ---------------------------------------------------------------------------------
check 200 /sitemap.xml
check 200 /robots.txt

# fetch <path>: body on stdout (empty on failure). Same limits as check().
fetch() {
  curl --silent --max-time 10 --max-redirs 0 "${base}$1" || true
}
# header_of <path> <header-name>: the header value (lower-cased), without the trailing CR.
header_of() {
  curl --silent --output /dev/null --dump-header - --max-time 10 --max-redirs 0 "${base}$1" \
    | tr -d '\r' | awk -v h="$(printf '%s' "$2" | tr 'A-Z' 'a-z')" 'tolower($1) == h ":" { $1 = ""; print tolower(substr($0, 2)) }' || true
}
assert() { # assert <description> <condition-exit-code>
  if [[ "$2" -eq 0 ]]; then
    printf 'ok    %s\n' "$1"
  else
    printf 'FAIL  %s\n' "$1"
    failures=$((failures + 1))
  fi
}

sitemap="$(fetch /sitemap.xml)"
case "$(header_of /sitemap.xml content-type)" in application/xml*) rc=0 ;; *) rc=1 ;; esac
assert "/sitemap.xml Content-Type is application/xml" "$rc"
case "$(header_of /robots.txt content-type)" in text/plain*) rc=0 ;; *) rc=1 ;; esac
assert "/robots.txt Content-Type is text/plain" "$rc"
# Absolute URLs come from APP_ORIGIN, which need not equal the host being probed (workers.dev),
# so only the shape is checked here.
{ grep -Eq '<loc>https?://[^/<]+/</loc>' <<<"$sitemap" && grep -Eq '<loc>https?://[^/<]+/id/</loc>' <<<"$sitemap"; } && rc=0 || rc=1
assert "/sitemap.xml lists the home page in id and en" "$rc"
if [[ -n "$draft_slug" ]]; then
  [[ "$sitemap" != *"/layanan/$draft_slug</loc>"* && "$sitemap" != *"/layanan/$draft_slug\""* ]] && rc=0 || rc=1
  assert "/sitemap.xml does not list the draft slug" "$rc"
fi
if [[ "$list_status" == 404 ]]; then
  grep -Eq '/(layanan|armada|galeri)(/|<|")' <<<"$sitemap" && rc=1 || rc=0
  assert "/sitemap.xml excludes empty lists and service details" "$rc"
else
  slugs="$(sed -nE 's|.*<loc>https?://[^/]+/layanan/([a-z0-9-]+)</loc>.*|\1|p' <<<"$sitemap")"
  [[ -n "$slugs" ]] && rc=0 || rc=1
  assert "/sitemap.xml lists published services" "$rc"
  while IFS= read -r slug; do
    [[ -n "$slug" ]] || continue
    check 200 "/layanan/$slug"
    check 200 "/id/layanan/$slug"
    [[ "$sitemap" == *"/id/layanan/$slug</loc>"* ]] && rc=0 || rc=1
    assert "/sitemap.xml lists /id/layanan/$slug" "$rc"
  done <<<"$slugs"
fi
[[ "$(fetch '/sitemap.xml?preview=1')" == "$sitemap" && -n "$sitemap" ]] && rc=0 || rc=1
assert "/sitemap.xml?preview=1 is identical to /sitemap.xml" "$rc"

if [[ "$failures" -eq 0 ]]; then
  echo "ALL OK"
else
  echo "${failures} check(s) failed" >&2
  exit 1
fi
