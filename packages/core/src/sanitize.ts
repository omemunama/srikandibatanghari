import { Parser } from 'htmlparser2'

/** Empty Tiptap paragraphs and non-breaking spaces carry no visible text. */
export function hasRichText(html: string | null | undefined): boolean {
  return typeof html === 'string' && html.replace(/<[^<>]*>/g, '').replace(/&nbsp;|&#160;|\u00a0/g, ' ').trim() !== ''
}

/**
 * Server-side sanitiser for Tiptap HTML (spec section 9).
 *
 * The input is tokenised by htmlparser2 (a spec-aware HTML parser that needs no
 * DOM, so it runs in workerd) and the output is rebuilt from scratch: only
 * allowlisted tags are emitted, text is re-escaped, and the only attribute that
 * can ever appear is a validated, double-quoted `href` on `a`, followed by a
 * fixed `rel`. Nothing from the input is copied through verbatim.
 */

const ALLOWED_TAGS = new Set(['p', 'br', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'h2', 'h3', 'blockquote', 'a'])
const VOID_TAGS = new Set(['br'])

/**
 * Elements whose whole subtree (tags and text) is discarded. Everything else
 * that is not allowlisted is unwrapped: the tag goes, its text stays.
 */
const DROP_CONTENT_TAGS = new Set([
  'script',
  'style',
  'template',
  'noscript',
  'textarea',
  'title',
  'xmp',
  'iframe',
  'frame',
  'frameset',
  'noembed',
  'noframes',
  'plaintext',
  'object',
  'embed',
  'applet',
  'svg',
  'math',
  'select',
  'head',
  'audio',
  'video',
  'canvas',
])

/** Nesting limit; see the chunked feed in sanitizeRichText. */
const MAX_DEPTH = 128
const CHUNK = 4096

const ALLOWED_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:'])
const REL = 'noopener noreferrer'

/** Placeholder origin used only to resolve relative hrefs; never emitted. */
const RELATIVE_BASE = 'https://relative.invalid/'
const RELATIVE_ORIGIN = 'https://relative.invalid'

function isControlOrSpace(code: number): boolean {
  return code <= 0x20
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) return true
  }
  return false
}

function tryParseUrl(value: string, base?: string): URL | null {
  try {
    return new URL(value, base)
  } catch {
    return null
  }
}

/**
 * Return the href to emit, or null to drop it. `raw` is already entity-decoded
 * by the parser. Mirrors what a browser does with the value (WHATWG URL
 * parsing): tabs/newlines are removed anywhere and C0/space trimmed at the ends.
 */
function safeHref(raw: string): string | null {
  let value = raw.replaceAll('\t', '').replaceAll('\n', '').replaceAll('\r', '')
  let start = 0
  let end = value.length
  while (start < end && isControlOrSpace(value.charCodeAt(start))) start++
  while (end > start && isControlOrSpace(value.charCodeAt(end - 1))) end--
  value = value.slice(start, end)

  if (value === '' || hasControlChar(value)) return null

  // Absolute URL: the scheme decides.
  const absolute = tryParseUrl(value)
  if (absolute) return ALLOWED_SCHEMES.has(absolute.protocol) ? value : null

  // Relative URL. Refuse anything whose first segment holds a colon: a value
  // that only failed to parse as absolute because of an odd prefix (U+2028,
  // BOM, NBSP, leading digit) is not worth the ambiguity.
  for (const ch of value) {
    if (ch === '/' || ch === '?' || ch === '#' || ch === '\\') break
    if (ch === ':') return null
  }

  // It must also stay on the page's own origin. This rejects protocol-relative
  // `//evil.com` and backslash variants like `/\evil.com`, which browsers
  // resolve to another host.
  const resolved = tryParseUrl(value, RELATIVE_BASE)
  if (!resolved || resolved.origin !== RELATIVE_ORIGIN) return null
  return value
}

function escapeText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

function escapeAttr(value: string): string {
  return escapeText(value).replaceAll('"', '&quot;')
}

/** How an open element was handled, so its close tag is handled the same way. */
const Kind = { Emitted: 0, Unwrapped: 1, Dropped: 2 } as const
type Kind = (typeof Kind)[keyof typeof Kind]

export function sanitizeRichText(html: string): string {
  const out: string[] = []
  // Our own record of open elements. Close events are matched by name against
  // it, so output stays balanced even if the parser reports a close without a
  // matching open (htmlparser2 does this for a tag cut off mid-attribute at EOF).
  const stack: Array<{ name: string; kind: Kind }> = []
  const openCount = new Map<string, number>()
  let dropDepth = 0
  let openLinks = 0

  const push = (name: string, kind: Kind) => {
    stack.push({ name, kind })
    openCount.set(name, (openCount.get(name) ?? 0) + 1)
  }

  const popOne = () => {
    const { name, kind } = stack.pop()!
    openCount.set(name, openCount.get(name)! - 1)
    if (kind === Kind.Dropped) {
      dropDepth--
    } else if (kind === Kind.Emitted) {
      if (name === 'a') openLinks--
      if (!VOID_TAGS.has(name)) out.push(`</${name}>`)
    }
  }

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        if (dropDepth > 0 || DROP_CONTENT_TAGS.has(name)) {
          dropDepth++
          push(name, Kind.Dropped)
          return
        }
        // Nested links are invalid HTML; browsers would restructure them.
        if (!ALLOWED_TAGS.has(name) || (name === 'a' && openLinks > 0)) {
          push(name, Kind.Unwrapped)
          return
        }
        if (name === 'a') {
          openLinks++
          const href = attribs.href === undefined ? null : safeHref(attribs.href)
          out.push(href === null ? '<a>' : `<a href="${escapeAttr(href)}" rel="${REL}">`)
        } else {
          out.push(`<${name}>`)
        }
        push(name, Kind.Emitted)
      },
      onclosetag(name) {
        if (!openCount.get(name)) return
        while (stack.length > 0) {
          const top = stack[stack.length - 1]!.name
          popOne()
          if (top === name) break
        }
      },
      ontext(text) {
        if (dropDepth === 0) out.push(escapeText(text))
      },
      // Comments, CDATA, doctypes and processing instructions are ignored.
    },
    { decodeEntities: true, lowerCaseTags: true, lowerCaseAttributeNames: true, recognizeSelfClosing: false },
  )
  // htmlparser2 keeps its open-element stack with unshift/indexOf, so cost grows
  // quadratically with nesting depth (1.7 MB of nested tags took ~9 s). Feed the
  // input in small chunks and stop once nesting exceeds MAX_DEPTH: the rest of a
  // pathologically deep document is discarded (never emitted), keeping the
  // worst case linear. Real Tiptap output nests a few levels deep.
  for (let i = 0; i < html.length && stack.length <= MAX_DEPTH; i += CHUNK) {
    parser.write(html.slice(i, i + CHUNK))
  }
  parser.end()
  while (stack.length > 0) popOne()
  return out.join('')
}
