import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';

import { isPluginEnabledInHostConfig } from '../src/daemon/constants.mjs';
import { registerDaemonShutdownSignals } from '../src/daemon/pid-lock.mjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const { REMOVE_EXPRESSION } = require(path.join(ROOT_DIR, 'src', 'channels', 'teardown.cjs'));

test('isPluginEnabledInHostConfig detects both enabled:false and disabled:true across plugin keys', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-host-cfg-'));
  try {
    const cfgPath = path.join(tmpDir, 'config.json');

    fs.writeFileSync(cfgPath, JSON.stringify({ plugins: { 'antigravity-prism-viewer': { enabled: true } } }), 'utf8');
    assert.equal(isPluginEnabledInHostConfig(cfgPath), true);

    fs.writeFileSync(cfgPath, JSON.stringify({ plugins: { 'antigravity-prism-viewer': { enabled: false } } }), 'utf8');
    assert.equal(isPluginEnabledInHostConfig(cfgPath), false);

    fs.writeFileSync(cfgPath, JSON.stringify({ plugins: { 'antigravity-prism-viewer': { disabled: true } } }), 'utf8');
    assert.equal(isPluginEnabledInHostConfig(cfgPath), false);

    fs.writeFileSync(cfgPath, JSON.stringify({ plugins: { 'obsidian-prism': { disabled: true } } }), 'utf8');
    assert.equal(isPluginEnabledInHostConfig(cfgPath), false);

    fs.writeFileSync(cfgPath, JSON.stringify({ plugins: { 'obsidian-prism': { enabled: true } } }), 'utf8');
    assert.equal(isPluginEnabledInHostConfig(cfgPath), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('registerDaemonShutdownSignals cleans page DOM when plugin is disabled, preserves DOM on normal restart', async () => {
  // 1. Disabled in host config -> stop(true)
  const stopArgsDisabled = [];
  const fakeProc1 = new EventEmitter();
  let exited1 = null;
  const reg1 = registerDaemonShutdownSignals(
    {
      enabledCheck: () => false,
      stop: async (cleanDom) => { stopArgsDisabled.push(cleanDom); },
    },
    { proc: fakeProc1, exit: (code) => { exited1 = code; } }
  );
  await reg1.shutdown();
  reg1.dispose();
  assert.deepEqual(stopArgsDisabled, [true]);
  assert.equal(exited1, 0);

  // 2. Enabled in host config (normal restart) -> stop(false)
  const stopArgsEnabled = [];
  const fakeProc2 = new EventEmitter();
  let exited2 = null;
  const reg2 = registerDaemonShutdownSignals(
    {
      enabledCheck: () => true,
      stop: async (cleanDom) => { stopArgsEnabled.push(cleanDom); },
    },
    { proc: fakeProc2, exit: (code) => { exited2 = code; } }
  );
  await reg2.shutdown();
  reg2.dispose();
  assert.deepEqual(stopArgsEnabled, [false]);
  assert.equal(exited2, 0);
});

test('self-teardown in ui-runtime.js and REMOVE_EXPRESSION cover CssMgr and all active channels', () => {
  const uiRuntimeSrc = fs.readFileSync(path.join(ROOT_DIR, 'ui-runtime.js'), 'utf8');
  assert.match(uiRuntimeSrc, /selfTeardownIfPluginDisabled/);
  assert.match(uiRuntimeSrc, /getAllPlugins/);
  assert.match(uiRuntimeSrc, /__agPrismCssMgr/);
  for (const mod of ['SidebarBeam', 'Christmas', 'ComposerFrost', 'Wallpaper', 'Sidebar', 'HostI18n']) {
    assert.ok(uiRuntimeSrc.includes(mod), `ui-runtime.js destroy() must clean up ${mod}`);
  }
  assert.ok(REMOVE_EXPRESSION.includes('__agPrismCssMgr'), 'REMOVE_EXPRESSION must dispose __agPrismCssMgr');
  assert.ok(REMOVE_EXPRESSION.includes('__agPrismSidebarBeam'), 'REMOVE_EXPRESSION must dispose __agPrismSidebarBeam');
});
