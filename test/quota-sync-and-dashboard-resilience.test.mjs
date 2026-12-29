import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { MetricsStore } from '../vendor/pulse-dashboard/sidecars/panel/store.mjs';
import { QuotaForceRefreshGuard, MIN_QUOTA_FORCE_REFRESH_COOLDOWN_MS } from '../src/daemon/quota-guard.mjs';
import { handleDashboardAction, resetDashboardServiceCache } from '../src/daemon/dashboard-service.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const stripCssMod = require(path.join(ROOT, 'src', 'runtime', 'telemetry-strip-css.js'));
const stripCardsMod = require(path.join(ROOT, 'src', 'runtime', 'telemetry-strip-cards.js'));
const stripMod = require(path.join(ROOT, 'src', 'runtime', 'telemetry-strip.js'));
const dashCssMod = require(path.join(ROOT, 'src', 'runtime', 'dashboard-css.js'));
const dashChartsMod = require(path.join(ROOT, 'src', 'runtime', 'dashboard-charts.js'));
const dashReqsMod = require(path.join(ROOT, 'src', 'runtime', 'dashboard-requests.js'));
const dashSideMod = require(path.join(ROOT, 'src', 'runtime', 'dashboard-sidebar.js'));
const dashClientMod = require(path.join(ROOT, 'src', 'runtime', 'dashboard-client.js'));

function makeMiniEl(tag) {
  const attrs = new Map();
  const listeners = new Map();
  const children = [];
  const styleProps = {};
  const el = {
    nodeType: 1,
    tagName: String(tag).toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    type: '',
    value: '',
    placeholder: '',
    parentNode: null,
    parentElement: null,
    isConnected: false,
    children,
    style: {
      cssText: '',
      setProperty(k, v) { styleProps[k] = String(v); },
      getPropertyValue(k) { return styleProps[k] || ''; },
    },
    get firstChild() { return children[0] || null; },
    get nextSibling() {
      if (!el.parentNode) return null;
      const i = el.parentNode.children.indexOf(el);
      return i >= 0 ? el.parentNode.children[i + 1] || null : null;
    },
    attachShadow() {
      const sr = makeMiniEl('shadow-root');
      sr.isConnected = true;
      el.shadowRoot = sr;
      return sr;
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
    appendChild(c) {
      if (c.tagName === '#FRAGMENT') {
        for (const sub of [...c.children]) el.appendChild(sub);
        c.children.length = 0;
        return c;
      }
      c.parentNode = c.parentElement = el;
      c.isConnected = true;
      children.push(c);
      return c;
    },
    insertBefore(c, ref) {
      c.parentNode = c.parentElement = el;
      c.isConnected = true;
      const idx = ref ? children.indexOf(ref) : -1;
      if (idx >= 0) children.splice(idx, 0, c);
      else children.push(c);
      return c;
    },
    removeChild(c) {
      const i = children.indexOf(c);
      if (i >= 0) children.splice(i, 1);
      c.parentNode = c.parentElement = null;
      c.isConnected = false;
      return c;
    },
    remove() { if (el.parentNode) el.parentNode.removeChild(el); },
    contains(other) {
      let cur = other;
      while (cur) { if (cur === el) return true; cur = cur.parentNode; }
      return false;
    },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) { listeners.get(ev)?.delete(fn); },
    click() {
      for (const fn of listeners.get('click') || []) fn({ stopPropagation() {}, preventDefault() {}, target: el });
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children || []) {
          let hit = false;
          if (sel.startsWith('.')) hit = c.className.split(/\s+/).includes(sel.slice(1));
          else if (sel.startsWith('[data-dash-status="')) {
            const m = /data-dash-status="([^"]+)"/.exec(sel);
            hit = m && c.getAttribute('data-dash-status') === m[1];
          } else if (sel === '[data-dash-status]') {
            hit = c.hasAttribute('data-dash-status');
          }
          if (hit) out.push(c);
          walk(c);
          if (c.shadowRoot) walk(c.shadowRoot);
        }
      };
      walk(el);
      return out;
    },
    querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
  };
  return el;
}

test('MetricsStore.refreshQuota requests forceRefresh on cold/TTL/window-expiry while QuotaForceRefreshGuard caps upstream calls', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-quota-sync-'));
  let now = Date.now();
  const realDateNow = Date.now;
  Date.now = () => now;
  try {
    const guard = new QuotaForceRefreshGuard({ cooldownMs: MIN_QUOTA_FORCE_REFRESH_COOLDOWN_MS, now: () => now });
    const upstreamQuotaCalls = [];
    let resetAtMs = now + 30_000;
    let remainingVal = 0.72;

    const fakeClient = {
      server: { port: 0, csrf: '', pid: 1, mode: 'renderer-proxy' },
      setCdpPort() {},
      async discover() { return this.server; },
      async call(method, body = {}) {
        if (method === 'GetUserStatus') return { userStatus: { email: 'sync@test.dev' } };
        if (method === 'RetrieveUserQuotaSummary') {
          const decision = guard.prepare(body);
          if (decision.action === 'cached') return decision.result;
          upstreamQuotaCalls.push({ ...decision.body });
          const res = {
            response: {
              groups: [
                {
                  displayName: 'Gemini Models',
                  buckets: [
                    { bucketId: 'gemini-5h', window: '5h', remainingFraction: remainingVal, resetTime: new Date(resetAtMs).toISOString() },
                    { bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.44, resetTime: new Date(now + 4 * 86400_000).toISOString() },
                  ],
                },
              ],
            },
          };
          guard.recordSuccess(res);
          return res;
        }
        throw new Error(`Unexpected RPC ${method}`);
      },
      dispose() {},
    };

    const store = new MetricsStore(fakeClient, { dataDir: tmpDir });

    // 1. Cold fetch requests fresh server quota ({ forceRefresh: true })
    await store.refreshQuota(false);
    assert.equal(upstreamQuotaCalls.length, 1);
    assert.equal(upstreamQuotaCalls[0].forceRefresh, true);
    assert.equal(store.quota[0].windows['5h'].remaining, 0.72);

    // 2. Poll inside 60s TTL with non-expired window reuses store cache (0 RPCs)
    now += 15_000;
    await store.refreshQuota(false);
    assert.equal(upstreamQuotaCalls.length, 1);

    // 3. Explicit force inside 60s cooldown is throttled by QuotaForceRefreshGuard (still 1 upstream RPC)
    await store.refreshQuota(true);
    assert.equal(upstreamQuotaCalls.length, 1);

    // 4. After 60s cooldown + TTL expiry, next passive refresh sends { forceRefresh: true } and picks up fresh value
    now += 50_000;
    remainingVal = 0.65;
    resetAtMs = now + 20_000;
    await store.refreshQuota(false);
    assert.equal(upstreamQuotaCalls.length, 2);
    assert.equal(upstreamQuotaCalls[1].forceRefresh, true);
    assert.equal(store.quota[0].windows['5h'].remaining, 0.65);

    // 5. Window resetAt expiry inside 60s store TTL bypasses store cache; once guard cooldown expires it refreshes
    now += 25_000;
    // resetAtMs has elapsed, so store cache is bypassed; guard still protects upstream until 60s elapses
    await store.refreshQuota(false);
    assert.equal(upstreamQuotaCalls.length, 2, 'Guard must still cap upstream forceRefresh within 60s');

    now += 40_000;
    remainingVal = 1.0;
    resetAtMs = now + 5 * 3600_000;
    await store.refreshQuota(false);
    assert.equal(upstreamQuotaCalls.length, 3);
    assert.equal(upstreamQuotaCalls[2].forceRefresh, true);
    assert.equal(store.quota[0].windows['5h'].remaining, 1.0);

    store.dispose();
  } finally {
    Date.now = realDateNow;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('telemetry-strip parseQuotaWindow handles live resetAt expiry and opening quota card triggers immediate fetch', async () => {
  const now = Date.now();
  const expired = stripCardsMod.parseQuotaWindow({ remaining: 0.05, resetAt: now - 1000, available: true }, now);
  assert.deepEqual(expired, { rem: 1, resetMs: 0, expired: true });

  const active = stripCardsMod.parseQuotaWindow({ remaining: 0.79, resetAt: now + 3600_000, available: true }, now);
  assert.equal(active.rem, 0.79);
  assert.equal(active.expired, false);
  assert.ok(active.resetMs > 3500_000 && active.resetMs <= 3600_000);

  const doc = { hidden: false };
  const html = makeMiniEl('html');
  const body = makeMiniEl('body');
  const footer = makeMiniEl('div');
  footer.className = 'agy-composer-footer';
  body.appendChild(footer);
  html.appendChild(body);
  html.setAttribute('data-ag-cs-theme', 'dark');
  doc.documentElement = html;
  doc.body = body;
  doc.createElement = (t) => makeMiniEl(t);
  doc.createElementNS = (_ns, t) => makeMiniEl(t);
  doc.querySelector = (s) => (s.includes('agy-composer-footer') ? footer : null);
  doc.querySelectorAll = () => [];
  doc.getElementById = () => null;
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  let metricFetches = 0;
  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    __agPrismMetricsBridge: {
      getMetrics: async () => {
        metricFetches += 1;
        return {
          groups: [
            {
              id: 'gemini',
              name: 'Gemini Models',
              windows: {
                '5h': { remaining: 0.81, resetAt: now + 3600_000, available: true },
                weekly: { remaining: 0.25, resetAt: now + 3 * 86400_000, available: true },
              },
            },
          ],
        };
      },
    },
  };

  const strip = stripMod.createTelemetryStrip({
    win,
    doc,
    cssMod: stripCssMod,
    cardsMod: stripCardsMod,
    autoPoll: true,
    initialConfig: { telemetryModule: 'on', language: 'zh-CN' },
  });

  await new Promise((r) => setTimeout(r, 20));
  const afterBoot = metricFetches;
  assert.ok(afterBoot >= 1, 'Initial poll should run on boot');

  strip.openCard('quota', true);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(metricFetches, afterBoot + 1, 'Opening quota card must trigger an immediate metrics sync');

  strip.destroy();
});

test('dashboard-service preserves liveQuota from warm store when live telemetry snapshot times out', async () => {
  resetDashboardServiceCache();
  const warmGroups = [
    { id: 'gemini', name: 'Gemini Models', windows: { '5h': { remaining: 0.79 }, weekly: { remaining: 0.12 } } },
  ];
  let slowTimer = null;
  const fakeTel = {
    _lazyStore: { quota: warmGroups },
    async ensureMetricsCollector() {
      return () => new Promise((resolve) => {
        slowTimer = setTimeout(() => resolve(null), 1700);
      });
    },
  };

  try {
    const res = await handleDashboardAction(fakeTel, 'overview', {
      appDataDir: 'Z:/nonexistent-prism-dir',
      includeCli: false,
    });
    assert.equal(res.ok, true);
    assert.deepEqual(res.liveQuota, { groups: warmGroups });
  } finally {
    if (slowTimer) clearTimeout(slowTimer);
  }
});

test('dashboard-client displays loading/offline/timeout status banners and clears them on successful retry', async () => {
  const doc = {};
  const html = makeMiniEl('html');
  const body = makeMiniEl('body');
  const nav = makeMiniEl('nav');
  nav.setAttribute('aria-label', 'Main');
  body.appendChild(nav);
  html.appendChild(body);
  html.setAttribute('data-ag-cs-theme', 'dark');
  doc.documentElement = html;
  doc.body = body;
  doc.createElement = (t) => makeMiniEl(t);
  doc.createElementNS = (_ns, t) => makeMiniEl(t);
  doc.createDocumentFragment = () => makeMiniEl('#FRAGMENT');
  doc.querySelector = (s) => (s.includes('nav') ? nav : null);
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  let mode = 'offline';
  let resolvePending = null;
  const dash = dashClientMod.createDashboardClient({
    win: { document: doc, navigator: { language: 'zh-CN' } },
    doc,
    cssMod: dashCssMod,
    chartsMod: dashChartsMod,
    reqsMod: dashReqsMod,
    sideMod: dashSideMod,
    initialConfig: { dashboardModule: 'on', language: 'zh-CN' },
    invokeAction: () => {
      if (mode === 'pending') return new Promise((r) => { resolvePending = r; });
      if (mode === 'offline') return Promise.resolve({ ok: false, offline: true });
      if (mode === 'timeout') return Promise.resolve({ ok: false, timeout: true });
      return Promise.resolve({
        ok: true,
        kpi: { totalTokens: 123456, inputTokens: 20000, cacheReadTokens: 100000, outputTokens: 3456, cacheHitPercent: 83.3, totalRequests: 5, errorCount: 0, totalCostUsd: 0.12, anomalyCounts: { total: 0 } },
        sources: { desktop: { tokens: 123456, requests: 5 }, cli: { tokens: 0, requests: 0 } },
        models: [],
        trend: [],
        heatmap53w: { weeks: 53, activeDays: 1, cells: [] },
        recentRequests: [],
      });
    },
  });

  // 1. Pending initial load displays loading banner
  mode = 'pending';
  dash.openFullscreen('overview');
  const host = body.children.find((c) => c.id === dashClientMod.OVERLAY_HOST_ID);
  assert.ok(host.shadowRoot.querySelector('[data-dash-status="loading"]'), 'Must display loading status while initial overview is pending');
  resolvePending({ ok: false, timeout: true });
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(host.shadowRoot.querySelector('[data-dash-status="timeout"]'), 'Must display timeout warning banner when daemon times out');

  // 2. Offline response displays offline banner
  mode = 'offline';
  await dash.refresh();
  assert.ok(host.shadowRoot.querySelector('[data-dash-status="offline"]'), 'Must display offline warning banner');

  // 3. Clicking retry button recovers and clears error banner
  mode = 'ok';
  const retryBtn = host.shadowRoot.querySelector('[data-dash-status="offline"]')?.querySelector('.d-icon-btn');
  assert.ok(retryBtn, 'Status banner must include a Refresh retry button');
  retryBtn.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(host.shadowRoot.querySelector('[data-dash-status]'), null, 'Status banner must clear after overview succeeds');

  dash.destroy();
});

test('compiled buildDashboardChannelExpression preserves DASH_CALL/DASH_RESOLVE bindings and round-trips overview', async () => {
  const body = makeMiniEl('body');
  const html = makeMiniEl('html');
  const nav = makeMiniEl('nav');
  nav.setAttribute('aria-label', 'main');
  body.appendChild(nav);
  html.appendChild(body);
  html.setAttribute('data-ag-cs-theme', 'dark');

  const doc = {
    title: 'Test - Antigravity',
    documentElement: html,
    body,
    createElement: (t) => makeMiniEl(t),
    createElementNS: (_ns, t) => makeMiniEl(t),
    createTextNode: (txt) => { const n = makeMiniEl('#TEXT'); n.textContent = String(txt); return n; },
    createDocumentFragment: () => makeMiniEl('#FRAGMENT'),
    getElementById: (id) => body.children.find((c) => c.id === id) || null,
    querySelector: (s) => (s.includes('nav') ? nav : null),
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };

  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    location: { protocol: 'vscode-file:', href: 'vscode-file://vscode-app/index.html', hostname: '' },
    setTimeout,
    clearTimeout,
    __agPrism: { getState: () => ({ cfg: { language: 'zh-CN', dashboardModule: 'on' } }) },
  };
  win.window = win;
  win.globalThis = win;

  const received = [];
  win.__agPrismDashboardCall = (raw) => {
    const req = JSON.parse(raw);
    received.push(req);
    win.__agPrismDashboardResolve(req.id, {
      ok: true,
      kpi: { totalTokens: 50000, inputTokens: 10000, cacheReadTokens: 35000, outputTokens: 5000, cacheHitPercent: 77.8, totalRequests: 3, errorCount: 0, totalCostUsd: 0.05, anomalyCounts: { total: 0 } },
      sources: { desktop: { tokens: 50000, requests: 3 }, cli: { tokens: 0, requests: 0 } },
      models: [],
      trend: [],
      heatmap53w: { weeks: 53, activeDays: 1, cells: [] },
      recentRequests: [],
    });
  };

  const expr = cdp.buildDashboardChannelExpression(cdp.DEFAULT_CONFIG, { noDiskCache: true });
  const ctx = vm.createContext(win);
  const mounted = vm.runInContext(expr, ctx);
  assert.equal(mounted.ok, true);
  assert.equal(mounted.status, 'mounted');

  win.__agPrismDashboard.openFullscreen('overview');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(received.length, 1);
  assert.equal(received[0].action, 'overview');
  const host = body.children.find((c) => c.id === 'ag-prism-dashboard-host');
  assert.equal(host.shadowRoot.querySelector('[data-dash-status]'), null);
  win.__agPrismDashboard.destroy();
});

test('dashboard-client uses flat Map resolver across overlapping out-of-order CDP calls and restores on destroy', async () => {
  const doc = {};
  const html = makeMiniEl('html');
  const body = makeMiniEl('body');
  const nav = makeMiniEl('nav');
  nav.setAttribute('aria-label', 'Main');
  body.appendChild(nav);
  html.appendChild(body);
  html.setAttribute('data-ag-cs-theme', 'dark');
  doc.documentElement = html;
  doc.body = body;
  doc.createElement = (t) => makeMiniEl(t);
  doc.createElementNS = (_ns, t) => makeMiniEl(t);
  doc.createDocumentFragment = () => makeMiniEl('#FRAGMENT');
  doc.querySelector = (s) => (s.includes('nav') ? nav : null);
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  const sent = [];
  const externalCalls = [];
  const externalPrev = (rid, data) => externalCalls.push({ rid, data });
  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    __agPrismDashboardResolve: externalPrev,
    __agPrismDashboardCall: (raw) => sent.push(JSON.parse(raw)),
  };

  const dash = dashClientMod.createDashboardClient({
    win,
    doc,
    cssMod: dashCssMod,
    chartsMod: dashChartsMod,
    reqsMod: dashReqsMod,
    sideMod: dashSideMod,
    initialConfig: { dashboardModule: 'on', language: 'zh-CN' },
  });

  // Opening on 'requests' tab fires both overview + requests concurrently over CDP
  dash.openFullscreen('requests');
  assert.equal(sent.length, 2);
  const resolverRef = win.__agPrismDashboardResolve;
  assert.equal(typeof resolverRef, 'function');
  assert.notEqual(resolverRef, externalPrev);

  // Trigger another refresh while both are still pending -> resolver ref MUST remain unchanged (no chain wrapping)
  const pRefresh = dash.refresh();
  assert.equal(sent.length, 3);
  assert.equal(win.__agPrismDashboardResolve, resolverRef, 'Concurrent dashboard calls must NOT wrap __agPrismDashboardResolve');

  // Resolve out of order (first, third, second)
  const okOverview = {
    ok: true,
    kpi: { totalTokens: 1000, inputTokens: 200, cacheReadTokens: 700, outputTokens: 100, cacheHitPercent: 77.8, totalRequests: 1, errorCount: 0, totalCostUsd: 0.01, anomalyCounts: { total: 0 } },
    sources: { desktop: { tokens: 1000, requests: 1 }, cli: { tokens: 0, requests: 0 } },
    models: [],
    trend: [],
    heatmap53w: { weeks: 53, activeDays: 1, cells: [] },
    recentRequests: [],
  };
  win.__agPrismDashboardResolve(sent[0].id, okOverview);
  win.__agPrismDashboardResolve(sent[2].id, okOverview);
  win.__agPrismDashboardResolve(sent[1].id, { ok: true, items: [], total: 0, hasMore: false });
  await pRefresh;

  // Unknown ID forwards cleanly to external handler
  win.__agPrismDashboardResolve(99, { ext: true });
  assert.deepEqual(externalCalls, [{ rid: 99, data: { ext: true } }]);

  dash.destroy();
  assert.equal(win.__agPrismDashboardResolve, externalPrev, 'destroy() must restore prior __agPrismDashboardResolve');
});
