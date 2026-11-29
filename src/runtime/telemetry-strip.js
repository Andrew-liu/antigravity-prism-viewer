// Antigravity Prism Viewer — 4-Icon Recolorable Bottom Telemetry Bar (Ch13)
// Fixed order: Token -> Cache -> Context -> 5h Quota, with adaptive density,
// 250ms hover / 350ms warm switch cards, and bidirectional Light/Dark custom coloring.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    try { root.__agPrismTelemetry?.destroy?.(); } catch {}
    const api = factory(root);
    root.__agPrismTelemetry = api;
    if (typeof window !== 'undefined') window.__agPrismTelemetry = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const HOST_ID = 'ag-prism-pulse-bar';
  const PORTAL_ID = 'ag-prism-pulse-card-portal';
  const HOST_ATTR = 'data-ag-prism-pulse-bar';
  const METRICS_CALL = '__agPrismMetricsCall';
  const METRICS_RESOLVE = '__agPrismMetricsResolve';
  const HOVER_DELAY_MS = 250;
  const WARM_SWITCH_MS = 350;
  const LEAVE_DELAY_MS = 220;
  const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

  const COLOR_CFG_MAP = Object.freeze({
    light: Object.freeze({
      token: 'barColorLightToken',
      cache: 'barColorLightCache',
      context: 'barColorLightContext',
      quota: 'barColorLightQuota',
    }),
    dark: Object.freeze({
      token: 'barColorDarkToken',
      cache: 'barColorDarkCache',
      context: 'barColorDarkContext',
      quota: 'barColorDarkQuota',
    }),
  });

  function normHex(val, fallback) {
    if (typeof val === 'string' && HEX_RE.test(val.trim())) return val.trim().toUpperCase();
    return fallback;
  }

  function extractColorsFromCfg(cfg, defaults) {
    const out = { light: { ...defaults.light }, dark: { ...defaults.dark } };
    if (!cfg || typeof cfg !== 'object') return out;
    for (const mode of ['light', 'dark']) {
      for (const item of ['token', 'cache', 'context', 'quota']) {
        const key = COLOR_CFG_MAP[mode][item];
        if (cfg[key]) out[mode][item] = normHex(cfg[key], out[mode][item]);
      }
    }
    return out;
  }

  function computeAdaptiveDensity(widthPx, pref = 'auto') {
    if (pref === 'full' || pref === 'compact' || pref === 'icons' || pref === 'minimal') return pref;
    if (!Number.isFinite(widthPx) || widthPx <= 0) return 'compact';
    if (widthPx >= 860) return 'full';
    if (widthPx >= 440) return 'compact';
    if (widthPx >= 300) return 'icons';
    return 'minimal';
  }

  function createTelemetryStrip(opts = {}) {
    const W = opts.win || (typeof window !== 'undefined' ? window : G);
    const D = opts.doc || W?.document;
    const cssMod = opts.cssMod || W?.__agPrismTelemetryStripCss || G?.__agPrismTelemetryStripCss;
    const cardsMod = opts.cardsMod || W?.__agPrismTelemetryStripCards || G?.__agPrismTelemetryStripCards;
    const defaults = cssMod?.DEFAULT_BAR_COLORS || {
      light: { token: '#2563EB', cache: '#059669', context: '#7C3AED', quota: '#D97706' },
      dark: { token: '#60A5FA', cache: '#34D399', context: '#A78BFA', quota: '#FBBF24' },
    };

    let destroyed = false;
    let hostEl = null;
    let portalEl = null;
    let shadow = null;
    let stripEl = null;
    let cardSlot = null;
    let activeCard = null;
    let pinnedCard = false;
    let hoverTimer = null;
    let leaveTimer = null;
    let lastCardClosedAt = 0;
    let pollTimer = null;
    let mountObserver = null;
    let themeObserver = null;
    let footerRo = null;
    let footerWidth = 640;
    let reqSeq = 1;
    let cfg = opts.initialConfig && typeof opts.initialConfig === 'object' ? { ...opts.initialConfig } : {};
    let colors = extractColorsFromCfg(cfg, defaults);
    const pills = {};

    const state = {
      lang: cfg.language || 'zh-CN',
      theme: 'dark',
      density: 'full',
      model: '',
      tps: null,
      latestTps: null,
      ttftSec: null,
      totalTokens: 0,
      inputTokens: 0,
      cacheReadTokens: 0,
      cacheHitPct: null,
      ownTokens: 0,
      subagentTokens: 0,
      subagentCount: 0,
      usedFraction: 0,
      usedTokens: 0,
      maxTokens: 200000,
      categories: [],
      quotaGroups: [],
      activeQuotaGroupId: '',
      fiveHourRemaining: null,
      fiveHourResetMs: 0,
      weeklyRemaining: null,
      weeklyResetMs: 0,
      colors,
    };

    const readLiveCfg = () => {
      try {
        const live = (W?.__agPrism || G?.__agPrism)?.getState?.()?.cfg;
        if (live && typeof live === 'object') return live;
      } catch {}
      return cfg;
    };

    const detectTheme = () => {
      const de = D?.documentElement;
      const attr = de?.getAttribute?.('data-ag-cs-theme');
      if (attr === 'light' || attr === 'dark') return attr;
      const cls = `${de?.className || ''} ${D?.body?.className || ''} ${D?.body?.getAttribute?.('data-agy-theme') || ''}`;
      return /\b(?:light|theme-light|light-theme)\b/.test(cls) ? 'light' : 'dark';
    };

    const detectLang = (c) => {
      const raw = c?.language || D?.documentElement?.getAttribute?.('data-ag-cs-lang') || W?.navigator?.language || 'en';
      if (raw === 'auto') return W?.navigator?.language || 'en';
      return raw;
    };

    const persistConfigPatch = (patch) => {
      cfg = { ...cfg, ...patch };
      try {
        const prism = W?.__agPrism || G?.__agPrism;
        if (typeof prism?.setConfig === 'function') prism.setConfig(patch);
      } catch {}
      try {
        const settingFn = W?.__agPrismSetting || W?.__agClaudeStyleSetting;
        if (typeof settingFn === 'function') {
          settingFn(JSON.stringify({ action: 'patch-batch', entries: patch }));
        }
      } catch {}
    };

    const applyThemeAndColors = () => {
      if (!hostEl) return;
      state.theme = detectTheme();
      const live = readLiveCfg();
      colors = extractColorsFromCfg(live, defaults);
      state.colors = colors;
      state.lang = detectLang(live);
      state.density = computeAdaptiveDensity(footerWidth, live?.telemetryDensity || 'auto');

      const perfMode = D?.documentElement?.getAttribute?.('data-ag-cs-perf-mode') || 'balanced';
      const motion = D?.documentElement?.getAttribute?.('data-ag-cs-motion') || 'ultra';
      const palette = colors[state.theme] || colors.dark;
      const targets = portalEl ? [hostEl, portalEl] : [hostEl];
      for (const el of targets) {
        el.setAttribute('data-theme', state.theme);
        el.setAttribute('data-perf', perfMode);
        el.setAttribute('data-motion', motion);
        el.style.setProperty('--ag-c-token', palette.token);
        el.style.setProperty('--ag-c-cache', palette.cache);
        el.style.setProperty('--ag-c-context', palette.context);
        el.style.setProperty('--ag-c-quota', palette.quota);
      }
      hostEl.setAttribute('data-density', state.density);

      if (pills.colors) {
        const dots = pills.colors.querySelectorAll('.ag-dot-strip i');
        const list = [palette.token, palette.cache, palette.context, palette.quota];
        dots.forEach((d, idx) => {
          if (list[idx]) d.style.background = list[idx];
        });
      }
    };

    const clearHoverTimers = () => {
      if (hoverTimer !== null) { clearTimeout(hoverTimer); hoverTimer = null; }
      if (leaveTimer !== null) { clearTimeout(leaveTimer); leaveTimer = null; }
    };

    const closeCard = () => {
      clearHoverTimers();
      if (activeCard) lastCardClosedAt = Date.now();
      activeCard = null;
      pinnedCard = false;
      if (cardSlot) {
        while (cardSlot.firstChild) cardSlot.removeChild(cardSlot.firstChild);
      }
      for (const k of Object.keys(pills)) {
        pills[k]?.setAttribute?.('aria-expanded', 'false');
      }
    };

    const actions = {
      openDashboard: (tab = 'overview') => {
        closeCard();
        try { (W?.__agPrismDashboard || G?.__agPrismDashboard)?.openFullscreen?.(tab); } catch {}
      },
      openSidebar: (view = 'session') => {
        closeCard();
        try { (W?.__agPrismDashboard || G?.__agPrismDashboard)?.openSidebar?.(view); } catch {}
      },
      insertCompact: () => {
        closeCard();
        const ed = D?.querySelector?.('[data-lexical-editor="true"],[contenteditable="true"],textarea');
        if (ed) {
          try {
            ed.focus?.();
            if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') {
              ed.value = '/compact';
              ed.dispatchEvent?.(new (W.Event || Event)('input', { bubbles: true }));
            } else if (typeof D.execCommand === 'function') {
              D.execCommand('insertText', false, '/compact');
            }
          } catch {}
        }
      },
      selectQuotaGroup: (gid) => {
        state.activeQuotaGroupId = gid;
        applyQuotaFromActiveGroup();
        renderPillTexts();
        if (activeCard === 'quota') openCard('quota', pinnedCard);
      },
      updateColor: (mode, item, hex) => {
        const key = COLOR_CFG_MAP[mode]?.[item];
        if (!key || !HEX_RE.test(hex)) return;
        const clean = hex.toUpperCase();
        colors[mode][item] = clean;
        persistConfigPatch({ [key]: clean });
        applyThemeAndColors();
      },
      applyColorPreset: (preset) => {
        if (!preset?.light || !preset?.dark) return;
        const patch = {
          barColorLightToken: preset.light.token,
          barColorLightCache: preset.light.cache,
          barColorLightContext: preset.light.context,
          barColorLightQuota: preset.light.quota,
          barColorDarkToken: preset.dark.token,
          barColorDarkCache: preset.dark.cache,
          barColorDarkContext: preset.dark.context,
          barColorDarkQuota: preset.dark.quota,
        };
        persistConfigPatch(patch);
        applyThemeAndColors();
        if (activeCard === 'colors') openCard('colors', true);
      },
      resetColors: () => {
        actions.applyColorPreset({ light: defaults.light, dark: defaults.dark });
      },
    };

    let lastCardSig = '';

    const openCard = (kind, pin = false, isRefresh = false) => {
      if (!cardSlot || !cardsMod) return;
      clearHoverTimers();
      const sameOpen = isRefresh && activeCard === kind && Boolean(cardSlot.firstChild);
      activeCard = kind;
      pinnedCard = Boolean(pin);
      while (cardSlot.firstChild) cardSlot.removeChild(cardSlot.firstChild);
      const cardEl = cardsMod.renderDetailCard(D, kind, state, actions);
      if (sameOpen) cardEl.setAttribute('data-refresh', '1');
      cardEl.addEventListener('pointerenter', () => {
        if (leaveTimer !== null) { clearTimeout(leaveTimer); leaveTimer = null; }
      });
      cardEl.addEventListener('pointerleave', () => {
        if (!pinnedCard) {
          leaveTimer = setTimeout(() => { if (!pinnedCard) closeCard(); }, LEAVE_DELAY_MS);
        }
      });
      cardSlot.appendChild(cardEl);
      try {
        const anchor = pills[kind] || hostEl;
        const rect = anchor?.getBoundingClientRect?.();
        const vw = Number(W?.innerWidth) || 1280;
        const vh = Number(W?.innerHeight) || 800;
        if (rect && (rect.width > 0 || rect.top > 0)) {
          const cardW = kind === 'colors' ? Math.min(412, vw - 24) : Math.min(340, vw - 24);
          const centerX = rect.left + rect.width / 2;
          const leftPx = Math.max(12, Math.min(vw - cardW - 12, Math.round(centerX - cardW / 2)));
          const bottomPx = Math.max(16, Math.round(vh - rect.top + 8));
          cardEl.style.left = `${leftPx}px`;
          cardEl.style.right = 'auto';
          cardEl.style.bottom = `${bottomPx}px`;
        }
      } catch {}
      for (const k of Object.keys(pills)) {
        pills[k]?.setAttribute?.('aria-expanded', String(k === kind));
      }
    };

    const scheduleHoverOpen = (kind) => {
      if (pinnedCard) return;
      if (activeCard === kind && cardSlot?.firstChild) {
        if (leaveTimer !== null) { clearTimeout(leaveTimer); leaveTimer = null; }
        return;
      }
      clearHoverTimers();
      const warm = activeCard !== null || Date.now() - lastCardClosedAt <= WARM_SWITCH_MS;
      if (warm) {
        openCard(kind, false, false);
        return;
      }
      hoverTimer = setTimeout(() => {
        hoverTimer = null;
        openCard(kind, false, false);
      }, HOVER_DELAY_MS);
    };

    const scheduleHoverClose = () => {
      if (pinnedCard) return;
      if (hoverTimer !== null) { clearTimeout(hoverTimer); hoverTimer = null; }
      leaveTimer = setTimeout(() => {
        leaveTimer = null;
        if (!pinnedCard) closeCard();
      }, LEAVE_DELAY_MS);
    };

    const renderPillTexts = () => {
      if (!cardsMod) return;
      const L = cardsMod.resolveLabels(state.lang);

      // 1. Token
      if (pills.token) {
        const valEl = pills.token.querySelector('.ag-pill-val');
        const subEl = pills.token.querySelector('.ag-pill-sub');
        const rateTxt = Number.isFinite(state.tps) && state.tps > 0 ? `${state.tps.toFixed(0)}/s` : cardsMod.fmtTok(state.totalTokens);
        if (valEl) valEl.textContent = rateTxt;
        if (subEl) subEl.textContent = state.totalTokens > 0 && Number.isFinite(state.tps) && state.tps > 0 ? cardsMod.fmtTok(state.totalTokens) : L.token;
      }

      // 2. Cache
      if (pills.cache) {
        const valEl = pills.cache.querySelector('.ag-pill-val');
        const subEl = pills.cache.querySelector('.ag-pill-sub');
        const hitTxt = Number.isFinite(state.cacheHitPct) ? `${Math.round(state.cacheHitPct)}%` : '—';
        if (valEl) valEl.textContent = hitTxt;
        if (subEl) subEl.textContent = state.cacheReadTokens > 0 ? cardsMod.fmtTok(state.cacheReadTokens) : L.cache;
        pills.cache.setAttribute('data-warn', Number.isFinite(state.cacheHitPct) && state.cacheHitPct < 20 && state.inputTokens > 8000 ? '1' : '0');
      }

      // 3. Context
      if (pills.context) {
        const pct = Math.round(Math.max(0, Math.min(100, (state.usedFraction || 0) * 100)));
        const deg = Math.round((pct / 100) * 360);
        const ring = pills.context.querySelector('.ag-ctx-ring');
        if (ring) ring.style.setProperty('--ctx-deg', `${deg}deg`);
        const valEl = pills.context.querySelector('.ag-pill-val');
        const subEl = pills.context.querySelector('.ag-pill-sub');
        if (valEl) valEl.textContent = `${pct}%`;
        if (subEl) subEl.textContent = state.usedTokens > 0 ? cardsMod.fmtTok(state.usedTokens) : L.context;
        pills.context.setAttribute('data-warn', pct >= 85 ? '2' : pct >= 72 ? '1' : '0');
      }

      // 4. 5h Quota
      if (pills.quota) {
        const valEl = pills.quota.querySelector('.ag-pill-val');
        const subEl = pills.quota.querySelector('.ag-pill-sub');
        const rem = state.fiveHourRemaining;
        const pctTxt = rem != null ? `${Math.round(rem * 100)}%` : '—';
        if (valEl) valEl.textContent = pctTxt;
        if (subEl) subEl.textContent = state.fiveHourResetMs > 0 ? cardsMod.fmtEta(state.fiveHourResetMs, L.resetting) : L.quota;
        pills.quota.setAttribute('data-warn', rem != null && rem <= 0.15 ? '2' : rem != null && rem <= 0.35 ? '1' : '0');
      }
    };

    const applyQuotaFromActiveGroup = () => {
      const gs = state.quotaGroups;
      if (!gs.length) return;
      const grp = gs.find((g) => (g.id || g.name) === state.activeQuotaGroupId) || gs[0];
      if (!grp) return;
      state.activeQuotaGroupId = grp.id || grp.name || '';
      const w5 = grp.windows?.['5h'] || grp.fiveHour || null;
      const w7 = grp.windows?.weekly || grp.weekly || null;
      const parseWin = (b) => {
        if (!b || b.available === false || b.disabled) return null;
        if (b.expired) return { rem: 1, resetMs: 0 };
        const v = Number(b.remaining ?? b.remainingFraction);
        if (!Number.isFinite(v)) return null;
        const resetAt = typeof b.resetAt === 'number' ? b.resetAt : Date.parse(b.resetAt || b.resetTime || '');
        return { rem: Math.max(0, Math.min(1, v)), resetMs: Number.isFinite(resetAt) ? Math.max(0, resetAt - Date.now()) : 0 };
      };
      const f5 = parseWin(w5);
      const f7 = parseWin(w7);
      state.fiveHourRemaining = f5 ? f5.rem : null;
      state.fiveHourResetMs = f5 ? f5.resetMs : 0;
      state.weeklyRemaining = f7 ? f7.rem : null;
      state.weeklyResetMs = f7 ? f7.resetMs : 0;
    };

    const ingestMetrics = (payload) => {
      if (!payload || typeof payload !== 'object') return;
      const sp = payload.speed || payload;
      const cx = sp?.context || payload.context || null;
      if (cx) {
        if (Number.isFinite(cx.usedFraction)) state.usedFraction = cx.usedFraction;
        if (Number.isFinite(cx.usedTokens)) state.usedTokens = cx.usedTokens;
        if (Number.isFinite(cx.maxTokens) && cx.maxTokens > 0) state.maxTokens = cx.maxTokens;
        if (cx.model) state.model = cx.model;
        if (Array.isArray(cx.categories) && cx.categories.length) state.categories = cx.categories;
      }
      if (sp?.model && !state.model) state.model = sp.model;
      if (Number.isFinite(sp?.tps)) state.tps = sp.tps;
      if (Number.isFinite(sp?.latestTps)) state.latestTps = sp.latestTps;
      if (Number.isFinite(sp?.ttftSeconds)) state.ttftSec = sp.ttftSeconds;

      const tu = sp?.taskUsage || payload.taskUsage || null;
      if (tu) {
        const own = tu.own || {};
        const del = tu.delegated || {};
        const tot = tu.total || own;
        state.ownTokens = Number(own.totalTokens) || 0;
        state.subagentTokens = Number(del.totalTokens) || Math.max(0, (Number(tot.totalTokens) || 0) - state.ownTokens);
        state.subagentCount = Number(tu.subagents) || 0;
        state.totalTokens = Number(tot.totalTokens) || state.ownTokens + state.subagentTokens;
        state.inputTokens = Number(tot.inputTokens) || 0;
        state.cacheReadTokens = Number(tot.cacheReadTokens) || 0;
        const totIn = state.inputTokens + state.cacheReadTokens;
        if (totIn > 0) state.cacheHitPct = Number(((state.cacheReadTokens / totIn) * 100).toFixed(1));
      } else if (Number.isFinite(sp?.cacheHitPercent)) {
        state.cacheHitPct = sp.cacheHitPercent;
      }

      if (Array.isArray(payload.groups) && payload.groups.length) {
        state.quotaGroups = payload.groups;
        applyQuotaFromActiveGroup();
      }
      renderPillTexts();
      if (activeCard && activeCard !== 'colors') {
        const sig = `${activeCard}|${state.tps}|${state.latestTps}|${state.ttftSec}|${state.totalTokens}|${state.cacheHitPct}|${state.cacheReadTokens}|${state.usedTokens}|${state.maxTokens}|${state.fiveHourRemaining}|${state.weeklyRemaining}|${state.activeQuotaGroupId}`;
        if (sig !== lastCardSig) {
          lastCardSig = sig;
          openCard(activeCard, pinnedCard, true);
        }
      }
    };

    const fetchMetricsOnce = () => {
      if (destroyed) return Promise.resolve(null);
      const bridge = W?.__agPrismMetricsBridge;
      if (bridge && typeof bridge.getMetrics === 'function') {
        return Promise.resolve(bridge.getMetrics({ includeConversations: false })).then((res) => {
          if (res) ingestMetrics(res);
          return res;
        }).catch(() => null);
      }
      const callFn = W?.[METRICS_CALL];
      if (typeof callFn !== 'function') return Promise.resolve(null);
      return new Promise((resolve) => {
        const id = 800_000_000 + reqSeq++;
        const prev = W[METRICS_RESOLVE];
        let done = false;
        const timer = setTimeout(() => {
          if (done) return;
          done = true;
          if (W[METRICS_RESOLVE] === cb) W[METRICS_RESOLVE] = prev;
          resolve(null);
        }, 2200);
        const cb = (rid, data) => {
          if (rid === id) {
            if (done) return;
            done = true;
            clearTimeout(timer);
            if (W[METRICS_RESOLVE] === cb) W[METRICS_RESOLVE] = prev;
            if (data) ingestMetrics(data);
            resolve(data || null);
            return;
          }
          if (typeof prev === 'function') prev(rid, data);
        };
        W[METRICS_RESOLVE] = cb;
        try {
          callFn(JSON.stringify({ id, input: { includeConversations: false } }));
        } catch {
          done = true;
          clearTimeout(timer);
          if (W[METRICS_RESOLVE] === cb) W[METRICS_RESOLVE] = prev;
          resolve(null);
        }
      });
    };

    const buildDom = () => {
      if (!D || !cardsMod) return null;
      const host = D.createElement('div');
      host.id = HOST_ID;
      host.setAttribute(HOST_ATTR, '1');
      host.setAttribute('data-ag-no-i18n', '');
      host.setAttribute('translate', 'no');

      const sr = typeof host.attachShadow === 'function' ? host.attachShadow({ mode: 'open' }) : host;
      const st = D.createElement('style');
      st.textContent = cssMod?.STRIP_CSS || '';
      sr.appendChild(st);

      const bar = D.createElement('div');
      bar.className = 'ag-strip';
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', 'Telemetry Bar');

      // Fixed 4-icon order: Token -> Cache -> Context -> 5h Quota
      const order = ['token', 'cache', 'context', 'quota'];
      for (const kind of order) {
        const btn = D.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-pill';
        btn.setAttribute('data-pill', kind);
        btn.setAttribute('aria-expanded', 'false');

        const ico = D.createElement('span');
        ico.className = 'ag-pill-ico';
        if (kind === 'context') {
          const ring = D.createElement('span');
          ring.className = 'ag-ctx-ring';
          ico.appendChild(ring);
        } else {
          ico.appendChild(cardsMod.svgIcon(D, kind));
        }

        const val = D.createElement('span');
        val.className = 'ag-pill-val';
        val.textContent = '—';

        const sub = D.createElement('span');
        sub.className = 'ag-pill-sub';
        sub.textContent = '';

        btn.appendChild(ico);
        btn.appendChild(val);
        btn.appendChild(sub);

        btn.addEventListener('pointerenter', () => scheduleHoverOpen(kind));
        btn.addEventListener('pointerleave', () => scheduleHoverClose());
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (activeCard === kind && pinnedCard) closeCard();
          else openCard(kind, true);
        });

        pills[kind] = btn;
        bar.appendChild(btn);
      }

      const slot = D.createElement('div');
      slot.className = 'ag-card-slot';
      sr.appendChild(bar);
      if (D.body && typeof D.createElement === 'function') {
        try { D.getElementById?.(PORTAL_ID)?.remove?.(); } catch {}
        const portal = D.createElement('div');
        portal.id = PORTAL_ID;
        portal.setAttribute('data-ag-no-i18n', '1');
        portal.setAttribute('translate', 'no');
        portal.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483635;';
        const psr = portal.attachShadow({ mode: 'open' });
        const pStyle = D.createElement('style');
        pStyle.textContent = cssMod?.STRIP_CSS || '';
        psr.appendChild(pStyle);
        psr.appendChild(slot);
        D.body.appendChild(portal);
        portalEl = portal;
      } else {
        sr.appendChild(slot);
      }

      hostEl = host;
      shadow = sr;
      stripEl = bar;
      cardSlot = slot;
      applyThemeAndColors();
      renderPillTexts();
      return host;
    };

    const ensureMounted = () => {
      if (destroyed || !D) return false;
      const live = readLiveCfg();
      if (live?.telemetryModule === 'off' || live?.telemetryModule === false) {
        if (hostEl?.parentNode) hostEl.remove();
        return false;
      }
      // Coexist yield in auto mode if external ag-pulse-status-bar exists
      if (live?.telemetryModule === 'auto') {
        const ext = D.querySelector?.('#ag-pulse-status-bar,[data-ag-pulse-bar="true"]');
        if (ext && ext !== hostEl) {
          if (hostEl?.parentNode) hostEl.remove();
          return false;
        }
      }
      if (!hostEl) buildDom();
      if (!hostEl) return false;
      if (hostEl.isConnected) {
        if (detectTheme() !== state.theme) applyThemeAndColors();
        return true;
      }

      const footer = D.querySelector?.('.agy-composer-footer') || null;
      const modelBtn = D.querySelector?.('[data-testid="model-selector-trigger"]') || null;
      const anchor = footer || modelBtn || D.querySelector?.('[data-testid="agent-input-box"]');
      if (!anchor) return false;

      let targetParent = null;
      if (footer) {
        targetParent = footer;
        const rightGroup = footer.children && footer.children.length >= 2 ? footer.children[footer.children.length - 1] : null;
        if (rightGroup && rightGroup !== hostEl) footer.insertBefore(hostEl, rightGroup);
        else footer.appendChild(hostEl);
      } else if (modelBtn && modelBtn.parentElement) {
        targetParent = modelBtn.parentElement;
        if (modelBtn.nextSibling) targetParent.insertBefore(hostEl, modelBtn.nextSibling);
        else targetParent.appendChild(hostEl);
      } else {
        targetParent = anchor;
        targetParent.appendChild(hostEl);
      }

      const measureEl = footer || anchor.closest?.('.surface-composer-card') || targetParent;
      try {
        const initW = measureEl?.getBoundingClientRect?.().width;
        if (Number.isFinite(initW) && initW > 0) footerWidth = initW;
      } catch {}

      if (typeof W?.ResizeObserver === 'function' && measureEl) {
        try {
          footerRo?.disconnect?.();
          footerRo = new W.ResizeObserver((entries) => {
            const w = entries?.[0]?.contentRect?.width;
            if (Number.isFinite(w) && w > 0) {
              footerWidth = w;
              applyThemeAndColors();
            }
          });
          footerRo.observe(measureEl);
        } catch {}
      }
      applyThemeAndColors();
      return true;
    };

    const onDocClick = (ev) => {
      if (!activeCard || !hostEl) return;
      const path = typeof ev?.composedPath === 'function' ? ev.composedPath() : [];
      if (path.includes(hostEl) || hostEl.contains?.(ev?.target)) return;
      if (portalEl && (path.includes(portalEl) || portalEl.contains?.(ev?.target))) return;
      closeCard();
    };
    const onKeyDown = (ev) => {
      if (ev?.key === 'Escape' && activeCard) closeCard();
    };

    if (D?.addEventListener) {
      D.addEventListener('click', onDocClick, true);
      D.addEventListener('keydown', onKeyDown, true);
    }

    const schedulePoll = () => {
      if (pollTimer !== null) { clearTimeout(pollTimer); pollTimer = null; }
      if (destroyed || opts.autoPoll === false) return;
      const delay = D?.hidden ? 8000 : activeCard ? 1800 : 4000;
      pollTimer = setTimeout(async () => {
        pollTimer = null;
        if (destroyed) return;
        ensureMounted();
        if (!D?.hidden && hostEl?.isConnected) await fetchMetricsOnce();
        schedulePoll();
      }, delay);
      pollTimer?.unref?.();
    };

    let mountMutTimer = null;
    if (typeof W?.MutationObserver === 'function' && D?.body) {
      try {
        mountObserver = new W.MutationObserver(() => {
          if (destroyed || (hostEl && hostEl.isConnected) || mountMutTimer !== null) return;
          mountMutTimer = setTimeout(() => {
            mountMutTimer = null;
            if (!destroyed && (!hostEl || !hostEl.isConnected)) ensureMounted();
          }, 80);
        });
        mountObserver.observe(D.body, { childList: true, subtree: true });
      } catch {}
    }
    if (typeof W?.MutationObserver === 'function' && D?.documentElement) {
      try {
        themeObserver = new W.MutationObserver(() => {
          if (destroyed || !hostEl) return;
          applyThemeAndColors();
        });
        themeObserver.observe(D.documentElement, {
          attributes: true,
          attributeFilter: ['data-ag-cs-theme', 'class', 'data-ag-cs-perf-mode', 'data-ag-cs-motion', 'data-ag-cs-lang'],
        });
      } catch {}
    }

    ensureMounted();
    if (opts.autoPoll !== false) {
      void fetchMetricsOnce();
      schedulePoll();
    }

    return {
      HOST_ID,
      sync(nextCfg) {
        if (destroyed) return;
        if (nextCfg && typeof nextCfg === 'object') cfg = { ...cfg, ...nextCfg };
        ensureMounted();
        applyThemeAndColors();
        renderPillTexts();
        if (activeCard === 'colors') openCard('colors', true);
      },
      ingestMetrics,
      openColorPopover() {
        ensureMounted();
        openCard('colors', true);
      },
      openCard(kind, pin = true) {
        ensureMounted();
        openCard(kind, pin);
      },
      closeCard,
      setColors(patch) {
        if (!patch || typeof patch !== 'object') return;
        persistConfigPatch(patch);
        applyThemeAndColors();
      },
      getPillOrder() {
        if (!stripEl) return ['token', 'cache', 'context', 'quota'];
        return Array.from(stripEl.querySelectorAll('.ag-pill[data-pill]'))
          .map((n) => n.getAttribute('data-pill'))
          .filter((k) => ['token', 'cache', 'context', 'quota'].includes(k));
      },
      getDebugState() {
        return {
          mounted: Boolean(hostEl && hostEl.isConnected),
          theme: state.theme,
          density: state.density,
          activeCard,
          pinnedCard,
          colors: { light: { ...colors.light }, dark: { ...colors.dark } },
          pillOrder: this.getPillOrder(),
        };
      },
      isDestroyed: () => destroyed,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearHoverTimers();
        if (mountMutTimer !== null) { clearTimeout(mountMutTimer); mountMutTimer = null; }
        if (pollTimer !== null) { clearTimeout(pollTimer); pollTimer = null; }
        try { mountObserver?.disconnect?.(); } catch {}
        try { themeObserver?.disconnect?.(); } catch {}
        try { footerRo?.disconnect?.(); } catch {}
        if (D?.removeEventListener) {
          D.removeEventListener('click', onDocClick, true);
          D.removeEventListener('keydown', onKeyDown, true);
        }
        try { hostEl?.remove?.(); } catch {}
        try { portalEl?.remove?.(); } catch {}
        hostEl = portalEl = shadow = stripEl = cardSlot = null;
        try { if (W?.__agPrismTelemetry?.isDestroyed?.()) delete W.__agPrismTelemetry; } catch {}
        try { if (G?.__agPrismTelemetry?.isDestroyed?.()) delete G.__agPrismTelemetry; } catch {}
      },
    };
  }

  const inst = typeof document !== 'undefined' && typeof module !== 'object' ? createTelemetryStrip() : null;
  if (inst) return inst;
  return {
    HOST_ID,
    COLOR_CFG_MAP,
    computeAdaptiveDensity,
    createTelemetryStrip,
  };
});
