/**
 * Section visibility (spec 5.3, direction.md 3.5): a section whose data is empty is not rendered
 * at all, heading and spacing included. Pure, no DOM.
 */

/**
 * True when `v` holds something worth rendering: a non-blank string, a finite number, `true`,
 * an array with at least one item that has content, or an object with at least one field that
 * has content. `null`, `undefined`, `''`, whitespace, `[]`, `{}` and `false` are empty.
 */
export function hasContent(v: unknown): boolean {
  if (v === null || v === undefined) return false
  if (typeof v === 'string') return v.trim() !== ''
  if (typeof v === 'number') return Number.isFinite(v)
  if (typeof v === 'boolean') return v
  if (Array.isArray(v)) return v.some(hasContent)
  if (typeof v === 'object') return Object.values(v as Record<string, unknown>).some(hasContent)
  return true
}

/**
 * Motion runs only when the visitor has not asked for reduced motion (direction.md 8.3).
 * `mq` is `window.matchMedia` (or a stub in tests).
 */
export function shouldAnimate(mq: (q: string) => { matches: boolean }): boolean {
  return !mq('(prefers-reduced-motion: reduce)').matches
}
