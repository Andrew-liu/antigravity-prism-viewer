// 分通道无损卸载表达式集合与主帧 Isolated Context 协同静音表达式
'use strict';

const OMNI_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismOmni?.destroy?.(); } catch {}
  try { window.__agPrismOmniBridge?.dispose?.(); } catch {}
  try { document.getElementById?.('ag-prism-omni-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('.ag-omni-dock, .ag-omni-menu, .ag-prism-omni-menu, .ag-prism-omni-pane, [data-ag-prism-omni-owned="1"]')?.forEach?.((n) => n.remove()); } catch {}
  try { delete window.__agPrismOmni; } catch {}
  try { delete globalThis.__agPrismOmni; } catch {}
  try { delete window.__agPrismOmniBridge; } catch {}
  try { delete window.__agPrismOmniResolve; } catch {}
  try { delete window.__agPrismOmniServerMeta; } catch {}
  try { delete window.__agPrismOmniBootCfg; delete globalThis.__agPrismOmniBootCfg; } catch {}
  try { delete window.__agPrismOmniDisableAutoBoot; delete globalThis.__agPrismOmniDisableAutoBoot; } catch {}
  return { ok: true, status: 'off' };
})()`;

const HOST_I18N_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismHostI18n?.destroy?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-prism-host-i18n'); } catch {}
  try { delete window.__agPrismHostI18n; } catch {}
  try { delete globalThis.__agPrismHostI18n; } catch {}
  try { delete window.__agPrismHostI18nFactory; } catch {}
  try { delete globalThis.__agPrismHostI18nFactory; } catch {}
  try { delete window.__agPrismHostI18nReversePatterns; } catch {}
  try { delete globalThis.__agPrismHostI18nReversePatterns; } catch {}
  return { ok: true, status: 'off' };
})()`;

const ISOLATED_HOST_I18N_PAUSE_EXPRESSION = `(() => {
  try {
    const g = globalThis;
    const prev = g.__agPrismIsoHostI18nState;
    if (prev && prev.paused) {
      return { ok: true, detected: true, paused: true, alreadyPaused: true, provider: prev.provider || null };
    }
    const st = {
      paused: false,
      provider: null,
      agyCachePaused: false,
      agyCacheRef: null,
      agyOrigHasDesc: null,
      agyOrigGetDesc: null,
      hansSwitched: false,
      hansPrevLang: null,
      patchObserverPaused: false,
      patchObserverRef: null,
      patchObserverTarget: null,
      patchObserverOpts: null,
    };
    if (
      g.__AGY_CACHE__ &&
      typeof g.__AGY_CACHE__.has === 'function' &&
      typeof g.__AGY_CACHE__.get === 'function' &&
      (g.__AGY_I18N_INITIALIZED__ || g.__AGY_I18N_DATA__)
    ) {
      const cache = g.__AGY_CACHE__;
      st.agyCacheRef = cache;
      st.agyOrigHasDesc = Object.getOwnPropertyDescriptor(cache, 'has') || null;
      st.agyOrigGetDesc = Object.getOwnPropertyDescriptor(cache, 'get') || null;
      Object.defineProperty(cache, 'has', { value: () => true, configurable: true, writable: true });
      Object.defineProperty(cache, 'get', { value: () => null, configurable: true, writable: true });
      st.agyCachePaused = true;
      st.paused = true;
      st.provider = 'yiheng8023';
    }
    if (typeof g.__antigravityZhSetLang === 'function') {
      let stored = null;
      try { stored = g.localStorage && g.localStorage.getItem('antigravityHansLang'); } catch {}
      const norm = stored !== null ? String(stored).trim().toLowerCase() : '';
      if (stored === null || (norm !== 'en' && norm !== 'en-us' && norm !== 'off' && norm !== 'false' && norm !== '0')) {
        st.hansPrevLang = stored && String(stored).trim() ? String(stored).trim() : 'zh-CN';
        try {
          g.__antigravityZhSetLang('en');
          st.hansSwitched = true;
          st.paused = true;
          if (!st.provider) st.provider = 'yuexps/Antigravity-Hans';
        } catch {}
      }
    } else if (
      g.__antigravityZhPatchObserver &&
      typeof g.__antigravityZhPatchObserver.disconnect === 'function' &&
      typeof g.__antigravityZhPatchObserver.observe === 'function'
    ) {
      try {
        const obs = g.__antigravityZhPatchObserver;
        st.patchObserverRef = obs;
        st.patchObserverTarget = obs._target || obs.target || (typeof document !== 'undefined' && (document.documentElement || document.body)) || null;
        st.patchObserverOpts = obs.options || { childList: true, subtree: true, characterData: true };
        obs.disconnect();
        st.patchObserverPaused = true;
        st.paused = true;
        if (!st.provider) st.provider = 'yuexps/Antigravity-Hans';
      } catch {}
    }
    if (!st.paused) {
      return { ok: true, detected: false, paused: false, alreadyPaused: false, provider: null };
    }
    g.__agPrismIsoHostI18nState = st;
    return { ok: true, detected: true, paused: true, alreadyPaused: false, provider: st.provider };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
})()`;

const ISOLATED_HOST_I18N_RESUME_EXPRESSION = `(() => {
  try {
    const g = globalThis;
    const st = g.__agPrismIsoHostI18nState;
    if (!st || !st.paused) {
      return { ok: true, resumed: false, provider: null };
    }
    try { delete g.__agPrismIsoHostI18nState; } catch { g.__agPrismIsoHostI18nState = null; }
    if (st.agyCachePaused && st.agyCacheRef) {
      try {
        if (st.agyOrigHasDesc) Object.defineProperty(st.agyCacheRef, 'has', st.agyOrigHasDesc);
        else delete st.agyCacheRef.has;
        if (st.agyOrigGetDesc) Object.defineProperty(st.agyCacheRef, 'get', st.agyOrigGetDesc);
        else delete st.agyCacheRef.get;
      } catch {}
      try {
        if (typeof g.__AGY_RUN_FULL_SCAN__ === 'function') g.__AGY_RUN_FULL_SCAN__();
      } catch {}
    }
    if (st.patchObserverPaused && st.patchObserverRef && st.patchObserverTarget) {
      try { st.patchObserverRef.observe(st.patchObserverTarget, st.patchObserverOpts); } catch {}
    }
    if (st.hansSwitched && typeof g.__antigravityZhSetLang === 'function') {
      try { g.__antigravityZhSetLang(st.hansPrevLang || 'zh-CN'); } catch {}
    }
    return { ok: true, resumed: true, provider: st.provider || null };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
})()`;

const SWARM_I18N_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismSwarmI18n?.destroy?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-prism-swarm-i18n'); } catch {}
  try { delete window.__agPrismSwarmI18n; } catch {}
  try { delete globalThis.__agPrismSwarmI18n; } catch {}
  try { delete window.__agPrismSwarmI18nFactory; } catch {}
  try { delete globalThis.__agPrismSwarmI18nFactory; } catch {}
  return { ok: true, status: 'off' };
})()`;

const INLINE_DIFF_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismInlineDiff?.destroy?.(); } catch {}
  try { document.getElementById?.('ag-prism-inline-diff-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('.ag-cs-inline-diff-box, .ag-cs-diff-ctx-menu')?.forEach?.((el) => el.remove()); } catch {}
  try { delete window.__agPrismInlineDiff; } catch {}
  try { delete globalThis.__agPrismInlineDiff; } catch {}
  try { delete window.__agPrismInlineDiffFactory; } catch {}
  try { delete globalThis.__agPrismInlineDiffFactory; } catch {}
  try { delete window.__agPrismInlineDiffResolve; } catch {}
  try { delete window.__agPrismResolveInlineDiff; delete globalThis.__agPrismResolveInlineDiff; } catch {}
  return { ok: true, status: 'off' };
})()`;

const SETTINGS_REMOVE_EXPRESSION = `(() => {
  try {
    const sec = document.getElementById('ag-cs-settings-sec');
    sec?.__agMascotStageApi?.dispose?.();
    sec?.remove?.();
  } catch {}
  try { (window.__agPrismSettingsExtBeta4 || globalThis.__agPrismSettingsExtBeta4)?.dispose?.(document); } catch {}
  try { document.getElementById?.('ag-prism-settings-ext-beta4-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-local-fonts-list')?.remove?.(); } catch {}
  try { delete window.__agPrismSettingsPanel; } catch {}
  try { delete globalThis.__agPrismSettingsPanel; } catch {}
  try { delete window.__agPrismSettingsExtBeta4; } catch {}
  try { delete globalThis.__agPrismSettingsExtBeta4; } catch {}
  try { delete window.__agPrismI18nExtBeta4; } catch {}
  try { delete globalThis.__agPrismI18nExtBeta4; } catch {}
  try { delete window.__agPrismBrandLogoSvg; } catch {}
  try { delete globalThis.__agPrismBrandLogoSvg; } catch {}
  try { delete window.__agOctopathStageWebGL; } catch {}
  try { delete globalThis.__agOctopathStageWebGL; } catch {}
  try { delete window.__agOctopathTavernAtlas; } catch {}
  try { delete globalThis.__agOctopathTavernAtlas; } catch {}
  return { ok: true, status: 'off' };
})()`;

const MASCOT_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismMascotHop || globalThis.__agPrismMascotHop)?.dispose?.(); } catch {}
  try { window.__agDualMascotRig?.dispose?.(); } catch {}
  try { (window.__agPrism || window.__agClaudeStyle)?.sync?.(); } catch {}
  try { document.getElementById?.('ag-prism-mascot-hop-style')?.remove?.(); } catch {}
  try {
    document.querySelectorAll?.('.ag-cs-crab, .ag-cs-dual-stage, .ag-cs-crab-stage, .ag-cs-mascot-stage, .ag-v2-mascot-stage, .ag-v2-habitat-prop, .ag-prism-mascot-hop-layer').forEach((n) => {
      try { n.__agMascotApi?.dispose?.(); } catch {}
      n.remove?.();
    });
  } catch {}
  try { document.querySelectorAll?.('[data-ag-cs-crab-anchor]').forEach((n) => n.removeAttribute?.('data-ag-cs-crab-anchor')); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-cs-has-crab'); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-cs-mascot-drag'); } catch {}
  try { delete window.__agDualMascotRig; } catch {}
  try { delete globalThis.__agDualMascotRig; } catch {}
  try { delete window.__agPrismMascotArt; } catch {}
  try { delete globalThis.__agPrismMascotArt; } catch {}
  try { delete window.__agPrismMascotHop; } catch {}
  try { delete globalThis.__agPrismMascotHop; } catch {}
  return { ok: true, status: 'off' };
})()`;

const TELEMETRY_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrism || window.__agClaudeStyle)?.detachTelemetry?.(); } catch {}
  try { (window.__agCsPulseBridgeInst || globalThis.__agCsPulseBridgeInst)?.destroy?.(); } catch {}
  try { (window.__agPrismTelemetry || globalThis.__agPrismTelemetry)?.destroy?.(); } catch {}
  try { (window.__agPrismComposerBeam || globalThis.__agPrismComposerBeam)?.destroy?.(); } catch {}
  try { document.getElementById?.('ag-prism-telemetry-strip-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-composer-beam-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('#ag-prism-pulse-bar, #ag-prism-pulse-card-portal, [data-ag-prism-fallback="1"], [data-ag-prism-pulse-bar="1"], [data-ag-prism-pulse-bar="true"], [data-ag-prism-composer-beam="1"], .ag-prism-telemetry-popover, .ag-prism-color-modal')?.forEach?.((n) => n.remove()); } catch {}
  try {
    document.querySelectorAll?.('[data-ag-prism-hidden="1"]')?.forEach?.((el) => {
      el.removeAttribute('data-ag-prism-hidden');
      const st = el.style;
      if (st && typeof st.removeProperty === 'function') {
        ['display','position','left','top','width','height','opacity','pointer-events','visibility','overflow'].forEach((p) => st.removeProperty(p));
      }
    });
  } catch {}
  for (const k of ['__agPrismTelemetry','__agPrismTelemetryStripCss','__agPrismTelemetryStripCards','__agPrismComposerBeam','__agVialCore','__agCsPulseVialBridge','__agCsPulseBridgeInst','__agPrismMetricsBridge','__agPulseExternalBridge']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  try {
    if (typeof window !== 'undefined' && window && !window.__agPulseDispose) {
      try { window.__agPulseRuntimeBridge?.dispose?.(); } catch {}
      try { delete window.__agPulseRuntimeBridge; delete globalThis.__agPulseRuntimeBridge; } catch {}
      try { delete window.__agPulseRuntimeOwner; delete globalThis.__agPulseRuntimeOwner; } catch {}
    }
  } catch {}
  return { ok: true, status: 'off' };
})()`;

const EFFORT_SLIDER_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismEffortSlider || globalThis.__agPrismEffortSlider)?.destroy?.(); } catch {}
  try {
    if (window.__agCodexEffortSliderInstance && window.__agCodexEffortSliderInstance.__prismOwned) {
      try { window.__agCodexEffortSliderInstance.stop?.(); } catch {}
      delete window.__agCodexEffortSliderInstance;
    }
  } catch {}
  try { document.querySelector?.('#ag-codex-effort-slider-styles[data-ag-prism-slider="1"]')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-effort-slider-hide')?.remove?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ces-slider-ready'); } catch {}
  for (const k of ['__agPrismEffortSlider','AntigravityCodexEffortSlider','__agCodexEffortSliderDisableAutoBoot']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

const WORKBENCH_ENHANCER_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrism || window.__agClaudeStyle)?.detachHostEnhancer?.(); } catch {}
  try { (window.__agPrismComposerBeam || globalThis.__agPrismComposerBeam)?.destroy?.(); } catch {}
  try { document.getElementById?.('ag-prism-composer-beam-css')?.remove?.(); } catch {}
  try {
    document.querySelectorAll?.('.ag-cs-code-fold-btn,.ag-cs-nav-outline-popover,.ag-cs-nav-outline-trigger,.ag-cs-sb-more-wrap,[data-ag-prism-composer-beam="1"]')?.forEach?.((n) => n.remove());
  } catch {}
  try { delete window.__agPrismHostEnhancer; } catch {}
  try { delete globalThis.__agPrismHostEnhancer; } catch {}
  try { delete window.__agPrismComposerBeam; } catch {}
  try { delete globalThis.__agPrismComposerBeam; } catch {}
  return { ok: true, status: 'off' };
})()`;

const DASHBOARD_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismDashboard || globalThis.__agPrismDashboard)?.destroy?.(); } catch {}
  try { (window.__agPrismDashboardBridge || globalThis.__agPrismDashboardBridge)?.dispose?.(); } catch {}
  try { document.getElementById?.('ag-prism-dashboard-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-dash-borrow-css')?.remove?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-prism-dash-borrow'); } catch {}
  try { document.querySelectorAll?.('#ag-prism-dashboard-host, #ag-prism-dashboard-nav-btn, #ag-prism-dashboard-overlay, #ag-prism-sidebar-panel, [data-ag-prism-dashboard-nav="1"]')?.forEach?.((n) => n.remove()); } catch {}
  for (const k of ['__agPrismDashboard','__agPrismDashboardCss','__agPrismDashboardCharts','__agPrismDashboardRequests','__agPrismDashboardSidebar','__agPrismDashboardBridge','__agPrismDashboardResolve']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

const COMPOSER_FROST_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismChristmas || globalThis.__agPrismChristmas)?.destroy?.(); } catch {}
  try { (window.__agPrismComposerFrost || globalThis.__agPrismComposerFrost)?.destroy?.(); } catch {}
  try { document.getElementById?.('ag-prism-christmas-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('.ag-santa-snow-canvas, .ag-santa-root, .ag-cs-frost-overlay')?.forEach?.((n) => n.remove()); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-prism-christmas'); } catch {}
  try { delete window.__agPrismChristmas; } catch {}
  try { delete globalThis.__agPrismChristmas; } catch {}
  try { delete window.__agPrismComposerFrost; } catch {}
  try { delete globalThis.__agPrismComposerFrost; } catch {}
  return { ok: true, status: 'off' };
})()`;

const SIDEBAR_BEAM_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismSidebarBeam || globalThis.__agPrismSidebarBeam)?.destroy?.(); } catch {}
  try { document.getElementById?.('ag-prism-sb-beam-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('[data-ag-prism-sb-beam="1"]')?.forEach?.((n) => n.remove()); } catch {}
  try { document.querySelectorAll?.('[data-ag-sb-running]')?.forEach?.((n) => { n.removeAttribute('data-ag-sb-running'); n.removeAttribute('data-ag-sb-state'); }); } catch {}
  try { delete window.__agPrismSidebarBeam; } catch {}
  try { delete globalThis.__agPrismSidebarBeam; } catch {}
  return { ok: true, status: 'off' };
})()`;

const CHANNEL_TEARDOWN_MAP = Object.freeze({
  omni: OMNI_REMOVE_EXPRESSION,
  hostI18n: HOST_I18N_REMOVE_EXPRESSION,
  swarmI18n: SWARM_I18N_REMOVE_EXPRESSION,
  inlineDiff: INLINE_DIFF_REMOVE_EXPRESSION,
  settings: SETTINGS_REMOVE_EXPRESSION,
  mascot: MASCOT_REMOVE_EXPRESSION,
  telemetry: TELEMETRY_REMOVE_EXPRESSION,
  effortSlider: EFFORT_SLIDER_REMOVE_EXPRESSION,
  workbenchEnhancer: WORKBENCH_ENHANCER_REMOVE_EXPRESSION,
  dashboard: DASHBOARD_REMOVE_EXPRESSION,
  composerFrost: COMPOSER_FROST_REMOVE_EXPRESSION,
  sidebarBeam: SIDEBAR_BEAM_REMOVE_EXPRESSION,
});

module.exports = {
  OMNI_REMOVE_EXPRESSION,
  HOST_I18N_REMOVE_EXPRESSION,
  ISOLATED_HOST_I18N_PAUSE_EXPRESSION,
  ISOLATED_HOST_I18N_RESUME_EXPRESSION,
  SWARM_I18N_REMOVE_EXPRESSION,
  INLINE_DIFF_REMOVE_EXPRESSION,
  SETTINGS_REMOVE_EXPRESSION,
  MASCOT_REMOVE_EXPRESSION,
  TELEMETRY_REMOVE_EXPRESSION,
  EFFORT_SLIDER_REMOVE_EXPRESSION,
  WORKBENCH_ENHANCER_REMOVE_EXPRESSION,
  DASHBOARD_REMOVE_EXPRESSION,
  COMPOSER_FROST_REMOVE_EXPRESSION,
  SIDEBAR_BEAM_REMOVE_EXPRESSION,
  CHANNEL_TEARDOWN_MAP,
};
