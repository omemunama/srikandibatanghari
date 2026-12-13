import { sanitizeRichText } from "@sbi/core/sanitize";

/** Visible text of a Tiptap field, without tags and no-break spaces. */
function textOf(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;| /g, " ").trim();
}

/** True when a rich-text field has visible text (an empty editor saves "<p></p>"). */
export function hasRichText(html: string | null | undefined): boolean {
  return typeof html === "string" && textOf(html) !== "";
}

/**
 * HTML for `set:html` in element-body position only (never in an attribute or <meta>). The admin
 * already sanitises on save (packages/core/src/admin-service.ts); it is sanitised again here, on
 * render, so a row written outside the admin (D1 console, import) cannot inject markup. The
 * sanitiser output only ever holds allowlisted tags and a validated href with a fixed rel.
 */
export function richTextHtml(html: string | null | undefined): string {
  if (!hasRichText(html)) return "";
  return sanitizeRichText(html!);
}
