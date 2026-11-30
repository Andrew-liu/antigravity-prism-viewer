import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PrismDaemon } from '../sidecars/daemon/main.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
const installTool = require(path.join(ROOT_DIR, 'tools', 'install-plugin.cjs'));
const removeMod = require(path.join(ROOT_DIR, 'remove.js'));

function mkTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createFakeCdpSession(options = {}) {
  const listeners = new Map();
  const calls = [];
  const evals = [];
  const mainFrameId = options.mainFrameId || 'MAIN_F1';
  const mainCtxId = options.mainCtxId || 1;
  const isNonHost = Boolean(options.nonHost);

  const session = {
    closed: false,
    onClose: null,
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(fn);
    },
    emit(event, params) {
      for (const fn of listeners.get(event) || []) fn(params);
    },
    async send(method, params = {}) {
      calls.push({ method, params });
      if (method === 'Page.getFrameTree') {
        return { frameTree: { frame: { id: mainFrameId, url: options.url || 'https://127.0.0.1:9999/' } } };
      }
      if (method === 'Runtime.enable') {
        session.emit('Runtime.executionContextCreated', {
          context: {
            id: mainCtxId,
            auxData: { frameId: mainFrameId, isDefault: true, type: 'default' },
          },
        });
        return {};
      }
      if (method === 'Page.addScriptToEvaluateOnNewDocument') {
        return { identifier: `script-${calls.length}` };
      }
      if (method === 'Runtime.evaluate') {
        evals.push({ expression: params.expression, contextId: params.contextId });
        return { result: { type: 'undefined' } };
      }
      return {};
    },
    async evaluate(expression) {
      evals.push({ expression, direct: true });
      const s = String(expression || '');
      if (s.includes('globalThis.__agCsUiMain') || s.includes('__agPrism')) {
        if (s.includes('isHostDom')) {
          return {
            ready: true,
            isHostDom: !isNonHost,
            href: options.url || 'https://127.0.0.1:9999/',
            title: options.title || 'Antigravity',
            prismAttr: cdp.PLUGIN_VERSION,
            hasPrism: !isNonHost,
            hasRepoBridge: !isNonHost,
            hasUsageBridge: !isNonHost,
            hasOmniBridge: !isNonHost,
            hasOmniServerMeta: !isNonHost,
            hasOmni: !isNonHost,
            omniMode: 'on',
            hasHostI18n: false,
            hasInlineDiff: !isNonHost,
            codeHash: '',
            hasLegacyCss: false,
            needsDashboardSync: false,
          };
        }
        return isNonHost
          ? { ok: false, status: 'skipped-non-host' }
          : { ok: true, status: 'ok', version: cdp.PLUGIN_VERSION };
      }
      return { ok: true, status: 'ok' };
    },
    close() {
      if (session.closed) return;
      session.closed = true;
      if (typeof session.onClose === 'function') session.onClose();
    },
    getCalls: () => calls,
    getEvals: () => evals,
  };
  return session;
}

test('盲区 2 (tools/install-plugin.cjs): --status 升级字段、中英文自检摘要与 stdout 纯 JSON 兼容', async () => {
  const workDir = mkTempDir('ag-prism-b2-');
  try {
    const hostCfgDir = path.join(workDir, '.gemini', 'config');
    const targetDir = path.join(hostCfgDir, 'plugins', 'obsidian-prism');
    const fakeWatcherDir = path.join(workDir, 'watcher-dir');
    fs.mkdirSync(fakeWatcherDir, { recursive: true });

    const installRes = await installTool.installPlugin({
      sourceDir: ROOT_DIR,
      targetDir,
      hostConfigDir: hostCfgDir,
      startDaemon: false,
      syncShortcuts: false,
      watcherDir: fakeWatcherDir,
      hostProbe: () => [
        { pid: 4242, imageName: 'Antigravity.exe', commandLine: '"C:\\Antigravity\\Antigravity.exe"', startMs: Date.now() - 20000 },
      ],
    });
    assert.equal(installRes.ok, true);
    assert.equal(installRes.selfCheck.hasDashboard, true);
    assert.equal(installRes.selfCheck.hasCliStatusline, true);
    assert.equal(installRes.selfCheck.bareAntigravityRunning, true);
    assert.equal(installRes.selfCheck.watcherInstalled, false);

    const statusBare = installTool.getPluginInstallStatus({
      targetDir,
      watcherDir: fakeWatcherDir,
      hostProbe: () => [
        { pid: 4242, imageName: 'Antigravity.exe', commandLine: '"C:\\Antigravity\\Antigravity.exe"' },
      ],
    });
    assert.equal(statusBare.installed, true);
    assert.equal(statusBare.hasDashboard, true);
    assert.equal(statusBare.hasCliStatusline, true);
    assert.equal(statusBare.bareAntigravityRunning, true);
    assert.equal(statusBare.watcherInstalled, false);

    // 放入 Watcher 二进制后检测 watcherInstalled=true；传入带参进程后 bareAntigravityRunning=false
    const watcherBinName = process.platform === 'darwin' ? 'obsidian-prism-watcher' : 'obsidian-prism-watcher.exe';
    fs.writeFileSync(path.join(fakeWatcherDir, watcherBinName), 'stub', 'utf8');
    const statusWithWatcher = installTool.getPluginInstallStatus({
      targetDir,
      watcherDir: fakeWatcherDir,
      platformOverride: process.platform === 'darwin' ? 'darwin' : 'win32',
      hostProbe: () => [
        { pid: 4242, imageName: 'Antigravity.exe', commandLine: '"C:\\Antigravity\\Antigravity.exe" --remote-debugging-port=0' },
      ],
    });
    assert.equal(statusWithWatcher.watcherInstalled, true);
    assert.equal(statusWithWatcher.bareAntigravityRunning, false);

    // 自检摘要同时包含中文与英文指引（大盘状态 + 边界声明 + 裸启重开提示）
    const summary = installTool.formatInstallSelfCheckSummary(installRes);
    assert.ok(summary.includes('统计大盘(Ch17)'));
    assert.ok(summary.includes('Dashboard(Ch17)'));
    assert.ok(summary.includes('裸启'));
    assert.ok(summary.includes('Action Required'));

    // CLI --status 输出纯合法 JSON
    const cliStatusOut = execFileSync(
      process.execPath,
      [path.join(ROOT_DIR, 'tools', 'install-plugin.cjs'), '--status', '--target', targetDir],
      { encoding: 'utf8', env: { ...process.env, NODE_ENV: 'test' } }
    );
    const parsedCliStatus = JSON.parse(cliStatusOut);
    assert.equal(parsedCliStatus.installed, true);
    assert.equal(parsedCliStatus.hasDashboard, true);
    assert.equal(parsedCliStatus.hasCliStatusline, true);
    assert.equal(typeof parsedCliStatus.bareAntigravityRunning, 'boolean');
    assert.equal(typeof parsedCliStatus.watcherInstalled, 'boolean');
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('盲区 3 (sidecars/daemon/main.mjs): 端口切换、全窗口断开重连与活跃窗口 0->N 恢复时立即复位 45 分钟快捷方式退避', async () => {
  const workDir = mkTempDir('ag-prism-b3-');
  const portFile = path.join(workDir, 'DevToolsActivePort');
  let daemon = null;
  try {
    let activePort = 41001;
    let currentPages = [
      { id: 'P1', type: 'page', title: 'Antigravity', url: 'https://127.0.0.1:9999/', webSocketDebuggerUrl: 'ws://127.0.0.1:41001/p1' },
    ];
    let syncCalls = 0;
    const fakeSessions = new Map();

    // 模拟真实宿主重启：每次重写 DevToolsActivePort 都把 mtime 明确错开 10 分钟。
    // 两次同长度的快速覆写可能落在同一个文件时间戳粒度内，mtime/size/ctime 签名相同时
    // discoverActivePort 会命中缓存返回旧端口，这里显式错开以消除这个潜在抖动。
    const portFileBaseMs = Date.now() - 60 * 60 * 1000;
    const writePortFile = (port, seq) => {
      fs.writeFileSync(portFile, `${port}\n/devtools/browser/${seq}\n`, 'utf8');
      const at = new Date(portFileBaseMs + seq * 10 * 60 * 1000);
      fs.utimesSync(portFile, at, at);
    };
    writePortFile(activePort, 1);

    daemon = new PrismDaemon({
      rootDir: ROOT_DIR,
      bundleCachePath: false,
      portFile,
      enabledCheck: () => true,
      enableAutoUpdateTimer: false,
      silent: true,
      shortcutCheckIntervalMs: 300000,
      shortcutBackoffIntervalMs: 45 * 60 * 1000,
      relaunchHooks: {
        syncShortcuts: () => {
          syncCalls += 1;
          return { supported: true, patched: [], skipped: [], alreadySet: ['Antigravity.lnk'], matched: 1 };
        },
      },
    });
    // tick() 每轮都会校验 pidFile 属主。默认 pidFile 是仓库根目录的 .daemon.pid，全量测试多进程并行时
    // 会被 security-daemon 25 的 start() 抢占，本 daemon 随即判定已被接管并自行停止（1 !== 2）。
    // 指向本测试的临时目录，隔离跨进程共享状态。
    daemon.pidFile = path.join(workDir, '.daemon.pid');
    daemon.running = true;
    daemon.cdp = {
      ...daemon.cdp,
      listPages: async () => currentPages,
      CdpSession: {
        connect: async (wsUrl) => {
          const s = createFakeCdpSession({ url: 'https://127.0.0.1:9999/' });
          fakeSessions.set(wsUrl, s);
          return s;
        },
      },
    };

    // 1. 首次建立退避态（allClean = true, 45 分钟退避）
    await daemon.tick();
    daemon._maybeSyncShortcuts(true, { hasActivePort: true });
    assert.equal(syncCalls, 1);
    assert.equal(daemon._shortcutAllClean, true);

    // 常规 tick 在 45 分钟退避内不触发同步
    await daemon.tick();
    assert.equal(syncCalls, 1, 'Routine tick during 45m backoff must not resync shortcuts');

    // 2. 宿主重启切换 CDP 端口 -> 立即复位退避并触发同步！
    activePort = 41002;
    writePortFile(activePort, 2);
    currentPages = [
      { id: 'P2', type: 'page', title: 'Antigravity', url: 'https://127.0.0.1:9999/', webSocketDebuggerUrl: 'ws://127.0.0.1:41002/p2' },
    ];
    await daemon.tick();
    assert.equal(syncCalls, 2, 'Port change must reset 45m backoff and immediately resync shortcuts');

    // 3. 全部窗口断开后重连 -> 立即复位退避并触发同步！
    for (const s of fakeSessions.values()) s.close();
    fakeSessions.clear();
    assert.equal(daemon.sessions.size, 0);
    assert.equal(daemon._disconnectedAllSessions, true);
    currentPages = [
      { id: 'P3', type: 'page', title: 'Antigravity', url: 'https://127.0.0.1:9999/', webSocketDebuggerUrl: 'ws://127.0.0.1:41002/p3' },
    ];
    await daemon.tick();
    assert.equal(syncCalls, 3, 'Reconnecting after all windows disconnected must reset 45m backoff and resync');

    // 4. 活跃窗口数从 0 恢复到 >0（模拟未设 _disconnectedAllSessions 但 sessions 从 0 变为 1）-> 立即复位并同步！
    daemon.sessions.clear();
    daemon._disconnectedAllSessions = false;
    daemon._prevAttachedCount = 0;
    daemon._shortcutAllClean = true;
    daemon._lastShortcutCheckAt = Date.now();
    currentPages = [
      { id: 'P4', type: 'page', title: 'Antigravity', url: 'https://127.0.0.1:9999/', webSocketDebuggerUrl: 'ws://127.0.0.1:41002/p4' },
    ];
    await daemon.tick();
    assert.equal(syncCalls, 4, 'Active window count recovering from 0 -> 1 must reset 45m backoff and resync');

    await daemon.stop(false);
    daemon = null;
  } finally {
    if (daemon) {
      // 断言失败时也要停掉 daemon，避免残留定时器/会话让测试进程挂住
      try {
        await daemon.stop(false);
      } catch {}
    }
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('任务 2 & 3: --purge-data 清理遗留 obsidian-prism-wallpaper.json（普通卸载保留）且 README 补齐安装与状态自检指引', async () => {
  // 1) remove.js & tools/install-plugin.cjs 实测普通卸载保留、--purge-data 清理
  const workDir = mkTempDir('ag-prism-wp-purge-');
  try {
    const hostCfgDir = path.join(workDir, '.gemini', 'config');
    const targetDir = path.join(hostCfgDir, 'plugins', 'obsidian-prism');
    fs.mkdirSync(hostCfgDir, { recursive: true });
    const wpCfg = path.join(hostCfgDir, 'obsidian-prism-wallpaper.json');
    fs.writeFileSync(wpCfg, '{"enabled":true}', 'utf8');

    await installTool.installPlugin({
      sourceDir: ROOT_DIR,
      targetDir,
      hostConfigDir: hostCfgDir,
      startDaemon: false,
      syncShortcuts: false,
    });
    await installTool.uninstallPlugin({
      targetDir,
      hostConfigDir: hostCfgDir,
      noCdp: true,
      syncShortcuts: false,
      purgeData: false,
    });
    assert.equal(fs.existsSync(wpCfg), true, 'Default uninstall must preserve obsidian-prism-wallpaper.json');

    await installTool.uninstallPlugin({
      targetDir,
      hostConfigDir: hostCfgDir,
      noCdp: true,
      syncShortcuts: false,
      purgeData: true,
    });
    assert.equal(fs.existsSync(wpCfg), false, 'install-plugin --purge-data must remove obsidian-prism-wallpaper.json');

    // remove.js purgeUserPluginData 实测
    fs.writeFileSync(wpCfg, '{"enabled":true}', 'utf8');
    const purged = removeMod.purgeUserPluginData({ hostConfigDir: hostCfgDir });
    assert.ok(purged.includes(wpCfg));
    assert.equal(fs.existsSync(wpCfg), false, 'remove.js --purge-data must remove obsidian-prism-wallpaper.json');
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  // 2) README.md & README.en.md 安装脚本、AI 代装指引与状态自检核验
  const readmeZh = fs.readFileSync(path.join(ROOT_DIR, 'README.md'), 'utf8');
  const readmeEn = fs.readFileSync(path.join(ROOT_DIR, 'README.en.md'), 'utf8');
  assert.ok(readmeZh.includes('node tools/install-plugin.cjs --install') && readmeZh.includes('node tools/install-plugin.cjs --status'));
  assert.ok(readmeZh.includes('docs/INSTALL_AGENT.md'));
  assert.ok(readmeEn.includes('node tools/install-plugin.cjs --install') && readmeEn.includes('node tools/install-plugin.cjs --status'));
  assert.ok(readmeEn.includes('docs/INSTALL_AGENT.md'));
});
