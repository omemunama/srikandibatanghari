#!/usr/bin/env bash
# Prepare the brand and photo assets (Task 21). Idempotent, local only, no network.
#
#   apps/web/public/brand/logo.svg   logo with the white background removed (committed)
#   apps/web/public/brand/logo.png   transparent PNG fallback, 1200 px wide (committed)
#   .local-assets/                   staging copy of the photos + logo for the local media
#                                    seed (git-ignored; the photos are NOT served from the web app)
#
# Needs: pdftocairo (poppler), sips (macOS) and node. Run from anywhere:
#   bash scripts/prepare-assets.sh
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

pdf="assets/LOGO Asli.pdf"
brand_dir="apps/web/public/brand"
stage_dir=".local-assets"

for tool in pdftocairo sips node; do
  command -v "$tool" >/dev/null 2>&1 || { echo "prepare-assets: '$tool' is required but not installed" >&2; exit 1; }
done
[[ -f "$pdf" ]] || { echo "prepare-assets: missing '$pdf'" >&2; exit 1; }

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$brand_dir" "$stage_dir"

# (a) PDF -> SVG, then drop the white page rectangle poppler keeps from the PDF.
pdftocairo -svg "$pdf" "$tmp/logo-raw.svg"
node scripts/strip-svg-background.mjs "$tmp/logo-raw.svg" "$tmp/logo.svg"
cp "$tmp/logo.svg" "$brand_dir/logo.svg"

# (b) Transparent PNG. `pdftocairo -png -transp` would keep the white rectangle (it is real
# artwork in the PDF), so rasterise the cleaned SVG instead; sips keeps the alpha channel.
sips -s format png "$brand_dir/logo.svg" --out "$tmp/logo-full.png" >/dev/null
sips --resampleWidth 1200 "$tmp/logo-full.png" --out "$brand_dir/logo.png" >/dev/null
if [[ "$(sips -g hasAlpha "$brand_dir/logo.png" | awk '/hasAlpha/ {print $2}')" != "yes" ]]; then
  echo "prepare-assets: logo.png has no alpha channel" >&2
  exit 1
fi

# (c) Staging copy for the local media seed. Names match the asset keys the content seed uses.
for n in 1 2 3 4 5 6 7 8; do
  src="assets/foto$n.jpeg"
  [[ -f "$src" ]] || { echo "prepare-assets: missing '$src'" >&2; exit 1; }
  cp "$src" "$stage_dir/foto$n.jpeg"
done
cp "$brand_dir/logo.png" "$stage_dir/logo.png"

echo "prepare-assets: wrote $brand_dir/logo.svg, $brand_dir/logo.png and $stage_dir/ (foto1..8, logo)"
