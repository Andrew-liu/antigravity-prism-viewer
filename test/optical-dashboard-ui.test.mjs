import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cssMod = require(path.join(ROOT, 'src', 'runtime', 'dashboard-css.js'));
const chartsMod = require(path.join(ROOT, 'src', 'runtime', 'dashboard-charts.js'));
const reqsMod = require(path.join(ROOT, 'src', 'runtime', 'dashboard-requests.js'));
const sideMod = require(path.join(ROOT, 'src', 'runtime', 'dashboard-sidebar.js'));
const clientMod = require(path.join(ROOT, 'src', 'runtime', 'dashboard-client.js'));

function makeMiniEl(tag) {
  const attrs = new Map();
  const listeners = new Map();
  const children = [];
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
    style: { cssText: '', setProperty(k, v) { this[k] = String(v); } },
    get firstChild() { return children[0] || null; },
    attachShadow() {
      const sr = makeMiniEl('shadow-root');
      el.shadowRoot = sr;
      return sr;
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    appendChild(c) {
      c.parentNode = c.parentElement = el;
      c.isConnected = true;
      children.push(c);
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
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) { listeners.get(ev)?.delete(fn); },
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children || []) {
          let hit = false;
          if (sel.startsWith('.')) hit = c.className.split(/\s+/).includes(sel.slice(1));
          else if (sel.startsWith('[data-tab="')) {
            const m = /data-tab="([^"]+)"/.exec(sel);
            hit = m && c.getAttribute('data-tab') === m[1];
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

test('Ch17 optical dashboard mounts nav entry, aligns numeric table headers, switches all 5 fullscreen tabs with zero backdrop recreation, and redirects legacy openSidebar to fullscreen', async () => {
  assert.equal(/:has\s*\(/.test(cssMod.DASHBOARD_CSS), false, 'dashboard CSS must contain 0 :has()');
  assert.equal(/[^\x00-\x7F]/.test(cssMod.DASHBOARD_CSS), false, 'dashboard CSS must be 100% ASCII');
  assert.ok(cssMod.DASHBOARD_CSS.includes('.d-table th.d-num'), 'numeric table headers must match td right alignment');
  assert.ok(cssMod.DASHBOARD_CSS.includes('.d-tabs{flex:0 0 auto'), 'tab bar must set flex:0 0 auto so tall tables never squish it');
  assert.ok(cssMod.DASHBOARD_CSS.includes('.d-body{flex:1 1 0%;min-height:0'), 'dashboard body must set min-height:0 for flex scrolling');
  assert.equal(cssMod.DASHBOARD_CSS.includes('.d-drawer'), false, 'redundant sidebar drawer CSS must be removed');

  const doc = {};
  const html = makeMiniEl('html');
  const body = makeMiniEl('body');
  const nav = makeMiniEl('nav');
  nav.setAttribute('aria-label', 'Sidebar');
  body.appendChild(nav);
  html.appendChild(body);
  html.setAttribute('data-ag-cs-theme', 'dark');
  doc.documentElement = html;
  doc.body = body;
  doc.createElement = (t) => makeMiniEl(t);
  doc.createElementNS = (_ns, t) => makeMiniEl(t);
  doc.querySelector = (s) => (s.includes('nav') ? nav : null);
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  const sampleOverview = {
    ok: true,
    kpi: {
      totalTokens: 150000,
      inputTokens: 30000,
      cacheReadTokens: 110000,
      outputTokens: 10000,
      cacheHitPercent: 78.6,
      totalRequests: 14,
      errorCount: 1,
      totalCostUsd: 0.48,
      avgTps: 132.4,
      peakTps: 210.0,
      avgTtftMs: 520,
      anomalyCounts: { cleared: 1, dropped: 1, missed: 0, compaction: 1, total: 2 },
    },
    sources: { desktop: { requests: 10, tokens: 120000 }, cli: { requests: 4, tokens: 30000 } },
    models: [
      { id: 'claude-opus-4-6', label: 'Claude Opus 4.6', requests: 10, tokens: 120000, cacheHitPercent: 80, avgTps: 140, peakTps: 210, avgTtftMs: 500, costUsd: 0.42, anomalies: 2, errors: 1 },
    ],
    trend: [
      { label: '11/28', tokens: 60000, inputTokens: 10000, cacheReadTokens: 45000, outputTokens: 5000, requests: 6, costUsd: 0.2, desktopTokens: 50000, cliTokens: 10000, avgTps: 120 },
      { label: '11/29', tokens: 90000, inputTokens: 20000, cacheReadTokens: 65000, outputTokens: 5000, requests: 8, costUsd: 0.28, desktopTokens: 70000, cliTokens: 20000, avgTps: 145 },
    ],
    heatmap53w: { weeks: 53, activeDays: 2, cells: [{ date: '2026-11-29', dow: 0, weekIndex: 52, tokens: 90000, requests: 8, level: 4 }] },
    dailyActivity: [{ hour: 12, label: '12:00', tokens: 50000, requests: 5 }],
    weeklyActivity: [{ date: '2026-11-29', tokens: 90000, requests: 8 }],
    currentSession: {
      conversationId: 'conv-abc12345',
      source: 'desktop',
      requestCount: 6,
      totalTokens: 70000,
      cacheHitPercent: 81.2,
      costUsd: 0.22,
      anomalyCount: 1,
      context: { usedTokens: 60000, maxTokens: 200000, categories: [{ label: 'System', tokens: 14000 }, { label: 'Chat', tokens: 46000 }] },
    },
    recentRequests: [
      {
        id: 'req-1',
        conversationId: 'conv-abc12345',
        source: 'desktop',
        timestampMs: Date.now(),
        model: 'Claude Opus 4.6',
        inputTokens: 40000,
        cacheReadTokens: 0,
        outputTokens: 1200,
        cacheHitPercent: 0,
        tps: 110,
        ttftMs: 700,
        status: 'error',
        error: 'Rate limit exceeded',
        cacheAnomaly: { kind: 'cleared', gapMs: 25000, prevHit: 82, curHit: 0 },
      },
    ],
    liveQuota: [{ id: 'claude', name: 'Claude / GPT', windows: { '5h': { remaining: 0.65 }, weekly: { remaining: 0.84 } } }],
  };

  const dash = clientMod.createDashboardClient({
    win: { document: doc, navigator: { language: 'zh-CN' } },
    doc,
    cssMod,
    chartsMod,
    reqsMod,
    sideMod,
    initialConfig: { dashboardModule: 'on', language: 'zh-CN' },
    invokeAction: async (action) => {
      if (action === 'requests') {
        return { ok: true, total: 1, anomalyCounts: sampleOverview.kpi.anomalyCounts, items: sampleOverview.recentRequests };
      }
      return sampleOverview;
    },
  });

  assert.equal(dash.getDebugState().navMounted, true, 'Sidebar nav entry must mount');
  const navBtn = nav.children.find((c) => c.id === 'ag-prism-dashboard-nav-btn');
  assert.ok(navBtn, 'Nav button must mount into nav container');
  assert.equal(navBtn.getAttribute('data-no-drag'), '', 'Nav button must declare data-no-drag for Electron titlebars');
  assert.ok(navBtn.style.cssText.includes('-webkit-app-region:no-drag'), 'Nav button must declare -webkit-app-region:no-drag so macOS titlebar does not hijack clicks');
  assert.ok(navBtn.style.cssText.includes('app-region:no-drag'), 'Nav button must declare standard app-region:no-drag');

  let initialBackdrop = null;
  let initialShell = null;
  for (const tab of ['overview', 'session', 'activity', 'models', 'requests']) {
    dash.openFullscreen(tab);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(dash.getDebugState().surface, 'fullscreen');
    assert.equal(dash.getDebugState().tab, tab);
    const host = body.children.find((c) => c.id === clientMod.OVERLAY_HOST_ID);
    const bd = host?.shadowRoot?.querySelector('.d-backdrop');
    const sh = host?.shadowRoot?.querySelector('.d-shell');
    assert.ok(bd && sh, 'fullscreen backdrop and shell must stay mounted');
    if (!initialBackdrop) {
      initialBackdrop = bd;
      initialShell = sh;
    } else {
      assert.equal(bd, initialBackdrop, 'tab switch must NOT recreate .d-backdrop (prevents flicker)');
      assert.equal(sh, initialShell, 'tab switch must NOT recreate .d-shell (prevents flicker)');
    }
  }

  for (const [view, expectedTab] of [['session', 'session'], ['insights', 'overview'], ['activity', 'activity'], ['models', 'models']]) {
    dash.openSidebar(view);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(dash.getDebugState().surface, 'fullscreen', 'legacy openSidebar must redirect cleanly to fullscreen dashboard');
    assert.equal(dash.getDebugState().tab, expectedTab);
  }

  dash.close();
  assert.equal(dash.getDebugState().surface, 'closed');
  dash.destroy();
  assert.equal(dash.getDebugState().navMounted, false);
});
