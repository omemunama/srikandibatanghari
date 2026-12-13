import { describe, expect, it } from "vitest";
import { textLines } from "./lines";

describe("textLines (one point per line, used for the mission)", () => {
  it("splits on line breaks, trims and drops blank lines", () => {
    expect(textLines("a\nb\r\n  c  \n\n\nd")).toEqual(["a", "b", "c", "d"]);
  });
  it("returns one item for a single line and none for empty input", () => {
    expect(textLines("Satu poin")).toEqual(["Satu poin"]);
    expect(textLines("")).toEqual([]);
    expect(textLines("  \n ")).toEqual([]);
    expect(textLines(null)).toEqual([]);
    expect(textLines(undefined)).toEqual([]);
  });
  it("keeps markup characters as plain text (escaping is the template's job)", () => {
    expect(textLines("<b>x</b>\n& y")).toEqual(["<b>x</b>", "& y"]);
  });
});
