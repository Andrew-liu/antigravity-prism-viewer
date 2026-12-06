// Channel 18 Builder: Christmas Santa, Countdown Sign & Snowfall Overlay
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

const CHRISTMAS_FILES = Object.freeze([
  'src/runtime/christmas-santa.js',
  'src/runtime/composer-frost.js',
]);

function createChristmasChannelBuilder({ rootDir, readConfig, bundleCache }) {
  function shouldEnableChristmas(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    const xmasOn = cfg.christmasModule !== 'off' && cfg.christmasModule !== false;
    const frostOn = cfg.composerFrost !== 'off' && cfg.composerFrost !== false;
    return xmasOn || frostOn;
  }

  function readCompiledChristmasAssets(opts = null) {
    const absPaths = CHRISTMAS_FILES.map((rel) => path.join(rootDir, ...rel.split('/')));
    if (absPaths.some((p) => !fs.existsSync(p))) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const sig = absPaths.map((p) => getFileSig(p)).join('|');
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('christmas');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const fileEntries = CHRISTMAS_FILES.map((rel, i) => ({ rel, fullPath: absPaths[i] }));
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'christmas',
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

  function buildChristmasChannelExpression(config = null, opts = null) {
    let resolvedCfg = config;
    let resolvedOpts = opts;
    if (
      !resolvedOpts &&
      config &&
      typeof config === 'object' &&
      ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config) &&
      !('christmasModule' in config) &&
      !('christmasCountdown' in config) &&
      !('composerFrost' in config)
    ) {
      resolvedOpts = config;
      resolvedCfg = null;
    }
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableChristmas(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledChristmasAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const bootCfgJson = serializeJsonForEval(cfg);
    const hashJson = serializeJsonForEval(codeHash);

    return `(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const cleanupChristmas = () => {
      try { (window.__agPrismChristmas || globalThis.__agPrismChristmas)?.destroy?.(); } catch {}
      try { (window.__agPrismComposerFrost || globalThis.__agPrismComposerFrost)?.destroy?.(); } catch {}
      try { document.getElementById?.('ag-prism-christmas-css')?.remove?.(); } catch {}
      try { document.querySelectorAll?.('.ag-santa-snow-canvas, .ag-santa-root, .ag-cs-frost-overlay')?.forEach?.((n) => n.remove()); } catch {}
      try { delete window.__agPrismChristmas; } catch {}
      try { delete globalThis.__agPrismChristmas; } catch {}
      try { delete window.__agPrismComposerFrost; } catch {}
      try { delete globalThis.__agPrismComposerFrost; } catch {}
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
      const effectiveCfg = liveCfg || bootCfg;
      const xmasOff = effectiveCfg.christmasModule === 'off' || effectiveCfg.christmasModule === false;
      const frostOff = effectiveCfg.composerFrost === 'off' || effectiveCfg.composerFrost === false;
      if (liveCfg && xmasOff && frostOff) {
        cleanupChristmas();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const existing = window.__agPrismChristmas || globalThis.__agPrismChristmas;
      const existingFrost = window.__agPrismComposerFrost || globalThis.__agPrismComposerFrost;
      if (existing && !existing.isDestroyed?.() && existing.__prismCodeHash === targetHash) {
        try { existing.sync?.(effectiveCfg); } catch {}
        try { existingFrost?.sync?.(effectiveCfg); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }
      cleanupChristmas();
      ${minRuntime}
      const mod = window.__agPrismChristmas || globalThis.__agPrismChristmas;
      const frostMod = window.__agPrismComposerFrost || globalThis.__agPrismComposerFrost;
      if (!mod || typeof mod.createChristmasController !== 'function') {
        return { ok: false, error: 'christmas_factory_missing' };
      }
      const ctl = mod.createChristmasController(effectiveCfg);
      ctl.__prismCodeHash = targetHash;
      window.__agPrismChristmas = ctl;
      globalThis.__agPrismChristmas = ctl;
      if (frostMod && typeof frostMod.createComposerFrostController === 'function') {
        const fCtl = frostMod.createComposerFrostController(effectiveCfg);
        fCtl.__prismCodeHash = targetHash;
        window.__agPrismComposerFrost = fCtl;
        globalThis.__agPrismComposerFrost = fCtl;
      }
      return { ok: true, mounted: true, codeHash: targetHash };
    };

    if (!document.documentElement || document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, deferred: true, codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'christmas', error: String((err && err.message) || err).slice(0, 300), stack: String((err && err.stack) || '').slice(0, 600) };
  }
})()`;
  }

  return {
    shouldEnableChristmas,
    readCompiledChristmasAssets,
    buildChristmasChannelExpression,
  };
}

module.exports = {
  CHRISTMAS_FILES,
  createChristmasChannelBuilder,
};
