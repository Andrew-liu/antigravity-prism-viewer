import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const xmasMod = require(path.join(ROOT, 'src', 'runtime', 'christmas-santa.js'));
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

test('christmas countdown calculates days accurately with crisp English label across locales and year rollover', () => {
  const dec6 = new Date(2026, 11, 6, 13, 0, 0);
  const en = xmasMod.getChristmasCountdown(dec6, 'en');
  assert.equal(en.days, 19);
  assert.equal(en.numberText, '19');
  assert.equal(en.labelText, 'TO CHRISTMAS');
  assert.equal(/[\u4e00-\u9fff]/.test(en.labelText), false, 'countdown label must be crisp English with 0 CJK chars');

  const zhCn = xmasMod.getChristmasCountdown(dec6, 'zh-CN');
  assert.equal(zhCn.days, 19);
  assert.equal(zhCn.labelText, 'TO CHRISTMAS');

  const zhTw = xmasMod.getChristmasCountdown(dec6, 'zh-TW');
  assert.equal(zhTw.days, 19);
  assert.equal(zhTw.labelText, 'TO CHRISTMAS');

  const dec25 = new Date(2026, 11, 25, 10, 0, 0);
  const dayOf = xmasMod.getChristmasCountdown(dec25, 'en');
  assert.equal(dayOf.isChristmas, true);
  assert.equal(dayOf.numberText, '★');
  assert.equal(dayOf.labelText, 'CHRISTMAS!');

  const dec26 = new Date(2026, 11, 26, 10, 0, 0);
  assert.equal(xmasMod.getChristmasCountdown(dec26, 'en').days, 364);
});

test('christmas DOM places countdown sign far left (#1) and Santa second from left (#2), obeys ASCII CSS and 0fps sleep', () => {
  assert.equal(/[^\x00-\x7F]/.test(xmasMod.CHRISTMAS_CSS), false, 'CHRISTMAS_CSS must be 100% ASCII');
  assert.equal(/:has\s*\(/.test(xmasMod.CHRISTMAS_CSS), false, 'CHRISTMAS_CSS must have 0 :has()');
  assert.equal(/steps\s*\(/.test(xmasMod.CHRISTMAS_CSS), false, 'CHRISTMAS_CSS must use smooth GPU transforms (0 low-fps steps())');

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;

  const html = makeMiniEl('html');
  const head = makeMiniEl('head');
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

    const roofRoot = outerComposer.querySelector('.ag-santa-root');
    assert.ok(roofRoot, 'Santa roof root must mount on outer .surface-composer above top workspace/branch bar');
    assert.equal(roofRoot.parentElement, outerComposer, 'Must mount on .surface-composer (not .surface-composer-card) so top bar is never covered');
    const stage = roofRoot.querySelector('.ag-santa-stage');
    const slots = stage.children.filter((c) => c.hasAttribute('data-santa-slot')).map((c) => c.getAttribute('data-santa-slot'));
    assert.deepEqual(slots, ['countdown', 'santa'], 'Countdown sign must be far left (#1) and Santa must be second from left (#2)');

    // Pixel-art Reindeer pulling Sleigh with Santa + articulated galloping legs + snow trail + clicking triggers celebrate state
    const santaSvg = stage.querySelector('[data-santa-slot="santa"]');
    assert.equal(santaSvg.getAttribute('shape-rendering'), 'crispEdges', 'Pixel sleigh must render with crispEdges');
    assert.ok(santaSvg.querySelector('.ag-santa-sleigh'), 'Must include pixel sleigh & Santa group');
    assert.ok(santaSvg.querySelector('.ag-santa-reins'), 'Must include pixel reins group');
    assert.ok(santaSvg.querySelector('.ag-santa-deer'), 'Must include pixel reindeer group');
    assert.equal(santaSvg.querySelectorAll('.ag-deer-leg').length, 4, 'Reindeer must have 4 articulated galloping pixel legs');
    assert.equal(santaSvg.querySelectorAll('.ag-sleigh-puff').length, 5, 'Must include 5 kicking-up snow trail puffs for in-place running illusion');
    assert.ok(santaSvg.querySelector('.ag-santa-nose'), 'Must include Rudolph glowing nose');
    santaSvg.dispatch('click', { stopPropagation() {} });
    assert.equal(roofRoot.getAttribute('data-state'), 'celebrate');

    // Independent countdown sign toggle keeps Santa + snow intact while hiding countdown sign
    assert.equal(roofRoot.getAttribute('data-countdown'), 'on');
    assert.equal(roofRoot.getAttribute('data-native-snow'), '0', 'Without native holiday-snow-overlay, fallback snowdrift is active');
    const nativeSnowOv = makeMiniEl('div');
    nativeSnowOv.setAttribute('data-testid', 'holiday-snow-overlay');
    const nativeSnowCv = makeMiniEl('canvas');
    nativeSnowCv.width = 800;
    nativeSnowCv.height = 124;
    nativeSnowOv.appendChild(nativeSnowCv);
    outerComposer.appendChild(nativeSnowOv);
    ctl.sync({ christmasModule: 'on' });
    assert.equal(roofRoot.getAttribute('data-native-snow'), '1', 'With active native holiday-snow-overlay, aligns onto native snow ridge and hides duplicate snowdrift');
    nativeSnowOv.remove();
    ctl.sync({ christmasModule: 'on' });
    assert.equal(roofRoot.getAttribute('data-native-snow'), '0');
    ctl.sync({ christmasCountdown: 'off' });
    assert.equal(roofRoot.getAttribute('data-countdown'), 'off');
    assert.equal(ctl.getDebugState().countdown, 'off');
    assert.equal(outerComposer.querySelectorAll('.ag-santa-root').length, 1);
    assert.equal(ctl.getDebugState().snowRunning, true);
    ctl.sync({ christmasCountdown: 'on' });
    assert.equal(roofRoot.getAttribute('data-countdown'), 'on');

    // no-snow keeps roof Santa + sign but stops and removes snow canvas
    ctl.sync({ christmasModule: 'no-snow' });
    assert.equal(ctl.getDebugState().snowRunning, false);
    assert.equal(body.querySelector('.ag-santa-snow-canvas'), null);
    assert.equal(outerComposer.querySelectorAll('.ag-santa-root').length, 1);

    // motionLevel='off' enforces strict 0fps sleep even in 'on' mode
    ctl.sync({ christmasModule: 'on', motionLevel: 'off' });
    assert.equal(ctl.getDebugState().snowRunning, false);

    // destroy cleans up everything cleanly
    ctl.destroy();
    assert.equal(ctl.isDestroyed(), true);
    assert.equal(outerComposer.querySelector('.ag-santa-root'), null);
    assert.equal(body.querySelector('.ag-santa-snow-canvas'), null);
    assert.equal(head.querySelector('#ag-prism-christmas-css'), null);
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
  }
});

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
    // 1. Without native frost overlay -> draws deterministic static fallback canvas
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

test('Channel 18 christmas compiles within budget for independent Santa/Frost toggles and returns 0 B when both off', () => {
  const ch = cdp.findChannel('christmas');
  assert.ok(ch, 'Channel 18 christmas must be registered in CHANNEL_REGISTRY');
  assert.equal(ch.channelNumber, 18);
  assert.equal(ch.shouldEnable({ ...cdp.DEFAULT_CONFIG, christmasModule: 'off', composerFrost: 'off' }), false);
  assert.equal(ch.build({ ...cdp.DEFAULT_CONFIG, christmasModule: 'off', composerFrost: 'off' }, { noDiskCache: true }), '');
  assert.equal(ch.shouldEnable({ ...cdp.DEFAULT_CONFIG, christmasModule: 'off', composerFrost: 'on' }), true);
  assert.equal(ch.shouldEnable({ ...cdp.DEFAULT_CONFIG, christmasModule: 'on', composerFrost: 'off' }), true);
  const expr = ch.build({ ...cdp.DEFAULT_CONFIG, christmasModule: 'on', composerFrost: 'on' }, { noDiskCache: true });
  const bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(bytes > 0 && bytes <= ch.budgetBytes, `Channel 18 size ${bytes}B must be within ${ch.budgetBytes}B`);
});
