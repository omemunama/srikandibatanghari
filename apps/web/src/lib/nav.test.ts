import { describe, expect, it } from "vitest";
import { visibleNavItems } from "./nav";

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
