#!/usr/bin/env node
/**
 * Remove the white page background that `pdftocairo -svg` draws as a real
 * path (Chromium prints a white rectangle behind the artwork).
 *
 * Usage: node scripts/strip-svg-background.mjs <in.svg> <out.svg>
 *
 * Safe by construction:
 *  - The SVG is tokenised with htmlparser2 (xmlMode); nothing is re-serialised.
 *    The output is the input with exact source ranges cut out, so the artwork
 *    paths stay byte-for-byte identical.
 *  - Only an element that is (a) a <path> or <rect>, (b) filled pure white and
 *    fully opaque, and (c) an axis-aligned rectangle covering at least 95% of
 *    the viewBox is removed. Its wrapper <g> goes with it only when the wrapper
 *    held nothing else, then any <clipPath> / <defs> left unreferenced.
 *  - The viewBox is then tightened to the artwork (plus 2% padding) so the logo
 *    does not carry the empty page margins. Only the root <svg> width, height and
 *    viewBox attributes change; path data is never touched.
 *  - Afterwards it asserts: no white fill left, exactly the expected elements
 *    removed, and every remaining path is untouched. Any surprise exits non-zero.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// htmlparser2 is a dependency of @sbi/core, not of the repo root.
const { Parser } = createRequire(path.join(root, 'packages/core/package.json'))('htmlparser2')

const [inFile, outFile] = process.argv.slice(2)
if (!inFile || !outFile) {
  console.error('usage: strip-svg-background.mjs <in.svg> <out.svg>')
  process.exit(2)
}
const source = readFileSync(inFile, 'utf8')

/** Parse an SVG colour that is pure white, in the forms poppler/cairo and designers use. */
function isWhite(fill) {
  const v = (fill ?? '').trim().toLowerCase()
  if (v === '#fff' || v === '#ffffff' || v === 'white') return true
  const m = /^rgb\(\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*,\s*([\d.]+)(%?)\s*\)$/.exec(v)
  if (!m) return false
  const full = (n, pct) => (pct ? Number(n) >= 99.999 : Number(n) >= 255)
  return full(m[1], m[2]) && full(m[3], m[4]) && full(m[5], m[6])
}

/** Bounding box of a path made only of absolute M/L/H/V/Z commands, or null if it has anything else. */
function rectangleBox(d) {
  const tokens = d.match(/[A-Za-z]|-?[\d.]+(?:e-?\d+)?/gi)
  if (!tokens) return null
  const pts = []
  let i = 0
  let cmd = ''
  let cx = 0
  let cy = 0
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) cmd = tokens[i++]
    if (cmd === 'Z' || cmd === 'z') continue
    if (cmd === 'M' || cmd === 'L') {
      cx = Number(tokens[i++])
      cy = Number(tokens[i++])
    } else if (cmd === 'H') cx = Number(tokens[i++])
    else if (cmd === 'V') cy = Number(tokens[i++])
    else return null // curves, relative moves, arcs: not a plain rectangle
    pts.push([cx, cy])
  }
  const xs = [...new Set(pts.map((p) => p[0]))]
  const ys = [...new Set(pts.map((p) => p[1]))]
  if (xs.length !== 2 || ys.length !== 2) return null // axis-aligned rectangle has exactly 2 x and 2 y values
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.abs(xs[0] - xs[1]), h: Math.abs(ys[0] - ys[1]) }
}

// ---- pass 1: collect elements with their source ranges
const stack = []
const elements = [] // { name, attrs, start, end, parent, children }
let root_ = null
const parser = new Parser(
  {
    onopentag(name, attrs) {
      const el = { name, attrs, start: parser.startIndex, end: -1, parent: stack.at(-1) ?? null, children: [] }
      el.parent?.children.push(el)
      if (!el.parent) root_ ??= el
      elements.push(el)
      stack.push(el)
    },
    onclosetag() {
      const el = stack.pop()
      // endIndex points at the last character of the closing tag (or of a self-closing tag).
      el.end = parser.endIndex + 1
    },
  },
  { xmlMode: true },
)
parser.write(source)
parser.end()
if (!root_ || root_.name !== 'svg') throw new Error('not an SVG document')

const vb = (root_.attrs.viewBox ?? '').split(/[\s,]+/).map(Number)
if (vb.length !== 4 || vb.some((n) => !Number.isFinite(n))) throw new Error('SVG has no usable viewBox')
const [, , vbW, vbH] = vb

// ---- pass 2: find the background rectangle(s)
const backgrounds = elements.filter((el) => {
  if (el.name !== 'path' && el.name !== 'rect') return false
  if (!isWhite(el.attrs.fill)) return false
  if (el.attrs['fill-opacity'] !== undefined && Number(el.attrs['fill-opacity']) < 1) return false
  if (el.attrs.stroke && el.attrs.stroke !== 'none') return false
  let box
  if (el.name === 'rect') box = { w: Number(el.attrs.width), h: Number(el.attrs.height) }
  else box = rectangleBox(el.attrs.d ?? '')
  return box && box.w >= 0.95 * vbW && box.h >= 0.95 * vbH
})
if (backgrounds.length !== 1) throw new Error(`expected exactly 1 white background element, found ${backgrounds.length}`)

// ---- pass 3: decide what to cut
const cuts = new Set([backgrounds[0]])
let wrapper = backgrounds[0].parent
while (wrapper && wrapper !== root_ && wrapper.name === 'g' && wrapper.children.every((c) => cuts.has(c))) {
  cuts.add(wrapper)
  wrapper = wrapper.parent
}
// The wrapper's clip-path def is only removed when nothing else references it.
const cutText = (el) => source.slice(el.start, el.end)
/** Cuts that are not inside another cut: ranges must not overlap when applied. */
const outermost = () => [...cuts].filter((c) => { for (let p = c.parent; p; p = p.parent) if (cuts.has(p)) return false; return true })
const without = (list) => {
  let text = source
  for (const c of [...list].sort((a, b) => b.start - a.start)) text = text.slice(0, c.start) + text.slice(c.end)
  return text
}
const afterCut = without(outermost())
const clipRefs = new Set()
for (const c of cuts) {
  const m = /url\(#([^)]+)\)/.exec(c.attrs['clip-path'] ?? '')
  if (m) clipRefs.add(m[1])
}
for (const id of clipRefs) {
  const stillUsed = afterCut.includes(`url(#${id})`)
  const def = elements.find((el) => el.name === 'clipPath' && el.attrs.id === id)
  if (def && !stillUsed) cuts.add(def)
}
// Drop <defs> that end up empty.
for (const defs of elements.filter((el) => el.name === 'defs')) {
  if (defs.children.length > 0 && defs.children.every((c) => cuts.has(c))) cuts.add(defs)
}

// ---- apply, then assert
let out = source
for (const c of outermost().sort((a, b) => b.start - a.start)) {
  // Also swallow the line break that followed the element so no blank lines are left.
  const end = out[c.end] === '\n' ? c.end + 1 : c.end
  out = out.slice(0, c.start) + out.slice(end)
}

const paintedBefore = elements.filter((e) => e.name === 'path' && !cuts.has(e) && !cuts.has(e.parent)).map(cutText)
const checkElements = []
const checker = new Parser({ onopentag: (name, attrs) => checkElements.push({ name, attrs }) }, { xmlMode: true })
checker.write(out)
checker.end()
const outPaths = checkElements.filter((e) => e.name === 'path')
if (checkElements[0]?.name !== 'svg') throw new Error('output is not an SVG')
if (checkElements.some((e) => isWhite(e.attrs.fill))) throw new Error('a white fill is still present')
if (outPaths.length !== paintedBefore.length) throw new Error(`unexpected number of paths in the output: ${outPaths.length} vs ${paintedBefore.length}; cut: ${[...cuts].map((c) => c.name)}`)
for (const text of paintedBefore) if (!out.includes(text)) throw new Error('an artwork path was altered')
if (clipRefs.size && [...clipRefs].some((id) => out.includes(`url(#${id})`) !== !cuts.has(elements.find((e) => e.attrs.id === id)))) {
  throw new Error('clip-path reference left dangling')
}

// ---- tighten the viewBox to the artwork (absolute M/L/C/Z path data, as poppler writes it)
function pathPoints(d) {
  const nums = d.match(/[A-Za-z]|-?[\d.]+(?:e-?\d+)?/gi) ?? []
  const pts = []
  let cmd = ''
  for (let i = 0; i < nums.length; ) {
    if (/[A-Za-z]/.test(nums[i])) cmd = nums[i++]
    if (cmd === 'Z' || cmd === 'z') continue
    if (!'MLC'.includes(cmd)) throw new Error(`cannot compute a bounding box: path command ${cmd}`)
    const take = cmd === 'C' ? 6 : 2
    for (let k = 0; k < take; k += 2) pts.push([Number(nums[i + k]), Number(nums[i + k + 1])])
    i += take
  }
  return pts
}
const all = outPaths.flatMap((p) => pathPoints(p.attrs.d))
const minX = Math.min(...all.map((p) => p[0]))
const maxX = Math.max(...all.map((p) => p[0]))
const minY = Math.min(...all.map((p) => p[1]))
const maxY = Math.max(...all.map((p) => p[1]))
const pad = 0.02 * Math.max(maxX - minX, maxY - minY)
const box = [minX - pad, minY - pad, maxX - minX + 2 * pad, maxY - minY + 2 * pad].map((n) => Math.round(n * 100) / 100)
const svgTag = /<svg\b[^>]*>/.exec(out)[0]
const newTag = svgTag
  .replace(/\bviewBox="[^"]*"/, `viewBox="${box.join(' ')}"`)
  .replace(/\bwidth="[^"]*"/, `width="${box[2]}pt"`)
  .replace(/\bheight="[^"]*"/, `height="${box[3]}pt"`)
if (newTag === svgTag) throw new Error('could not rewrite the root <svg> tag')
out = out.replace(svgTag, newTag)

writeFileSync(outFile, out)
console.log(
  `removed ${[...cuts].map((c) => `<${c.name}${c.attrs.id ? ` id="${c.attrs.id}"` : ''}>`).join(', ')}; ` +
    `${outPaths.length} artwork path(s) kept untouched; viewBox tightened to ${box.join(' ')} -> ${outFile}`,
)
