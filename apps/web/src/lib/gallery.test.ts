import { describe, expect, it } from "vitest";
import { galleryModel } from "./gallery";

type Item = Parameters<typeof galleryModel>[0][number];
const media = { id: 1, key: "k.jpg", mime: "image/jpeg", width: 800, height: 600 };
const item = (id: number, category: "fleet" | "office", alt: string | null, caption: string | null = null): Item =>
  ({ id, status: "published", sortOrder: id, category, media, alt, caption, fellBack: false }) as Item;

describe("galleryModel", () => {
  it("offers no filter when only one category has items (no empty office chip)", () => {
    const m = galleryModel([item(1, "fleet", "a"), item(2, "fleet", "b")], null);
    expect(m.categories).toEqual(["fleet"]);
    expect(m.showFilter).toBe(false);
    expect(m.active).toBeNull();
    expect(m.cells.map((c) => c.hidden)).toEqual([false, false]);
  });

  it("offers a filter when both categories have items, fleet first", () => {
    const m = galleryModel([item(1, "office", "a"), item(2, "fleet", "b")], null);
    expect(m.categories).toEqual(["fleet", "office"]);
    expect(m.showFilter).toBe(true);
  });

  it("applies a valid ?kategori= by hiding the other cells (all stay in the DOM)", () => {
    const m = galleryModel([item(1, "office", "a"), item(2, "fleet", "b")], "office");
    expect(m.active).toBe("office");
    expect(m.cells.map((c) => [c.item.id, c.hidden])).toEqual([[1, false], [2, true]]);
  });

  it("ignores an unknown or empty category in the URL", () => {
    for (const k of ["kantor", "x", "", "office"]) {
      const m = galleryModel([item(1, "fleet", "a")], k);
      expect(m.active, k).toBeNull();
      expect(m.cells[0]?.hidden).toBe(false);
    }
  });

  it("uses the alt text, falls back to the caption, and drops a photo with neither", () => {
    const m = galleryModel([item(1, "fleet", " Alt "), item(2, "fleet", "", "Keterangan"), item(3, "fleet", null, " ")], null);
    expect(m.cells.map((c) => c.alt)).toEqual(["Alt", "Keterangan"]);
  });

  it("is empty when there is nothing to show", () => {
    expect(galleryModel([], null)).toEqual({ categories: [], showFilter: false, active: null, cells: [] });
  });
});
