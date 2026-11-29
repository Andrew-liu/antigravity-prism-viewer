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
