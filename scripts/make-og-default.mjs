#!/usr/bin/env node
/**
 * Generate the default Open Graph card: 1200x630, brand green #008352, white logo centred.
 *
 *   node scripts/make-og-default.mjs
 *
 * Writes apps/web/public/og-default.png (committed; the site serves it as a static asset and
 * lib/seo.ts points og:image at it when a page has no photo and Settings has no default image).
 * Local only, no network. The logo is the single-colour mask the header uses
 * (apps/web/src/assets/logo-mask.svg), filled white. `sharp` is not a dependency of this repo
 * itself; it is resolved through astro, which depends on it.
 */
import { readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const astroPkg = realpathSync(path.join(root, 'apps/web/node_modules/astro/package.json'))
const sharp = createRequire(astroPkg)('sharp')

const WIDTH = 1200
const HEIGHT = 630
const BRAND = '#008352'
const LOGO_WIDTH = 760

const svg = readFileSync(path.join(root, 'apps/web/src/assets/logo-mask.svg'), 'utf8')
const [, vbW, vbH] = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg) ?? []
if (!vbW || !vbH) throw new Error('logo-mask.svg has no viewBox')
const logoHeight = Math.round((LOGO_WIDTH * Number(vbH)) / Number(vbW))

// Size the root element in px and fill the (unfilled) paths white.
const logoSvg = svg
  .replace(/(<svg\b[^>]*?)\swidth="[^"]*"/, '$1')
  .replace(/(<svg\b[^>]*?)\sheight="[^"]*"/, '$1')
  .replace('<svg ', `<svg width="${LOGO_WIDTH}" height="${logoHeight}" `)
  .replace(/<path /g, '<path fill="#ffffff" ')

const logo = await sharp(Buffer.from(logoSvg)).png().toBuffer()
const out = path.join(root, 'apps/web/public/og-default.png')
await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: BRAND } })
  .composite([{ input: logo, left: Math.round((WIDTH - LOGO_WIDTH) / 2), top: Math.round((HEIGHT - logoHeight) / 2) }])
  .png({ compressionLevel: 9 })
  .toFile(out)
console.log(`wrote ${path.relative(root, out)} (${WIDTH}x${HEIGHT}, logo ${LOGO_WIDTH}x${logoHeight})`)
