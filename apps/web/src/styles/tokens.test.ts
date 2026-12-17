import { describe, expect, it } from "vitest";
import css from "./global.css?raw";

/**
 * Mirador editorial architecture design tokens, self-hosted fonts, and WCAG 2.x contrast checks.
 */

function rootVar(name: string): string | undefined {
  const start = css.indexOf(":root {");
  const end = css.indexOf("}", start);
  const root = css.slice(start, end);
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(root)?.[1]?.trim().toLowerCase();
}

function luminance(hex: string): number {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe("Mirador design tokens", () => {
  it("defines the core Mirador palette values", () => {
    expect(rootVar("ground")).toBe("#f2f1e9");
    expect(rootVar("paper")).toBe("#f8f7f1");
    expect(rootVar("sand")).toBe("#e7e5da");
    expect(rootVar("sand-alt")).toBe("#eae8de");
    expect(rootVar("stone")).toBe("#d2cbb8");
    expect(rootVar("stone-deep")).toBe("#c3b79e");
    expect(rootVar("ink")).toBe("#20211c");
    expect(rootVar("dark")).toBe("#191e1c");
    expect(rootVar("dark-elevated")).toBe("#212724");
    expect(rootVar("light")).toBe("#f0eade");
    expect(rootVar("slate")).toBe("#2c5560");
    expect(rootVar("mist")).toBe("#93b6c0");
    expect(rootVar("terracotta")).toBe("#b4614a");
  });

  it("declares self-hosted Cormorant Garamond and Archivo fonts without remote font URLs", () => {
    expect(css).toContain("@fontsource/cormorant-garamond/latin-400.css");
    expect(css).toContain("@fontsource/archivo/latin-400.css");
    expect(css).not.toMatch(/fonts\.googleapis|fonts\.gstatic|@import\s+["']https?:\/\//);
  });
});

describe("contrast pairs used by the Mirador palette (WCAG 2.x, computed)", () => {
  const v = (n: string) => rootVar(n)!;
  const textPairs: [string, string, string][] = [
    ["ink on ground", v("ink"), v("ground")],
    ["ink on paper", v("ink"), v("paper")],
    ["ink on sand", v("ink"), v("sand")],
    ["ink on sand-alt", v("ink"), v("sand-alt")],
    ["light on dark", v("light"), v("dark")],
    ["mist on dark", v("mist"), v("dark")],
    ["paper on ink", v("paper"), v("ink")],
    ["paper on slate", v("paper"), v("slate")],
    ["light on slate", v("light"), v("slate")],
  ];

  it.each(textPairs)("%s passes AA for normal text (>= 4.5)", (_label, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("terracotta on ground and paper passes AA for large/UI text (>= 3.0)", () => {
    expect(contrast(v("terracotta"), v("ground"))).toBeGreaterThanOrEqual(3);
    expect(contrast(v("terracotta"), v("paper"))).toBeGreaterThanOrEqual(3);
  });
});

describe("CSP-safe stylesheet", () => {
  it("contains no remote http(s) resource URLs", () => {
    expect(css).not.toMatch(/url\(["']?https?:\/\//);
  });
});
