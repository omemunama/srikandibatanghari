/**
 * Fleet specifications are free text, one spec per line (admin hint, Task 13). A line shaped like
 * "Label: value" becomes a table row; any other line is shown as plain text. Nothing is invented.
 */
export type SpecRow = { label: string | null; value: string };

// Label: up to 60 characters before the first colon and containing a letter (so "08:00" and
// "https://..." stay plain text); value: something after the colon.
const LABELLED = /^([^:]{1,60}):\s*(.+)$/;

export function parseSpecs(text: string | null | undefined): SpecRow[] {
  return (text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = LABELLED.exec(line);
      const label = m?.[1]?.trim() ?? "";
      const value = m?.[2]?.trim() ?? "";
      if (!m || !/\p{L}/u.test(label) || value.startsWith("//")) return { label: null, value: line };
      return { label, value };
    });
}
