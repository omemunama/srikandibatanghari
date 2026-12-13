import type { AboutView } from "@sbi/core";
import { describe, expect, it } from "vitest";
import { aboutHasContent } from "./about";

const base: AboutView = {
  foundedYear: null, photo: null, legalDocs: null, title: "Tentang", bodyHtml: null, vision: null, mission: null,
  metaTitle: null, metaDescription: null, fellBack: false,
};

describe("aboutHasContent", () => {
  it("is false without a row, or with only a title, an empty editor, blanks or nameless documents", () => {
    expect(aboutHasContent(null)).toBe(false);
    expect(aboutHasContent(base)).toBe(false);
    expect(aboutHasContent({ ...base, bodyHtml: "<p></p>", vision: " ", legalDocs: [{ name: " " }] })).toBe(false);
  });
  it("is true with any one block", () => {
    for (const over of [{ bodyHtml: "<p>a</p>" }, { foundedYear: 2015 }, { vision: "v" }, { mission: "m" }, { legalDocs: [{ name: "NIB" }] }]) {
      expect(aboutHasContent({ ...base, ...over }), JSON.stringify(over)).toBe(true);
    }
  });
});
