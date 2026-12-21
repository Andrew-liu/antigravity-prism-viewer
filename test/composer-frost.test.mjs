import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const frostMod = require(path.join(ROOT, 'src', 'runtime', 'composer-frost.js'));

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
    parentNode: null,
    parentElement: null,
    isConnected: false,
    children,
    style: {
      _props: new Map(),
      setProperty(k, v) { this._props.set(k, String(v)); },
      getPropertyValue(k) { return this._props.get(k) || ''; },
    },
    setAttribute(k, v) {
      const val = String(v);
      attrs.set(k, val);
      if (k === 'class') el.className = val;
      if (k === 'id') el.id = val;
    },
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
    dispatch(ev, payload) {
      for (const fn of listeners.get(ev) || []) fn(payload);
    },
    getBoundingClientRect() { return { left: 100, top: 600, width: 720, height: 96 }; },
    closest(sel) {
      let cur = el;
      const cls = sel.startsWith('.') ? sel.slice(1) : null;
      while (cur) {
        if (cls && String(cur.className || '').split(/\s+/).includes(cls)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    getContext() {
      return {
        setTransform() {},
        clearRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        stroke() {},
        arc() {},
        fill() {},
        fillRect() {},
        createRadialGradient() { return { addColorStop() {} }; },
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
      };
    },
    querySelectorAll(sel) {
      const out = [];
      const parts = sel.split(',').map((s) => s.trim());
      const matchOne = (node, s) => {
        if (s.startsWith(':scope > ')) s = s.slice(9).trim();
        if (s.startsWith('.')) return node.className.split(/\s+/).includes(s.slice(1));
        if (s.startsWith('#')) return node.id === s.slice(1);
        if (s.startsWith('[') && s.endsWith(']')) {
          const inner = s.slice(1, -1);
          const eq = inner.indexOf('=');
          if (eq < 0) return node.hasAttribute(inner);
          const k = inner.slice(0, eq);
          const v = inner.slice(eq + 1).replace(/^"|"$/g, '');
          return node.getAttribute(k) === v;
        }
        if (s.includes(' ')) {
          const segs = s.split(/\s+/);
          return matchOne(node, segs[segs.length - 1]);
        }
        return node.tagName === s.toUpperCase();
      };
      const walk = (n) => {
        for (const c of n.children || []) {
          if (parts.some((p) => matchOne(c, p))) out.push(c);
          walk(c);
        }
      };
      walk(el);
      return out;
    },
    querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
  };
  return el;
}

test('composer-frost restores native holiday-frost-overlay without duplicating and draws 0fps fallback when absent', () => {
  const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.ok(styleCss.includes('& .surface-composer-card{z-index:auto!important}'), 'surface-composer-card must stay unsealed');
  assert.ok(
    styleCss.includes('html[data-ag-cs-style][data-ag-cs-frost="on"]{& .surface-composer-card>[data-testid="holiday-frost-overlay"],& .surface-composer-card>.ag-cs-frost-overlay{z-index:1!important'),
    'style.css must lift native holiday-frost-overlay to z-index 1 when composerFrost is on'
  );
  assert.ok(
    styleCss.includes('html[data-ag-cs-style][data-ag-cs-frost="off"] .surface-composer-card>:is([data-testid="holiday-frost-overlay"],.ag-cs-frost-overlay){display:none!important}'),
    'style.css must hide frost overlays when composerFrost is off'
  );

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;

  const html = makeMiniEl('html');
  html.setAttribute('data-ag-cs-theme', 'dark');
  const body = makeMiniEl('body');
  const inputBox = makeMiniEl('div');
  inputBox.setAttribute('data-testid', 'agent-input-box');
  const outerComposer = makeMiniEl('div');
  outerComposer.className = 'surface-composer';
  const topBar = makeMiniEl('div');
  topBar.setAttribute('data-testid', 'input-box-bottom-toolbar');
  topBar.textContent = 'This Computer';
  const card = makeMiniEl('div');
  card.className = 'surface-composer-card';
  outerComposer.appendChild(topBar);
  outerComposer.appendChild(card);
  inputBox.appendChild(outerComposer);
  body.appendChild(inputBox);
  html.appendChild(body);

  const doc = {
    documentElement: html,
    body,
    hidden: false,
    createElement: (t) => makeMiniEl(t),
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    querySelector: (sel) => html.querySelector(sel),
  };
  globalThis.document = doc;
  globalThis.window = {
    document: doc,
    devicePixelRatio: 2,
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    // 1. Without native frost overlay -> draws deterministic static 0fps fallback canvas
    const ctl = frostMod.createComposerFrostController({ composerFrost: 'on' });
    assert.equal(ctl.getDebugState().enabled, true);
    assert.equal(ctl.getDebugState().fallbackCount, 1);
    const fb = card.querySelector('.' + frostMod.FROST_CLASS);
    assert.ok(fb && fb.width > 0 && fb.height > 0);
    assert.equal(fb.getAttribute('data-ag-frost-sig'), '720x96:D');

    // 2. Theme switch to light updates signature
    html.setAttribute('data-ag-cs-theme', 'light');
    ctl.sync({ composerFrost: 'on' });
    assert.equal(fb.getAttribute('data-ag-frost-sig'), '720x96:L');

    // 3. When native [data-testid="holiday-frost-overlay"] with non-empty canvas exists -> removes fallback (0 duplication)
    const nativeOv = makeMiniEl('div');
    nativeOv.setAttribute('data-testid', 'holiday-frost-overlay');
    const nativeCv = makeMiniEl('canvas');
    nativeCv.width = 766;
    nativeCv.height = 97;
    nativeOv.appendChild(nativeCv);
    card.appendChild(nativeOv);
    ctl.sync({ composerFrost: 'on' });
    assert.equal(frostMod.hasActiveNativeFrost(card), true);
    assert.equal(ctl.getDebugState().fallbackCount, 0);

    // 4. Turning composerFrost off keeps fallback removed and destroys cleanly
    nativeOv.remove();
    ctl.sync({ composerFrost: 'off' });
    assert.equal(ctl.getDebugState().enabled, false);
    assert.equal(ctl.getDebugState().fallbackCount, 0);

    ctl.destroy();
    assert.equal(ctl.isDestroyed(), true);
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

test('Channel 18 composerFrost compiles within budget, returns 0 B when off, and retires Santa/Snow config and legacy DOM', () => {
  assert.equal('christmasModule' in cdp.DEFAULT_CONFIG, false, 'christmasModule must be removed from DEFAULT_CONFIG');
  assert.equal('christmasCountdown' in cdp.DEFAULT_CONFIG, false, 'christmasCountdown must be removed from DEFAULT_CONFIG');
  assert.equal(cdp.findChannel('christmas'), null, 'Legacy christmas channel ID must be retired');

  const ch = cdp.findChannel('composerFrost');
  assert.ok(ch, 'Channel 18 composerFrost must be registered in CHANNEL_REGISTRY');
  assert.equal(ch.channelNumber, 18);
  assert.equal(ch.shouldEnable({ ...cdp.DEFAULT_CONFIG, composerFrost: 'off' }), false);
  assert.equal(ch.build({ ...cdp.DEFAULT_CONFIG, composerFrost: 'off' }, { noDiskCache: true }), '');
  assert.equal(ch.shouldEnable({ ...cdp.DEFAULT_CONFIG, composerFrost: 'on' }), true);

  const expr = ch.build({ ...cdp.DEFAULT_CONFIG, composerFrost: 'on' }, { noDiskCache: true });
  const bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(bytes > 0 && bytes <= ch.budgetBytes, `Channel 18 size ${bytes}B must be within ${ch.budgetBytes}B`);
  assert.equal(expr.includes('ag-santa-snow-canvas'), true, 'Channel 18 must purge legacy snow canvas on upgrade');

  // Verify legacy Santa/Snow global & DOM nodes are destroyed when Channel 18 mounts
  const html = makeMiniEl('html');
  html.setAttribute('data-ag-prism-christmas', 'on');
  const head = makeMiniEl('head');
  const oldCss = makeMiniEl('style');
  oldCss.setAttribute('id', 'ag-prism-christmas-css');
  head.appendChild(oldCss);
  const body = makeMiniEl('body');
  const oldSnow = makeMiniEl('canvas');
  oldSnow.setAttribute('class', 'ag-santa-snow-canvas');
  const oldSanta = makeMiniEl('div');
  oldSanta.setAttribute('class', 'ag-santa-root');
  body.appendChild(oldSnow);
  body.appendChild(oldSanta);
  html.appendChild(head);
  html.appendChild(body);

  let legacyDestroyed = false;
  const doc = {
    readyState: 'complete',
    title: 'Antigravity',
    documentElement: html,
    head,
    body,
    getElementById: (id) => html.querySelector('#' + id),
    createElement: (t) => makeMiniEl(t),
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    querySelector: (sel) => html.querySelector(sel),
  };
  const sandbox = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/workbench.html' },
    __agPrismChristmas: { destroy() { legacyDestroyed = true; } },
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;
  sandbox.globalThis = sandbox;

  const res = vm.runInNewContext(expr, sandbox);
  try {
    assert.equal(res?.ok, true);
    assert.equal(legacyDestroyed, true, 'Legacy __agPrismChristmas controller must be destroyed on upgrade');
    assert.equal(body.querySelector('.ag-santa-snow-canvas'), null, 'Legacy snow canvas must be removed');
    assert.equal(body.querySelector('.ag-santa-root'), null, 'Legacy Santa root must be removed');
    assert.equal(head.querySelector('#ag-prism-christmas-css'), null, 'Legacy christmas CSS must be removed');
    assert.equal(html.hasAttribute('data-ag-prism-christmas'), false, 'Legacy html attr must be cleared');
  } finally {
    sandbox.__agPrismComposerFrost?.destroy?.();
  }
});
