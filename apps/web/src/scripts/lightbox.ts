/**
 * Gallery page: client-side category filter and the photo lightbox (direction.md 5.5, A10).
 *
 * Loaded only by views/Gallery.astro, as a bundled external module (/_astro/*.js): no inline
 * script or style, and styles change only through the Web Animations API (CSP `script-src 'self'`,
 * `style-src 'self'`). Uses the native modal <dialog>: the rest of the page is inert while it is
 * open, Esc closes it (animated through the `cancel` event), Tab cycles through its three buttons,
 * Left/Right arrows step through the photos that the current filter shows, and focus returns to
 * the photo that opened it. Reduced motion: no animation (A10 is instant).
 *
 * Lifecycle with Astro's <ClientRouter />: the module is evaluated once; `init` runs on every
 * `astro:page-load` (and once at evaluation) and always tears down the previous setup first, so
 * listeners never stack. On `astro:before-swap` an open dialog is closed at once and everything is
 * removed. On pages without the gallery it does nothing.
 */
import { shouldAnimate } from "../lib/visibility";

const EASE_KELUAR = "cubic-bezier(0.215, 0.61, 0.355, 1)"; // power3.out
const motionOk = () => shouldAnimate((q) => window.matchMedia(q));

let current: AbortController | null = null;
let closeNow: (() => void) | null = null;

function init() {
  teardown();
  const root = document.querySelector<HTMLElement>("[data-galeri]");
  const dialog = document.querySelector<HTMLDialogElement>("[data-lightbox]");
  if (!root || !dialog) return;
  const img = dialog.querySelector<HTMLImageElement>("[data-lightbox-img]");
  const caption = dialog.querySelector<HTMLElement>("[data-lightbox-caption]");
  const label = dialog.querySelector<HTMLElement>("[data-lightbox-label]");
  const counter = dialog.querySelector<HTMLElement>("[data-lightbox-hitung]");
  const prev = dialog.querySelector<HTMLButtonElement>("[data-lightbox-prev]");
  const next = dialog.querySelector<HTMLButtonElement>("[data-lightbox-next]");
  const close = dialog.querySelector<HTMLButtonElement>("[data-lightbox-tutup]");
  if (!img || !caption || !label || !counter || !prev || !next || !close) return;

  const ctrl = new AbortController();
  current = ctrl;
  const { signal } = ctrl;
  const countFormat = dialog.dataset.hitung ?? "{n} / {total}";
  let index = 0;
  let opener: HTMLElement | null = null;
  let closing: Animation | null = null;

  const cells = () => [...root.querySelectorAll<HTMLElement>("[data-galeri-sel]")];
  const visible = () => cells().filter((c) => !c.hidden);

  for (const link of root.querySelectorAll<HTMLAnchorElement>("[data-galeri-buka]")) link.setAttribute("aria-haspopup", "dialog");

  function show(i: number) {
    const list = visible();
    if (list.length === 0) return;
    index = (i + list.length) % list.length;
    const cell = list[index]!;
    const thumb = cell.querySelector<HTMLImageElement>("img");
    if (!thumb) return;
    // Natural size first, then the source: the box is laid out before the image arrives.
    for (const attr of ["width", "height"] as const) {
      const v = thumb.getAttribute(attr);
      if (v) img!.setAttribute(attr, v);
      else img!.removeAttribute(attr);
    }
    img!.alt = thumb.alt;
    img!.src = thumb.currentSrc || thumb.src;
    caption!.textContent = cell.querySelector("[data-galeri-caption]")?.textContent ?? "";
    const cat = cell.querySelector("[data-galeri-label]")?.textContent ?? "";
    label!.textContent = cat;
    label!.hidden = cat === "";
    counter!.textContent = countFormat.replace("{n}", String(index + 1)).replace("{total}", String(list.length));
    const single = list.length < 2;
    prev!.hidden = single;
    next!.hidden = single;
  }

  function open(cell: HTMLElement, from: HTMLElement) {
    opener = from;
    closing?.cancel();
    closing = null;
    show(visible().indexOf(cell));
    dialog!.showModal();
    close!.focus();
    if (motionOk()) {
      dialog!.animate([{ opacity: 0, transform: "scale(0.96)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: EASE_KELUAR });
    }
  }

  function hide(animated = true) {
    if (!dialog!.open || closing) return;
    if (!animated || !motionOk()) return dialog!.close();
    closing = dialog!.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.96)" }], { duration: 160, easing: EASE_KELUAR });
    void closing.finished.then(
      () => {
        closing = null;
        dialog!.close();
      },
      () => {
        closing = null;
      },
    );
  }
  closeNow = () => hide(false);

  // Opening: a plain click on a photo (modified clicks keep opening the file in a new tab).
  root.addEventListener(
    "click",
    (e) => {
      const link = (e.target as Element | null)?.closest<HTMLAnchorElement>("[data-galeri-buka]");
      if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const cell = link.closest<HTMLElement>("[data-galeri-sel]");
      if (!cell) return;
      e.preventDefault();
      open(cell, link);
    },
    { signal },
  );

  prev.addEventListener("click", () => show(index - 1), { signal });
  next.addEventListener("click", () => show(index + 1), { signal });
  close.addEventListener("click", () => hide(), { signal });
  // Esc: the dialog fires `cancel`; animate the close instead of the instant default.
  dialog.addEventListener(
    "cancel",
    (e) => {
      e.preventDefault();
      hide();
    },
    { signal },
  );
  // A click on the backdrop (the dialog box itself, outside its content) closes.
  dialog.addEventListener("click", (e) => e.target === dialog && hide(), { signal });
  dialog.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        show(index - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        show(index + 1);
      } else if (e.key === "Tab") {
        const buttons = [prev, next, close].filter((b) => !b.hidden);
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault();
        const step = e.shiftKey ? -1 : 1;
        buttons[(at + step + buttons.length) % buttons.length]?.focus();
      }
    },
    { signal },
  );
  // Focus goes back to the photo that opened the dialog, however it was closed.
  dialog.addEventListener(
    "close",
    () => {
      img.removeAttribute("src");
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      opener = null;
    },
    { signal },
  );

  // Category filter: same result as the ?kategori= link, without a reload; the URL is updated so
  // it can be shared. Without JS the chips are ordinary links and the server filters.
  root.addEventListener(
    "click",
    (e) => {
      const chip = (e.target as Element | null)?.closest<HTMLAnchorElement>("[data-galeri-saring]");
      if (!chip || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const cat = chip.dataset.galeriSaring ?? "";
      for (const cell of cells()) cell.hidden = cat !== "" && cell.dataset.kategori !== cat;
      for (const c of root.querySelectorAll<HTMLAnchorElement>("[data-galeri-saring]")) {
        if (c === chip) c.setAttribute("aria-current", "true");
        else c.removeAttribute("aria-current");
      }
      history.replaceState(history.state, "", chip.href);
    },
    { signal },
  );
}

function teardown() {
  closeNow?.();
  closeNow = null;
  current?.abort();
  current = null;
}

document.addEventListener("astro:page-load", init);
document.addEventListener("astro:before-swap", teardown);
init();
