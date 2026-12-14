import { hasRichText, sanitizeRichText } from "@sbi/core/sanitize";
export { hasRichText };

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
