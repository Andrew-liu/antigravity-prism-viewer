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
    setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'class') el.className = String(v); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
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

test('Ch17 dashboard dynamically avoids native Electron browser-hole (WebContentsView) and uses container queries + non-clipping Y-axis padding', async () => {
  assert.ok(cssMod.DASHBOARD_CSS.includes('right:var(--d-safe-right,0px)'), 'backdrop must bind right inset to --d-safe-right');
  assert.ok(cssMod.DASHBOARD_CSS.includes('left:var(--d-safe-left,0px)'), 'backdrop must bind left inset to --d-safe-left');
  assert.ok(cssMod.DASHBOARD_CSS.includes('container-type:inline-size;container-name:dash'), 'shell must declare inline-size container query');
  assert.ok(cssMod.DASHBOARD_CSS.includes('@container dash (max-width:880px)'), 'KPI grid must adapt via @container dash');

  // Verify Y-axis padding accommodates wide labels like 244.71M without left-edge SVG clipping
  const svgDoc = {
    createElement: (t) => makeMiniEl(t),
    createElementNS: (_ns, t) => makeMiniEl(t),
  };
  const labels = cssMod.resolveLabels('zh-CN');
  const trendCard = chartsMod.renderTrendChart(
    svgDoc,
    [
      { label: '12/14', tokens: 244_710_000, inputTokens: 20_000_000, cacheReadTokens: 220_000_000, outputTokens: 4_710_000, requests: 30, costUsd: 12.5, avgTps: 102 },
      { label: '12/15', tokens: 163_140_000, inputTokens: 15_000_000, cacheReadTokens: 145_000_000, outputTokens: 3_140_000, requests: 20, costUsd: 8.2, avgTps: 98 },
    ],
    { metric: 'tokens', mode: 'bar' },
    labels
  );
  const svg = trendCard.querySelector('.d-svg');
  assert.ok(svg, 'trend SVG must render');
  const yLabelNodes = svg.children.filter((n) => n.tagName === 'TEXT' && n.getAttribute('text-anchor') === 'end');
  assert.equal(yLabelNodes.length, 4, 'must render 4 Y-axis tick labels');
  assert.equal(yLabelNodes[0].textContent, '244.71M');
  const xPos = Number(yLabelNodes[0].getAttribute('x'));
  assert.ok(xPos >= 50, `Y-axis right-anchored x=${xPos} must leave enough left padding for 244.71M`);

  // Simulate Antigravity window (1600x960) with aux-pane-split: left conversation [0..920], right native Browser [920..1600]
  const html = makeMiniEl('html');
  const body = makeMiniEl('body');
  const auxSplit = makeMiniEl('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  const leftPane = makeMiniEl('div');
  const rightPane = makeMiniEl('div');
  const holeInner = makeMiniEl('div');
  holeInner.setAttribute('data-side-panel-body', '');
  holeInner.setAttribute('data-has-browser-hole', 'true');
  rightPane.appendChild(holeInner);
  auxSplit.appendChild(leftPane);
  auxSplit.appendChild(rightPane);
  body.appendChild(auxSplit);
  html.appendChild(body);

  let splitX = 920;
  leftPane.getBoundingClientRect = () => ({ left: 0, top: 0, right: splitX, bottom: 960, width: splitX, height: 960 });
  rightPane.getBoundingClientRect = () => ({ left: splitX, top: 0, right: 1600, bottom: 960, width: 1600 - splitX, height: 960 });
  holeInner.getBoundingClientRect = () => ({ left: splitX + 4, top: 36, right: 1600, bottom: 960, width: 1596 - splitX, height: 924 });

  const bodyMutCbs = [];
  const resizeObsCbs = [];
  let resizeListeners = 0;

  const doc = {
    documentElement: html,
    body,
    createElement: (t) => makeMiniEl(t),
    createElementNS: (_ns, t) => makeMiniEl(t),
    querySelector: (s) => (s.includes('aux-pane-split') ? auxSplit : null),
    querySelectorAll: (s) => (s.includes('data-has-browser-hole') && body.getAttribute('data-has-browser-hole') === 'true' ? [holeInner] : []),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const win = {
    innerWidth: 1600,
    innerHeight: 960,
    document: doc,
    navigator: { language: 'zh-CN' },
    addEventListener: (ev) => { if (ev === 'resize') resizeListeners++; },
    removeEventListener: (ev) => { if (ev === 'resize') resizeListeners--; },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; }
      observe(target) { if (target === body) bodyMutCbs.push(this.cb); }
      disconnect() {}
    },
    ResizeObserver: class {
      constructor(cb) { this.cb = cb; }
      observe() { resizeObsCbs.push(this.cb); }
      disconnect() {}
    },
  };

  // 1) Without data-has-browser-hole (pure DOM side pane), modal stays full-window
  const dash = clientMod.createDashboardClient({
    win,
    doc,
    cssMod,
    chartsMod,
    reqsMod,
    sideMod,
    initialConfig: { dashboardModule: 'on', language: 'zh-CN' },
    invokeAction: async () => ({ ok: true, kpi: {}, sources: {}, models: [], trend: [] }),
  });

  dash.openFullscreen('overview');
  await new Promise((r) => setTimeout(r, 10));
  const host = body.children.find((c) => c.id === clientMod.OVERLAY_HOST_ID);
  const bd = host.shadowRoot.querySelector('.d-backdrop');
  assert.equal(bd.style['--d-safe-right'], '0px', 'pure DOM aux pane must not restrict fullscreen dashboard');
  assert.equal(bd.hasAttribute('data-occluded'), false);

  // 2) When native Browser WebContentsView opens (data-has-browser-hole="true"), backdrop shrinks to unobstructed left pane
  body.setAttribute('data-has-browser-hole', 'true');
  for (const cb of bodyMutCbs) cb([]);
  assert.equal(bd.style['--d-safe-right'], '680px', 'backdrop right inset must match native browser pane width (1600 - 920)');
  assert.equal(bd.getAttribute('data-occluded'), '1');
  assert.equal(bd.getAttribute('data-occluded-side'), 'right');
  assert.equal(dash.getDebugState().safeBounds.safeWidth, 920);

  // 3) Dragging split divider updates safe inset dynamically
  splitX = 1040;
  for (const cb of resizeObsCbs) cb([]);
  assert.equal(bd.style['--d-safe-right'], '560px', 'split resize must dynamically update --d-safe-right');

  // 4) Closing native Browser restores full-window modal
  body.setAttribute('data-has-browser-hole', 'false');
  for (const cb of bodyMutCbs) cb([]);
  assert.equal(bd.style['--d-safe-right'], '0px', 'closing browser pane must restore global fullscreen');
  assert.equal(bd.hasAttribute('data-occluded'), false);

  // 5) Telemetry hover card horizontal clamp also respects browser hole
  const cardsMod = require(path.join(ROOT, 'src', 'runtime', 'telemetry-strip-cards.js'));
  body.setAttribute('data-has-browser-hole', 'true');
  const cardBounds = cardsMod.computeSafeCardHorizontalBounds(win, doc);
  assert.equal(cardBounds.maxRight, 1028, 'hover card maxRight must stay left of browser pane (1040 - 12)');

  dash.close();
  assert.equal(resizeListeners, 0, 'closing dashboard must detach resize listener cleanly');
  dash.destroy();
});

test('Ch17 A1 borrow-shell mode borrows native Settings dialog when browser-hole is open, mounts fullscreen 1320px inside dialog, and closes cleanly with zero flash', async () => {
  assert.equal(/:has\s*\(/.test(sideMod.BORROW_CSS), false, 'BORROW_CSS must contain 0 :has()');
  assert.equal(/[^\x00-\x7F]/.test(sideMod.BORROW_CSS), false, 'BORROW_CSS must be 100% ASCII');

  const html = makeMiniEl('html');
  const head = makeMiniEl('head');
  const body = makeMiniEl('body');
  html.appendChild(head);
  html.appendChild(body);

  // Set up right-side native browser hole [900..1600]
  body.setAttribute('data-has-browser-hole', 'true');
  const auxSplit = makeMiniEl('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  const leftPane = makeMiniEl('div');
  const rightPane = makeMiniEl('div');
  const holeInner = makeMiniEl('div');
  holeInner.setAttribute('data-side-panel-body', '');
  holeInner.setAttribute('data-has-browser-hole', 'true');
  rightPane.appendChild(holeInner);
  auxSplit.appendChild(leftPane);
  auxSplit.appendChild(rightPane);
  body.appendChild(auxSplit);

  leftPane.getBoundingClientRect = () => ({ left: 0, top: 0, right: 900, bottom: 960, width: 900, height: 960 });
  rightPane.getBoundingClientRect = () => ({ left: 900, top: 0, right: 1600, bottom: 960, width: 700, height: 960 });
  holeInner.getBoundingClientRect = () => ({ left: 904, top: 36, right: 1600, bottom: 960, width: 696, height: 924 });

  // Mock host Settings trigger button & BaseUI dialog portal
  let liveDialog = null;
  let settingsClicked = 0;
  let dialogCloseClicked = 0;
  const mutObsCbs = [];

  const settingsBtn = makeMiniEl('button');
  settingsBtn.setAttribute('data-testid', 'settings-button');
  settingsBtn.click = () => {
    settingsClicked++;
    // Verify zero-flash: BORROW_ATTR must already be set BEFORE native Settings mounts!
    assert.equal(html.getAttribute(sideMod.BORROW_ATTR), '1', 'BORROW_ATTR must be set before clicking Settings');
    const dlg = makeMiniEl('div');
    dlg.setAttribute('role', 'dialog');
    const nativeInner = makeMiniEl('div');
    nativeInner.className = 'native-settings-body';
    const closeBtn = makeMiniEl('button');
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.click = () => {
      dialogCloseClicked++;
      dlg.remove();
      liveDialog = null;
      for (const cb of [...mutObsCbs]) cb([]);
    };
    dlg.appendChild(nativeInner);
    dlg.appendChild(closeBtn);
    dlg.querySelector = (s) => (s.includes('Close') ? closeBtn : null);
    body.appendChild(dlg);
    liveDialog = dlg;
    for (const cb of [...mutObsCbs]) cb([]);
  };
  body.appendChild(settingsBtn);

  const doc = {
    documentElement: html,
    head,
    body,
    createElement: (t) => makeMiniEl(t),
    createElementNS: (_ns, t) => makeMiniEl(t),
    getElementById: (id) => (head.children.find((c) => c.id === id) || body.children.find((c) => c.id === id) || null),
    querySelector: (s) => {
      if (s.includes('aux-pane-split')) return auxSplit;
      if (s.includes('settings-button')) return settingsBtn;
      if (s === '[role="dialog"]') return liveDialog;
      return null;
    },
    querySelectorAll: (s) => (s.includes('data-has-browser-hole') && body.getAttribute('data-has-browser-hole') === 'true' ? [holeInner] : []),
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  };
  const win = {
    innerWidth: 1600,
    innerHeight: 960,
    document: doc,
    navigator: { language: 'zh-CN', platform: 'MacIntel' },
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
    MutationObserver: class {
      constructor(cb) { this.cb = cb; }
      observe() { mutObsCbs.push(this.cb); }
      disconnect() {
        const i = mutObsCbs.indexOf(this.cb);
        if (i >= 0) mutObsCbs.splice(i, 1);
      }
    },
  };

  const dash = clientMod.createDashboardClient({
    win,
    doc,
    cssMod,
    chartsMod,
    reqsMod,
    sideMod,
    initialConfig: { dashboardModule: 'on', language: 'zh-CN' },
    invokeAction: async () => ({ ok: true, kpi: {}, sources: {}, models: [], trend: [] }),
  });

  dash.openFullscreen('overview');
  await new Promise((r) => setTimeout(r, 25));

  assert.equal(settingsClicked, 1, 'opening dashboard with browser-hole must trigger Settings shell borrow');
  assert.equal(dash.getDebugState().borrowed, true, 'debug state must report borrowed=true');
  assert.ok(liveDialog, 'native dialog must be open');
  const host = liveDialog.children.find((c) => c.id === clientMod.OVERLAY_HOST_ID);
  assert.ok(host, 'dashboard host must mount inside borrowed [role="dialog"] for native focus trap & backdrop');
  assert.equal(host.getAttribute('data-borrowed'), '1');
  const bd = host.shadowRoot.querySelector('.d-backdrop');
  assert.equal(bd.style['--d-safe-right'], '0px', 'borrowed mode must unlock full global width (0px right inset)');
  assert.equal(bd.hasAttribute('data-occluded'), false);
  assert.ok(head.children.find((c) => c.id === sideMod.BORROW_STYLE_ID), 'borrow CSS must be injected into head');

  // Closing dashboard detaches host BEFORE closing native dialog, then clears BORROW_ATTR on unmount
  dash.close();
  assert.equal(dialogCloseClicked, 1, 'closing dashboard must close borrowed Settings dialog');
  assert.equal(liveDialog, null, 'native Settings dialog must be unmounted');
  assert.equal(html.getAttribute(sideMod.BORROW_ATTR), null, 'BORROW_ATTR must clear after native dialog closes');
  assert.equal(dash.getDebugState().borrowed, false);

  dash.destroy();
  assert.equal(head.children.find((c) => c.id === sideMod.BORROW_STYLE_ID), undefined, 'destroy must clean up borrow CSS');
});
