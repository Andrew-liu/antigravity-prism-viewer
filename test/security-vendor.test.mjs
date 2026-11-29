import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { OmniServer } from '../vendor/omni-viewer/omni-server.mjs';
import { MetricsStore } from '../vendor/pulse-dashboard/sidecars/panel/store.mjs';
import { TrajectoryReader } from '../vendor/pulse-dashboard/sidecars/panel/trajectory-reader.mjs';
import { UsageLedger, DesktopUsage, LOCAL_SCOPE } from '../vendor/pulse-dashboard/sidecars/panel/usage.mjs';
import { BackgroundStatistics } from '../vendor/pulse-dashboard/sidecars/panel/background-statistics.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function mkRealTempDir(prefix) {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

test('P2 pulse-dashboard: store LRU preserves processing background sessions & bounds cachedSession; trajectory-reader drops stale 0-byte zombies; usage & background-statistics cap caches and surface diagnostics', async () => {
  const tmpDir = mkRealTempDir('prism-sec-pulse-');
  try {
    // 1) MetricsStore: LRU 淘汰跳过活跃后台处理态会话，且 cachedSession 复用 32 条上限淘汰
    const mkGuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const bgId = mkGuid(0);
    const fakeClient = {
      reader: {},
      call: async () => ({}),
      discover: async () => ({ pid: 1, port: 1234, csrf: 'tok' }),
      trajectory: async (id) => ({
        trajectory: { cascadeId: id, steps: [], generatorMetadata: [] },
        numTotalSteps: 0,
        numTotalGeneratorMetadata: 0,
        status: 'IDLE',
      }),
    };
    const fakeHistory = {
      directory: path.join(tmpDir, 'history-v1'),
      load: async (_scope, id) => ({
        metrics: {
          conversationId: id,
          tokens: { totalTokens: 100, inputTokens: 80, outputTokens: 20, outputRequests: 1 },
          cache: { readTokens: 0, writeTokens: 0 },
          requests: 1,
        },
        savedAt: new Date().toISOString(),
      }),
      save: async () => ({ savedAt: new Date().toISOString() }),
    };
    const fakeBackground = {
      state: (id) => (id === bgId ? { state: 'processing', stage: 'steps' } : null),
      request: () => true,
      reset() {},
      dispose() {},
    };
    const store = new MetricsStore(fakeClient, {
      dataDir: tmpDir,
      history: fakeHistory,
      background: fakeBackground,
      transcripts: null,
    });
    // 放入一个活跃后台处理态会话
    store.sessions.set(bgId, { data: null, backgroundOnly: true, pending: null, updatedAt: 0 });
    for (let i = 1; i <= 40; i++) {
      await store.session(mkGuid(i), true);
    }
    assert.equal(store.sessions.has(bgId), true, 'LRU 淘汰必须跳过活跃后台处理态会话');
    assert.ok(store.sessions.size <= 32, `session() 后 sessions.size 必须 <= 32，实测 ${store.sessions.size}`);

    // cachedSession() 同样复用上限淘汰（非后台会话不突破 32 上限）
    store.sessions.clear();
    for (let i = 100; i < 145; i++) {
      await store.cachedSession(mkGuid(i));
    }
    assert.ok(store.sessions.size <= 32, `cachedSession() 后 sessions.size 必须 <= 32，实测 ${store.sessions.size}`);

    // 2) TrajectoryReader.read(): 调用方 isCurrent() 变 false 中止时清理 0 字节僵尸条目
    let stillCurrent = true;
    const reader = new TrajectoryReader({
      now: () => Date.now(),
      discover: async () => ({ pid: 1, port: 4321, csrf: 'tok' }),
      call: async (method) => {
        if (method === 'GetAllCascadeTrajectories') {
          stillCurrent = false; // 模拟中途调用方失活（未触发 reset）
          return { trajectorySummaries: { [bgId]: { stepCount: 1, status: 'IDLE', lastModifiedTime: '2026-11-20T00:00:00Z' } } };
        }
        return { steps: [], generatorMetadata: [] };
      },
    });
    await assert.rejects(
      () => reader.read(bgId, { isCurrent: () => stillCurrent }),
      /后台已重新连接/
    );
    assert.equal(reader.entries.has(bgId), false, 'isCurrent() 变 false 中止后不得在 entries 中残留 0 字节僵尸条目');

    // 3) UsageLedger.caches & diskSummaryRetries 容量上限 <= 64 且 DesktopUsage.dispose() 同步置空 ledger._cache
    const ledger = new UsageLedger(path.join(tmpDir, 'usage-v1'));
    for (let i = 0; i < 80; i++) {
      ledger.cache = { key: `k:${i}`, revision: i, value: { totalTokens: i } };
      ledger.diskSummaryRetry = { key: `r:${i}`, at: Date.now() + 30000 };
    }
    assert.equal(ledger.caches.size, 64, 'UsageLedger.caches 必须封顶 64 条');
    assert.equal(ledger.diskSummaryRetries.size, 64, 'UsageLedger.diskSummaryRetries 必须封顶 64 条');
    assert.ok(ledger._cache !== null);

    const desktopUsage = new DesktopUsage(store, ledger);
    desktopUsage.dispose();
    assert.equal(ledger._cache, null, 'DesktopUsage.dispose() 必须同步置空 ledger._cache');
    assert.equal(ledger._diskSummaryRetry, null, 'DesktopUsage.dispose() 必须同步置空 ledger._diskSummaryRetry');
    assert.equal(ledger.caches.size, 0);
    assert.equal(ledger.diskSummaryRetries.size, 0);

    // 4) BackgroundStatistics 识别 Worker OOM 并暴露可诊断提示（worker-oom）
    const fakeWorker = new EventEmitter();
    fakeWorker.terminate = async () => {};
    const bg = new BackgroundStatistics({
      directory: path.join(tmpDir, 'collection-jobs'),
      workerFactory: () => fakeWorker,
    });
    const reqOk = bg.request(LOCAL_SCOPE, bgId, { port: 4321, csrf: 'tok' });
    assert.equal(reqOk, true);
    for (let i = 0; i < 300 && fakeWorker.listenerCount('error') === 0; i += 1) {
      await new Promise((r) => setTimeout(r, 5));
    }
    assert.ok(fakeWorker.listenerCount('error') > 0, 'BackgroundStatistics must attach worker error listener');
    fakeWorker.emit('error', Object.assign(new Error('Worker terminated due to reaching memory limit'), { code: 'ERR_WORKER_OUT_OF_MEMORY' }));
    for (let i = 0; i < 100 && bg.state(bgId)?.state !== 'limited'; i += 1) {
      await new Promise((r) => setTimeout(r, 5));
    }
    const st = bg.state(bgId);
    assert.equal(st?.state, 'limited');
    assert.equal(st?.reason, 'worker-oom');
    assert.equal(bg.lastDiagnostic?.reason, 'worker-oom');
    assert.match(String(bg.lastDiagnostic?.detail || ''), /maxOldGenerationSizeMb=48/);
    bg.dispose();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('security-vendor 9: OmniServer._isTrustedLocalOrigin rejects arbitrary file:// origins while preserving Antigravity local origins', () => {
  const srv = new OmniServer();
  for (const bad of [
    'file://',
    'file:///',
    'file:///C:/Users/victim/Downloads/evil.html',
    'file://attacker.local/share/payload.html',
    'file://localhost/tmp/evil.html',
    'https://evil.example.com',
    'http://127.0.0.1.evil.example',
    'vscode-file://vscode-app/extra/path',
    'null',
    '',
  ]) {
    assert.equal(srv._isTrustedLocalOrigin(bad), false, `Untrusted origin must be rejected: ${bad}`);
  }

  for (const good of [
    'vscode-file://vscode-app',
    'app://antigravity',
    'http://127.0.0.1:4321',
    'https://127.0.0.1:4321',
    'http://localhost:8080',
    'https://[::1]:9000',
  ]) {
    assert.equal(srv._isTrustedLocalOrigin(good), true, `Trusted local origin must be accepted: ${good}`);
  }
});

test('security-vendor 10: effort-slider upstream-client dumpTrace redacts Windows/macOS/Linux user home directories to <USER_HOME>', () => {
  const code = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'effort-slider', 'upstream-client.js'), 'utf8');
  let copiedText = '';
  const listeners = new Map();
  const makeEl = (tag) => {
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      className: '',
      textContent: '',
      style: {},
      children: [],
      attrs: new Map(),
      classList: {
        add() {},
        remove() {},
        toggle() {},
        contains() {
          return false;
        },
      },
      setAttribute(k, v) {
        this.attrs.set(k, String(v));
      },
      getAttribute(k) {
        return this.attrs.has(k) ? this.attrs.get(k) : null;
      },
      appendChild(c) {
        this.children.push(c);
        return c;
      },
      addEventListener(type, fn) {
        if (!listeners.has(this)) listeners.set(this, new Map());
        listeners.get(this).set(type, fn);
      },
      remove() {},
    };
    return el;
  };
  const body = makeEl('body');
  const head = makeEl('head');
  const docEl = makeEl('html');
  const doc = {
    body,
    head,
    documentElement: docEl,
    readyState: 'complete',
    createElement: makeEl,
    getElementById: () => null,
    querySelector: () => null,
    addEventListener() {},
    removeEventListener() {},
  };
  const win = {
    document: doc,
    innerWidth: 1200,
    innerHeight: 800,
    __agCodexEffortSliderDisableAutoBoot: true,
    navigator: {
      language: 'en',
      userAgent: 'Electron C:\\Users\\alice_secret\\AppData /Users/bob_secret/Library /home/carol_secret/.config',
      clipboard: {
        writeText(t) {
          copiedText = String(t);
        },
      },
    },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.defaultView = win;
  const ctx = vm.createContext({
    window: win,
    document: doc,
    navigator: win.navigator,
    globalThis: win,
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    JSON,
    Object,
    Array,
    Map,
    Set,
    Number,
    String,
    Boolean,
    RegExp,
    Error,
  });
  ctx.globalThis = ctx;
  vm.runInContext(code, ctx);
  const api = ctx.AntigravityCodexEffortSlider || win.AntigravityCodexEffortSlider;
  assert.ok(api && typeof api.openSettingsPanel === 'function');
  const close = api.openSettingsPanel({ document: doc, window: win });
  const panel = body.children.find((c) => c.className === 'ces-set');
  assert.ok(panel, 'Settings panel must be mounted');
  const findBtn = (node) => {
    if (!node) return null;
    if (node.tagName === 'BUTTON' && /Copy Debug|复制诊断/.test(node.textContent)) return node;
    for (const ch of node.children || []) {
      const hit = findBtn(ch);
      if (hit) return hit;
    }
    return null;
  };
  const debugBtn = findBtn(panel);
  assert.ok(debugBtn, 'Copy Debug button must exist');
  const onClick = listeners.get(debugBtn)?.get('click');
  assert.equal(typeof onClick, 'function');
  onClick({ stopPropagation() {}, preventDefault() {} });
  close();

  assert.ok(copiedText.length > 0, 'dumpTrace must write sanitized JSON to clipboard');
  assert.equal(/alice_secret|bob_secret|carol_secret/i.test(copiedText), false, 'User home directory names must be redacted');
  assert.match(copiedText, /<USER_HOME>/, 'Redacted trace must contain <USER_HOME> placeholder');
});
