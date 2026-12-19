/**
 * Mirador motion & interactive runtime for the public Astro site.
 *
 * CSP-safe (`script-src 'self'; style-src 'self'`): bundled as an external module under /_astro/.
 * Mutations use CSSOM (`el.style.x = ...`), Web Animations API, or class toggles — never HTML
 * inline `style=""` attributes.
 *
 * Cleans up every listener, ResizeObserver, IntersectionObserver, Lenis instance, and RAF loop
 * on `astro:before-swap` via `AbortController` so <ClientRouter /> navigations never leak.
 */
import { shouldAnimate } from "../lib/visibility";
import { createCurtainState, curtainLoader, wantsCurtain } from "./motion-logic";

type LenisT = typeof import("lenis").default;

const root = document.documentElement;
const EASE_MIRADOR = "cubic-bezier(0.22, 0.61, 0.36, 1)";
const LIQUID_IN_MS = 320;
const LIQUID_OUT_MS = 360;

const motionOk = () => shouldAnimate((q) => window.matchMedia(q));
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

root.classList.add("js");

let firstLoad = true;
let page: AbortController | null = null;
let lenis: InstanceType<LenisT> | null = null;
let lenisRaf = 0;
let lenisPromise: Promise<LenisT | null> | null = null;

const curtainState = createCurtainState();

function loadLenis(): Promise<LenisT | null> {
  lenisPromise ??= import("lenis")
    .then((m) => m.default)
    .catch(() => null);
  return lenisPromise;
}

function stopLenis() {
  if (lenisRaf) {
    cancelAnimationFrame(lenisRaf);
    lenisRaf = 0;
  }
  lenis?.destroy();
  lenis = null;
}

function startLenis(signal: AbortSignal) {
  if (!motionOk()) return;
  void loadLenis().then((LenisCtor) => {
    if (!LenisCtor || signal.aborted || !motionOk()) return;
    stopLenis();
    lenis = new LenisCtor({
      autoRaf: false,
      anchors: false,
      lerp: 0.085,
      wheelMultiplier: 0.72,
      touchMultiplier: 1,
    });
    const tick = (time: number) => {
      if (signal.aborted || !lenis) return;
      lenis.raf(time);
      lenisRaf = requestAnimationFrame(tick);
    };
    lenisRaf = requestAnimationFrame(tick);
  });
}

// ------------------------------------------------------------------ Page lifecycle

function teardownPage() {
  page?.abort();
  page = null;
  stopLenis();
  root.classList.remove("menu-terbuka");
}

document.addEventListener("astro:page-load", () => {
  teardownPage();
  page = new AbortController();
  const signal = page.signal;
  const isFirst = firstLoad;
  firstLoad = false;

  const hadCurtain = curtainState.finish();
  if (hadCurtain) {
    curtainOut();
  } else {
    hideCurtain();
    if (!isFirst && motionOk()) {
      const frame = document.querySelector<HTMLElement>("[data-page-frame]");
      frame?.animate(
        [
          { opacity: 0, transform: "translateY(12px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 380, easing: EASE_MIRADOR },
      );
    }
  }

  startLenis(signal);
  setupHeaderScroll(signal);
  setupMenu(signal);
  setupAnchors(signal);
  setupReveal(signal);
  setupArchHero(signal);
  setupSteppedShowcase(signal);
  setupOrbit(signal);
  setupGallery(signal);
  setupContactForm(signal);
});

document.addEventListener("astro:before-swap", () => {
  teardownPage();
});

document.addEventListener("astro:after-swap", () => {
  root.classList.add("js", "halaman-lanjutan");
  if (curtainState.coverAfterSwap()) coverCurtainNow();
});

// ------------------------------------------------------------------ GPU-composited liquid wipe

function curtain(): HTMLElement | null {
  return document.getElementById("tirai");
}

function curtainWave(el: HTMLElement): HTMLElement | null {
  return el.querySelector<HTMLElement>("[data-tirai-gelombang]");
}

document.addEventListener("astro:before-preparation", (event) => {
  const e = event as Event & {
    navigationType: string;
    from: URL;
    to: URL;
    loader: () => Promise<void>;
  };
  curtainState.reset();
  if (!wantsCurtain({ reducedMotion: !motionOk(), navigationType: e.navigationType, from: e.from, to: e.to })) {
    return;
  }
  const el = curtain();
  if (!el) return;
  e.loader = curtainLoader(() => curtainIn(el), e.loader, curtainState, hideCurtain);
});

function curtainIn(el: HTMLElement): Promise<void> {
  const wave = curtainWave(el);
  if (!wave) return Promise.resolve();
  wave.getAnimations().forEach((a) => a.cancel());
  el.style.visibility = "visible";
  const anim = wave.animate(
    [{ transform: "translate3d(-134vw, 0, 0)" }, { transform: "translate3d(0, 0, 0)" }],
    { duration: LIQUID_IN_MS, easing: "cubic-bezier(0.55, 0.05, 0.35, 1)", fill: "forwards" },
  );
  return anim.finished.then(
    () => undefined,
    () => undefined,
  );
}

function coverCurtainNow() {
  const el = curtain();
  if (!el) return;
  const wave = curtainWave(el);
  if (wave) {
    wave.getAnimations().forEach((a) => a.cancel());
    wave.style.transform = "translate3d(0, 0, 0)";
  }
  el.style.visibility = "visible";
}

function hideCurtain() {
  const el = curtain();
  if (!el) return;
  const wave = curtainWave(el);
  if (wave) {
    wave.getAnimations().forEach((a) => a.cancel());
    wave.style.transform = "";
  }
  el.style.visibility = "";
}

function curtainOut() {
  const el = curtain();
  if (!el) return;
  const wave = curtainWave(el);
  if (!wave) {
    hideCurtain();
    return;
  }
  wave.getAnimations().forEach((a) => a.cancel());
  el.style.visibility = "visible";
  const anim = wave.animate(
    [{ transform: "translate3d(0, 0, 0)" }, { transform: "translate3d(134vw, 0, 0)" }],
    { duration: LIQUID_OUT_MS, easing: "cubic-bezier(0.32, 0.08, 0.24, 1)", fill: "forwards" },
  );
  void anim.finished.then(
    () => hideCurtain(),
    () => undefined,
  );
}

// ------------------------------------------------------------------ Scroll reveal & hairlines

function setupReveal(signal: AbortSignal) {
  const targets = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
  if (targets.length === 0) return;

  if (!motionOk() || !("IntersectionObserver" in window)) {
    for (const el of targets) el.classList.add("is-visible");
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (entry.isIntersecting) {
          el.classList.add("is-visible");
          if (el.hasAttribute("data-reveal-once")) io.unobserve(el);
        } else if (!el.hasAttribute("data-reveal-once")) {
          el.classList.remove("is-visible");
        }
      }
    },
    { threshold: 0.12 },
  );

  for (const el of targets) io.observe(el);
  signal.addEventListener("abort", () => io.disconnect(), { once: true });
}

// ------------------------------------------------------------------ ArchHero

function computeArchMetrics(w: number, h: number) {
  const isMobile = w < 760;
  const r = (isMobile ? Math.min(w * 0.6, 260) : Math.min(w * 0.3, 440)) / 2;
  const top = isMobile ? h * 0.11 : h * 0.08;
  const bot = isMobile ? h * 0.54 : h * 0.61;
  return {
    isMobile,
    W: w,
    H: h,
    cx: w / 2,
    r,
    ry: r * (isMobile ? 1.14 : 1.3),
    top,
    bot,
    oy: (top + bot) / 2,
    wy: isMobile ? top + (bot - top) * 0.48 : h * 0.35,
    kend: Math.min(9.2, Math.max(4.5, (w * 1.95) / (2 * r))),
  };
}

function archPath(m: ReturnType<typeof computeArchMetrics>, scale: number) {
  const n = m.r * scale;
  const ry = m.ry * scale;
  const i = m.oy + (m.top - m.oy) * scale;
  const a = m.oy + (m.bot - m.oy) * scale;
  const o = Math.min(i + ry, a);
  const left = m.cx - n;
  const right = m.cx + n;
  const f = (v: number) => v.toFixed(1);
  return `M${f(-2 * m.W)} ${f(-2 * m.H)} H${f(3 * m.W)} V${f(3 * m.H)} H${f(-2 * m.W)} Z M${f(left)} ${f(a)} L${f(left)} ${f(o)} A${f(n)} ${f(ry)} 0 0 1 ${f(right)} ${f(o)} L${f(right)} ${f(a)} Z`;
}

function setupArchHero(signal: AbortSignal) {
  const section = document.querySelector<HTMLElement>("[data-arch-hero]");
  if (!section) return;
  const stage = section.querySelector<HTMLElement>("[data-arch-stage]");
  const svg = section.querySelector<SVGSVGElement>("[data-arch-svg]");
  const path = section.querySelector<SVGPathElement>("[data-arch-path]");
  const clipPath = section.querySelector<SVGPathElement>("[data-arch-clip-path]");
  const bg = section.querySelector<HTMLElement>("[data-arch-bg]");
  const words = [...section.querySelectorAll<HTMLElement>("[data-arch-word]")];
  const bottom = section.querySelector<HTMLElement>("[data-arch-bottom]");
  const hint = section.querySelector<HTMLElement>("[data-arch-hint]");
  if (!stage || !svg || !path) return;

  let size = { w: 1280, h: 820 };
  let top = 0;
  let span = 1;
  let raf = 0;

  const applyProgress = (p: number) => {
    const m = computeArchMetrics(size.w, size.h);
    const eased = 1 - Math.pow(1 - p, 2.1);
    const archScale = 1 + (m.kend - 1) * Math.pow(eased, 1.45);
    const d = archPath(m, archScale);
    svg.setAttribute("viewBox", `0 0 ${size.w} ${size.h}`);
    path.setAttribute("d", d);
    clipPath?.setAttribute("d", d);

    if (bg) {
      const imgScale = 1.24 - 0.24 * eased;
      bg.style.transform = `scale(${imgScale.toFixed(4)})`;
    }
    if (words.length > 0) {
      const wordFade = clamp01(1 - p / 0.52);
      const wordRise = p * -56;
      const wordTransform = `translate(-50%, calc(-50% + ${wordRise.toFixed(1)}px)) scale(${(1 + p * 0.16).toFixed(4)})`;
      for (const word of words) {
        word.style.top = `${m.wy.toFixed(1)}px`;
        word.style.opacity = wordFade.toFixed(3);
        word.style.transform = wordTransform;
      }
    }
    if (bottom) {
      const textFade = clamp01(1 - p / 0.24);
      bottom.style.opacity = textFade.toFixed(3);
      bottom.style.transform = `translateY(${((1 - textFade) * 18).toFixed(1)}px)`;
    }
    if (hint) {
      hint.style.opacity = m.isMobile || !motionOk() ? "0" : clamp01(1 - p / 0.1).toFixed(3);
    }
  };

  const measure = () => {
    const rect = stage.getBoundingClientRect();
    if (rect.width && rect.height) {
      size = { w: Math.round(rect.width), h: Math.round(rect.height) };
    }
    const secRect = section.getBoundingClientRect();
    top = secRect.top + window.scrollY;
    span = Math.max(1, secRect.height - window.innerHeight);
  };

  const tick = () => {
    raf = 0;
    if (!motionOk()) {
      applyProgress(1);
      return;
    }
    const p = clamp01((window.scrollY - top) / span);
    applyProgress(p);
  };

  const ro = new ResizeObserver(() => {
    measure();
    tick();
  });
  ro.observe(stage);

  measure();
  tick();

  if (motionOk()) {
    window.addEventListener(
      "scroll",
      () => {
        if (!raf) raf = requestAnimationFrame(tick);
      },
      { passive: true, signal },
    );
    window.addEventListener(
      "resize",
      () => {
        measure();
        tick();
      },
      { passive: true, signal },
    );
  }

  signal.addEventListener(
    "abort",
    () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
    },
    { once: true },
  );
}

// ------------------------------------------------------------------ SteppedShowcase

function setupSteppedShowcase(signal: AbortSignal) {
  const section = document.querySelector<HTMLElement>("[data-stepped]");
  if (!section) return;
  const items = [...section.querySelectorAll<HTMLElement>("[data-stepped-item]")];
  const buttons = [...section.querySelectorAll<HTMLButtonElement>("[data-stepped-btn]")];
  const slides = [...section.querySelectorAll<HTMLElement>("[data-stepped-slide]")];
  if (items.length === 0) return;

  if (motionOk()) {
    section.style.height = `calc(100vh + ${items.length * 90}vh)`;
  }

  let activeIdx = 0;
  let metrics = { top: 0, span: 1 };
  let raf = 0;

  const setActive = (next: number) => {
    if (next === activeIdx && items[next]?.classList.contains("is-active")) return;
    activeIdx = next;
    items.forEach((li, idx) => li.classList.toggle("is-active", idx === next));
    buttons.forEach((btn, idx) => {
      if (idx === next) btn.setAttribute("aria-current", "true");
      else btn.removeAttribute("aria-current");
    });
    slides.forEach((slide, idx) => slide.classList.toggle("is-active", idx === next));
  };

  const recalc = () => {
    const rect = section.getBoundingClientRect();
    metrics = {
      top: rect.top + window.scrollY,
      span: Math.max(1, rect.height - window.innerHeight),
    };
  };

  const onScroll = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const p = clamp01((window.scrollY - metrics.top) / metrics.span);
      const steppedP = clamp01((p - 0.1) / 0.8);
      const nextIdx = Math.min(items.length - 1, Math.floor(steppedP * items.length));
      setActive(nextIdx);
    });
  };

  buttons.forEach((btn, idx) => {
    btn.addEventListener(
      "click",
      () => {
        setActive(idx);
        if (!motionOk()) return;
        recalc();
        const targetY = Math.round(metrics.top + metrics.span * (0.1 + 0.8 * ((idx + 0.5) / items.length)));
        if (lenis) lenis.scrollTo(targetY);
        else window.scrollTo({ top: targetY, behavior: "smooth" });
      },
      { signal },
    );
  });

  if (motionOk()) {
    recalc();
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true, signal });
    window.addEventListener("resize", recalc, { passive: true, signal });
  }

  signal.addEventListener(
    "abort",
    () => {
      if (raf) cancelAnimationFrame(raf);
    },
    { once: true },
  );
}

// ------------------------------------------------------------------ ServiceAreaOrbit

const ORBIT_ANGLES = [-2.25, -0.78, 0.72, 2.38];

function setupOrbit(signal: AbortSignal) {
  const wrap = document.querySelector<HTMLElement>("[data-orbit]");
  if (!wrap) return;
  const svg = wrap.querySelector<SVGSVGElement>("[data-orbit-svg]");
  const ring = wrap.querySelector<SVGCircleElement>("[data-orbit-ring]");
  const center = wrap.querySelector<HTMLElement>("[data-orbit-center]");
  const nodeEls = [...wrap.querySelectorAll<HTMLButtonElement>("[data-orbit-node]")];
  const lineEls = [...wrap.querySelectorAll<SVGLineElement>("[data-orbit-line]")];
  if (!svg || nodeEls.length === 0) return;

  let box = { w: 1200, h: 520 };
  let selected: number | null = null;
  let raf = 0;

  const getMetrics = () => {
    const isSmall = box.w < 640;
    const cx = box.w / 2;
    const cy = box.h / 2;
    const hubRadius = isSmall ? 34 : 58;
    const rx = isSmall ? Math.min(box.w * 0.3, 122) : Math.min(box.w * 0.35, 390);
    const ry = isSmall ? box.h * 0.34 : box.h * 0.35;
    const nodes = nodeEls.map((_, i) => {
      const angle = ORBIT_ANGLES[i % ORBIT_ANGLES.length]!;
      return {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        phase: i * 1.45,
        fx: 0.00045 + i * 0.00009,
        fy: 0.00038 + i * 0.00007,
      };
    });
    return { isSmall, cx, cy, hubRadius, rx, ry, nodes };
  };

  const applyLineEndpoints = (
    line: SVGLineElement,
    x1Center: number,
    y1Center: number,
    x2Center: number,
    y2Center: number,
    hubRadius: number,
    isSmall: boolean,
  ) => {
    const ldx = x2Center - x1Center;
    const ldy = y2Center - y1Center;
    const len = Math.hypot(ldx, ldy) || 1;
    const ux = ldx / len;
    const uy = ldy / len;
    const startDist = hubRadius + (isSmall ? 8 : 10);
    const padX = isSmall ? 38 : 64;
    const padY = isSmall ? 26 : 30;
    const endDist = Math.max(startDist + 14, Math.hypot(ldx - ux * padX, ldy - uy * padY));
    line.setAttribute("x1", (x1Center + ux * startDist).toFixed(1));
    line.setAttribute("y1", (y1Center + uy * startDist).toFixed(1));
    line.setAttribute("x2", (x1Center + ux * endDist).toFixed(1));
    line.setAttribute("y2", (y1Center + uy * endDist).toFixed(1));
  };

  const layoutStatic = () => {
    const m = getMetrics();
    svg.setAttribute("width", String(box.w));
    svg.setAttribute("height", String(box.h));
    svg.setAttribute("viewBox", `0 0 ${box.w} ${box.h}`);
    if (ring) {
      ring.setAttribute("cx", String(m.cx));
      ring.setAttribute("cy", String(m.cy));
      ring.setAttribute("r", (Math.min(m.rx, m.ry) * (m.isSmall ? 0.56 : 0.68)).toFixed(1));
    }
    m.nodes.forEach((node, idx) => {
      const el = nodeEls[idx];
      const line = lineEls[idx];
      if (el) {
        el.style.left = `${node.x.toFixed(1)}px`;
        el.style.top = `${node.y.toFixed(1)}px`;
        el.style.transform = "translate3d(0, 0, 0)";
      }
      if (line) {
        applyLineEndpoints(line, m.cx, m.cy, node.x, node.y, m.hubRadius, m.isSmall);
      }
    });
  };

  const measure = () => {
    const rect = wrap.getBoundingClientRect();
    if (!rect.width) return;
    const w = Math.round(rect.width);
    const h = w < 640 ? 420 : 520;
    if (w !== box.w || h !== box.h) {
      box = { w, h };
      wrap.style.height = `${h}px`;
      layoutStatic();
    }
  };

  nodeEls.forEach((btn, idx) => {
    btn.addEventListener(
      "click",
      () => {
        selected = selected === idx ? null : idx;
        nodeEls.forEach((el, i) => el.classList.toggle("is-selected", i === selected));
        lineEls.forEach((line, i) => line.classList.toggle("is-selected", i === selected));
      },
      { signal },
    );
  });

  const ro = new ResizeObserver(measure);
  ro.observe(wrap);
  measure();
  layoutStatic();

  if (motionOk()) {
    const pointer = { x: 0, y: 0, px: -9999, py: -9999, on: false };
    const smooth = { x: 0, y: 0, px: -9999, py: -9999 };
    const start = performance.now();

    window.addEventListener(
      "mousemove",
      (e) => {
        const rect = wrap.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const inside = sx >= 0 && sy >= 0 && sx <= rect.width && sy <= rect.height;
        pointer.on = inside;
        pointer.x = inside ? Math.max(-1, Math.min(1, (sx - rect.width / 2) / (rect.width / 2))) : 0;
        pointer.y = inside ? Math.max(-1, Math.min(1, (sy - rect.height / 2) / (rect.height / 2))) : 0;
        pointer.px = inside ? sx : -9999;
        pointer.py = inside ? sy : -9999;
      },
      { passive: true, signal },
    );

    wrap.addEventListener(
      "mouseleave",
      () => {
        pointer.on = false;
        pointer.x = 0;
        pointer.y = 0;
      },
      { signal },
    );

    const animate = (now: number) => {
      if (signal.aborted) return;
      const t = now - start;
      const m = getMetrics();
      smooth.x += (pointer.x - smooth.x) * 0.07;
      smooth.y += (pointer.y - smooth.y) * 0.07;
      if (pointer.on) {
        smooth.px = smooth.px < -1000 ? pointer.px : smooth.px + (pointer.px - smooth.px) * 0.16;
        smooth.py = smooth.py < -1000 ? pointer.py : smooth.py + (pointer.py - smooth.py) * 0.16;
      } else {
        smooth.px = -9999;
        smooth.py = -9999;
      }

      const hubX = m.cx - smooth.x * 8;
      const hubY = m.cy - smooth.y * 8;
      if (center) {
        center.style.transform = `translate3d(${(hubX - m.cx).toFixed(1)}px, ${(hubY - m.cy).toFixed(1)}px, 0)`;
      }

      m.nodes.forEach((node, idx) => {
        const nodeEl = nodeEls[idx];
        const lineEl = lineEls[idx];
        if (!nodeEl) return;

        let nx = node.x + smooth.x * 14 + Math.sin(t * node.fx + node.phase) * 7;
        let ny = node.y + smooth.y * 14 + Math.cos(t * node.fy + node.phase) * 6;

        const dx = nx - smooth.px;
        const dy = ny - smooth.py;
        const dist = Math.hypot(dx, dy);
        if (dist < 170 && dist > 0.1) {
          const push = Math.pow(1 - dist / 170, 2) * 22;
          nx += (dx / dist) * push;
          ny += (dy / dist) * push;
        }

        nodeEl.style.transform = `translate3d(${(nx - node.x).toFixed(1)}px, ${(ny - node.y).toFixed(1)}px, 0)`;

        if (lineEl) {
          applyLineEndpoints(lineEl, hubX, hubY, nx, ny, m.hubRadius, m.isSmall);
        }
      });

      raf = requestAnimationFrame(animate);
    };

    raf = requestAnimationFrame(animate);
  }

  signal.addEventListener(
    "abort",
    () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
    },
    { once: true },
  );
}

// ------------------------------------------------------------------ Gallery & Lightbox

function setupGallery(signal: AbortSignal) {
  const galleries = [...document.querySelectorAll<HTMLElement>("[data-galeri]")];
  for (const gRoot of galleries) {
    setupOneGallery(gRoot, signal);
  }
}

function setupOneGallery(gRoot: HTMLElement, signal: AbortSignal) {
  const dialog = gRoot.querySelector<HTMLDialogElement>("[data-lightbox]");
  const card = dialog?.querySelector<HTMLElement>("[data-lightbox-card]");
  const img = dialog?.querySelector<HTMLImageElement>("[data-lightbox-img]");
  const caption = dialog?.querySelector<HTMLElement>("[data-lightbox-caption]");
  const altEl = dialog?.querySelector<HTMLElement>("[data-lightbox-alt]");
  const label = dialog?.querySelector<HTMLElement>("[data-lightbox-label]");
  const counter = dialog?.querySelector<HTMLElement>("[data-lightbox-hitung]");
  const prev = dialog?.querySelector<HTMLButtonElement>("[data-lightbox-prev]");
  const next = dialog?.querySelector<HTMLButtonElement>("[data-lightbox-next]");
  const close = dialog?.querySelector<HTMLButtonElement>("[data-lightbox-tutup]");

  const cells = () => [...gRoot.querySelectorAll<HTMLElement>("[data-galeri-sel]")];
  const visible = () => cells().filter((c) => !c.hidden);

  // Filter tabs
  gRoot.addEventListener(
    "click",
    (e) => {
      const chip = (e.target as Element | null)?.closest<HTMLAnchorElement>("[data-galeri-saring]");
      if (!chip || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const key = chip.dataset.galeriSaring ?? "all";
      const isCompact = gRoot.hasAttribute("data-compact");
      let shown = 0;
      for (const cell of cells()) {
        const matches =
          key === "all" ||
          (key === "office" && cell.dataset.kategori === "office") ||
          ((key === "land" || key === "river") && cell.dataset.opGroup === key);
        const show = matches && (!isCompact || shown < 4);
        if (matches) shown += 1;
        cell.hidden = !show;
        if (show && motionOk()) {
          cell.animate(
            [
              { opacity: 0, transform: "translateY(14px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 360, easing: EASE_MIRADOR },
          );
        }
      }
      for (const c of gRoot.querySelectorAll<HTMLAnchorElement>("[data-galeri-saring]")) {
        const active = c === chip;
        c.classList.toggle("is-active", active);
        if (active) c.setAttribute("aria-current", "true");
        else c.removeAttribute("aria-current");
      }
      if (window.location.pathname.includes("/galeri")) {
        history.replaceState(history.state, "", chip.href);
      }
    },
    { signal },
  );

  if (!dialog || !img || !caption || !label || !counter || !prev || !next || !close) return;

  const countFormat = dialog.dataset.hitung ?? "{n} / {total}";
  let index = 0;
  let opener: HTMLElement | null = null;
  let closing: Animation | null = null;

  for (const link of gRoot.querySelectorAll<HTMLAnchorElement>("[data-galeri-buka]")) {
    link.setAttribute("aria-haspopup", "dialog");
  }

  function show(i: number) {
    const list = visible();
    if (list.length === 0) return;
    index = (i + list.length) % list.length;
    const cell = list[index]!;
    const thumb = cell.querySelector<HTMLImageElement>("img");
    if (!thumb) return;
    for (const attr of ["width", "height"] as const) {
      const v = thumb.getAttribute(attr);
      if (v) img!.setAttribute(attr, v);
      else img!.removeAttribute(attr);
    }
    img!.alt = thumb.alt;
    img!.src = thumb.currentSrc || thumb.src;
    caption!.textContent = cell.querySelector("[data-galeri-caption]")?.textContent?.trim() ?? "";
    if (altEl) altEl.textContent = thumb.alt;
    const cat = cell.querySelector("[data-galeri-label]")?.textContent?.trim() ?? "";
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
      dialog!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: EASE_MIRADOR });
      card?.animate(
        [
          { opacity: 0, transform: "translateY(20px) scale(0.97)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 360, easing: EASE_MIRADOR },
      );
    }
  }

  function hide(animated = true) {
    if (!dialog!.open || closing) return;
    if (!animated || !motionOk()) {
      dialog!.close();
      return;
    }
    closing = dialog!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: EASE_MIRADOR });
    void closing.finished.then(
      () => {
        closing = null;
        if (dialog!.open) dialog!.close();
      },
      () => {
        closing = null;
      },
    );
  }

  gRoot.addEventListener(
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
  dialog.addEventListener(
    "cancel",
    (e) => {
      e.preventDefault();
      hide();
    },
    { signal },
  );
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
  dialog.addEventListener(
    "close",
    () => {
      img.removeAttribute("src");
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      opener = null;
    },
    { signal },
  );

  signal.addEventListener("abort", () => hide(false), { once: true });
}

// ------------------------------------------------------------------ Header scroll backdrop

function setupHeaderScroll(signal: AbortSignal) {
  const header = document.querySelector<HTMLElement>("[data-kop]");
  if (!header) return;
  const sync = () => {
    header.classList.toggle("is-scrolled", window.scrollY > 36);
  };
  sync();
  window.addEventListener("scroll", sync, { passive: true, signal });
}

// ------------------------------------------------------------------ Fullscreen Editorial Menu Drawer

function setupMenu(signal: AbortSignal) {
  const opener = document.querySelector<HTMLAnchorElement>("[data-menu-buka]");
  const panel = document.querySelector<HTMLElement>("[data-menu-panel]");
  const closer = panel?.querySelector<HTMLButtonElement>("[data-menu-tutup]");
  if (!opener || !panel || !closer) return;

  opener.setAttribute("role", "button");
  opener.setAttribute("aria-expanded", "false");
  const outside = () => [...document.querySelectorAll<HTMLElement>("[data-kop], main, [data-kaki]")];

  const open = () => {
    panel.hidden = false;
    opener.setAttribute("aria-expanded", "true");
    outside().forEach((el) => (el.inert = true));
    root.classList.add("menu-terbuka");
    document.body.style.overflow = "hidden";
    lenis?.stop();

    if (motionOk()) {
      panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: EASE_MIRADOR });
      panel.querySelectorAll<HTMLElement>("[data-menu-tautan]").forEach((el, i) => {
        el.animate(
          [
            { opacity: 0, transform: "translateY(18px)" },
            { opacity: 1, transform: "none" },
          ],
          {
            duration: 450,
            delay: 60 + i * 45,
            easing: EASE_MIRADOR,
            fill: "backwards",
          },
        );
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
    document.body.style.overflow = "";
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
      const items = [...panel.querySelectorAll<HTMLElement>("a[href], button")].filter(
        (el) => !el.hasAttribute("disabled"),
      );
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
  panel.addEventListener(
    "click",
    (e) => {
      if ((e.target as Element).closest("a")) close(false);
    },
    { signal },
  );
  signal.addEventListener("abort", () => close(false), { once: true });
}

// ------------------------------------------------------------------ Contact Enquiry Form

function setupContactForm(signal: AbortSignal) {
  const form = document.querySelector<HTMLFormElement>("[data-contact-form]");
  if (!form) return;

  form.addEventListener(
    "submit",
    (e) => {
      e.preventDefault();
      const digits = form.dataset.waDigits;
      if (!digits) return;
      const locale = form.dataset.locale === "en" ? "en" : "id";
      const companyTitle = form.dataset.company || "PT Srikandi Batanghari Indonesia";
      const fd = new FormData(form);
      const name = String(fd.get("name") ?? "").trim() || "-";
      const company = String(fd.get("company") ?? "").trim() || "-";
      const service = String(fd.get("service") ?? "").trim() || "-";
      const message = String(fd.get("message") ?? "").trim() || "-";

      const composed =
        locale === "id"
          ? `Halo ${companyTitle}.\nNama: ${name}\nPerusahaan: ${company}\nLayanan: ${service}\nPesan: ${message}`
          : `Hello ${companyTitle}.\nName: ${name}\nCompany: ${company}\nService: ${service}\nMessage: ${message}`;
      const url = `https://wa.me/${digits}?text=${encodeURIComponent(composed)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    },
    { signal },
  );
}

// ------------------------------------------------------------------ Same-page anchors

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
      if (lenis) lenis.scrollTo(target);
      else target.scrollIntoView({ block: "start" });
      if (!target.matches("a[href], button, input, select, textarea, [tabindex]")) {
        target.setAttribute("tabindex", "-1");
      }
      target.focus({ preventScroll: true });
    },
    { capture: true, signal },
  );
}
