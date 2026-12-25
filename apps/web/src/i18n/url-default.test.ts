import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { localePath } from "./hreflang";
import { urlDefaultLocale } from "./url-default";

describe("urlDefaultLocale", () => {
  it("is the language localePath leaves unprefixed", () => {
    expect(localePath(urlDefaultLocale, "/kontak")).toBe("/kontak");
  });

  // Astro's own i18n router answers 404 for /<its default locale>/..., whatever the pages say.
  it("is what astro.config.ts gives Astro's router", () => {
    const config = readFileSync(new URL("../../astro.config.ts", import.meta.url), "utf8");
    expect(config).toContain("defaultLocale: urlDefaultLocale");
  });
});
