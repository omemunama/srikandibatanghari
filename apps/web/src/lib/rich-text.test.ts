import { describe, expect, it } from "vitest";
import { hasRichText, richTextHtml } from "./rich-text";

describe("hasRichText", () => {
  it("is false for empty editor output", () => {
    for (const v of [null, undefined, "", "  ", "<p></p>", "<p> </p><p><br></p>", "<p>&nbsp;</p>"]) {
      expect(hasRichText(v), String(v)).toBe(false);
    }
  });
  it("is true when there is text", () => {
    expect(hasRichText("<p>Halo</p>")).toBe(true);
    expect(hasRichText("<ul><li>a</li></ul>")).toBe(true);
  });
});

describe("richTextHtml", () => {
  it("re-sanitises on render (defence in depth for rows written outside the admin)", () => {
    const out = richTextHtml('<p onclick="x()" style="color:red">a</p><script>alert(1)</script><img src=x onerror=y>');
    expect(out).toBe("<p>a</p>");
  });
  it("keeps the allowed markup and the fixed rel on links", () => {
    expect(richTextHtml('<h2>A</h2><p><a href="https://x.example">b</a></p>')).toContain('rel="noopener noreferrer"');
  });
  it("returns an empty string for empty content", () => {
    expect(richTextHtml("<p></p>")).toBe("");
    expect(richTextHtml(null)).toBe("");
  });
});
