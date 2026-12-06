import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const xmasMod = require(path.join(ROOT, 'src', 'runtime', 'christmas-santa.js'));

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
    getContext() {
      return {
        setTransform() {},
        clearRect() {},
        beginPath() {},
        arc() {},
        fill() {},
        fillStyle: '',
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

test('christmas countdown calculates days accurately across 3 locales and year rollover', () => {
  const dec6 = new Date(2026, 11, 6, 13, 0, 0);
  const en = xmasMod.getChristmasCountdown(dec6, 'en');
  assert.equal(en.days, 19);
  assert.equal(en.numberText, '19');
  assert.equal(en.labelText, 'DAYS TO CHRISTMAS');
  assert.equal(/[\u4e00-\u9fff]/.test(en.labelText), false, 'en countdown must have 0 CJK chars');

  const zhCn = xmasMod.getChristmasCountdown(dec6, 'zh-CN');
  assert.equal(zhCn.days, 19);
  assert.equal(zhCn.labelText, '天后圣诞节');

  const zhTw = xmasMod.getChristmasCountdown(dec6, 'zh-TW');
  assert.equal(zhTw.days, 19);
  assert.equal(zhTw.labelText, '天後聖誕節');

  const dec25 = new Date(2026, 11, 25, 10, 0, 0);
  const dayOf = xmasMod.getChristmasCountdown(dec25, 'en');
  assert.equal(dayOf.isChristmas, true);
  assert.equal(dayOf.numberText, '★');
  assert.equal(dayOf.labelText, 'MERRY CHRISTMAS!');

  const dec26 = new Date(2026, 11, 26, 10, 0, 0);
  assert.equal(xmasMod.getChristmasCountdown(dec26, 'en').days, 364);
});

test('christmas DOM places countdown sign far left (#1) and Santa second from left (#2), obeys ASCII CSS and 0fps sleep', () => {
  assert.equal(/[^\x00-\x7F]/.test(xmasMod.CHRISTMAS_CSS), false, 'CHRISTMAS_CSS must be 100% ASCII');
  assert.equal(/:has\s*\(/.test(xmasMod.CHRISTMAS_CSS), false, 'CHRISTMAS_CSS must have 0 :has()');

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;

  const html = makeMiniEl('html');
  const head = makeMiniEl('head');
  const body = makeMiniEl('body');
  const inputBox = makeMiniEl('div');
  inputBox.setAttribute('data-testid', 'agent-input-box');
  const card = makeMiniEl('div');
  card.className = 'surface-composer-card';
  inputBox.appendChild(card);
  body.appendChild(inputBox);
  html.appendChild(head);
  html.appendChild(body);

  const rafs = new Map();
  let nextRaf = 1;
  globalThis.requestAnimationFrame = (cb) => {
    const id = nextRaf++;
    rafs.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => { rafs.delete(id); };

  const doc = {
    documentElement: html,
    head,
    body,
    hidden: false,
    visibilityState: 'visible',
    createElement: (t) => makeMiniEl(t),
    createElementNS: (_ns, t) => makeMiniEl(t),
    getElementById: (id) => html.querySelector('#' + id),
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    querySelector: (sel) => html.querySelector(sel),
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.document = doc;
  globalThis.window = {
    document: doc,
    innerWidth: 1440,
    innerHeight: 900,
    devicePixelRatio: 2,
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    const ctl = xmasMod.createChristmasController({ christmasModule: 'on', language: 'zh-CN', motionLevel: 'ultra' });
    const st1 = ctl.getDebugState();
    assert.equal(st1.mode, 'on');
    assert.equal(st1.rootCount, 1);
    assert.equal(st1.snowRunning, true);
    assert.equal(st1.flakeCount, 72);

    const roofRoot = card.querySelector('.ag-santa-root');
    assert.ok(roofRoot, 'Santa roof root must mount inside .surface-composer-card');
    const stage = roofRoot.querySelector('.ag-santa-stage');
    const slots = stage.children.filter((c) => c.hasAttribute('data-santa-slot')).map((c) => c.getAttribute('data-santa-slot'));
    assert.deepEqual(slots, ['countdown', 'santa'], 'Countdown sign must be far left (#1) and Santa must be second from left (#2)');

    // Clicking Santa triggers celebrate state
    const santaSvg = stage.querySelector('[data-santa-slot="santa"]');
    santaSvg.dispatch('click', { stopPropagation() {} });
    assert.equal(roofRoot.getAttribute('data-state'), 'celebrate');

    // no-snow keeps roof Santa + sign but stops and removes snow canvas
    ctl.sync({ christmasModule: 'no-snow' });
    assert.equal(ctl.getDebugState().snowRunning, false);
    assert.equal(body.querySelector('.ag-santa-snow-canvas'), null);
    assert.equal(card.querySelectorAll('.ag-santa-root').length, 1);

    // motionLevel='off' enforces strict 0fps sleep even in 'on' mode
    ctl.sync({ christmasModule: 'on', motionLevel: 'off' });
    assert.equal(ctl.getDebugState().snowRunning, false);

    // destroy cleans up everything cleanly
    ctl.destroy();
    assert.equal(ctl.isDestroyed(), true);
    assert.equal(card.querySelector('.ag-santa-root'), null);
    assert.equal(body.querySelector('.ag-santa-snow-canvas'), null);
    assert.equal(head.querySelector('#ag-prism-christmas-css'), null);
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
  }
});

test('Channel 18 christmas compiles within budget when enabled and returns 0 B when off', () => {
  const ch = cdp.findChannel('christmas');
  assert.ok(ch, 'Channel 18 christmas must be registered in CHANNEL_REGISTRY');
  assert.equal(ch.channelNumber, 18);
  assert.equal(ch.shouldEnable({ ...cdp.DEFAULT_CONFIG, christmasModule: 'off' }), false);
  assert.equal(ch.build({ ...cdp.DEFAULT_CONFIG, christmasModule: 'off' }, { noDiskCache: true }), '');
  const expr = ch.build({ ...cdp.DEFAULT_CONFIG, christmasModule: 'on' }, { noDiskCache: true });
  const bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(bytes > 0 && bytes <= ch.budgetBytes, `Channel 18 size ${bytes}B must be within ${ch.budgetBytes}B`);
});
