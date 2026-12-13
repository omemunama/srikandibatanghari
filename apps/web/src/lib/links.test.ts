import { describe, expect, it } from "vitest";
import { withPreview } from "./links";

describe("withPreview", () => {
  it("is a no-op for the public", () => {
    expect(withPreview("/layanan", false)).toBe("/layanan");
    expect(withPreview("/en/", false)).toBe("/en/");
    expect(withPreview("/#industri", false)).toBe("/#industri");
  });

  it("adds ?preview=1 in preview", () => {
    expect(withPreview("/layanan", true)).toBe("/layanan?preview=1");
    expect(withPreview("/en/", true)).toBe("/en/?preview=1");
  });

  it("keeps the hash after the query", () => {
    expect(withPreview("/#industri", true)).toBe("/?preview=1#industri");
    expect(withPreview("/en/#klien", true)).toBe("/en/?preview=1#klien");
  });

  it("appends to an existing query and never doubles it", () => {
    expect(withPreview("/galeri?kategori=fleet", true)).toBe("/galeri?kategori=fleet&preview=1");
    expect(withPreview("/galeri?preview=1", true)).toBe("/galeri?preview=1");
    expect(withPreview("/galeri?kategori=fleet&preview=1#x", true)).toBe("/galeri?kategori=fleet&preview=1#x");
  });

  it("leaves external and non-path links alone", () => {
    for (const href of ["https://wa.me/62878?text=a", "mailto:a@b.co", "#isi", "//evil.example/x"]) {
      expect(withPreview(href, true)).toBe(href);
    }
  });
});
