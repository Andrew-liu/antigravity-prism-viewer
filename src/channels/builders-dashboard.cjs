// Channel 17 Builder: Fullscreen Optical Usage Dashboard & Right Sidebar 4 Views (0 MCP)
'use strict';

const fs = require('fs');
const path = require('path');
const {
  getFileSig,
  sha256Text,
  computeHash,
  serializeJsonForEval,
} = require('../utils/fs-safe.cjs');
const { reconcileConfigAliases } = require('../config/schema.cjs');
const { resolveBundleCachePathOption } = require('../compiler/cache-validate.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');

const DASHBOARD_FILES = Object.freeze([
  'src/runtime/dashboard-css.js',
  'src/runtime/dashboard-charts.js',
  'src/runtime/dashboard-requests.js',
  'src/runtime/dashboard-sidebar.js',
  'src/runtime/dashboard-client.js',
]);

function createDashboardChannelBuilder({ rootDir, readConfig, bundleCache }) {
  function shouldEnableDashboard(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return cfg.dashboardModule !== 'off' && cfg.dashboardModule !== false;
  }

  function readCompiledDashboardAssets(opts = null) {
    const absPaths = DASHBOARD_FILES.map((rel) => path.join(rootDir, ...rel.split('/')));
    if (absPaths.some((p) => !fs.existsSync(p))) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const sig = absPaths.map((p) => getFileSig(p)).join('|');
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('dashboard');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const fileEntries = DASHBOARD_FILES.map((rel, i) => ({ rel, fullPath: absPaths[i] }));
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'dashboard',
      sig,
      fileEntries,
      opts,
      compileFn: () => {
        const parts = absPaths.map((p) => minifySingleSource(fs.readFileSync(p, 'utf8'), { allowMemberProps: false }));
        const minRuntime = parts.join(';\n');
        const codeHash = computeHash(minRuntime);
        return { minRuntime, codeHash };
      },
      toCacheEntry: (assets, sourceHash) => ({
        sourceHash,
        codeHash: assets.codeHash,
        minRuntime: assets.minRuntime,
        payloadSha256: sha256Text(`${assets.codeHash}\0${assets.minRuntime}`),
        updatedAt: Date.now(),
      }),
      fromCacheEntry: (entry) => ({
        minRuntime: entry.minRuntime,
        codeHash: entry.codeHash,
      }),
    });
  }

  function buildDashboardChannelExpression(config = null, opts = null) {
    let resolvedCfg = config;
    let resolvedOpts = opts;
    if (!resolvedOpts && config && typeof config === 'object' && ('cachePath' in config || 'noDiskCache' in config) && !('dashboardModule' in config)) {
      resolvedOpts = config;
      resolvedCfg = null;
    }
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableDashboard(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledDashboardAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const bootCfgJson = serializeJsonForEval(cfg);
    const hashJson = serializeJsonForEval(codeHash);

    return `(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const cleanupDash = () => {
      try { (window.__agPrismDashboard || globalThis.__agPrismDashboard)?.destroy?.(); } catch {}
      try { document.getElementById('ag-prism-dashboard-host')?.remove(); } catch {}
      try { document.getElementById('ag-prism-dashboard-nav-btn')?.remove(); } catch {}
      for (const k of ['__agPrismDashboard','__agPrismDashboardCss','__agPrismDashboardCharts','__agPrismDashboardRequests','__agPrismDashboardSidebar']) {
        try { delete window[k]; } catch {}
        try { delete globalThis[k]; } catch {}
      }
    };
    const getLiveCfg = () => {
      try {
        const st = (window.__agPrism || window.__agClaudeStyle)?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch { return null; }
    };

    const bootCfg = ${bootCfgJson};
    const targetHash = ${hashJson};
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      if (liveCfg && (liveCfg.dashboardModule === 'off' || liveCfg.dashboardModule === false)) {
        cleanupDash();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const effectiveCfg = liveCfg || bootCfg;
      const existing = window.__agPrismDashboard || globalThis.__agPrismDashboard;
      if (existing && !existing.isDestroyed?.() && existing.__prismCodeHash === targetHash) {
        try { existing.sync?.(effectiveCfg); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }
      cleanupDash();
      ;${minRuntime};
      const mounted = window.__agPrismDashboard || globalThis.__agPrismDashboard;
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        try { window.__agPrismDashboard = mounted; } catch {}
        try { globalThis.__agPrismDashboard = mounted; } catch {}
      }
      try { mounted?.sync?.(effectiveCfg); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'dashboard', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`;
  }

  return {
    shouldEnableDashboard,
    buildDashboardChannelExpression,
  };
}

module.exports = {
  DASHBOARD_FILES,
  createDashboardChannelBuilder,
};
