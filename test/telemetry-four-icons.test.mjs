import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cssMod = require(path.join(ROOT, 'src', 'runtime', 'telemetry-strip-css.js'));
const cardsMod = require(path.join(ROOT, 'src', 'runtime', 'telemetry-strip-cards.js'));
const stripMod = require(path.join(ROOT, 'src', 'runtime', 'telemetry-strip.js'));
const settingsColorsMod = require(path.join(ROOT, 'src', 'runtime', 'settings-bar-colors.js'));

function makeMiniEl(tag, doc) {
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
    title: '',
    type: '',
    value: '',
    parentNode: null,
    parentElement: null,
    isConnected: false,
    children,
    style: {
      setProperty(k, v) { styleProps[k] = String(v); },
      getPropertyValue(k) { return styleProps[k] || ''; },
      _props: styleProps,
    },
    get firstChild() { return children[0] || null; },
    get nextSibling() {
      if (!el.parentNode) return null;
      const i = el.parentNode.children.indexOf(el);
      return i >= 0 ? el.parentNode.children[i + 1] || null : null;
    },
    attachShadow() {
      const sr = makeMiniEl('shadow-root', doc);
      el.shadowRoot = sr;
      return sr;
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
    appendChild(c) {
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
    matches(sel) {
      if (sel.includes('data-testid="model-selector-trigger"')) return attrs.get('data-testid') === 'model-selector-trigger';
      return false;
    },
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
    dispatch(ev, payload = {}) {
      for (const fn of listeners.get(ev) || []) fn({ stopPropagation() {}, preventDefault() {}, ...payload });
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children || []) {
          let hit = false;
          if (sel === '.ag-pill[data-pill]') hit = c.className.includes('ag-pill') && c.hasAttribute('data-pill');
          else if (sel === '.ag-dot-strip i') hit = c.tagName === 'I' && n.className.includes('ag-dot-strip');
          else if (sel.startsWith('[data-preview="')) {
            const m = /data-preview="([^"]+)"/.exec(sel);
            hit = m && c.getAttribute('data-preview') === m[1];
          } else if (sel.startsWith('[data-bc-prev="')) {
            const m = /data-bc-prev="([^"]+)"/.exec(sel);
            hit = m && c.getAttribute('data-bc-prev') === m[1];
          } else if (sel.startsWith('[data-ag-cs-row="')) {
            const m = /data-ag-cs-row="([^"]+)"/.exec(sel);
            hit = m && c.getAttribute('data-ag-cs-row') === m[1];
          } else if (sel.startsWith('[data-ag-cs-group="modules"]')) {
            hit = c.className.includes('ag-cs-settings-card');
          } else if (sel.startsWith('[data-quota-win="')) {
            const m = /data-quota-win="([^"]+)"/.exec(sel);
            hit = m && c.getAttribute('data-quota-win') === m[1];
          } else if (sel.startsWith('.')) {
            hit = c.className.split(/\s+/).includes(sel.slice(1));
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

test('4-icon bottom telemetry bar mounts in fixed order Token -> Cache -> Context -> Quota and supports Light/Dark custom colors', () => {
  const doc = { hidden: false };
  const html = makeMiniEl('html', doc);
  const head = makeMiniEl('head', doc);
  const body = makeMiniEl('body', doc);
  const footer = makeMiniEl('div', doc);
  footer.className = 'agy-composer-footer';
  const modelBtn = makeMiniEl('button', doc);
  modelBtn.setAttribute('data-testid', 'model-selector-trigger');
  footer.appendChild(modelBtn);
  body.appendChild(footer);
  html.appendChild(head);
  html.appendChild(body);
  html.setAttribute('data-ag-cs-theme', 'dark');

  doc.documentElement = html;
  doc.head = head;
  doc.body = body;
  doc.createElement = (t) => makeMiniEl(t, doc);
  doc.createElementNS = (_ns, t) => makeMiniEl(t, doc);
  doc.querySelector = (s) => (s.includes('model-selector-trigger') ? modelBtn : null);
  doc.querySelectorAll = () => [];
  doc.getElementById = () => null;
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  const savedPatches = [];
  const moCbs = [];
  class MockMutationObserver {
    constructor(cb) { this._cb = cb; this._target = null; }
    observe(target) { this._target = target; moCbs.push(this); }
    disconnect() { const i = moCbs.indexOf(this); if (i >= 0) moCbs.splice(i, 1); }
  }
  const fireHtmlAttrMut = () => { for (const o of [...moCbs]) if (o._target === html) o._cb([]); };
  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    MutationObserver: MockMutationObserver,
    __agPrismSetting: (raw) => savedPatches.push(JSON.parse(raw)),
  };

  const inst = stripMod.createTelemetryStrip({
    win,
    doc,
    cssMod,
    cardsMod,
    autoPoll: false,
    initialConfig: {
      telemetryModule: 'on',
      language: 'zh-CN',
      barColorLightToken: '#112233',
      barColorDarkToken: '#445566',
    },
  });

  const dbg = inst.getDebugState();
  assert.equal(dbg.mounted, true);
  assert.deepEqual(dbg.pillOrder, ['token', 'cache', 'context', 'quota'], 'Order MUST be strictly Token -> Cache -> Context -> 5h Quota');
  assert.equal(dbg.colors.light.token, '#112233');
  assert.equal(dbg.colors.dark.token, '#445566');

  // Theme switch dynamically switches CSS variables & data-theme automatically via MutationObserver (no manual sync needed)
  const host = footer.children.find((c) => c.id === 'ag-prism-pulse-bar');
  assert.equal(host.getAttribute('data-theme'), 'dark');
  assert.equal(host.style.getPropertyValue('--ag-c-token'), '#445566');
  html.setAttribute('data-ag-cs-theme', 'light');
  fireHtmlAttrMut();
  assert.equal(host.getAttribute('data-theme'), 'light');
  assert.equal(host.style.getPropertyValue('--ag-c-token'), '#112233');
  html.setAttribute('data-ag-cs-theme', 'dark');
  fireHtmlAttrMut();
  assert.equal(host.getAttribute('data-theme'), 'dark');
  assert.equal(host.style.getPropertyValue('--ag-c-token'), '#445566');
  html.setAttribute('data-ag-cs-theme', 'light');
  fireHtmlAttrMut();
  assert.equal(host.style.getPropertyValue('--ag-c-token'), '#112233');

  // Ingest live metrics & open hover cards + color popover
  inst.ingestMetrics({
    speed: {
      tps: 142.5,
      ttftSeconds: 0.65,
      model: 'Claude Opus 4.6',
      context: { usedFraction: 0.42, usedTokens: 84000, maxTokens: 200000, categories: [{ label: 'System', tokens: 12000 }, { label: 'Chat', tokens: 72000 }] },
      taskUsage: { own: { totalTokens: 80000 }, delegated: { totalTokens: 20000 }, total: { totalTokens: 100000, inputTokens: 20000, cacheReadTokens: 80000 }, subagents: 2 },
    },
    groups: [{ id: 'claude', name: 'Claude / GPT', windows: { '5h': { remaining: 0.72, resetAt: Date.now() + 7200_000 }, weekly: { remaining: 0.88, resetAt: Date.now() + 86400_000 } } }],
  });

  for (const kind of ['token', 'cache', 'context', 'quota', 'colors']) {
    inst.openCard(kind, true);
    assert.equal(inst.getDebugState().activeCard, kind);
  }

  // Update color via API -> persists via __agPrismSetting
  inst.setColors({ barColorLightQuota: '#AA2211' });
  assert.ok(savedPatches.some((p) => p.entries?.barColorLightQuota === '#AA2211'));
  inst.destroy();
  assert.equal(inst.getDebugState().mounted, false);
});

test('settings-bar-colors renders Light/Dark comparison matrix inside Settings modules card', () => {
  const doc = { head: null, getElementById: () => null };
  doc.head = makeMiniEl('head', doc);
  doc.createElement = (t) => makeMiniEl(t, doc);

  const rootEl = makeMiniEl('div', doc);
  const modGrp = makeMiniEl('div', doc);
  modGrp.setAttribute('data-ag-cs-group', 'modules');
  const modCard = makeMiniEl('div', doc);
  modCard.className = 'ag-cs-settings-card';
  modGrp.appendChild(modCard);
  rootEl.appendChild(modGrp);

  const saved = [];
  settingsColorsMod.sync(rootEl, {
    doc,
    lang: 'zh-CN',
    effVal: (k) => settingsColorsMod.DEFAULTS[k],
    saveSetting: (k, v) => saved.push([k, v]),
    saveSettingsBatch: (b) => saved.push(['batch', b]),
  });

  const matrixRow = modCard.querySelector('[data-ag-cs-row="barColorsMatrix"]');
  assert.ok(matrixRow, 'Settings barColorsMatrix row must be mounted inside modules card');
  assert.ok(matrixRow.querySelector('[data-bc-prev="light-token"]'));
  assert.ok(matrixRow.querySelector('[data-bc-prev="dark-quota"]'));
});

test('telemetry-strip tracks active conversationId across switches and drops stale out-of-order responses', async () => {
  const CID_A = 'aaaaaaaa-1111-4222-8333-444444444444';
  const CID_B = 'bbbbbbbb-2222-4333-8444-555555555555';

  const doc = { hidden: false };
  const html = makeMiniEl('html', doc);
  const head = makeMiniEl('head', doc);
  const body = makeMiniEl('body', doc);
  const convView = makeMiniEl('div', doc);
  convView.setAttribute('data-testid', 'conversation-view');
  convView.setAttribute('data-cascade-id', CID_A);
  const footer = makeMiniEl('div', doc);
  footer.className = 'agy-composer-footer';
  const modelBtn = makeMiniEl('button', doc);
  modelBtn.setAttribute('data-testid', 'model-selector-trigger');
  footer.appendChild(modelBtn);
  convView.appendChild(footer);
  body.appendChild(convView);
  html.appendChild(head);
  html.appendChild(body);
  html.setAttribute('data-ag-cs-theme', 'dark');

  // Support hostEl.closest('[data-testid="conversation-view"]') in mini DOM
  const attachClosest = (node) => {
    node.closest = (sel) => {
      if (!sel.includes('conversation-view')) return null;
      let cur = node;
      while (cur) {
        if (cur.getAttribute?.('data-testid') === 'conversation-view') return cur;
        cur = cur.parentNode;
      }
      return null;
    };
  };
  const origCreateEl = (t) => {
    const n = makeMiniEl(t, doc);
    attachClosest(n);
    return n;
  };
  attachClosest(footer);
  attachClosest(convView);

  doc.documentElement = html;
  doc.head = head;
  doc.body = body;
  doc.createElement = origCreateEl;
  doc.createElementNS = (_ns, t) => origCreateEl(t);
  doc.querySelector = (s) => {
    if (s.includes('conversation-view')) return convView;
    if (s.includes('model-selector-trigger')) return modelBtn;
    if (s.includes('agy-composer-footer')) return footer;
    return null;
  };
  doc.querySelectorAll = () => [];
  doc.getElementById = () => null;
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  const sentInputs = [];
  const pendingResolvers = [];
  const win = {
    document: doc,
    location: { pathname: `/c/${CID_A}` },
    navigator: { language: 'zh-CN' },
    __agPrismMetricsBridge: {
      getMetrics(input) {
        sentInputs.push(input);
        return new Promise((resolve) => pendingResolvers.push({ input, resolve }));
      },
    },
  };

  // Validate resolveActiveConversationId fallback & placeholder rejection
  convView.setAttribute('data-cascade-id', 'conversation');
  assert.equal(cardsMod.resolveActiveConversationId(doc, win, null), CID_A, 'Must reject placeholder and fall back to pathname');
  convView.setAttribute('data-cascade-id', CID_A);

  const inst = stripMod.createTelemetryStrip({
    win,
    doc,
    cssMod,
    cardsMod,
    autoPoll: false,
    initialConfig: { telemetryModule: 'on', language: 'zh-CN' },
  });

  // 1) Initial fetch passes CID_A
  const pA = inst.refreshMetrics();
  assert.equal(sentInputs[0]?.conversationId, CID_A);
  pendingResolvers.shift().resolve({
    speed: {
      conversationId: CID_A,
      tps: 90,
      context: { usedFraction: 0.27, usedTokens: 136500, maxTokens: 512000 },
    },
    groups: [{ id: 'gemini', name: 'Gemini', windows: { '5h': { remaining: 0.84, resetAt: Date.now() + 3600_000 } } }],
  });
  await pA;
  assert.equal(inst.getDebugState().activeConvId, CID_A);
  assert.equal(inst.getDebugState().usedTokens, 136500);

  // 2) Start another request on CID_A, then switch to CID_B before CID_A resolves
  const pStaleA = inst.refreshMetrics();
  const stalePending = pendingResolvers.shift();
  assert.equal(stalePending.input.conversationId, CID_A);

  convView.setAttribute('data-cascade-id', CID_B);
  win.location.pathname = `/c/${CID_B}`;

  const pB = inst.refreshMetrics();
  const freshPending = pendingResolvers.shift();
  assert.equal(freshPending.input.conversationId, CID_B);
  // Session metrics must reset immediately on conversation switch (no stale CID_A leak)
  assert.equal(inst.getDebugState().activeConvId, CID_B);
  assert.equal(inst.getDebugState().usedTokens, 0);

  // Resolve CID_B first, then resolve stale CID_A later -> stale CID_A must be ignored
  freshPending.resolve({
    speed: {
      conversationId: CID_B,
      tps: 45,
      context: { usedFraction: 0.04, usedTokens: 19800, maxTokens: 512000 },
    },
  });
  await pB;
  assert.equal(inst.getDebugState().usedTokens, 19800);

  stalePending.resolve({
    speed: {
      conversationId: CID_A,
      tps: 99,
      context: { usedFraction: 0.5, usedTokens: 256000, maxTokens: 512000 },
    },
  });
  await pStaleA;
  assert.equal(inst.getDebugState().activeConvId, CID_B);
  assert.equal(inst.getDebugState().usedTokens, 19800, 'Stale CID_A response must NEVER overwrite CID_B');

  inst.destroy();
});

test('quota popup lets user click 5h or 7d card to switch bottom quota pill and persists selection', () => {
  const doc = { hidden: false };
  const html = makeMiniEl('html', doc);
  const head = makeMiniEl('head', doc);
  const body = makeMiniEl('body', doc);
  const footer = makeMiniEl('div', doc);
  footer.className = 'agy-composer-footer';
  const modelBtn = makeMiniEl('button', doc);
  modelBtn.setAttribute('data-testid', 'model-selector-trigger');
  footer.appendChild(modelBtn);
  body.appendChild(footer);
  html.appendChild(head);
  html.appendChild(body);
  html.setAttribute('data-ag-cs-theme', 'dark');

  doc.documentElement = html;
  doc.head = head;
  doc.body = body;
  doc.createElement = (t) => makeMiniEl(t, doc);
  doc.createElementNS = (_ns, t) => makeMiniEl(t, doc);
  doc.querySelector = (s) => (s.includes('model-selector-trigger') ? modelBtn : null);
  doc.querySelectorAll = () => [];
  doc.getElementById = () => null;
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  const store = new Map();
  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
  };

  const inst = stripMod.createTelemetryStrip({
    win,
    doc,
    cssMod,
    cardsMod,
    autoPoll: false,
    initialConfig: { telemetryModule: 'on', language: 'zh-CN' },
  });

  const now = Date.now();
  const sampleGroups = [
    {
      id: 'gemini',
      name: 'Gemini Models',
      windows: {
        '5h': { remaining: 0.94, resetAt: now + 2 * 3600_000 + 5 * 60_000 },
        weekly: { remaining: 0.14, resetAt: now + 4 * 86400_000 + 15 * 3600_000 },
      },
    },
  ];
  inst.ingestMetrics({ groups: sampleGroups });

  const host = footer.children.find((c) => c.id === 'ag-prism-pulse-bar');
  const quotaPill = host.shadowRoot.querySelectorAll('.ag-pill[data-pill]').find((p) => p.getAttribute('data-pill') === 'quota');
  assert.equal(quotaPill.querySelector('.ag-pill-val').textContent, '94%', 'default bottom quota pill must show 5h');
  assert.equal(quotaPill.getAttribute('data-quota-win'), '5h');
  assert.equal(quotaPill.getAttribute('data-warn'), '0');

  // Open quota card and click 7d card
  inst.openCard('quota', true);
  const portal = body.children.find((c) => c.id === 'ag-prism-pulse-card-portal');
  const row5h = portal.shadowRoot.querySelector('[data-quota-win="5h"]');
  const row7d = portal.shadowRoot.querySelector('[data-quota-win="7d"]');
  assert.equal(row5h.getAttribute('aria-pressed'), 'true');
  assert.equal(row7d.getAttribute('aria-pressed'), 'false');

  row7d.dispatch('click');
  assert.equal(inst.getDebugState().activeQuotaWindow, '7d');
  assert.equal(store.get(cardsMod.QUOTA_WIN_STORAGE_KEY), '7d');
  assert.equal(quotaPill.querySelector('.ag-pill-val').textContent, '14%', 'clicking 7d card must immediately switch bottom pill to 7d quota');
  assert.equal(quotaPill.getAttribute('data-quota-win'), '7d');
  assert.equal(quotaPill.getAttribute('data-warn'), '2', 'warn level must track selected 7d quota (14% -> err)');
  const row7dAfter = portal.shadowRoot.querySelector('[data-quota-win="7d"]');
  const badgeAfter = portal.shadowRoot.querySelector('.ag-card-badge');
  assert.equal(row7dAfter.getAttribute('aria-pressed'), 'true');
  assert.equal(badgeAfter.getAttribute('data-tone'), 'err');

  // Click back to 5h
  portal.shadowRoot.querySelector('[data-quota-win="5h"]').dispatch('click');
  assert.equal(inst.getDebugState().activeQuotaWindow, '5h');
  assert.equal(quotaPill.querySelector('.ag-pill-val').textContent, '94%');
  assert.equal(quotaPill.getAttribute('data-quota-win'), '5h');
  assert.equal(quotaPill.getAttribute('data-warn'), '0');

  // Persisted 7d preference restores on fresh mount, and falls back to 5h when weekly is missing
  store.set(cardsMod.QUOTA_WIN_STORAGE_KEY, '7d');
  inst.destroy();
  const inst2 = stripMod.createTelemetryStrip({
    win,
    doc,
    cssMod,
    cardsMod,
    autoPoll: false,
    initialConfig: { telemetryModule: 'on', language: 'zh-CN' },
  });
  assert.equal(inst2.getDebugState().activeQuotaWindow, '7d');
  inst2.ingestMetrics({
    groups: [{ id: 'only5h', name: 'Only 5h', windows: { '5h': { remaining: 0.66, resetAt: now + 3600_000 } } }],
  });
  const host2 = footer.children.find((c) => c.id === 'ag-prism-pulse-bar');
  const qPill2 = host2.shadowRoot.querySelectorAll('.ag-pill[data-pill]').find((p) => p.getAttribute('data-pill') === 'quota');
  assert.equal(qPill2.querySelector('.ag-pill-val').textContent, '66%', 'must fall back to 5h when weekly window is absent');
  assert.equal(qPill2.getAttribute('data-quota-win'), '5h');
  inst2.destroy();
});

test('telemetry-strip uses flat Map resolver (no closure chain leak), dedupes in-flight same-conv calls, and debounces mountObserver', async () => {
  const CID_A = 'aaaaaaaa-1111-4222-8333-444444444444';
  const CID_B = 'bbbbbbbb-2222-4333-8444-555555555555';

  const doc = { hidden: false };
  const html = makeMiniEl('html', doc);
  const head = makeMiniEl('head', doc);
  const body = makeMiniEl('body', doc);
  const convView = makeMiniEl('div', doc);
  convView.setAttribute('data-testid', 'conversation-view');
  convView.setAttribute('data-cascade-id', CID_A);
  const footer = makeMiniEl('div', doc);
  footer.className = 'agy-composer-footer';
  convView.appendChild(footer);
  body.appendChild(convView);
  html.appendChild(head);
  html.appendChild(body);
  html.setAttribute('data-ag-cs-theme', 'dark');

  let qsCalls = 0;
  doc.documentElement = html;
  doc.head = head;
  doc.body = body;
  doc.createElement = (t) => makeMiniEl(t, doc);
  doc.createElementNS = (_ns, t) => makeMiniEl(t, doc);
  doc.querySelector = (s) => {
    qsCalls += 1;
    if (s.includes('conversation-view')) return convView;
    if (s.includes('agy-composer-footer')) return footer;
    return null;
  };
  doc.querySelectorAll = () => [];
  doc.getElementById = () => null;
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  const moList = [];
  class MockMO {
    constructor(cb) { this._cb = cb; this._target = null; }
    observe(t) { this._target = t; moList.push(this); }
    disconnect() { const i = moList.indexOf(this); if (i >= 0) moList.splice(i, 1); }
  }

  const externalCalls = [];
  const externalPrev = (rid, data) => externalCalls.push({ rid, data });
  const cdpCalls = [];
  const win = {
    document: doc,
    location: { pathname: `/c/${CID_A}` },
    navigator: { language: 'zh-CN' },
    MutationObserver: MockMO,
    __agPrismMetricsResolve: externalPrev,
    __agPrismMetricsCall: (raw) => cdpCalls.push(JSON.parse(raw)),
  };

  const inst = stripMod.createTelemetryStrip({
    win,
    doc,
    cssMod,
    cardsMod,
    autoPoll: false,
    initialConfig: { telemetryModule: 'on', language: 'zh-CN' },
  });

  // 1) Overlapping calls for the same conversation share a single in-flight CDP request
  const p1 = inst.refreshMetrics();
  const resolverRef = win.__agPrismMetricsResolve;
  const p2 = inst.refreshMetrics();
  assert.equal(p1, p2, 'Concurrent same-conversation fetches must share the in-flight promise');
  assert.equal(cdpCalls.length, 1);
  assert.equal(win.__agPrismMetricsResolve, resolverRef, 'Resolver must stay a single stable dispatcher');

  // 2) Switch conversation while first request is still pending -> second CDP request starts,
  //    resolver function reference STILL does not wrap/chain, and out-of-order responses settle cleanly
  convView.setAttribute('data-cascade-id', CID_B);
  win.location.pathname = `/c/${CID_B}`;
  const p3 = inst.refreshMetrics();
  assert.equal(cdpCalls.length, 2);
  assert.equal(win.__agPrismMetricsResolve, resolverRef, 'Overlapping CDP calls must NOT wrap/chain __agPrismMetricsResolve');

  // Resolve older request #1 FIRST, then request #2
  win.__agPrismMetricsResolve(cdpCalls[0].id, { speed: { conversationId: CID_A, context: { usedTokens: 99999, maxTokens: 200000, usedFraction: 0.5 } } });
  win.__agPrismMetricsResolve(cdpCalls[1].id, { speed: { conversationId: CID_B, context: { usedTokens: 12345, maxTokens: 200000, usedFraction: 0.06 } } });
  await Promise.all([p1, p3]);
  assert.equal(inst.getDebugState().usedTokens, 12345);
  assert.equal(win.__agPrismMetricsResolve, resolverRef);

  // Unknown request IDs still forward cleanly to prior external resolver
  win.__agPrismMetricsResolve(42, { ok: true });
  assert.deepEqual(externalCalls, [{ rid: 42, data: { ok: true } }]);

  // 3) Burst DOM mutations on body do NOT synchronously scan querySelector per mutation
  const bodyMo = moList.find((o) => o._target === body);
  assert.ok(bodyMo, 'mountObserver should observe document.body');
  const qsBefore = qsCalls;
  for (let i = 0; i < 20; i++) bodyMo._cb([]);
  assert.equal(qsCalls, qsBefore, 'mountObserver must debounce before running DOM querySelector');

  // 4) destroy() restores prior external resolver
  inst.destroy();
  assert.equal(win.__agPrismMetricsResolve, externalPrev, 'destroy() must restore prior __agPrismMetricsResolve');
});
