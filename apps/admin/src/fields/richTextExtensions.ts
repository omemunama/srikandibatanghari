import Link from '@tiptap/extension-link'
import StarterKit from '@tiptap/starter-kit'

/**
 * Link targets the editor accepts: absolute http, https, mailto and tel only.
 * The server sanitiser keeps the same schemes; refusing the rest here means a
 * `javascript:` or `data:` address cannot even be typed into the editor.
 */
export function isAllowedLink(url: string): boolean {
  return /^(https?:\/\/[^\s/]|mailto:[^\s]|tel:[^\s])/i.test(url.trim())
}

/**
 * The editor can only produce a subset of what the server keeps
 * (`p br strong em ul ol li h2 h3 a`). Everything else is switched off, so
 * pasted images, iframes, code, rules, quotes, underline and strike-through
 * are dropped by the schema before they reach the form.
 */
export const richTextExtensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    blockquote: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    underline: false,
    link: false,
    trailingNode: false,
  }),
  Link.configure({
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    markdownLinks: false,
    protocols: ['mailto', 'tel'],
    HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
    isAllowedUri: (url) => isAllowedLink(url),
  }),
]
