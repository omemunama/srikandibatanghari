import { Parser } from 'htmlparser2'
import { describe, expect, it } from 'vitest'
import { sanitizeRichText } from './sanitize'

const ALLOWED_TAGS = new Set(['p', 'br', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'h2', 'h3', 'blockquote', 'a'])

/** Re-parse sanitised output and report every tag/attribute that is not on the allowlist. */
function violations(html: string): string[] {
  const found: string[] = []
  const parser = new Parser({
    onopentag(name, attribs) {
      if (!ALLOWED_TAGS.has(name)) found.push(`tag:${name}`)
      for (const [attr, value] of Object.entries(attribs)) {
        const ok =
          name === 'a' &&
          ((attr === 'rel' && value === 'noopener noreferrer') ||
            (attr === 'href' && !/^\s*(javascript|data|vbscript):/i.test(value)))
        if (!ok) found.push(`attr:${name}.${attr}=${value}`)
      }
    },
    oncomment(data) {
      found.push(`comment:${data}`)
    },
    onprocessinginstruction(name) {
      found.push(`pi:${name}`)
    },
  })
  parser.write(html)
  parser.end()
  return found
}

// The brief's payload table, verbatim.
const briefCases: Array<[string, string]> = [
  ['<script>alert(1)</script><p>ok</p>', '<p>ok</p>'],
  ['<img src=x onerror=alert(1)>', ''],
  ['<a href="javascript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href=" JaVaScRiPt:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="data:text/html,x">x</a>', '<a>x</a>'],
  ['<a href="https://a.com" target="_blank">x</a>', '<a href="https://a.com" rel="noopener noreferrer">x</a>'],
  ['<iframe src="https://e.com"></iframe>', ''],
  ['<p style="color:red">x</p>', '<p>x</p>'],
  ['<ScRiPt>x</ScRiPt>', ''],
  ['<svg onload=alert(1)>', ''],
  ['<p>aman</p>', '<p>aman</p>'],
]

// Extra adversarial cases with the exact expected output.
const extraCases: Array<[string, string]> = [
  // Encoded / obfuscated schemes
  ['<a href="&#106;avascript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="&#x6A;avascript&#x3A;alert(1)">x</a>', '<a>x</a>'],
  ['<a href="&#106avascript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="javascript&colon;alert(1)">x</a>', '<a>x</a>'],
  ['<a href="java\tscript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="java\nscript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="java&#x09;script:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="java&#13;script:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="\x01javascript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="java\x00script:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="vbscript:msgbox(1)">x</a>', '<a>x</a>'],
  ['<a href="DATA:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>', '<a>x</a>'],
  ['<a href="file:///etc/passwd">x</a>', '<a>x</a>'],
  ['<a href="ftp://a.com">x</a>', '<a>x</a>'],
  // Protocol-relative and backslash tricks that leave the origin
  ['<a href="//evil.com">x</a>', '<a>x</a>'],
  ['<a href="/\\evil.com">x</a>', '<a>x</a>'],
  ['<a href="\\\\evil.com">x</a>', '<a>x</a>'],
  ['<a href=" //evil.com">x</a>', '<a>x</a>'],
  ['<a href="/\t/evil.com">x</a>', '<a>x</a>'],
  ['<a href="https:evil.com">x</a>', '<a href="https:evil.com" rel="noopener noreferrer">x</a>'],
  // Scheme-looking relative values (non-ASCII prefix, digit-first) are refused outright
  ['<a href="\u2028javascript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="&#xFEFF;javascript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="&nbsp;javascript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="1javascript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="&#0000106&#0000097&#0000118&#0000097&#0000115&#0000099&#0000114&#0000105&#0000112&#0000116&#0000058alert(1)">x</a>', '<a>x</a>'],
  ['<a href="jav&#x41;script&#58;alert(1)">x</a>', '<a>x</a>'],
  ['<a href="&Tab;javascript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="https://a.com/x:y">x</a>', '<a href="https://a.com/x:y" rel="noopener noreferrer">x</a>'],
  ['<a href="/a:b">x</a>', '<a href="/a:b" rel="noopener noreferrer">x</a>'],
  ['<a href="?q=a:b#c:d">x</a>', '<a href="?q=a:b#c:d" rel="noopener noreferrer">x</a>'],
  ['<IMG """><SCRIPT>alert("XSS")</SCRIPT>">', '"&gt;'],
  ['<a href="">x</a>', '<a>x</a>'],
  ['<a href="   ">x</a>', '<a>x</a>'],
  // Allowed schemes and same-origin relative links
  ['<a href="mailto:info@srikandibatanghari.co.id">m</a>', '<a href="mailto:info@srikandibatanghari.co.id" rel="noopener noreferrer">m</a>'],
  ['<a href="tel:+6287872611698">t</a>', '<a href="tel:+6287872611698" rel="noopener noreferrer">t</a>'],
  ['<a href="HTTPS://A.COM/x?y=1&amp;z=2">x</a>', '<a href="HTTPS://A.COM/x?y=1&amp;z=2" rel="noopener noreferrer">x</a>'],
  ['<a href="http://a.com">x</a>', '<a href="http://a.com" rel="noopener noreferrer">x</a>'],
  ['<a href="  https://a.com  ">x</a>', '<a href="https://a.com" rel="noopener noreferrer">x</a>'],
  ['<a href="/layanan">x</a>', '<a href="/layanan" rel="noopener noreferrer">x</a>'],
  ['<a href="#kontak">x</a>', '<a href="#kontak" rel="noopener noreferrer">x</a>'],
  ['<a href="en/layanan?a=1">x</a>', '<a href="en/layanan?a=1" rel="noopener noreferrer">x</a>'],
  // Attribute injection
  ['<a href=x onclick=alert(1)>x</a>', '<a href="x" rel="noopener noreferrer">x</a>'],
  ['<a href=https://a.com onmouseover=alert(1)>x</a>', '<a href="https://a.com" rel="noopener noreferrer">x</a>'],
  ['<a href=\'https://a.com/"onmouseover="alert(1)\'>x</a>', '<a href="https://a.com/&quot;onmouseover=&quot;alert(1)" rel="noopener noreferrer">x</a>'],
  ['<a href="https://a.com/<script>">x</a>', '<a href="https://a.com/&lt;script&gt;" rel="noopener noreferrer">x</a>'],
  ['<a href="https://a.com" href="javascript:alert(1)">x</a>', '<a href="https://a.com" rel="noopener noreferrer">x</a>'],
  ['<a href="javascript:alert(1)" href="https://a.com">x</a>', '<a>x</a>'],
  ['<a rel="opener" href="https://a.com">x</a>', '<a href="https://a.com" rel="noopener noreferrer">x</a>'],
  ['<a HREF="https://a.com" TARGET=_blank>x</a>', '<a href="https://a.com" rel="noopener noreferrer">x</a>'],
  ['<p onclick="alert(1)" class="c" id="i" title="t">a</p>', '<p>a</p>'],
  ['<strong/onmouseover=alert(1)>b</strong>', '<strong>b</strong>'],
  // Dangerous containers: tag AND content dropped
  ['<style>p{color:red}</style><p>a</p>', '<p>a</p>'],
  ['<math><mi xlink:href="javascript:alert(1)">x</mi></math>', ''],
  ['<svg><script>alert(1)</script><text>t</text></svg>', ''],
  ['<object data="x.swf"><p>fallback</p></object>', ''],
  ['<embed src="x.swf">', ''],
  ['<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>', ''],
  ['<template><p>t</p></template>', ''],
  ['<textarea><p>t</p></textarea>', ''],
  ['<title>t</title>', ''],
  ['<xmp><p>t</p></xmp>', ''],
  ['<noembed>t</noembed>', ''],
  ['<noframes>t</noframes>', ''],
  ['<select><option>o</option></select>', ''],
  ['<applet code="x">t</applet>', ''],
  // Void / head elements dropped
  ['<base href="https://evil.com/"><p>a</p>', '<p>a</p>'],
  ['<meta http-equiv="refresh" content="0;url=javascript:alert(1)">', ''],
  ['<link rel="stylesheet" href="https://evil.com/x.css">', ''],
  ['<input autofocus onfocus=alert(1)>', ''],
  ['<video><source onerror=alert(1)></video>', ''],
  // Benign disallowed wrappers: tag dropped, text kept
  ['<div>a <span>b</span></div>', 'a b'],
  ['<form action="https://evil.com"><p>a</p><button>b</button></form>', '<p>a</p>b'],
  ['<h1>Judul</h1><h4>Sub</h4>', 'JudulSub'],
  ['<table><tr><td>c</td></tr></table>', 'c'],
  ['<details open ontoggle=alert(1)><summary>s</summary>d</details>', 'sd'],
  // Malformed / nested / mutation-style
  ['<<script>script>alert(1)</script>', '&lt;'],
  // Tag name is `scr<script` (as in browsers); the rest is inert text.
  ['<scr<script>ipt>alert(1)</script>', 'ipt&gt;alert(1)'],
  // Tag name is `script<p`, not a script element; stray `</p>` becomes `<p></p>` as in browsers.
  ['<script<p>x</p>', 'x<p></p>'],
  ['<p>a</p></script><script>alert(1)', '<p>a</p>'],
  ['<img src="x` `<script>alert(1)</script>"` `>', ''],
  // A nested `a` closes the open one, matching the browser's tree.
  [
    '<a href="https://a.com"><a href="https://b.com">x</a></a>',
    '<a href="https://a.com" rel="noopener noreferrer"></a><a href="https://b.com" rel="noopener noreferrer">x</a>',
  ],
  ['<p>unclosed <strong>bold', '<p>unclosed <strong>bold</strong></p>'],
  ['<ul><li>a<li>b</ul>', '<ul><li>a</li><li>b</li></ul>'],
  ['<p>a<h2>b</h2>', '<p>a</p><h2>b</h2>'],
  ['</p>', '<p></p>'],
  ['</br>', '<br>'],
  ['<br/><br>', '<br><br>'],
  ['</strong>x', 'x'],
  // Tag cut off mid-attribute at EOF inside dropped content: htmlparser2 reports a
  // close for `a` that never opened; output must stay balanced (found by the fuzz test).
  ['<ul>x<svg><a href="<!</p>', '<ul>x</ul>'],
  ['<p>a<a href="https://a.com', '<p>a</p>'],
  // Comments, CDATA, doctype, processing instructions
  ['<!-- <script>alert(1)</script> --><p>a</p>', '<p>a</p>'],
  ['<!--><img src=x onerror=alert(1)>-->', '--&gt;'],
  // htmlparser2 drops the whole CDATA section (browsers end the bogus comment at the
  // first `>`): the difference only ever loses content, never emits markup.
  ['<![CDATA[<script>alert(1)</script>]]><p>a</p>', '<p>a</p>'],
  ['<!DOCTYPE html><p>a</p>', '<p>a</p>'],
  ['<?xml version="1.0"?><p>a</p>', '<p>a</p>'],
  // Text is re-escaped
  ['<p>a &lt;script&gt;alert(1)&lt;/script&gt; b</p>', '<p>a &lt;script&gt;alert(1)&lt;/script&gt; b</p>'],
  ['<p>5 > 3 & "q" \'r\'</p>', '<p>5 &gt; 3 &amp; "q" \'r\'</p>'],
  ['<p>&amp;lt;script&amp;gt;</p>', '<p>&amp;lt;script&amp;gt;</p>'],
  // Full Tiptap-style document passes through unchanged (except link rel/target)
  [
    '<h2>Layanan</h2><p>Kami <strong>melayani</strong> <em>angkutan</em> <u>BBM</u> <s>lama</s>.</p><ul><li><p>Satu</p></li></ul><ol><li><p>Dua</p></li></ol><blockquote><p>Kutipan</p></blockquote><h3>Kontak</h3><p>Baris<br>baru</p>',
    '<h2>Layanan</h2><p>Kami <strong>melayani</strong> <em>angkutan</em> <u>BBM</u> <s>lama</s>.</p><ul><li><p>Satu</p></li></ul><ol><li><p>Dua</p></li></ol><blockquote><p>Kutipan</p></blockquote><h3>Kontak</h3><p>Baris<br>baru</p>',
  ],
  [
    '<p><a target="_blank" rel="noopener noreferrer nofollow" href="https://a.com">x</a></p>',
    '<p><a href="https://a.com" rel="noopener noreferrer">x</a></p>',
  ],
  ['', ''],
]

describe('sanitizeRichText', () => {
  describe('brief payloads', () => {
    it.each(briefCases)('%j', (input, expected) => {
      expect(sanitizeRichText(input)).toBe(expected)
    })
  })

  describe('adversarial payloads', () => {
    it.each(extraCases)('%j', (input, expected) => {
      expect(sanitizeRichText(input)).toBe(expected)
    })
  })

  const all = [...briefCases, ...extraCases].map(([input]) => input)

  it('is idempotent', () => {
    for (const input of all) {
      const once = sanitizeRichText(input)
      expect(sanitizeRichText(once), input).toBe(once)
    }
  })

  it('output re-parses to allowed tags and attributes only', () => {
    for (const input of all) {
      expect(violations(sanitizeRichText(input)), input).toEqual([])
    }
  })

  it('keeps its invariants on randomised token soup', () => {
    const tokens = [
      '<', '>', '/', '"', "'", '=', ' ', '\t', '&', '#', ';', ':', '!', '-', '[', ']', '?', 'x',
      '<a href="', '<a href=', 'javascript:', 'https://a.com', '//e.com', '<script>', '</script>',
      '<p>', '</p>', '<svg>', '<math>', '<style>', '<!--', '-->', '<![CDATA[', ']]>', 'onerror=',
      '<img src=x ', '<strong>', '</a>', '<br/>', '&#106;', '&lt;', '<noscript>', '</noscript>',
      '<textarea>', '</title>', '<li>', '<ul>', '\u0000', '\u2028',
    ]
    let seed = 0x5eed
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      return seed % n
    }
    for (let i = 0; i < 5000; i++) {
      let input = ''
      const len = 1 + rand(30)
      for (let j = 0; j < len; j++) input += tokens[rand(tokens.length)]
      const once = sanitizeRichText(input)
      expect(violations(once), input).toEqual([])
      expect(sanitizeRichText(once), input).toBe(once)
    }
  })

  it('sanitises a 1 MB input quickly', () => {
    const chunk = '<p>teks <strong>tebal</strong> <script>alert(1)</script><a href="javascript:x" onclick=y>l</a></p>'
    const big = chunk.repeat(Math.ceil(1_000_000 / chunk.length))
    expect(big.length).toBeGreaterThanOrEqual(1_000_000)
    const started = Date.now()
    const out = sanitizeRichText(big)
    expect(Date.now() - started).toBeLessThan(5000)
    expect(out).not.toContain('<script')
    expect(out).not.toContain('javascript')
    expect(out.startsWith('<p>teks <strong>tebal</strong> <a>l</a></p>')).toBe(true)
  })

  it('stays linear on 1 MB of deeply nested tags (excess depth is discarded)', () => {
    const big = '<blockquote><div>'.repeat(60_000) + 'x'
    const started = Date.now()
    const out = sanitizeRichText(big)
    expect(Date.now() - started).toBeLessThan(2000)
    expect(out).not.toContain('x')
    expect(violations(out)).toEqual([])
    expect(sanitizeRichText(out)).toBe(out)
    const opens = out.split('<blockquote>').length - 1
    expect(opens).toBe(out.split('</blockquote>').length - 1)
    expect(opens).toBeGreaterThan(50)
  })

  it('keeps content nested up to 100 levels', () => {
    const depth = 100
    const html = '<blockquote>'.repeat(depth) + 'x' + '</blockquote>'.repeat(depth)
    expect(sanitizeRichText(html)).toBe(html)
  })

  it('stays fast on 1 MB of stray close tags under a deep stack', () => {
    const big = '<strong>'.repeat(120) + '</em>'.repeat(200_000)
    const started = Date.now()
    const out = sanitizeRichText(big)
    expect(Date.now() - started).toBeLessThan(2000)
    expect(out).toBe('<strong>'.repeat(120) + '</strong>'.repeat(120))
  })

  it('accepts only strings at the type level', () => {
    // @ts-expect-error non-string input is rejected by the signature
    const call = () => sanitizeRichText(42)
    expect(typeof call).toBe('function')
  })
})
