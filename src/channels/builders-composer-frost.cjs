// Channel 18 Builder: Composer Frost Crystal Overlay (0fps static native restoration + fallback)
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

const COMPOSER_FROST_FILES = Object.freeze([
  'src/runtime/composer-frost.js',
]);

function createComposerFrostChannelBuilder({ rootDir, readConfig, bundleCache }) {
  function shouldEnableComposerFrost(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return cfg.composerFrost !== 'off' && cfg.composerFrost !== false;
  }

  function readCompiledComposerFrostAssets(opts = null) {
    const absPaths = COMPOSER_FROST_FILES.map((rel) => path.join(rootDir, ...rel.split('/')));
    if (absPaths.some((p) => !fs.existsSync(p))) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const sig = absPaths.map((p) => getFileSig(p)).join('|');
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('composerFrost');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const fileEntries = COMPOSER_FROST_FILES.map((rel, i) => ({ rel, fullPath: absPaths[i] }));
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'composerFrost',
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

  function buildComposerFrostChannelExpression(config = null, opts = null) {
    let resolvedCfg = config;
    let resolvedOpts = opts;
    if (
      !resolvedOpts &&
      config &&
      typeof config === 'object' &&
      ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config) &&
      !('composerFrost' in config)
    ) {
      resolvedOpts = config;
      resolvedCfg = null;
    }
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableComposerFrost(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledComposerFrostAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const bootCfgJson = serializeJsonForEval(cfg);
    const hashJson = serializeJsonForEval(codeHash);

    return `(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const cleanupLegacyChristmas = () => {
      try { (window.__agPrismChristmas || globalThis.__agPrismChristmas)?.destroy?.(); } catch {}
      try { document.getElementById?.('ag-prism-christmas-css')?.remove?.(); } catch {}
      try { document.querySelectorAll?.('.ag-santa-snow-canvas, .ag-santa-root')?.forEach?.((n) => n.remove()); } catch {}
      try { document.documentElement?.removeAttribute?.('data-ag-prism-christmas'); } catch {}
      try { delete window.__agPrismChristmas; } catch {}
      try { delete globalThis.__agPrismChristmas; } catch {}
    };
    const cleanupFrost = () => {
      cleanupLegacyChristmas();
      try { (window.__agPrismComposerFrost || globalThis.__agPrismComposerFrost)?.destroy?.(); } catch {}
      try { document.querySelectorAll?.('.ag-cs-frost-overlay')?.forEach?.((n) => n.remove()); } catch {}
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
      cleanupLegacyChristmas();
      const liveCfg = getLiveCfg();
      const effectiveCfg = liveCfg || bootCfg;
      const frostOff = effectiveCfg.composerFrost === 'off' || effectiveCfg.composerFrost === false;
      if (liveCfg && frostOff) {
        cleanupFrost();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const existingFrost = window.__agPrismComposerFrost || globalThis.__agPrismComposerFrost;
      if (existingFrost && !existingFrost.isDestroyed?.() && existingFrost.__prismCodeHash === targetHash) {
        try { existingFrost.sync?.(effectiveCfg); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }
      cleanupFrost();
      ${minRuntime}
      const frostMod = window.__agPrismComposerFrost || globalThis.__agPrismComposerFrost;
      if (!frostMod || typeof frostMod.createComposerFrostController !== 'function') {
        return { ok: false, error: 'composer_frost_factory_missing' };
      }
      const fCtl = frostMod.createComposerFrostController(effectiveCfg);
      fCtl.__prismCodeHash = targetHash;
      window.__agPrismComposerFrost = fCtl;
      globalThis.__agPrismComposerFrost = fCtl;
      return { ok: true, mounted: true, codeHash: targetHash };
    };

    if (!document.documentElement || document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, deferred: true, codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'composerFrost', error: String((err && err.message) || err).slice(0, 300), stack: String((err && err.stack) || '').slice(0, 600) };
  }
})()`;
  }

  return {
    shouldEnableComposerFrost,
    readCompiledComposerFrostAssets,
    buildComposerFrostChannelExpression,
  };
}

module.exports = {
  COMPOSER_FROST_FILES,
  createComposerFrostChannelBuilder,
};
