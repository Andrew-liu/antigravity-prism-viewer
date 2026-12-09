// Channel 19 Builder: Sidebar Running Task Beam Effects (PowerTools sweep / pulse-inner / pulse-outside)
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

const SIDEBAR_BEAM_FILES = Object.freeze(['src/runtime/sidebar-running-beam.js']);
const BEAM_EFFECTS = new Set(['sweep', 'pulse-inner', 'pulse-outside']);

function createSidebarBeamChannelBuilder({ rootDir, readConfig, bundleCache }) {
  function shouldEnableSidebarBeam(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return BEAM_EFFECTS.has(String(cfg?.sidebarRunningEffect || 'sweep'));
  }

  function readCompiledSidebarBeamAssets(opts = null) {
    const absPaths = SIDEBAR_BEAM_FILES.map((rel) => path.join(rootDir, ...rel.split('/')));
    if (absPaths.some((p) => !fs.existsSync(p))) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const sig = absPaths.map((p) => getFileSig(p)).join('|');
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('sidebarBeam');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const fileEntries = SIDEBAR_BEAM_FILES.map((rel, i) => ({ rel, fullPath: absPaths[i] }));
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'sidebarBeam',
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

  function buildSidebarBeamChannelExpression(config = null, opts = null) {
    let resolvedCfg = config;
    let resolvedOpts = opts;
    if (
      !resolvedOpts &&
      config &&
      typeof config === 'object' &&
      ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config) &&
      !('sidebarRunningEffect' in config) &&
      !('sidebarRunningPalette' in config)
    ) {
      resolvedOpts = config;
      resolvedCfg = null;
    }
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableSidebarBeam(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledSidebarBeamAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const bootCfgJson = serializeJsonForEval(cfg);
    const hashJson = serializeJsonForEval(codeHash);

    return `(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const cleanupSidebarBeam = () => {
      try { (window.__agPrismSidebarBeam || globalThis.__agPrismSidebarBeam)?.destroy?.(); } catch {}
      try { document.getElementById?.('ag-prism-sb-beam-css')?.remove?.(); } catch {}
      try { document.querySelectorAll?.('[data-ag-prism-sb-beam="1"]')?.forEach?.((n) => n.remove()); } catch {}
      try { document.querySelectorAll?.('[data-ag-sb-running]')?.forEach?.((n) => { n.removeAttribute('data-ag-sb-running'); n.removeAttribute('data-ag-sb-state'); }); } catch {}
      try { delete window.__agPrismSidebarBeam; } catch {}
      try { delete globalThis.__agPrismSidebarBeam; } catch {}
    };
    const getLiveCfg = () => {
      try {
        const st = (window.__agPrism || window.__agClaudeStyle)?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch { return null; }
    };

    const bootCfg = ${bootCfgJson};
    const targetHash = ${hashJson};
    const isBeamFx = (v) => v === 'sweep' || v === 'pulse-inner' || v === 'pulse-outside';
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      const effectiveCfg = liveCfg || bootCfg;
      const effFx = effectiveCfg.sidebarRunningEffect !== undefined ? effectiveCfg.sidebarRunningEffect : bootCfg.sidebarRunningEffect;
      if (liveCfg && !isBeamFx(effFx)) {
        cleanupSidebarBeam();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const existing = window.__agPrismSidebarBeam || globalThis.__agPrismSidebarBeam;
      if (existing && !existing.isDestroyed?.() && existing.__prismCodeHash === targetHash) {
        try { existing.sync?.(effectiveCfg); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }
      cleanupSidebarBeam();
      ${minRuntime}
      const mod = window.__agPrismSidebarBeam || globalThis.__agPrismSidebarBeam;
      if (!mod || typeof mod.createSidebarBeamController !== 'function') {
        return { ok: false, error: 'sidebar_beam_factory_missing' };
      }
      const ctl = mod.createSidebarBeamController(effectiveCfg);
      ctl.__prismCodeHash = targetHash;
      window.__agPrismSidebarBeam = ctl;
      globalThis.__agPrismSidebarBeam = ctl;
      return { ok: true, mounted: true, codeHash: targetHash };
    };

    if (!document.documentElement || document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, deferred: true, codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'sidebarBeam', error: String((err && err.message) || err).slice(0, 300), stack: String((err && err.stack) || '').slice(0, 600) };
  }
})()`;
  }

  return {
    shouldEnableSidebarBeam,
    readCompiledSidebarBeamAssets,
    buildSidebarBeamChannelExpression,
  };
}

module.exports = {
  SIDEBAR_BEAM_FILES,
  createSidebarBeamChannelBuilder,
};
