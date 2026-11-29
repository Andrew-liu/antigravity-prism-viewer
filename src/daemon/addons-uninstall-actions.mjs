// Antigravity Prism Viewer — Addons & Plugin Uninstall Actions (Tier 1, zero storage-archive / GOMEMLIMIT)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { isLabEnabled as isAddonsLabEnabled } from '../../sidecars/daemon/addon-registry.mjs';
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import { resolveUninstallRunnerPath } from './uninstall-runner.mjs';
import { DEFAULT_ROOT_DIR } from './constants.mjs';

export async function handleAddonsAction(upd, action, rawInput = {}) {
  const envOverride = rawInput?._testOverrides?.env || process.env;
  if (!isAddonsLabEnabled(envOverride)) {
    return { ok: false, action, error: 'addons_lab_disabled' };
  }
  const registry = rawInput?._testOverrides?.addonRegistry || upd.addonRegistry;
  if (!registry) {
    return { ok: false, action, error: 'addon_registry_unavailable' };
  }
  if (action === 'addons-list') {
    const res = registry.listAddons();
    return { ...res, action, labEnabled: true };
  }
  if (action === 'addons-status') {
    const targetId = rawInput?.id || rawInput?.addonId || '';
    if (typeof targetId === 'string' && targetId.trim()) {
      const res = registry.getAddonStatus(targetId.trim());
      return { ...res, action, labEnabled: true };
    }
    const res = registry.listAddons();
    return { ...res, action, labEnabled: true };
  }
  if (action === 'addons-install') {
    const res = await registry.install({
      manifestUrl: rawInput?.manifestUrl,
      expectedManifestSha256: rawInput?.expectedManifestSha256 ?? null,
      id: rawInput?.id || rawInput?.addonId || null,
    });
    return { ...res, action, labEnabled: true };
  }
  if (action === 'addons-remove') {
    const res = registry.remove(rawInput?.id || rawInput?.addonId);
    return { ...res, action, labEnabled: true };
  }
  return { ok: false, action, error: 'unknown_addons_action' };
}

export async function handleUninstallAction(upd, rawInput = {}) {
  if (rawInput?.confirm !== true) {
    return { ok: false, action: 'uninstall', error: 'confirmation_required' };
  }
  upd._isUninstalling = true;
  const purgeData = rawInput?.purgeData === true;
  const ov = rawInput?._testOverrides && typeof rawInput._testOverrides === 'object' ? rawInput._testOverrides : null;
  const platform = ov?.platform || process.platform;
  const lstatFn = typeof ov?.lstatSync === 'function' ? ov.lstatSync : fs.lstatSync;
  const spawnFn = typeof ov?.spawn === 'function' ? ov.spawn : spawn;

  let installerPath = null;
  if (ov && Object.prototype.hasOwnProperty.call(ov, 'installerPath')) {
    installerPath = ov.installerPath || null;
  } else if (platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    installerPath = path.join(localAppData, 'obsidian-prism', 'obsidian-prism-installer.exe');
  } else if (platform === 'darwin') {
    installerPath = path.join(os.homedir(), 'Library', 'Application Support', 'obsidian-prism', 'obsidian-prism-installer');
  }

  let engine = null;
  let spawnCmd = null;
  let spawnArgs = [];
  let spawnEnv = null;

  if (installerPath) {
    try {
      const lst = lstatFn(installerPath);
      if (lst && typeof lst.isSymbolicLink === 'function' && lst.isSymbolicLink()) {
        return { ok: false, action: 'uninstall', error: 'refused_symlink_installer' };
      }
      if (lst && typeof lst.isFile === 'function' && lst.isFile()) {
        engine = 'installer';
        spawnCmd = installerPath;
        spawnArgs = ['--uninstall', '--silent', ...(purgeData ? ['--purge-data'] : [])];
      }
    } catch (err) {
      if (err && err.code !== 'ENOENT') {
        return { ok: false, action: 'uninstall', error: sanitizeSecretText(err?.message || err) };
      }
    }
  }

  if (!spawnCmd) {
    engine = 'source-script';
    let scriptPath = null;
    if (ov && Object.prototype.hasOwnProperty.call(ov, 'installScriptPath')) {
      scriptPath = ov.installScriptPath || null;
    } else {
      const repoDir = upd.resolveGitRepoDir();
      const candidates = [
        repoDir ? path.join(repoDir, 'tools', 'install-plugin.cjs') : null,
        path.join(upd.rootDir, 'tools', 'install-plugin.cjs'),
      ].filter(Boolean);
      for (const cand of candidates) {
        try {
          const st = lstatFn(cand);
          if (st && !st.isSymbolicLink() && st.isFile()) {
            scriptPath = cand;
            break;
          }
        } catch {}
      }
    }

    const cdpPort = upd.getCdpPort();
    spawnCmd = process.execPath;
    spawnArgs = [resolveUninstallRunnerPath(upd.rootDir, DEFAULT_ROOT_DIR, lstatFn)];
    spawnEnv = {
      ...process.env,
      AG_PRISM_UNINSTALL_TARGET: upd.rootDir,
      AG_PRISM_PURGE_DATA: purgeData ? '1' : '0',
      ...(scriptPath ? { AG_PRISM_UNINSTALL_SCRIPT: scriptPath } : {}),
      ...(cdpPort ? { AG_PRISM_CDP_PORT: String(cdpPort) } : {}),
    };
  }

  const spawnOpts = {
    detached: true,
    cwd: os.tmpdir(),
    stdio: 'ignore',
    windowsHide: true,
    ...(spawnEnv ? { env: spawnEnv } : {}),
  };
  const child = spawnFn(spawnCmd, spawnArgs, spawnOpts);
  child?.unref?.();

  if (!ov?.skipStop) {
    const stopDelayMs = Number.isFinite(ov?.stopDelayMs) ? ov.stopDelayMs : 150;
    const stopFn = typeof ov?.stop === 'function' ? ov.stop : () => upd.invokeStop(!installerPath || engine !== 'installer');
    const exitFn = typeof ov?.exit === 'function' ? ov.exit : (code) => process.exit(code);
    const timer = setTimeout(() => {
      Promise.resolve(stopFn()).catch(() => {}).finally(() => exitFn(0));
    }, stopDelayMs);
    timer.unref?.();
  }

  return { ok: true, action: 'uninstall', scheduled: true, purgeData, engine };
}
