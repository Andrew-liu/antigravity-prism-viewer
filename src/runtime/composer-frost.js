// Antigravity Prism Viewer — Composer Frost Crystal Overlay (Native Restoration + Procedural Fallback)
// Restores Antigravity's native [data-testid="holiday-frost-overlay"] under unsealed composer stacking,
// and draws a matching 0fps static crystalline frost fallback when the native overlay is absent.
// Zero innerHTML, zero :has(), 0 rAF loops, deterministic seeded ice-vein geometry.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    try { root.__agPrismComposerFrost?.destroy?.(); } catch {}
    const api = factory(root);
    root.__agPrismComposerFrost = api;
    if (typeof window !== 'undefined') window.__agPrismComposerFrost = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const FROST_CLASS = 'ag-cs-frost-overlay';
  const OWNED_ATTR = 'data-ag-owned';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hasActiveNativeFrost(card) {
    if (!card || typeof card.querySelector !== 'function') return false;
    const ov = card.querySelector('[data-testid="holiday-frost-overlay"]');
    if (!ov) return false;
    const cv = ov.querySelector?.('canvas');
    if (!cv || !(cv.width > 0 && cv.height > 0)) return false;
    try {
      const st = typeof getComputedStyle === 'function' ? getComputedStyle(ov) : null;
      if (st && (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) <= 0.01)) return false;
    } catch {}
    return true;
  }

  function drawBranch(ctx, x, y, angle, len, depth, rand, rgb) {
    if (depth <= 0 || len < 3) return;
    const nx = x + Math.cos(angle) * len;
    const ny = y + Math.sin(angle) * len;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(nx, ny);
    ctx.lineWidth = Math.max(0.45, depth * 0.34);
    ctx.strokeStyle = `rgba(${rgb}, ${(0.09 + depth * 0.055).toFixed(3)})`;
    ctx.stroke();
    const spread = 0.42 + rand() * 0.28;
    const shrink = 0.56 + rand() * 0.16;
    drawBranch(ctx, nx, ny, angle + spread, len * shrink, depth - 1, rand, rgb);
    drawBranch(ctx, nx, ny, angle - spread, len * shrink, depth - 1, rand, rgb);
    if (rand() > 0.45) {
      drawBranch(ctx, (x + nx) * 0.5, (y + ny) * 0.5, angle + (rand() > 0.5 ? spread : -spread), len * 0.52, depth - 1, rand, rgb);
    }
  }

  function renderFrostCanvas(canvas, w, h, isLight) {
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx || w < 24 || h < 24) return;
    const dpr = Math.min(1.5, Number(typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform?.(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const rgb = isLight ? '96, 152, 224' : '226, 240, 255';
    const rand = mulberry32(20261225);

    // Subtle frosted corner mist (top-right & bottom-left, matching Antigravity native frost geometry)
    const gTR = ctx.createRadialGradient(w, 0, 2, w, 0, Math.min(220, w * 0.32));
    gTR.addColorStop(0, `rgba(${rgb}, ${isLight ? '0.24' : '0.20'})`);
    gTR.addColorStop(0.55, `rgba(${rgb}, ${isLight ? '0.08' : '0.06'})`);
    gTR.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = gTR;
    ctx.fillRect(0, 0, w, h);

    const gBL = ctx.createRadialGradient(0, h, 2, 0, h, Math.min(130, w * 0.2));
    gBL.addColorStop(0, `rgba(${rgb}, ${isLight ? '0.18' : '0.14'})`);
    gBL.addColorStop(0.6, `rgba(${rgb}, ${isLight ? '0.05' : '0.04'})`);
    gBL.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = gBL;
    ctx.fillRect(0, 0, w, h);

    // Top-right crystalline frost veins
    const trSeeds = [
      [w - 2, 2, Math.PI * 0.78, 28],
      [w - 14, 1, Math.PI * 0.68, 24],
      [w - 38, 1, Math.PI * 0.62, 20],
      [w - 68, 1, Math.PI * 0.56, 17],
      [w - 102, 1, Math.PI * 0.52, 13],
      [w - 1, 18, Math.PI * 0.88, 22],
      [w - 1, 42, Math.PI * 0.94, 16],
    ];
    for (const [sx, sy, ang, len] of trSeeds) {
      drawBranch(ctx, sx, sy, ang, len, 3, rand, rgb);
    }

    // Bottom-left crystalline frost veins
    const blSeeds = [
      [2, h - 2, -Math.PI * 0.24, 22],
      [16, h - 1, -Math.PI * 0.34, 17],
      [34, h - 1, -Math.PI * 0.42, 13],
      [1, h - 18, -Math.PI * 0.14, 16],
    ];
    for (const [sx, sy, ang, len] of blSeeds) {
      drawBranch(ctx, sx, sy, ang, len, 3, rand, rgb);
    }

    // Fine frost micro-speckles clustered in top-right & bottom-left corners
    for (let i = 0; i < 110; i++) {
      const inTR = i < 76;
      const u = rand() * rand();
      const v = rand() * rand();
      const px = inTR ? w - u * Math.min(200, w * 0.3) : u * Math.min(96, w * 0.16);
      const py = inTR ? v * Math.min(h * 0.92, 92) : h - v * Math.min(h * 0.72, 68);
      const r = 0.45 + rand() * 0.95;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgb}, ${(0.12 + rand() * 0.34).toFixed(3)})`;
      ctx.fill();
    }
  }

  function createComposerFrostController(bootCfg) {
    const D = typeof document !== 'undefined' ? document : null;
    const W = typeof window !== 'undefined' ? window : G;
    let destroyed = false;
    let cfg = Object.assign({ composerFrost: 'on' }, bootCfg || {});
    let pollTimer = null;
    let resizeTm = null;

    const isEnabled = () => cfg.composerFrost !== 'off' && cfg.composerFrost !== false;
    const isLight = () => D?.documentElement?.getAttribute?.('data-ag-cs-theme') === 'light';

    const removeFallbacks = () => {
      if (!D?.querySelectorAll) return;
      for (const n of D.querySelectorAll('.' + FROST_CLASS)) n.remove?.();
    };

    const syncCards = (forceRedraw = false) => {
      if (destroyed || !D) return;
      if (!isEnabled()) {
        removeFallbacks();
        return;
      }
      const cards = Array.from(D.querySelectorAll?.('[data-testid="agent-input-box"] .surface-composer-card') || []);
      const activeSet = new Set(cards);
      for (const n of D.querySelectorAll?.('.' + FROST_CLASS) || []) {
        if (!n.parentElement || !activeSet.has(n.parentElement)) n.remove?.();
      }
      const light = isLight();
      const themeKey = light ? 'L' : 'D';
      for (const card of cards) {
        const existing = card.querySelector?.(':scope > .' + FROST_CLASS) || card.querySelector?.('.' + FROST_CLASS);
        if (hasActiveNativeFrost(card)) {
          if (existing) existing.remove?.();
          continue;
        }
        let cv = existing;
        if (!cv) {
          cv = D.createElement('canvas');
          cv.className = FROST_CLASS;
          cv.setAttribute('aria-hidden', 'true');
          cv.setAttribute(OWNED_ATTR, '1');
          cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;pointer-events:none;display:block;z-index:1;';
          card.insertBefore ? card.insertBefore(cv, card.firstChild) : card.appendChild(cv);
        }
        const rect = typeof card.getBoundingClientRect === 'function' ? card.getBoundingClientRect() : null;
        const w = Math.round(rect?.width || 0);
        const h = Math.round(rect?.height || 0);
        const sig = `${w}x${h}:${themeKey}`;
        if (w >= 24 && h >= 24 && (forceRedraw || cv.getAttribute('data-ag-frost-sig') !== sig)) {
          cv.setAttribute('data-ag-frost-sig', sig);
          renderFrostCanvas(cv, w, h, light);
        }
      }
    };

    const onResize = () => {
      if (destroyed) return;
      if (resizeTm) clearTimeout(resizeTm);
      resizeTm = setTimeout(() => {
        resizeTm = null;
        if (!destroyed) syncCards(true);
      }, 150);
    };

    const sync = (nextCfg) => {
      if (destroyed) return;
      if (nextCfg && typeof nextCfg === 'object') cfg = Object.assign({}, cfg, nextCfg);
      syncCards(false);
    };

    const destroy = () => {
      if (destroyed) return;
      destroyed = true;
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (resizeTm) { clearTimeout(resizeTm); resizeTm = null; }
      try { W?.removeEventListener?.('resize', onResize); } catch {}
      removeFallbacks();
    };

    if (D) {
      W?.addEventListener?.('resize', onResize);
      pollTimer = setInterval(() => {
        if (!destroyed && !D.hidden) syncCards(false);
      }, 1500);
      sync(cfg);
    }

    return {
      sync,
      destroy,
      isDestroyed: () => destroyed,
      getDebugState: () => ({
        destroyed,
        enabled: isEnabled(),
        fallbackCount: D?.querySelectorAll ? D.querySelectorAll('.' + FROST_CLASS).length : 0,
      }),
    };
  }

  return {
    FROST_CLASS,
    hasActiveNativeFrost,
    renderFrostCanvas,
    createComposerFrostController,
  };
});
