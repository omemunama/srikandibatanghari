/**
 * Motion and progressive enhancement for the public site (docs/design/direction.md section 8,
 * with the owner's decisions in section 13: Lenis is used, the page curtain adds ~0.5 s).
 *
 * Loaded once by Base.astro as a bundled module (/_astro/*.js; no inline script anywhere, CSP
 * `script-src 'self'`). Styles are only ever changed through CSSOM (`el.style.x`, GSAP, Web
 * Animations), never through a style attribute string, because the CSP blocks inline styles.
 *
 * Inventory (direction.md 8.2), each with its reduced-motion branch:
 *   A1  hero entrance (ribbon, title lines, sentence and buttons, photo bridge), first load only.
 *       Reduced: everything visible at once (the CSS pre-paint hidden state never applies).
 *   A2  section rail, scrubbed, >= 1024 px.            Reduced: full line and dot.
 *   A3  photo reveal (clip, scale, caption strip).      Reduced: visible.
 *   A4  photo parallax inside the frame, >= 768 px.     Reduced: off.
 *   A5  fleet spec rules.                               Reduced: visible.
 *   A6  service-area diagram.                           Reduced: visible.
 *   A7  page curtain on client-side navigation.         Reduced: no curtain.
 *   A8  header: solid after 64 px, hides on scroll down. Reduced: colour change only, never hides.
 *   A9  mobile menu panel.                              Reduced: panel appears at once.
 *   A10 gallery lightbox open/close (helpers below; the gallery itself is Task 17). Reduced: instant.
 *   A11 micro-interactions: CSS only (global.css); reduced motion zeroes their durations.
 *
 * Lifecycle with Astro's <ClientRouter />: everything page-bound is set up on `astro:page-load`
 * and torn down on `astro:before-swap` (GSAP matchMedia revert, ScrollTrigger.killAll, Lenis
 * destroy, ticker callback removed, listeners aborted), so repeated navigations never stack
 * RAF loops or listeners.
 */
import { shouldAnimate } from "../lib/visibility";

type Gsap = typeof import("gsap").gsap;
type ScrollTriggerT = typeof import("gsap/ScrollTrigger").ScrollTrigger;
type SplitTextT = typeof import("gsap/SplitText").SplitText;
type LenisT = typeof import("lenis").default;
type Motion = { gsap: Gsap; ScrollTrigger: ScrollTriggerT; SplitText: SplitTextT; Lenis: LenisT };

const root = document.documentElement;
const EASE_KERJA = "cubic-bezier(0.645, 0.045, 0.355, 1)"; // power2.inOut
const EASE_KELUAR = "cubic-bezier(0.215, 0.61, 0.355, 1)"; // power3.out
const CURTAIN_IN_MS = 220; // direction.md 13, decision 9
const CURTAIN_OUT_MS = 280;

const motionOk = () => shouldAnimate((q) => window.matchMedia(q));

// `.js` cancels the CSS-only 2.5 s fallback reveal of the hero intro; this script takes over.
root.classList.add("js");

let firstLoad = true;
let page: AbortController | null = null;
let teardownMotion: (() => void) | null = null;
let motionLib: Promise<Motion | null> | null = null;
let lenis: InstanceType<LenisT> | null = null;

/** Reveal the hero intro for good (also the safety net when GSAP never arrives). */
function introDone() {
  root.classList.add("intro-siap");
}
const introSafety = window.setTimeout(introDone, 2500);

/** GSAP, ScrollTrigger, SplitText and Lenis, bundled as separate chunks, fetched after first paint. */
function loadMotion(): Promise<Motion | null> {
  motionLib ??= new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    .then(() =>
      Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("gsap/SplitText"), import("lenis")]),
    )
    .then(([g, st, sp, l]) => {
      g.gsap.registerPlugin(st.ScrollTrigger, sp.SplitText);
      return { gsap: g.gsap, ScrollTrigger: st.ScrollTrigger, SplitText: sp.SplitText, Lenis: l.default };
    })
    .catch((err: unknown) => {
      console.warn("motion unavailable; showing the static page", err instanceof Error ? err.name : err);
      introDone();
      return null;
    });
  return motionLib;
}

function fontsReady(maxMs: number): Promise<void> {
  return Promise.race([document.fonts?.ready.then(() => undefined) ?? Promise.resolve(), wait(maxMs)]);
}
function wait(ms: number): Promise<void> {
  return new Promise((r) => window.setTimeout(r, ms));
}

// ------------------------------------------------------------------ page lifecycle

document.addEventListener("astro:page-load", () => {
  teardownPage();
  page = new AbortController();
  const signal = page.signal;
  const isFirst = firstLoad;
  firstLoad = false;

  setupHeader(signal);
  setupMenu(signal);
  setupContactBar(signal);
  setupAnchors(signal);
  curtainOut();

  if (!motionOk()) {
    introDone();
    return;
  }
  // A1 plays on the very first load only; after a client-side navigation the curtain was the
  // transition, so the new page's hero shows at once.
  if (!isFirst) introDone();
  void loadMotion().then((m) => {
    if (!m || signal.aborted) return;
    teardownMotion = setupMotion(m, isFirst && document.querySelector("[data-hero-judul]") !== null);
  });
});

document.addEventListener("astro:before-swap", () => {
  teardownPage();
});

// The router copies the new document's <html> attributes, which drops our classes; put them back
// before the new page paints so the intro never flashes hidden.
document.addEventListener("astro:after-swap", () => {
  root.classList.add("js", "intro-siap");
  coverCurtainNow();
});

function teardownPage() {
  page?.abort();
  page = null;
  teardownMotion?.();
  teardownMotion = null;
  root.classList.remove("menu-terbuka");
}

// ------------------------------------------------------------------ GSAP: A1-A6 and Lenis

function setupMotion(m: Motion, playIntro: boolean): () => void {
  const { gsap, ScrollTrigger, SplitText, Lenis } = m;
  const mm = gsap.matchMedia();
  let tickerFn: ((time: number) => void) | null = null;
  let refreshTimer = 0;

  mm.add(
    {
      motion: "(prefers-reduced-motion: no-preference)",
      reduce: "(prefers-reduced-motion: reduce)",
      wide: "(min-width: 1024px)",
      tablet: "(min-width: 768px)",
    },
    (context) => {
      const { motion, wide, tablet } = context.conditions as Record<string, boolean>;
      if (!motion) {
        // Reduced motion: no animation at all; matchMedia already reverted any motion state.
        introDone();
        return;
      }

      // Lenis (decision 8): only here, i.e. never under reduced motion. syncTouch stays off, so
      // touch devices keep native scrolling. Driven by GSAP's ticker so ScrollTrigger stays in sync.
      lenis = new Lenis({ autoRaf: false, anchors: false });
      lenis.on("scroll", ScrollTrigger.update);
      tickerFn = (time: number) => lenis?.raf(time * 1000);
      gsap.ticker.add(tickerFn);
      gsap.ticker.lagSmoothing(0);

      if (playIntro) heroIntro(m, tablet, context);
      else introDone();

      // A2 rail
      if (wide) {
        for (const section of document.querySelectorAll<HTMLElement>("[data-alur]")) {
          const line = section.querySelector(".rel__garis");
          const dot = section.querySelector(".rel__titik");
          if (!line) continue;
          gsap.fromTo(
            line,
            { scaleY: 0 },
            { scaleY: 1, ease: "none", scrollTrigger: { trigger: section, start: "top 70%", end: "bottom 40%", scrub: 0.5 } },
          );
          if (dot) {
            gsap.fromTo(
              dot,
              { scale: 0 },
              { scale: 1, duration: 0.4, ease: "back.out(2)", scrollTrigger: { trigger: section, start: "top 70%", once: true } },
            );
          }
        }
      }

      // A3 reveal + A4 parallax (photos outside the hero bridge; the bridge is part of A1)
      for (const plate of document.querySelectorAll<HTMLElement>("[data-plat]")) {
        const frame = plate.querySelector<HTMLElement>("[data-plat-bingkai]");
        const img = plate.querySelector<HTMLImageElement>("[data-plat-img]");
        const strip = plate.querySelector("[data-plat-strip]");
        if (!frame || !img) continue;
        const parallax = tablet && canParallax(img);
        revealPhoto(m, frame, img, strip, { tablet, parallax, scrollTrigger: { trigger: plate, start: "top 85%", once: true } });
        if (parallax) addParallax(m, frame, img);
      }
      for (const img of document.querySelectorAll<HTMLImageElement>("[data-jembatan] [data-plat-img]")) {
        if (tablet && canParallax(img)) addParallax(m, img.parentElement as HTMLElement, img);
      }

      // A5 fleet spec rules
      for (const list of document.querySelectorAll<HTMLElement>("[data-spesifikasi]")) {
        gsap.fromTo(
          list.querySelectorAll("[data-spesifikasi-garis]"),
          { scaleX: 0 },
          { scaleX: 1, duration: 0.6, ease: "power2.out", stagger: 0.08, scrollTrigger: { trigger: list, start: "top 90%", once: true } },
        );
      }

      // A6 service-area diagram: per area, segment, then dot, then text
      for (const diagram of document.querySelectorAll<HTMLElement>("[data-alur-diagram]")) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: diagram, start: "top 80%", once: true } });
        diagram.querySelectorAll<HTMLElement>("[data-alur-item]").forEach((item, i) => {
          const at = i * 0.35;
          const seg = item.querySelector("[data-alur-ruas]");
          if (seg) tl.fromTo(seg, wide ? { scaleX: 0 } : { scaleY: 0 }, { ...(wide ? { scaleX: 1 } : { scaleY: 1 }), duration: 0.35, ease: "power2.inOut" }, at);
          const dot = item.querySelector("[data-alur-titik]");
          if (dot) tl.fromTo(dot, { scale: 0 }, { scale: 1, duration: 0.4, ease: "back.out(2)" }, at);
          const text = item.querySelector("[data-alur-teks]");
          if (text) tl.fromTo(text, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "power3.out" }, at + 0.15);
        });
      }

      // Images change layout as they load (they have width/height, but be safe): refresh once.
      const onImg = () => {
        window.clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 150);
      };
      const imgs = [...document.querySelectorAll<HTMLImageElement>("main img")].filter((i) => !i.complete);
      imgs.forEach((i) => i.addEventListener("load", onImg, { once: true }));

      return () => {
        imgs.forEach((i) => i.removeEventListener("load", onImg));
        stopLenis(gsap);
      };
    },
  );

  function stopLenis(g: Gsap) {
    if (tickerFn) g.ticker.remove(tickerFn);
    tickerFn = null;
    lenis?.destroy();
    lenis = null;
  }

  return () => {
    window.clearTimeout(refreshTimer);
    mm.revert();
    ScrollTrigger.killAll();
    stopLenis(gsap);
  };

  // A1: ribbon draws (1.8 s), title lines rise (from 0.2 s), sentence and buttons (from 0.9 s),
  // photo bridge opens (from 1.1 s). The from-states are applied and the CSS pre-paint hidden
  // state removed in the same frame, so nothing flashes.
  function heroIntro(mo: Motion, tablet: boolean, context: gsap.Context) {
    const g = mo.gsap;
    const title = document.querySelector<HTMLElement>("[data-hero-judul]");
    const ribbon = document.querySelector<SVGElement>(".hero [data-pita]");
    const follow = document.querySelectorAll<HTMLElement>("[data-hero-ikut]");
    const bridge = document.querySelector<HTMLElement>("[data-jembatan]");
    if (!title) return introDone();

    // Created after an await, so added to the matchMedia context explicitly (reverted on teardown).
    void fontsReady(800).then(() => context.add(() => {
      if (!title.isConnected) return;
      window.clearTimeout(introSafety);
      const split = SplitText.create(title, { type: "lines", mask: "lines" });
      const tl = g.timeline({ onComplete: () => split.revert() });

      if (ribbon) {
        g.set(ribbon.querySelectorAll(".pita__alur, .pita__topeng"), { strokeDashoffset: 1 });
        tl.to(ribbon.querySelectorAll(".pita__alur, .pita__topeng"), { strokeDashoffset: 0, duration: 1.8, ease: "power2.inOut" }, 0);
      }
      g.set(split.lines, { yPercent: 100 });
      tl.to(split.lines, { yPercent: 0, duration: 0.9, ease: "power3.out", stagger: 0.12 }, 0.2);
      g.set(follow, { opacity: 0, y: 12 });
      tl.to(follow, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out", stagger: 0.08 }, 0.9);

      if (bridge) {
        const frames = [...bridge.querySelectorAll<HTMLElement>("[data-plat-bingkai]")].filter((f) => f.offsetParent !== null);
        frames.forEach((frame, i) => {
          const img = frame.querySelector<HTMLImageElement>("[data-plat-img]");
          const strip = frame.parentElement?.querySelector("[data-plat-strip]") ?? null;
          if (!img) return;
          const sub = g.timeline();
          revealPhoto(mo, frame, img, strip, { tablet, parallax: tablet && canParallax(img), timeline: sub });
          tl.add(sub, 1.1 + i * 0.15);
        });
      }
      // The hidden state is only CSS; once the from-states are in place it can go.
      g.set([title, ribbon, bridge].filter(Boolean), { opacity: 1 });
      introDone();
    }));
  }
}

/** Parallax only where the photo is shown well below its natural width (direction.md 3.4 rule 2). */
function canParallax(img: HTMLImageElement): boolean {
  const natural = Number(img.getAttribute("width")) || img.naturalWidth;
  return natural > 0 && img.clientWidth <= natural * 0.9;
}

/**
 * A3. Carry-forward (a): when A4 parallax will run, the photo keeps its fixed 1.06 overscan (no
 * scale tween ending at 1, which would leave A4 without room); otherwise it settles from 1.06 to 1.
 * Below 768 px: clip only, 600 ms, no scale.
 */
function revealPhoto(
  m: Motion,
  frame: HTMLElement,
  img: HTMLImageElement,
  strip: Element | null,
  opts: { tablet: boolean; parallax: boolean; scrollTrigger?: Record<string, unknown>; timeline?: gsap.core.Timeline },
) {
  const { gsap } = m;
  const tl = opts.timeline ?? gsap.timeline({ scrollTrigger: opts.scrollTrigger });
  const clipDur = opts.tablet ? 0.9 : 0.6;
  tl.fromTo(frame, { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: clipDur, ease: "power3.out" }, 0);
  if (opts.tablet && !opts.parallax) tl.fromTo(img, { scale: 1.06 }, { scale: 1, duration: 1.2, ease: "power2.out" }, 0);
  if (strip) tl.fromTo(strip, { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "power3.out" }, 0.5);
  return tl;
}

/** A4: +-3 % travel at a fixed 1.06 scale, scrubbed. */
function addParallax(m: Motion, frame: HTMLElement, img: HTMLImageElement) {
  m.gsap.set(img, { scale: 1.06 });
  m.gsap.fromTo(
    img,
    { yPercent: -3 },
    { yPercent: 3, ease: "none", scrollTrigger: { trigger: frame, start: "top bottom", end: "bottom top", scrub: 0.5 } },
  );
}

// ------------------------------------------------------------------ A7 page curtain

function curtain(): HTMLElement | null {
  return document.getElementById("tirai");
}

document.addEventListener("astro:before-preparation", (event) => {
  const e = event as Event & {
    navigationType: string;
    from: URL;
    to: URL;
    loader: () => Promise<void>;
  };
  // No curtain: reduced motion, browser back/forward, or an anchor on the same page.
  if (!motionOk() || e.navigationType === "traverse") return;
  if (e.from.pathname === e.to.pathname && e.from.search === e.to.search) return;
  const el = curtain();
  if (!el) return;
  const load = e.loader;
  // The page is fetched while the curtain closes; a slow load simply keeps it closed.
  e.loader = async () => {
    await Promise.all([curtainIn(el), load()]);
  };
});

function curtainIn(el: HTMLElement): Promise<void> {
  el.style.visibility = "visible";
  const anim = el.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }], {
    duration: CURTAIN_IN_MS,
    easing: EASE_KERJA,
    fill: "forwards",
  });
  return anim.finished.then(() => undefined, () => undefined);
}

let curtainCovering = false;
/** After the swap the new page has a fresh, hidden curtain: close it before the first paint. */
function coverCurtainNow() {
  const el = curtain();
  if (!el || !motionOk()) return;
  el.style.visibility = "visible";
  el.style.clipPath = "inset(0 0% 0 0)";
  curtainCovering = true;
}

function curtainOut() {
  const el = curtain();
  if (!el || !curtainCovering) return;
  curtainCovering = false;
  const anim = el.animate([{ clipPath: "inset(0 0% 0 0)" }, { clipPath: "inset(0 0 0 100%)" }], {
    duration: CURTAIN_OUT_MS,
    easing: EASE_KERJA,
    fill: "forwards",
  });
  void anim.finished.then(
    () => {
      el.style.visibility = "hidden";
      el.style.clipPath = "";
      anim.cancel();
    },
    () => undefined,
  );
}

// ------------------------------------------------------------------ A8 header

function setupHeader(signal: AbortSignal) {
  const header = document.querySelector<HTMLElement>("[data-kop]");
  if (!header) return;
  let lastY = window.scrollY;
  let ticking = false;
  const update = () => {
    ticking = false;
    const y = window.scrollY;
    header.classList.toggle("is-padat", y > 64);
    const hide = motionOk() && y > 160 && y > lastY && !header.contains(document.activeElement) && !root.classList.contains("menu-terbuka");
    if (y < lastY || y <= 160) header.classList.remove("is-sembunyi");
    else if (hide) header.classList.add("is-sembunyi");
    lastY = y;
  };
  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true, signal },
  );
  header.addEventListener("focusin", () => header.classList.remove("is-sembunyi"), { signal });
  update();
}

// ------------------------------------------------------------------ A9 mobile menu

function setupMenu(signal: AbortSignal) {
  const opener = document.querySelector<HTMLAnchorElement>("[data-menu-buka]");
  const panel = document.querySelector<HTMLElement>("[data-menu-panel]");
  const closer = panel?.querySelector<HTMLButtonElement>("[data-menu-tutup]");
  if (!opener || !panel || !closer) return;

  // Without JS this is a link to the footer navigation; with JS it is the menu button.
  opener.setAttribute("role", "button");
  opener.setAttribute("aria-expanded", "false");
  const outside = () =>
    [...document.querySelectorAll<HTMLElement>("[data-kop], main, [data-kaki], [data-bar-kontak]")];

  const open = () => {
    panel.hidden = false;
    opener.setAttribute("aria-expanded", "true");
    outside().forEach((el) => (el.inert = true));
    root.classList.add("menu-terbuka");
    lenis?.stop();
    if (motionOk()) {
      panel.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)" }], { duration: 450, easing: EASE_KERJA });
      panel.querySelectorAll<HTMLElement>("[data-menu-tautan]").forEach((el, i) => {
        el.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], {
          duration: 380,
          delay: 250 + i * 50,
          easing: EASE_KELUAR,
          fill: "backwards",
        });
      });
    }
    panel.querySelector<HTMLElement>("a, button:not([data-menu-tutup])")?.focus();
  };
  const close = (returnFocus = true) => {
    if (panel.hidden) return;
    panel.hidden = true;
    opener.setAttribute("aria-expanded", "false");
    outside().forEach((el) => (el.inert = false));
    root.classList.remove("menu-terbuka");
    lenis?.start();
    if (returnFocus) opener.focus();
  };

  opener.addEventListener(
    "click",
    (e) => {
      e.preventDefault();
      open();
    },
    { signal },
  );
  opener.addEventListener(
    "keydown",
    (e) => {
      if (e.key === " ") {
        e.preventDefault();
        open();
      }
    },
    { signal },
  );
  closer.addEventListener("click", () => close(), { signal });
  panel.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const items = [...panel.querySelectorAll<HTMLElement>("a[href], button")].filter((el) => !el.hasAttribute("disabled"));
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    },
    { signal },
  );
  // A link in the panel navigates; close without stealing focus back.
  panel.addEventListener("click", (e) => {
    if ((e.target as Element).closest("a")) close(false);
  }, { signal });
  // Growing past the breakpoint hides the button; never leave the page inert.
  window.matchMedia("(min-width: 1024px)").addEventListener("change", (e) => e.matches && close(false), { signal });
  signal.addEventListener("abort", () => close(false));
}

// ------------------------------------------------------------------ mobile contact bar (3.2)

function setupContactBar(signal: AbortSignal) {
  const bar = document.querySelector<HTMLElement>("[data-bar-kontak]");
  const footer = document.querySelector<HTMLElement>("[data-kaki]");
  if (!bar || !footer || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver(([entry]) => bar.classList.toggle("is-sembunyi", Boolean(entry?.isIntersecting)));
  io.observe(footer);
  signal.addEventListener("abort", () => io.disconnect());
}

// ------------------------------------------------------------------ same-page anchors

/**
 * Same-page `#` links (skip link, footer fallback of the menu control): scroll with Lenis when it
 * runs, natively otherwise, and always move keyboard focus to the target. Runs in the capture
 * phase so the router (which skips prevented clicks) and Lenis do not also handle the jump.
 */
function setupAnchors(signal: AbortSignal) {
  document.addEventListener(
    "click",
    (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href^='#']");
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("data-menu-buka")) return;
      const id = decodeURIComponent(link.hash.slice(1));
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      e.preventDefault();
      // Lenis honours the CSS scroll-padding-top (header height + 16 px), like native anchors.
      if (lenis) lenis.scrollTo(target);
      else target.scrollIntoView({ block: "start" });
      if (!target.matches("a[href], button, input, select, textarea, [tabindex]")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    },
    { capture: true, signal },
  );
}

// ------------------------------------------------------------------ A10 lightbox (for Task 17)

/** Open a gallery <dialog> with A10 (240 ms, opacity and 0.96 -> 1); instant under reduced motion. */
export function openLightbox(dialog: HTMLDialogElement) {
  dialog.showModal();
  if (!motionOk()) return;
  dialog.animate([{ opacity: 0, transform: "scale(0.96)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: EASE_KELUAR });
}

/** Close it with the reverse (160 ms); instant under reduced motion. */
export function closeLightbox(dialog: HTMLDialogElement) {
  if (!motionOk()) return dialog.close();
  const anim = dialog.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.96)" }], { duration: 160, easing: EASE_KELUAR });
  void anim.finished.then(() => dialog.close(), () => dialog.close());
}
