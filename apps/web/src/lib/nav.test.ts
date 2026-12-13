import { describe, expect, it } from "vitest";
import { navPresence, visibleNavItems } from "./nav";

const all = { about: true, services: true, fleet: true, gallery: true, contact: true };

describe("visibleNavItems", () => {
  it("lists every page when all have content, or when presence is unknown (error pages)", () => {
    const paths = ["/", "/tentang", "/layanan", "/armada", "/galeri", "/kontak"];
    expect(visibleNavItems(all).map((i) => i.path)).toEqual(paths);
    expect(visibleNavItems(undefined).map((i) => i.path)).toEqual(paths);
  });

  it("hides a page whose data is empty; home always stays", () => {
    const items = visibleNavItems({ about: false, services: true, fleet: false, gallery: false, contact: false });
    expect(items.map((i) => i.path)).toEqual(["/", "/layanan"]);
    expect(visibleNavItems({ about: false, services: false, fleet: false, gallery: false, contact: false }).map((i) => i.path)).toEqual(["/"]);
  });
});

describe("navPresence", () => {
  const shell = (over: Partial<{ phone: string | null; address: string | null }> = {}) => ({
    presence: { services: true, fleet: false, gallery: true, about: false },
    settings: { phone: null, address: null, ...over },
  });

  it("copies the page presence and derives Kontak from the contact links", () => {
    expect(navPresence(shell(), { whatsapp: "https://wa.me/62", mailto: null })).toEqual({
      about: false, services: true, fleet: false, gallery: true, contact: true,
    });
    expect(navPresence(shell(), { whatsapp: null, mailto: "mailto:a@b.co" }).contact).toBe(true);
  });

  it("Kontak needs a usable link, a phone or an address", () => {
    expect(navPresence(shell(), { whatsapp: null, mailto: null }).contact).toBe(false);
    expect(navPresence(shell({ phone: "  " }), { whatsapp: null, mailto: null }).contact).toBe(false);
    expect(navPresence(shell({ phone: "0741 123" }), { whatsapp: null, mailto: null }).contact).toBe(true);
    expect(navPresence(shell({ address: "Jambi" }), { whatsapp: null, mailto: null }).contact).toBe(true);
    expect(navPresence({ ...shell(), settings: null }, { whatsapp: null, mailto: null }).contact).toBe(false);
  });
});
