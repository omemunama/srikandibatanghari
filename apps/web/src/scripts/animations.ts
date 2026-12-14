/**
 * Motion and progressive enhancement for the public site (docs/design/direction.md section 8,
 * with the owner's decisions in section 13: Lenis is used, the page curtain adds ~0.5 s).
 *
 * Loaded once by Base.astro as a bundled module (/_astro/*.js; no inline script anywhere, CSP
 * `script-src 'self'`). Styles are only ever changed through CSSOM (`el.style.x`, GSAP, Web
 * Animations), never through a style attribute string, because the CSP blocks inline styles.
 *
 * Inventory (direction.md 8.2), each with its reduced-motion branch:
 *   A1  hero entrance, first load only: the river ribbon draws itself while CSS moves the
 *       visible text and photos into place. Reduced: the entire hero is static.
 *   A2  section rail, scrubbed, >= 1024 px.            Reduced: full line and dot.
 *   A3  photo reveal (clip, scale, caption strip).      Reduced: visible.
 *   A4  photo parallax inside the frame, >= 768 px.     Reduced: off.
 *   A5  fleet spec rules.                               Reduced: visible.
 *   A6  service-area diagram.                           Reduced: visible.
 *   A7  page curtain on client-side navigation.         Reduced: no curtain.
 *   A8  header: solid after 64 px, hides on scroll down. Reduced: colour change only, never hides.
 *   A9  mobile menu panel.                              Reduced: panel appears at once.
 *   A10 gallery lightbox: scripts/lightbox.ts, loaded by the gallery page only. Reduced: instant.
 *   A11 micro-interactions: CSS only (global.css); reduced motion zeroes their durations.
 *
 * Lifecycle with Astro's <ClientRouter />: everything page-bound is set up on `astro:page-load`
 * and torn down on `astro:before-swap` (GSAP matchMedia revert, ScrollTrigger.killAll, Lenis
 * destroy, ticker callback removed, listeners aborted), so repeated navigations never stack
 * RAF loops or listeners.
 */
import { shouldAnimate } from "../lib/visibility";
import { createCurtainState, curtainLoader, runIntroGuarded, wantsCurtain } from "./motion-logic";

type Gsap = typeof import("gsap").gsap;
type ScrollTriggerT = typeof import("gsap/ScrollTrigger").ScrollTrigger;
type LenisT = typeof import("lenis").default;
type Motion = { gsap: Gsap; ScrollTrigger: ScrollTriggerT; Lenis: LenisT };

const root = document.documentElement;
const EASE_KERJA = "cubic-bezier(0.645, 0.045, 0.355, 1)"; // power2.inOut
const EASE_KELUAR = "cubic-bezier(0.215, 0.61, 0.355, 1)"; // power3.out
const CURTAIN_IN_MS = 220; // direction.md 13, decision 9
const CURTAIN_OUT_MS = 280;

const motionOk = () => shouldAnimate((q) => window.matchMedia(q));

// `.js` cancels the CSS-only 1 s fallback reveal of the hero ribbon; this script takes over.
root.classList.add("js");

let firstLoad = true;
let page: AbortController | null = null;
let teardownMotion: (() => void) | null = null;
let motionLib: Promise<Motion | null> | null = null;
let lenis: InstanceType<LenisT> | null = null;

/** Reveal the hero ribbon for good (also the safety net when GSAP is slow or never arrives). */
function introDone() {
  root.classList.add("intro-siap");
  window.clearTimeout(introSafety);
}
const introSafety = window.setTimeout(introDone, 1000);
const curtainState = createCurtainState();

/** GSAP, ScrollTrigger and Lenis, bundled as separate chunks, fetched after first paint. */
function loadMotion(): Promise<Motion | null> {
  motionLib ??= new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    .then(() =>
      Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("lenis")]),
    )
    .then(([g, st, l]) => {
      g.gsap.registerPlugin(st.ScrollTrigger);
      return { gsap: g.gsap, ScrollTrigger: st.ScrollTrigger, Lenis: l.default };
    })
    .catch((err: unknown) => {
      console.warn("motion unavailable; showing the static page", err instanceof Error ? err.name : err);
      introDone();
      return null;
    });
  return motionLib;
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
  setupFleetRotation(signal);
  // Opens the curtain only if this navigation closed it (never on back/forward).
  if (curtainState.finish()) curtainOut();
  else hideCurtain();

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
// before the new page paints so the ribbon never flashes hidden. The new page's curtain is only
// closed when the curtain really closed for this navigation (forward links, not back/forward).
document.addEventListener("astro:after-swap", () => {
  root.classList.add("js", "intro-siap", "halaman-lanjutan");
  if (curtainState.coverAfterSwap()) coverCurtainNow();
});

function teardownPage() {
  page?.abort();
  page = null;
  teardownMotion?.();
  teardownMotion = null;
  root.classList.remove("menu-terbuka");
}

function setupFleetRotation(signal: AbortSignal) {
  const panel = document.querySelector<HTMLElement>(".hero__armada");
  if (!panel) return;
  const choices = Array.from(panel.querySelectorAll<HTMLInputElement>('input[name="hero-armada"]'));
  const stage = panel.querySelector<HTMLElement>(".hero__panggung");
  if (!stage || choices.length < 2) return;
  const slides = stage.querySelectorAll<HTMLElement>(".hero__foto");

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let hovered = window.matchMedia("(hover: hover)").matches && panel.matches(":hover");
  let focused = panel.contains(document.activeElement);
  let timer: number;
  let start: { id: number; x: number; y: number } | null = null;
  let swiped = false;

  function advance(direction: number) {
    const current = choices.findIndex((choice) => choice.checked);
    const next = (current + direction + choices.length) % choices.length;
    choices[next]!.checked = true;
    return slides[next];
  }

  function schedule() {
    window.clearInterval(timer);
    if (start || hovered || focused || reduced.matches || document.hidden) return;
    timer = window.setInterval(() => advance(1), 5000);
  }

  stage.addEventListener("dragstart", (event) => event.preventDefault(), { signal });
  stage.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const slide = (event.target as Element).closest(".hero__foto");
    if (!slide) return;
    swiped = false;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY };
    // Capture on the slide so a tap still activates its native service link.
    slide.setPointerCapture(event.pointerId);
    schedule();
  }, { signal });
  stage.addEventListener("pointerup", (event) => {
    if (start?.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    start = null;
    swiped = Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.25;
    if (swiped) {
      const direction = dx < 0 ? 1 : -1;
      const slide = advance(direction);
      if (!reduced.matches) {
        slide?.animate([{ transform: `translateX(${direction * 30}%)` }, { transform: "none" }], {
          duration: 280, easing: EASE_KELUAR,
        });
      }
    }
    schedule();
  }, { signal });
  stage.addEventListener("lostpointercapture", (event) => {
    if (start?.id !== event.pointerId) return;
    start = null;
    schedule();
  }, { signal });
  stage.addEventListener("click", (event) => {
    if (swiped && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
      swiped = false;
    }
  }, { signal, capture: true });
  panel.addEventListener("change", schedule, { signal });
  panel.addEventListener("pointerenter", (event) => {
    hovered = event.pointerType !== "touch";
    schedule();
  }, { signal });
  panel.addEventListener("pointerleave", () => {
    hovered = false;
    schedule();
  }, { signal });
  panel.addEventListener("focusin", (event) => {
    focused = event.target instanceof Element && event.target.matches(":focus-visible");
    schedule();
  }, { signal });
  panel.addEventListener("focusout", (event) => {
    focused = event.relatedTarget instanceof Node && panel.contains(event.relatedTarget);
    schedule();
  }, { signal });
  reduced.addEventListener("change", schedule, { signal });
  document.addEventListener("visibilitychange", schedule, { signal });
  signal.addEventListener("abort", () => window.clearInterval(timer), { once: true });
  schedule();
}

// ------------------------------------------------------------------ GSAP: A1-A6 and Lenis

function setupMotion(m: Motion, playIntro: boolean): () => void {
  const { gsap, ScrollTrigger, Lenis } = m;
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

      if (playIntro) heroIntro(m);
      else introDone();

      const road = document.querySelector(".hero .pita__titik");
      if (road) {
        gsap.fromTo(road, { strokeDashoffset: 0 }, {
          strokeDashoffset: -128,
          ease: "none",
          scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
        });
      }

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

  // A1: the ribbon draws itself (1.8 s, power2.inOut). Only the ribbon has a pre-paint hidden
  // state (decorative, never the LCP element). If the 1 s safety net already revealed it, the
  // static ribbon stays: no redraw, nothing flashes. Any error still ends with introDone().
  function heroIntro(mo: Motion) {
    const g = mo.gsap;
    const ribbon = document.querySelector<SVGElement>(".hero [data-pita]");
    if (!ribbon || root.classList.contains("intro-siap")) return introDone();
    runIntroGuarded(() => {
      const paths = ribbon.querySelectorAll(".pita__alur, .pita__topeng");
      g.set(paths, { strokeDashoffset: 1 });
      g.set(ribbon, { opacity: 1 });
      g.to(paths, { strokeDashoffset: 0, duration: 1.8, ease: "power2.inOut" });
    }, introDone);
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
  // A new navigation starts clean: a flag left by an aborted one can never stick.
  curtainState.reset();
  // No curtain: reduced motion, browser back/forward, or an anchor on the same page.
  if (!wantsCurtain({ reducedMotion: !motionOk(), navigationType: e.navigationType, from: e.from, to: e.to })) return;
  const el = curtain();
  if (!el) return;
  // The page is fetched while the curtain closes; a slow load simply keeps it closed. A failed
  // load resets the state and uncovers the page.
  e.loader = curtainLoader(() => curtainIn(el), e.loader, curtainState, hideCurtain);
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

/** After the swap the new page has a fresh, hidden curtain: close it before the first paint. */
function coverCurtainNow() {
  const el = curtain();
  if (!el) return;
  el.style.visibility = "visible";
  el.style.clipPath = "inset(0 0% 0 0)";
}

/** Back to the resting state (hidden, no animation). */
function hideCurtain() {
  const el = curtain();
  if (!el) return;
  el.getAnimations().forEach((a) => a.cancel());
  el.style.visibility = "";
  el.style.clipPath = "";
}

function curtainOut() {
  const el = curtain();
  if (!el) return;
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
