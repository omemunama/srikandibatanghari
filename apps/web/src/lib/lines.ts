/**
 * Plain text with one item per line (the About mission, admin hint "Satu poin per baris"): the
 * trimmed, non-blank lines. The strings are plain text, never markup: templates print them with
 * normal (escaping) expressions.
 */
export function textLines(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
