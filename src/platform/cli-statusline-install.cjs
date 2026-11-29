// Antigravity Prism Viewer — agy CLI Statusline Installer/Uninstaller (Pure UI only)
// ONLY updates statusLine in ~/.gemini/antigravity-cli/settings.json. NEVER touches hooks/rules/mcpServers.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const STATUSLINE_MARKER = 'antigravity-prism-viewer-cli-statusline';

function resolveCliSettingsPath({ cliDataDir = '', env = process.env } = {}) {
  const base = cliDataDir
    ? path.resolve(cliDataDir)
    : env?.ANTIGRAVITY_CLI_DATA_DIR
      ? path.resolve(env.ANTIGRAVITY_CLI_DATA_DIR)
      : path.join(os.homedir(), '.gemini', 'antigravity-cli');
  return path.join(base, 'settings.json');
}

function quoteCmdArg(p) {
  const s = String(p || '');
  return /\s/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s;
}

function buildStatuslineCommand(pluginDir, nodePath = process.execPath, platform = process.platform) {
  const scriptPath = path.join(path.resolve(pluginDir), 'cli', 'statusline.mjs');
  const nodeStr = String(nodePath || 'node');
  // On Windows, agy CLI runs statusLine.command via Go exec.Command("cmd", "/C", cmd),
  // which escapes embedded quotes into \" and breaks "C:\Program Files\nodejs\node.exe".
  // Use bare `node` whenever the Windows node.exe path contains whitespace.
  const exeArg =
    platform === 'win32' && /\s/.test(nodeStr) && /^node(?:\.exe)?$/i.test(path.win32.basename(nodeStr))
      ? 'node'
      : quoteCmdArg(nodeStr);
  return `${exeArg} ${quoteCmdArg(scriptPath)}`;
}

function assertNotSymlink(filePath) {
  try {
    const st = fs.lstatSync(filePath);
    if (st.isSymbolicLink()) throw new Error(`Refusing symbolic link: ${filePath}`);
  } catch (err) {
    if (err && err.code === 'ENOENT') return;
    throw err;
  }
}

function atomicWriteJson(filePath, obj) {
  const dir = path.dirname(filePath);
  assertNotSymlink(dir);
  assertNotSymlink(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = path.join(dir, `.settings-${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmp, `${JSON.stringify(obj, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, filePath);
  } finally {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
  }
}

function installCliStatusline({ pluginDir, nodePath = process.execPath, cliDataDir = '', env = process.env } = {}) {
  const settingsPath = resolveCliSettingsPath({ cliDataDir, env });
  const scriptPath = path.join(path.resolve(pluginDir), 'cli', 'statusline.mjs');
  if (!fs.existsSync(scriptPath)) {
    return { ok: false, error: 'cli_statusline_script_missing', settingsPath };
  }

  let current = {};
  if (fs.existsSync(settingsPath)) {
    assertNotSymlink(settingsPath);
    const raw = fs.readFileSync(settingsPath, 'utf8').replace(/^\uFEFF/, '').trim();
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return { ok: false, error: 'invalid_cli_settings_json', settingsPath };
        }
        current = parsed;
      } catch {
        return { ok: false, error: 'invalid_cli_settings_json', settingsPath };
      }
    }
  }

  const command = buildStatuslineCommand(pluginDir, nodePath);
  const next = {
    ...current,
    statusLine: {
      type: 'command',
      command,
      enabled: true,
      managedBy: STATUSLINE_MARKER,
    },
  };
  atomicWriteJson(settingsPath, next);
  return { ok: true, settingsPath, command };
}

function uninstallCliStatusline({ cliDataDir = '', env = process.env } = {}) {
  const settingsPath = resolveCliSettingsPath({ cliDataDir, env });
  if (!fs.existsSync(settingsPath)) {
    return { ok: true, changed: false, settingsPath };
  }
  let current = null;
  try {
    current = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  } catch {
    return { ok: true, changed: false, settingsPath };
  }
  if (!current || typeof current !== 'object' || Array.isArray(current)) {
    return { ok: true, changed: false, settingsPath };
  }
  const sl = current.statusLine;
  const isOwned = Boolean(
    sl &&
      typeof sl === 'object' &&
      (sl.managedBy === STATUSLINE_MARKER || String(sl.command || '').includes('cli/statusline.mjs') || String(sl.command || '').includes('cli\\statusline.mjs'))
  );
  if (!isOwned) {
    return { ok: true, changed: false, settingsPath };
  }
  const next = { ...current };
  delete next.statusLine;
  atomicWriteJson(settingsPath, next);
  return { ok: true, changed: true, settingsPath };
}

module.exports = {
  STATUSLINE_MARKER,
  resolveCliSettingsPath,
  buildStatuslineCommand,
  installCliStatusline,
  uninstallCliStatusline,
};
