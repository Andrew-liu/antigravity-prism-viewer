import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cliInstall = require(path.join(ROOT, 'src', 'platform', 'cli-statusline-install.cjs'));
const installPluginMod = require(path.join(ROOT, 'tools', 'install-plugin.cjs'));

test('cli-statusline-install updates ONLY statusLine, preserves user keys, and imposes 0 harness/hooks/MCP writes', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-cli-install-'));
  try {
    const cliDir = path.join(tmp, 'agy-cli');
    fs.mkdirSync(cliDir, { recursive: true });
    const settingsPath = path.join(cliDir, 'settings.json');
    fs.writeFileSync(settingsPath, JSON.stringify({ theme: 'dark', model: 'gemini-3-pro' }, null, 2), 'utf8');

    const res = cliInstall.installCliStatusline({ pluginDir: ROOT, cliDataDir: cliDir });
    assert.equal(res.ok, true);
    const afterInstall = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    assert.equal(afterInstall.theme, 'dark');
    assert.equal(afterInstall.model, 'gemini-3-pro');
    assert.equal(afterInstall.statusLine?.type, 'command');
    assert.equal(afterInstall.statusLine?.managedBy, cliInstall.STATUSLINE_MARKER);
    assert.ok(afterInstall.statusLine?.command.includes('statusline.mjs'));
    // Windows Go cmd /C EscapeArg regression: spaced Program Files node.exe must emit bare `node` without quotes
    const winCmd = cliInstall.buildStatuslineCommand('C:\\Users\\win\\.gemini\\config\\plugins\\obsidian-prism', 'C:\\Program Files\\nodejs\\node.exe', 'win32');
    assert.ok(winCmd.startsWith('node '), `Windows spaced node.exe must emit bare node, got: ${winCmd}`);
    assert.equal(winCmd.includes('"'), false, `Windows command with spaceless scriptPath must not contain quotes: ${winCmd}`);
    assert.equal(afterInstall.hooks, undefined);
    assert.equal(afterInstall.mcpServers, undefined);
    assert.equal(afterInstall.rules, undefined);

    const unRes = cliInstall.uninstallCliStatusline({ cliDataDir: cliDir });
    assert.equal(unRes.ok, true);
    assert.equal(unRes.changed, true);
    const afterUninstall = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    assert.equal(afterUninstall.statusLine, undefined);
    assert.equal(afterUninstall.theme, 'dark');

    // Non-managed user statusLine must NOT be removed on uninstall
    fs.writeFileSync(
      settingsPath,
      JSON.stringify({ statusLine: { type: 'command', command: 'custom-user-script' } }, null, 2),
      'utf8'
    );
    const unRes2 = cliInstall.uninstallCliStatusline({ cliDataDir: cliDir });
    assert.equal(unRes2.changed, false);
    const stillThere = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    assert.equal(stillThere.statusLine.command, 'custom-user-script');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('install-plugin.cjs syncs cli/ subdir, installs & uninstalls agy CLI statusLine, and parses --no-cli', async () => {
  const parsed = installPluginMod.parseCliArgs(['node', 'install-plugin.cjs', '--install', '--no-cli', '--no-daemon']);
  assert.equal(parsed.action, 'install');
  assert.equal(parsed.noCli, true);
  assert.equal(parsed.noDaemon, true);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-oneclick-'));
  try {
    const targetDir = path.join(tmp, 'config', 'plugins', 'obsidian-prism');
    const hostConfigDir = path.join(tmp, 'config');
    const cliDataDir = path.join(tmp, 'antigravity-cli');

    const res = await installPluginMod.installPlugin({
      targetDir,
      hostConfigDir,
      cliDataDir,
      installCli: true,
      startDaemon: false,
      syncShortcuts: false,
      createLauncher: false,
    });
    assert.equal(res.ok, true);
    assert.equal(res.cliStatusline.ok, true);
    assert.equal(fs.existsSync(path.join(targetDir, 'cli', 'statusline.mjs')), true);
    assert.equal(fs.existsSync(path.join(targetDir, 'src', 'runtime', 'dashboard-client.js')), true);

    const cliSettings = JSON.parse(fs.readFileSync(path.join(cliDataDir, 'settings.json'), 'utf8'));
    assert.ok(cliSettings.statusLine.command.includes(path.join('cli', 'statusline.mjs')));

    const un = await installPluginMod.uninstallPlugin({
      targetDir,
      hostConfigDir,
      cliDataDir,
      uninstallCli: true,
      noCdp: true,
      syncShortcuts: false,
      removeLauncher: false,
    });
    assert.equal(un.ok, true);
    assert.equal(un.cliStatusline.changed, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('one-click install scripts (install.ps1, install.sh) and Agent guide exist and use LF hygiene', () => {
  for (const rel of ['install.ps1', 'install.sh', 'docs/INSTALL_AGENT.md']) {
    const full = path.join(ROOT, rel);
    assert.equal(fs.existsSync(full), true, `Missing ${rel}`);
    const text = fs.readFileSync(full, 'utf8');
    if (rel === 'docs/INSTALL_AGENT.md') {
      assert.ok(text.includes('install.ps1') && text.includes('install.sh'), `${rel} must document both install.ps1 and install.sh`);
    } else {
      assert.ok(text.includes('install-plugin.cjs'), `${rel} must delegate to tools/install-plugin.cjs`);
    }
    assert.equal(text.includes('\r\n'), false, `${rel} must use LF line endings`);
  }
});
