import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

// ProseMirror (Tiptap) measures the DOM; jsdom has no layout, so give it empty answers.
const emptyRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList
const zeroRect = () => ({ x: 0, y: 0, top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect
if (typeof Range !== 'undefined') {
  Range.prototype.getClientRects ??= emptyRects
  Range.prototype.getBoundingClientRect ??= zeroRect
}
if (typeof Element !== 'undefined') Element.prototype.getClientRects ??= emptyRects
if (typeof document !== 'undefined') document.elementFromPoint ??= () => null
