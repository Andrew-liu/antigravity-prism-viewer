// Antigravity Prism Viewer — Lightweight Right-Sidebar 4-View Panel (Ch17)
// Adapted from wycocoyu/agy-context-dashboard (MIT): Current Session, Global Insights, Daily/Weekly Activity, Model Usage.
// Strictly 0 innerHTML / outerHTML / insertAdjacentHTML.
(function (root, factory) {
  const api = factory();
  if (root) root.__agPrismDashboardSidebar = api;
  if (typeof window !== 'undefined' && window && window !== root) {
    window.__agPrismDashboardSidebar = api;
  }
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function el(doc, tag, cls, txt) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function renderCurrentSessionSection(doc, session, chartsMod, L) {
    const wrap = el(doc, 'div', 'd-card');
    if (!session || (!session.requestCount && !session.context)) {
      wrap.appendChild(el(doc, 'div', 'd-empty', L.noData));
      return wrap;
    }

    const hd = el(doc, 'div', 'd-card-hd');
    hd.appendChild(el(doc, 'span', 'd-card-title', L.viewSession));
    const badge = el(doc, 'span', 'd-pill', `${session.source === 'cli' ? 'CLI' : 'Desktop'} · ${String(session.conversationId || '').slice(0, 8)}`);
    badge.setAttribute('data-tone', session.source === 'cli' ? 'purple' : 'cyan');
    hd.appendChild(badge);
    wrap.appendChild(hd);

    const kpiRow = el(doc, 'div', 'd-act-grid');
    const mkMini = (lbl, val) => {
      const b = el(doc, 'div', 'd-kpi');
      b.appendChild(el(doc, 'span', 'd-kpi-lbl', lbl));
      b.appendChild(el(doc, 'span', 'd-kpi-val', val));
      return b;
    };
    kpiRow.appendChild(mkMini(L.kpiTokens, chartsMod.fmtTok(session.totalTokens || 0)));
    kpiRow.appendChild(mkMini(L.kpiCache, Number.isFinite(session.cacheHitPercent) ? `${session.cacheHitPercent.toFixed(1)}%` : '—'));
    kpiRow.appendChild(mkMini(L.kpiCost, chartsMod.fmtUsd(session.costUsd || 0)));
    kpiRow.appendChild(mkMini(L.kpiReqs, `${session.requestCount || 0} (${session.anomalyCount || 0} anom)`));
    wrap.appendChild(kpiRow);

    if (session.context && session.context.maxTokens > 0) {
      const pct = Math.round(((session.context.usedTokens || 0) / session.context.maxTokens) * 100);
      const meta = el(doc, 'div', 'd-qmeta');
      meta.appendChild(el(doc, 'span', 'd-card-sub', `Context ${chartsMod.fmtTok(session.context.usedTokens)} / ${chartsMod.fmtTok(session.context.maxTokens)}`));
      meta.appendChild(el(doc, 'strong', '', `${pct}%`));
      const bar = el(doc, 'div', 'd-qbar');
      const fill = el(doc, 'i');
      fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      bar.appendChild(fill);
      wrap.appendChild(meta);
      wrap.appendChild(bar);

      if (Array.isArray(session.context.categories) && session.context.categories.length) {
        for (const cat of session.context.categories.slice(0, 8)) {
          const r = el(doc, 'div', 'd-qmeta');
          r.appendChild(el(doc, 'span', 'd-card-sub', cat.label || cat.key));
          r.appendChild(el(doc, 'span', '', chartsMod.fmtTok(cat.tokens || 0)));
          wrap.appendChild(r);
        }
      }
    }

    return wrap;
  }

  const MIN_HOLE_PX = 80;
  const MIN_USABLE_W = 300;

  function readRect(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') return null;
    try {
      const r = el.getBoundingClientRect();
      if (!r || !Number.isFinite(r.width) || !Number.isFinite(r.height)) return null;
      const left = Number.isFinite(r.left) ? r.left : Number(r.x) || 0;
      const top = Number.isFinite(r.top) ? r.top : Number(r.y) || 0;
      const right = Number.isFinite(r.right) ? r.right : left + r.width;
      const bottom = Number.isFinite(r.bottom) ? r.bottom : top + r.height;
      return { left, top, right, bottom, width: r.width, height: r.height };
    } catch {
      return null;
    }
  }

  function isSubViewportRect(r, vw) {
    return Boolean(r && r.width >= MIN_HOLE_PX && r.height >= MIN_HOLE_PX && r.width < vw * 0.96);
  }

  function getAuxSplitRightRect(doc, vw) {
    // @host-compat: aux-pane-split dual layout right pane boundary
    try {
      const aux = doc?.querySelector?.('[data-testid="aux-pane-split"]');
      if (!aux) return null;
      const kids = Array.from(aux.children || []).filter((c) => c && c.nodeType === 1);
      if (kids.length < 2) return null;
      const first = kids[0];
      const last = kids[kids.length - 1];
      const lr = readRect(last);
      if (isSubViewportRect(lr, vw)) return { el: last, rect: lr };
      const fr = readRect(first);
      if (fr && fr.width >= MIN_USABLE_W && fr.right < vw - MIN_HOLE_PX) {
        return {
          el: last,
          rect: { left: fr.right, top: fr.top, right: vw, bottom: fr.bottom, width: vw - fr.right, height: fr.height },
        };
      }
    } catch {}
    return null;
  }

  // Compute unobstructed viewport insets when Electron native WebContentsView (browser hole) is visible.
  function computeSafeViewportBounds(win, doc) {
    const vw = Number(win?.innerWidth || doc?.documentElement?.clientWidth || 0);
    const vh = Number(win?.innerHeight || doc?.documentElement?.clientHeight || 0);
    const base = { top: 30, right: 0, bottom: 0, left: 0, occluded: false, side: 'none', safeWidth: vw };
    if (!doc || vw <= 0 || vh <= 0) return base;

    const body = doc.body;
    const bodyHole =
      body?.getAttribute?.('data-has-browser-hole') === 'true' ||
      body?.getAttribute?.('data-has-drawer-browser-hole') === 'true';

    let holeRect = null;
    const pickNarrower = (cand) => {
      if (!isSubViewportRect(cand, vw)) return;
      if (!holeRect || cand.width < holeRect.width) holeRect = cand;
    };

    try {
      const holeNodes =
        typeof doc.querySelectorAll === 'function'
          ? doc.querySelectorAll(
              '[data-side-panel-body][data-has-browser-hole="true"],[data-pane-id][data-has-browser-hole="true"],[data-testid="aux-pane-split"] [data-has-browser-hole="true"],.browser-hole-ancestor[data-has-browser-hole="true"],webview'
            )
          : [];
      for (const node of Array.from(holeNodes || [])) {
        if (!node || node === body || node === doc.documentElement) continue;
        pickNarrower(readRect(node));
      }
    } catch {}

    const auxRight = getAuxSplitRightRect(doc, vw);
    if (bodyHole || holeRect) {
      if (auxRight && (!holeRect || (holeRect.left >= auxRight.rect.left - 8 && holeRect.right <= auxRight.rect.right + 8))) {
        // Align to outer aux-pane boundary so browser chrome/tabs never overlap the dashboard edge
        holeRect = auxRight.rect;
      }
      if (!holeRect && bodyHole) {
        try {
          const fallbackSel = '[data-side-panel-body],[data-testid="overview-panel-host"],.aux-drawer-backdrop';
          const nodes = typeof doc.querySelectorAll === 'function' ? doc.querySelectorAll(fallbackSel) : [];
          for (const node of Array.from(nodes || [])) pickNarrower(readRect(node));
        } catch {}
      }
    }

    if (!holeRect) return base;

    const leftAvail = Math.max(0, Math.floor(holeRect.left));
    const rightAvail = Math.max(0, Math.floor(vw - holeRect.right));
    if (leftAvail >= rightAvail && leftAvail >= MIN_USABLE_W && vw - holeRect.left >= MIN_HOLE_PX) {
      const rightInset = Math.max(0, Math.min(vw - MIN_USABLE_W, Math.ceil(vw - holeRect.left)));
      return { top: 30, right: rightInset, bottom: 0, left: 0, occluded: true, side: 'right', safeWidth: vw - rightInset };
    }
    if (rightAvail > leftAvail && rightAvail >= MIN_USABLE_W && holeRect.right >= MIN_HOLE_PX) {
      const leftInset = Math.max(0, Math.min(vw - MIN_USABLE_W, Math.ceil(holeRect.right)));
      return { top: 30, right: 0, bottom: 0, left: leftInset, occluded: true, side: 'left', safeWidth: vw - leftInset };
    }
    return base;
  }

  function createSafeBoundsController(win, doc, getBackdrop) {
    let resizeHandler = null;
    let bodyObs = null;
    let splitObs = null;
    let rafId = 0;
    let lastBounds = { top: 30, right: 0, bottom: 0, left: 0, occluded: false, side: 'none', safeWidth: 0 };

    const sync = () => {
      const bd = typeof getBackdrop === 'function' ? getBackdrop() : null;
      if (!bd) return lastBounds;
      const b = computeSafeViewportBounds(win, doc);
      lastBounds = b;
      bd.style?.setProperty?.('--d-safe-right', `${b.right}px`);
      bd.style?.setProperty?.('--d-safe-left', `${b.left}px`);
      if (b.occluded) {
        bd.setAttribute('data-occluded', '1');
        bd.setAttribute('data-occluded-side', b.side || 'right');
      } else {
        bd.removeAttribute?.('data-occluded');
        bd.removeAttribute?.('data-occluded-side');
      }
      return b;
    };

    const schedule = () => {
      if (typeof win?.requestAnimationFrame === 'function') {
        if (rafId) return;
        rafId = win.requestAnimationFrame(() => {
          rafId = 0;
          sync();
        });
      } else {
        sync();
      }
    };

    const detach = () => {
      if (rafId && typeof win?.cancelAnimationFrame === 'function') {
        try { win.cancelAnimationFrame(rafId); } catch {}
      }
      rafId = 0;
      if (resizeHandler) {
        try { win?.removeEventListener?.('resize', resizeHandler); } catch {}
        resizeHandler = null;
      }
      try { bodyObs?.disconnect?.(); } catch {}
      bodyObs = null;
      try { splitObs?.disconnect?.(); } catch {}
      splitObs = null;
    };

    const attach = () => {
      if (resizeHandler) return;
      resizeHandler = () => schedule();
      try { win?.addEventListener?.('resize', resizeHandler, { passive: true }); } catch {}
      if (typeof win?.MutationObserver === 'function' && doc?.body) {
        try {
          bodyObs = new win.MutationObserver(() => schedule());
          bodyObs.observe(doc.body, {
            attributes: true,
            attributeFilter: ['data-has-browser-hole', 'data-has-drawer-browser-hole'],
          });
        } catch {}
      }
      if (typeof win?.ResizeObserver === 'function' && doc?.querySelector) {
        try {
          const aux = doc.querySelector('[data-testid="aux-pane-split"]');
          if (aux) {
            splitObs = new win.ResizeObserver(() => schedule());
            splitObs.observe(aux);
            for (const kid of Array.from(aux.children || [])) {
              if (kid && kid.nodeType === 1) splitObs.observe(kid);
            }
          }
        } catch {}
      }
    };

    return { sync, attach, detach, getLast: () => ({ ...lastBounds }) };
  }

  const BORROW_ATTR = 'data-ag-prism-dash-borrow';
  const BORROW_STYLE_ID = 'ag-prism-dash-borrow-css';
  const BORROW_CSS = [
    'html[data-ag-prism-dash-borrow="1"] [role="dialog"][role="dialog"]:not(.d-shell),',
    'html[data-ag-prism-dash-borrow="1"] div[role="dialog"][data-ag-cs-settings-dlg="1"]{',
    'background:transparent!important;background-image:none!important;border:0!important;',
    'box-shadow:none!important;outline:0!important;padding:0!important;margin:0!important;',
    'transform:none!important;filter:none!important;backdrop-filter:none!important;',
    '-webkit-backdrop-filter:none!important;perspective:none!important;contain:none!important;',
    'animation:none!important;transition:none!important;overflow:visible!important;pointer-events:auto!important}',
    'html[data-ag-prism-dash-borrow="1"] [role="dialog"]:not(.d-shell)>:not(#ag-prism-dashboard-host){',
    'display:none!important;visibility:hidden!important;pointer-events:none!important}',
  ].join('\n');

  function ensureBorrowStyle(doc) {
    if (!doc) return;
    try {
      if (doc.getElementById?.(BORROW_STYLE_ID)) return;
      const parent = doc.head || doc.documentElement || doc.body;
      if (!parent || typeof doc.createElement !== 'function') return;
      const st = doc.createElement('style');
      st.id = BORROW_STYLE_ID;
      st.textContent = BORROW_CSS;
      parent.appendChild(st);
    } catch {}
  }

  function dispatchKeyEvent(win, target, key, code, keyCode, mods = {}) {
    if (!target || typeof target.dispatchEvent !== 'function') return false;
    try {
      const Ctor = win?.KeyboardEvent || (typeof KeyboardEvent === 'function' ? KeyboardEvent : null);
      if (!Ctor) return false;
      const ev = new Ctor('keydown', {
        key,
        code,
        keyCode,
        which: keyCode,
        metaKey: Boolean(mods.metaKey),
        ctrlKey: Boolean(mods.ctrlKey),
        bubbles: true,
        cancelable: true,
      });
      return target.dispatchEvent(ev);
    } catch {
      return false;
    }
  }

  // Borrow Antigravity's native Settings modal shell when a native Electron browser-hole
  // (WebContentsView) is visible, so host suppresses the browser layer behind the backdrop.
  function createDialogBorrowController(win, doc, hooks = {}) {
    let borrowedDialog = null;
    let pending = false;
    let waitObs = null;
    let waitTimer = null;
    let fallbackKeyTimer = null;
    let watchObs = null;
    let closeTimer = null;
    let attrClearTimer = null;

    const setBorrowFlag = (on) => {
      try {
        const de = doc?.documentElement;
        if (!de) return;
        if (on) de.setAttribute(BORROW_ATTR, '1');
        else de.removeAttribute?.(BORROW_ATTR);
      } catch {}
    };

    const clearWaiters = () => {
      pending = false;
      if (waitTimer) { clearTimeout(waitTimer); waitTimer = null; }
      if (fallbackKeyTimer) { clearTimeout(fallbackKeyTimer); fallbackKeyTimer = null; }
      try { waitObs?.disconnect?.(); } catch {}
      waitObs = null;
    };

    const clearWatchers = () => {
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
      if (attrClearTimer) { clearTimeout(attrClearTimer); attrClearTimer = null; }
      try { watchObs?.disconnect?.(); } catch {}
      watchObs = null;
    };

    const findHostDialog = () => {
      try {
        const dlg = doc?.querySelector?.('[role="dialog"]');
        return dlg && dlg.isConnected !== false ? dlg : null;
      } catch {
        return null;
      }
    };

    const needsBorrow = () => {
      if (borrowedDialog && borrowedDialog.isConnected !== false) return false;
      if (findHostDialog()) return false;
      return Boolean(computeSafeViewportBounds(win, doc).occluded);
    };

    const triggerHostSettingsOpen = () => {
      // @host-compat: Antigravity native Settings button & shortcut
      let clicked = false;
      try {
        const btn = doc?.querySelector?.(
          '[data-testid="settings-button"],button[aria-label="Settings"],button[aria-label="\\u8bbe\\u7f6e"]'
        );
        if (btn && typeof btn.click === 'function') {
          btn.click();
          clicked = true;
        }
      } catch {}
      if (!clicked) {
        const isMac = /mac/i.test(String(win?.navigator?.platform || win?.navigator?.userAgent || ''));
        dispatchKeyEvent(win, doc, ',', 'Comma', 188, { metaKey: isMac, ctrlKey: !isMac });
        dispatchKeyEvent(win, win, ',', 'Comma', 188, { metaKey: isMac, ctrlKey: !isMac });
      }
      return clicked;
    };

    const watchDialogUnmount = (dlg, onUnmount) => {
      clearWatchers();
      if (typeof win?.MutationObserver === 'function' && doc?.body) {
        try {
          watchObs = new win.MutationObserver(() => {
            if (!dlg || dlg.isConnected === false || !findHostDialog()) {
              clearWatchers();
              onUnmount();
            }
          });
          watchObs.observe(doc.body, { childList: true, subtree: true });
        } catch {}
      }
    };

    const tryBorrow = () => {
      if (borrowedDialog && borrowedDialog.isConnected !== false) {
        return Promise.resolve({ borrowed: true, dialog: borrowedDialog });
      }
      if (!needsBorrow()) {
        return Promise.resolve({ borrowed: false, dialog: null });
      }
      clearWaiters();
      clearWatchers();
      ensureBorrowStyle(doc);
      setBorrowFlag(true);
      pending = true;

      return new Promise((resolve) => {
        let settled = false;
        const finish = (dlg) => {
          if (settled) return;
          settled = true;
          clearWaiters();
          if (dlg && dlg.isConnected !== false) {
            borrowedDialog = dlg;
            watchDialogUnmount(dlg, () => {
              const wasBorrowed = borrowedDialog === dlg;
              borrowedDialog = null;
              setBorrowFlag(false);
              if (wasBorrowed && typeof hooks.onExternalClose === 'function') {
                hooks.onExternalClose();
              }
            });
            resolve({ borrowed: true, dialog: dlg });
          } else {
            borrowedDialog = null;
            setBorrowFlag(false);
            resolve({ borrowed: false, dialog: null });
          }
        };

        const checkNow = () => {
          const dlg = findHostDialog();
          if (dlg) finish(dlg);
          return Boolean(dlg);
        };

        if (typeof win?.MutationObserver === 'function' && doc?.body) {
          try {
            waitObs = new win.MutationObserver(() => { checkNow(); });
            waitObs.observe(doc.body, { childList: true, subtree: true });
          } catch {}
        }

        const clicked = triggerHostSettingsOpen();
        if (checkNow()) return;

        if (clicked) {
          fallbackKeyTimer = setTimeout(() => {
            fallbackKeyTimer = null;
            if (settled || checkNow()) return;
            const isMac = /mac/i.test(String(win?.navigator?.platform || win?.navigator?.userAgent || ''));
            dispatchKeyEvent(win, doc, ',', 'Comma', 188, { metaKey: isMac, ctrlKey: !isMac });
            dispatchKeyEvent(win, win, ',', 'Comma', 188, { metaKey: isMac, ctrlKey: !isMac });
            checkNow();
          }, 70);
        }

        waitTimer = setTimeout(() => {
          waitTimer = null;
          if (!checkNow()) finish(null);
        }, 360);
      });
    };

    const closeNativeDialog = (dlg) => {
      if (!dlg || dlg.isConnected === false) return;
      dispatchKeyEvent(win, dlg, 'Escape', 'Escape', 27);
      dispatchKeyEvent(win, doc, 'Escape', 'Escape', 27);
      dispatchKeyEvent(win, win, 'Escape', 'Escape', 27);
      if (dlg.isConnected === false) return;
      try {
        const closeBtn = dlg.querySelector?.(
          'button[aria-label*="Close" i],button[aria-label*="\\u5173\\u95ed"],button[data-testid*="close" i]'
        );
        if (closeBtn && typeof closeBtn.click === 'function') {
          closeBtn.click();
          return;
        }
        const backdrop = doc?.querySelector?.('[data-base-ui-backdrop]');
        if (backdrop && typeof backdrop.click === 'function') {
          backdrop.click();
        }
      } catch {}
    };

    const release = (opts = {}) => {
      clearWaiters();
      const dlg = borrowedDialog;
      borrowedDialog = null;
      clearWatchers();
      if (!dlg || dlg.isConnected === false) {
        setBorrowFlag(false);
        return;
      }
      if (opts.immediate) {
        closeNativeDialog(dlg);
        setBorrowFlag(false);
        return;
      }
      // Keep BORROW_ATTR set until native Settings dialog unmounts so Settings never flashes on close
      watchDialogUnmount(dlg, () => {
        setBorrowFlag(false);
      });
      if (!opts.fromEscape) {
        closeNativeDialog(dlg);
      } else {
        closeTimer = setTimeout(() => {
          closeTimer = null;
          if (dlg.isConnected !== false) closeNativeDialog(dlg);
        }, 45);
      }
      attrClearTimer = setTimeout(() => {
        attrClearTimer = null;
        clearWatchers();
        setBorrowFlag(false);
      }, 320);
    };

    const destroy = () => {
      release({ immediate: true });
      try { doc?.getElementById?.(BORROW_STYLE_ID)?.remove?.(); } catch {}
    };

    return {
      needsBorrow,
      tryBorrow,
      release,
      destroy,
      isBorrowed: () => Boolean(borrowedDialog && borrowedDialog.isConnected !== false),
      isPending: () => pending,
      getDialog: () => (borrowedDialog && borrowedDialog.isConnected !== false ? borrowedDialog : null),
    };
  }

  return {
    renderCurrentSessionSection,
    computeSafeViewportBounds,
    createSafeBoundsController,
    createDialogBorrowController,
    BORROW_ATTR,
    BORROW_STYLE_ID,
    BORROW_CSS,
  };
});
