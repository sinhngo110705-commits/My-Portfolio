/* ==========================================================================
   ZONLAS Motion & Choreography Engine (Zero-Flicker Compositor WAAPI FLIP)
   - Synchronous WAAPI FLIP sliding gliders (.zl-glider): 0ms layout reflow
   - Synchronous reveal triggers (window.__zonlasReveal, window.__zonlasSyncGliders)
   - Element-only safety MutationObserver (ignores 1s timer text updates)
   ========================================================================== */

(() => {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__zonlasMotionBooted) return;
  window.__zonlasMotionBooted = true;

  const REDUCED_MOTION =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const TRACK_SELECTOR = [
    ".launch-tabs",
    ".auth-tabs",
    ".stage-switcher",
    ".panel-tabs",
    ".zone-sub-tabs",
    ".sub-tabs",
    ".topbar-nav",
    ".zl-type-seg",
    ".segment",
    ".ep-tabs",
  ].join(",");

  const ACTIVE_ITEM_SELECTOR =
    ".is-active, .selected, [aria-selected='true'], [aria-pressed='true']";

  const lastRectByKey = new Map();

  function trackKey(track) {
    if (track.id) return `#${track.id}`;
    const cls = Array.from(track.classList)
      .filter((c) => c !== "zl-has-glider")
      .sort()
      .join(".");
    const role = track.closest("[data-view]")?.getAttribute("data-view") || "";
    return `${cls}|${role}`;
  }

  function findActiveButton(track) {
    for (const child of track.children) {
      if (child.classList.contains("zl-glider")) continue;
      if (child.matches(ACTIVE_ITEM_SELECTOR)) return child;
    }
    return null;
  }

  function syncTrack(track) {
    if (!track || !track.isConnected || track.offsetParent === null) return;
    const active = findActiveButton(track);
    let glider = track.querySelector(":scope > .zl-glider");

    if (!active) {
      if (glider) glider.style.opacity = "0";
      return;
    }

    track.classList.add("zl-has-glider");

    const x = active.offsetLeft;
    const y = active.offsetTop;
    const w = active.offsetWidth;
    const h = active.offsetHeight;
    if (!w || !h) {
      if (glider) glider.style.opacity = "0";
      return;
    }

    const radius = window.getComputedStyle(active).borderRadius || "9px";
    const key = trackKey(track);
    const prev = lastRectByKey.get(key);

    if (!glider) {
      glider = document.createElement("span");
      glider.className = "zl-glider";
      glider.setAttribute("aria-hidden", "true");
      track.prepend(glider);
    }

    glider.style.opacity = "1";
    glider.style.width = `${w}px`;
    glider.style.height = `${h}px`;
    glider.style.borderRadius = radius;
    glider.style.transform = `translate3d(${x}px, ${y}px, 0)`;

    const moved = Boolean(
      prev && (prev.x !== x || prev.y !== y || prev.w !== w || prev.h !== h)
    );
    if (moved && !REDUCED_MOTION && typeof glider.animate === "function") {
      for (const anim of glider.getAnimations()) anim.cancel();
      const sx = prev.w / w;
      const sy = prev.h / h;
      glider.animate(
        [
          { transform: `translate3d(${prev.x}px, ${prev.y}px, 0) scale(${sx}, ${sy})` },
          { transform: `translate3d(${x}px, ${y}px, 0) scale(1, 1)` },
        ],
        { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
    }

    lastRectByKey.set(key, { x, y, w, h });
  }

  function syncGliders(root = document) {
    if (!root || typeof root.querySelectorAll !== "function") return;
    if (root instanceof Element && root.matches(TRACK_SELECTOR)) {
      syncTrack(root);
    }
    const tracks = root.querySelectorAll(TRACK_SELECTOR);
    for (const track of tracks) {
      syncTrack(track);
    }
  }

  function reveal(el, cls = "zl-panel-enter") {
    if (!el || REDUCED_MOTION) return;
    el.classList.remove("zl-view-enter", "zl-panel-enter", "zl-slide-next", "zl-slide-prev");
    void el.offsetWidth;
    el.classList.add(cls);
  }

  window.__zonlasSyncGliders = syncGliders;
  window.__zonlasReveal = reveal;

  function bindDelegatedEvents() {
    let syncTimer = 0;
    const scheduleSync = () => {
      if (syncTimer) window.clearTimeout(syncTimer);
      window.requestAnimationFrame(() => syncGliders(document));
      syncTimer = window.setTimeout(() => {
        syncTimer = 0;
        syncGliders(document);
      }, 45);
    };

    document.addEventListener("click", (ev) => {
      const target = ev.target instanceof Element ? ev.target : null;
      if (!target) return;
      if (
        target.closest("[data-view], .lobby-pin") ||
        target.closest(TRACK_SELECTOR) ||
        target.closest("[data-layout], [data-tab], [data-expo-tab], [data-network-tab], [data-command]")
      ) {
        scheduleSync();
      }
    });

    let resizeRaf = 0;
    window.addEventListener(
      "resize",
      () => {
        if (resizeRaf) return;
        resizeRaf = window.requestAnimationFrame(() => {
          resizeRaf = 0;
          syncGliders(document);
        });
      },
      { passive: true }
    );
  }

  function observeElementMounts() {
    if (typeof MutationObserver !== "function" || !document.body) return;
    let rafQueued = false;
    const observer = new MutationObserver((mutations) => {
      let hasElementAdd = false;
      for (const m of mutations) {
        for (const n of m.addedNodes) {
          if (n.nodeType === 1 && !n.classList?.contains("zl-glider")) {
            hasElementAdd = true;
            break;
          }
        }
        if (hasElementAdd) break;
      }
      if (!hasElementAdd || rafQueued) return;
      rafQueued = true;
      window.requestAnimationFrame(() => {
        rafQueued = false;
        syncGliders(document);
      });
    });
    const root = document.getElementById("app") || document.body;
    observer.observe(root, { childList: true, subtree: true });
  }

  function boot() {
    const legacy = document.querySelector(".zl-ambient-canvas");
    if (legacy) legacy.remove();

    syncGliders(document);
    bindDelegatedEvents();
    observeElementMounts();
    window.addEventListener("load", () => syncGliders(document), { once: true });
    if (document.fonts && typeof document.fonts.ready?.then === "function") {
      document.fonts.ready.then(() => syncGliders(document)).catch(() => {});
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
