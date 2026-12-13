import type { AboutView } from "@sbi/core";
import { hasRichText } from "./rich-text";
import { hasContent } from "./visibility";

/** The About page has something to show: profile text, founding year, vision, mission or a legal document. */
export function aboutHasContent(about: AboutView | null): about is AboutView {
  if (!about) return false;
  return (
    hasRichText(about.bodyHtml) ||
    (about.foundedYear !== null && about.foundedYear > 0) ||
    hasContent(about.vision) ||
    hasContent(about.mission) ||
    (about.legalDocs ?? []).some((d) => hasContent(d?.name))
  );
}
