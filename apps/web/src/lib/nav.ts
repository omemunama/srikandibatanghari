import { navItems } from "../i18n/ui";

/** Which inner pages have content to show (see visibleNavItems). */
export type NavPresence = { about: boolean; services: boolean; fleet: boolean; gallery: boolean; contact: boolean };

const pageOf: Record<(typeof navItems)[number]["path"], keyof NavPresence | null> = {
  "/": null,
  "/tentang": "about",
  "/layanan": "services",
  "/armada": "fleet",
  "/galeri": "gallery",
  "/kontak": "contact",
};

/**
 * Rule (Task 17): a page whose data is empty is not linked from the header, mobile menu or footer,
 * and the page itself answers 404 (the themed page). Beranda is always linked. Without presence
 * data (the error pages, which read nothing from D1) every page is listed.
 *   Tentang  - About has profile text, vision, mission, founding year or a legal document
 *   Layanan  - at least one visible service       Armada - at least one visible fleet item
 *   Galeri   - at least one visible photo          Kontak - a usable WhatsApp number or email,
 *                                                           or a phone number or address
 * "Visible" = published, or also draft in a verified admin preview.
 */
export function visibleNavItems(presence: NavPresence | undefined) {
  return navItems.filter((item) => {
    const key = pageOf[item.path];
    return !presence || key === null || presence[key];
  });
}

/** Presence for the navigation from a page's data (packages/core PageShell) and its contact links. */
export function navPresence(
  shell: { presence: { services: boolean; fleet: boolean; gallery: boolean; about: boolean }; settings: { phone: string | null; address: string | null } | null },
  links: { whatsapp: string | null; mailto: string | null },
): NavPresence {
  const { services, fleet, gallery, about } = shell.presence;
  const contact = Boolean(links.whatsapp || links.mailto || shell.settings?.phone?.trim() || shell.settings?.address?.trim());
  return { about, services, fleet, gallery, contact };
}
