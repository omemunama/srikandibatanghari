/**
 * The language a visitor gets without choosing one: served without a URL prefix. Used by
 * astro.config.ts (Astro answers 404 for a prefixed default locale) and by localePath, so the two
 * cannot disagree. Not the same thing as `defaultLocale` in @sbi/shared, which stays Indonesian:
 * that is the language the content is written in and the one an empty English field falls back to.
 */
export const urlDefaultLocale = "en";
