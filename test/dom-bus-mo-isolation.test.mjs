// 模块域单测：dom-bus 静默 discardMutations / 根属性 MO 隔离 / omni 悬停局部化 / host-i18n & swarm-i18n 剪枝负缓存 / thought-client IO 增量追踪
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const domBusMod = require(path.join(ROOT, 'src', 'runtime', 'dom-bus.js'));
const omniMod = require(path.join(ROOT, 'vendor', 'omni-viewer', 'omni-client.js'));

async function waitFor(predicate, timeoutMs = 2000, stepMs = 15) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  return Boolean(predicate());
}

function makeMockEl(tag = 'div', attrs = {}) {
  const attrMap = new Map(Object.entries(attrs));
  const listeners = new Map();
  const children = [];
  const el = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    id: attrs.id || '',
    className: attrs.class || '',
    hidden: false,
    isConnected: true,
    parentElement: null,
    parentNode: null,
    children,
    childNodes: children,
    dataset: {},
    classList: {
      add(...cs) {
        const s = new Set(String(el.className || '').split(/\s+/).filter(Boolean));
        for (const c of cs) if (c) s.add(c);
        el.className = [...s].join(' ');
        attrMap.set('class', el.className);
      },
      remove(...cs) {
        const s = new Set(String(el.className || '').split(/\s+/).filter(Boolean));
        for (const c of cs) s.delete(c);
        el.className = [...s].join(' ');
        attrMap.set('class', el.className);
      },
      contains(c) { return String(el.className || '').split(/\s+/).includes(c); },
    },
    style: {
      setProperty() {},
      removeProperty() {},
      getPropertyValue() { return ''; },
    },
    get textContent() {
      if (this._text !== undefined) return this._text;
      return children.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
    },
    set textContent(v) {
      children.length = 0;
      const s = String(v ?? '');
      if (s) {
        const tn = makeMockText(s);
        tn.parentElement = this;
        tn.parentNode = this;
        children.push(tn);
      }
    },
    get firstChild() { return children[0] || null; },
    get firstElementChild() { return children.find((c) => c.nodeType === 1) || null; },
    get childElementCount() { return children.filter((c) => c.nodeType === 1).length; },
    get nextSibling() {
      const p = this.parentElement;
      if (!p) return null;
      const idx = p.childNodes.indexOf(this);
      return idx >= 0 ? p.childNodes[idx + 1] || null : null;
    },
    get nextElementSibling() {
      const p = this.parentElement;
      if (!p) return null;
      const idx = p.childNodes.indexOf(this);
      for (let i = idx + 1; i < p.childNodes.length; i++) if (p.childNodes[i].nodeType === 1) return p.childNodes[i];
      return null;
    },
    get previousSibling() {
      const p = this.parentElement;
      if (!p) return null;
      const idx = p.childNodes.indexOf(this);
      return idx > 0 ? p.childNodes[idx - 1] || null : null;
    },
    get previousElementSibling() {
      const p = this.parentElement;
      if (!p) return null;
      const idx = p.childNodes.indexOf(this);
      for (let i = idx - 1; i >= 0; i--) if (p.childNodes[i].nodeType === 1) return p.childNodes[i];
      return null;
    },
    getAttribute(k) { return attrMap.has(k) ? attrMap.get(k) : null; },
    setAttribute(k, v) {
      attrMap.set(k, String(v));
      if (k === 'id') this.id = String(v);
      if (k === 'class') this.className = String(v);
    },
    hasAttribute(k) { return attrMap.has(k); },
    removeAttribute(k) { attrMap.delete(k); },
    appendChild(c) {
      if (!c) return c;
      if (c.parentNode) c.parentNode.removeChild?.(c);
      c.parentElement = this;
      c.parentNode = this;
      children.push(c);
      return c;
    },
    insertBefore(c, ref) {
      if (!c) return c;
      if (c.parentNode) c.parentNode.removeChild?.(c);
      c.parentElement = this;
      c.parentNode = this;
      const idx = ref ? children.indexOf(ref) : -1;
      if (idx >= 0) children.splice(idx, 0, c);
      else children.push(c);
      return c;
    },
    removeChild(c) {
      const i = children.indexOf(c);
      if (i >= 0) { children.splice(i, 1); c.parentElement = c.parentNode = null; }
      return c;
    },
    remove() { if (this.parentNode) this.parentNode.removeChild?.(this); },
    contains(other) {
      let cur = other;
      while (cur) { if (cur === this) return true; cur = cur.parentElement || cur.parentNode; }
      return false;
    },
    matches(sel) {
      const matchOne = (s) => {
        let rest = s.trim();
        if (!rest) return false;
        const attrsRe = /\[([^\]=]+)(?:="([^"]*)")?\]/g;
        let m;
        while ((m = attrsRe.exec(rest))) {
          const [, k, v] = m;
          if (!this.hasAttribute(k)) return false;
          if (v !== undefined && this.getAttribute(k) !== v) return false;
        }
        rest = rest.replace(attrsRe, '');
        if (!rest) return true;
        const cls = String(this.className || '').split(/\s+/).filter(Boolean);
        for (const part of rest.match(/#[a-z0-9_-]+|\.[a-z0-9_-]+|^[a-z0-9_-]+/gi) || []) {
          if (part.startsWith('#')) { if (this.id !== part.slice(1)) return false; }
          else if (part.startsWith('.')) { if (!cls.includes(part.slice(1))) return false; }
          else if (this.tagName !== part.toUpperCase()) return false;
        }
        return true;
      };
      return sel.split(',').map((x) => x.trim()).filter(Boolean).some(matchOne);
    },
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.childNodes) {
          if (c.nodeType === 1) {
            if (c.matches(sel)) out.push(c);
            walk(c);
          }
        }
      };
      walk(this);
      return out;
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    addEventListener(type, fn, opts) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push({ fn, opts });
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type);
      if (!arr) return;
      const idx = arr.findIndex((x) => x.fn === fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchEvent(ev) {
      const e = { target: this, preventDefault() {}, stopPropagation() {}, ...ev };
      for (const rec of [...(listeners.get(e.type) || [])]) rec.fn(e);
      if (e.bubbles) {
        if (this.parentElement) this.parentElement.dispatchEvent(e);
        else if (this._doc) this._doc.dispatchEvent(e);
      }
      return true;
    },
    getBoundingClientRect() {
      return this._rect || { left: 0, top: 40, right: 600, bottom: 160, width: 600, height: 120 };
    },
  };
  return el;
}

function makeMockText(val) {
  return {
    nodeType: 3,
    nodeValue: String(val ?? ''),
    isConnected: true,
    parentElement: null,
    parentNode: null,
    get nextSibling() {
      const p = this.parentElement;
      if (!p) return null;
      const i = p.childNodes.indexOf(this);
      return i >= 0 ? p.childNodes[i + 1] || null : null;
    },
    get previousSibling() {
      const p = this.parentElement;
      if (!p) return null;
      const i = p.childNodes.indexOf(this);
      return i > 0 ? p.childNodes[i - 1] || null : null;
    },
  };
}

function createEnv() {
  const html = makeMockEl('html');
  const head = makeMockEl('head');
  const body = makeMockEl('body');
  html.appendChild(head);
  html.appendChild(body);
  const mos = [];
  const ios = [];
  const docListeners = [];
  const winListeners = [];

  class MockMO {
    constructor(cb) {
      this.cb = cb;
      this.connected = false;
      this.target = null;
      this.opts = null;
      this.pending = [];
      mos.push(this);
    }
    observe(target, opts) {
      this.connected = true;
      this.target = target;
      this.opts = opts;
    }
    disconnect() {
      this.connected = false;
      this.pending.length = 0;
    }
    takeRecords() {
      return this.pending.splice(0, this.pending.length);
    }
    emit(recs) {
      if (this.connected) this.cb(recs);
    }
  }

  class MockIO {
    constructor(cb, opts) {
      this.cb = cb;
      this.opts = opts || {};
      this.observed = new Set();
      this.connected = true;
      ios.push(this);
    }
    observe(el) { this.observed.add(el); }
    unobserve(el) { this.observed.delete(el); }
    disconnect() { this.connected = false; this.observed.clear(); }
    emit(entries) { if (this.connected) this.cb(entries); }
  }

  const doc = {
    documentElement: html,
    head,
    body,
    hidden: false,
    readyState: 'complete',
    createElement: (tag, attrs) => { const e = makeMockEl(tag, attrs); e._doc = doc; return e; },
    createDocumentFragment: () => { const f = makeMockEl('fragment'); f.nodeType = 11; f._doc = doc; return f; },
    createTextNode: (txt) => makeMockText(txt),
    getElementById: (id) => html.querySelector(`#${id}`),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener(type, fn, opts) { docListeners.push({ type, fn, opts, active: true }); },
    removeEventListener(type, fn) {
      const rec = docListeners.find((x) => x.active && x.type === type && x.fn === fn);
      if (rec) rec.active = false;
    },
    dispatchEvent(ev) {
      for (const rec of [...docListeners]) if (rec.active && rec.type === ev.type) rec.fn(ev);
    },
  };
  html._doc = doc; head._doc = doc; body._doc = doc;

  const win = {
    document: doc,
    location: { protocol: 'http:', hostname: '127.0.0.1', href: 'http://127.0.0.1:4000/swarm', pathname: '/swarm' },
    innerWidth: 1440,
    innerHeight: 900,
    MutationObserver: MockMO,
    IntersectionObserver: MockIO,
    addEventListener(type, fn, opts) { winListeners.push({ type, fn, opts, active: true }); },
    removeEventListener(type, fn) {
      const rec = winListeners.find((x) => x.active && x.type === type && x.fn === fn);
      if (rec) rec.active = false;
    },
    dispatchEvent(ev) {
      for (const rec of [...winListeners]) if (rec.active && rec.type === ev.type) rec.fn(ev);
    },
  };
  doc.defaultView = win;
  return { html, head, body, doc, win, mos, ios, docListeners, winListeners };
}

test('dom-bus: silent discardMutations() drops records with 0 broadcast, rootAttrMo isolates subtree:false, and perfBusy is pure in-memory', async () => {
  const { html, body, doc, win, mos } = createEnv();
  const bus = domBusMod.createInstance(doc, win);

  const subTreeHits = [];
  const rootAttrHits = [];
  const bodyAttrHits = [];

  const uTree = bus.subscribe('sub-tree', (m) => subTreeHits.push(m), {
    priority: 'high',
    observeOptions: { childList: true, subtree: true },
  });
  const uAttr = bus.subscribe('sub-root-attr', (m) => rootAttrHits.push(m), {
    priority: 'high',
    observeOptions: { childList: false, subtree: false, attributes: true, attributeFilter: ['data-ag-cs-win-blur'] },
  });
  const uBody = bus.subscribe('home-ripple-root', (m) => bodyAttrHits.push(m), {
    priority: 'high',
    observeBody: true,
    observeOptions: { childList: false, subtree: false, attributes: true, attributeFilter: ['data-ag-cs-win-blur', 'data-has-browser-hole'] },
  });

  const active = mos.filter((m) => m.connected);
  const rootMo = active.find((m) => m.opts.subtree === true);
  const rootAttrMo = active.find((m) => m.opts.subtree === false && m.target === html);
  const bodyAttrMo = active.find((m) => m.opts.subtree === false && m.target === body);

  assert.ok(rootMo, 'Global subtree rootMo must exist');
  assert.equal(Boolean(rootMo.opts.attributes), false, 'Global subtree rootMo must NOT be polluted by root-attribute subscribers');
  assert.ok(rootAttrMo && rootAttrMo.opts.childList === false && rootAttrMo.opts.attributes === true, 'rootAttrMo must observe <html> with subtree:false');
  assert.ok(bodyAttrMo && bodyAttrMo.opts.childList === false && bodyAttrMo.opts.attributes === true, 'bodyAttrMo must observe <body> with subtree:false');

  // 1) Silent discardMutations() consumes ONLY slots[0] (rootMo) with ZERO dispatch,
  //    while preserving slots[1] (rootAttrMo <html>) and slots[2] (bodyAttrMo <body>) records
  rootMo.pending.push({ type: 'childList', target: body });
  html.setAttribute('data-ag-cs-win-blur', '1');
  rootAttrMo.pending.push({ type: 'attributes', target: html, attributeName: 'data-ag-cs-win-blur' });
  body.setAttribute('data-has-browser-hole', '1');
  bodyAttrMo.pending.push({ type: 'attributes', target: body, attributeName: 'data-has-browser-hole' });
  const discarded = bus.discardMutations();
  assert.equal(discarded.length, 1, 'discardMutations() must ONLY drain slots[0] (rootMo)');
  assert.equal(subTreeHits.length, 0, 'discardMutations() must NEVER broadcast to subtree subscribers');
  assert.equal(rootAttrMo.pending.length, 1, 'discardMutations() must preserve slots[1] (<html> rootAttrMo) pending records');
  assert.equal(bodyAttrMo.pending.length, 1, 'discardMutations() must preserve slots[2] (<body> bodyAttrMo) pending records');
  assert.equal(bus.discardMutations().length, 0);

  // Preserved rootAttrMo & bodyAttrMo records deliver normally to external root-attr subscribers
  rootAttrMo.emit(rootAttrMo.takeRecords());
  bodyAttrMo.emit(bodyAttrMo.takeRecords());
  assert.equal(subTreeHits.length, 0, 'rootMo must stay silent after root-attr delivery');
  assert.equal(rootAttrHits.length, 1, '<html> root-attr subscriber must receive preserved data-ag-cs-win-blur="1" record');
  assert.equal(rootAttrHits[0][0].target.getAttribute('data-ag-cs-win-blur'), '1');
  assert.equal(bodyAttrHits.length, 2, 'observeBody subscriber must receive preserved <html> and <body> attr records');

  // 2) Legacy drainMutations() continues dispatching records per channel
  subTreeHits.length = 0; rootAttrHits.length = 0; bodyAttrHits.length = 0;
  rootMo.pending.push({ type: 'childList', target: body });
  rootAttrMo.pending.push({ type: 'attributes', target: html, attributeName: 'data-ag-cs-win-blur' });
  bodyAttrMo.pending.push({ type: 'attributes', target: body, attributeName: 'data-has-browser-hole' });
  const drained = bus.drainMutations();
  assert.equal(drained.length, 3);
  assert.equal(subTreeHits.length, 1);
  assert.equal(rootAttrHits.length, 1, 'html-only subscriber must receive html attr and NOT body attr');
  assert.equal(bodyAttrHits.length, 2, 'observeBody subscriber receives both html and body attrs');

  // 3) Pure in-memory perfBusy never mutates html[data-ag-perf-busy]
  bus.bumpScrollBusy(60);
  assert.equal(bus.isBusy(), true);
  assert.equal(bus.isPerfBusy(), true);
  assert.equal(html.hasAttribute('data-ag-perf-busy'), false);
  await waitFor(() => !bus.isPerfBusy(), 1000, 15);
  assert.equal(bus.isPerfBusy(), false);
  assert.equal(html.hasAttribute('data-ag-perf-busy'), false);

  bus.setStreaming(true);
  assert.equal(bus.isPerfBusy(), true);
  assert.equal(html.hasAttribute('data-ag-perf-busy'), false);
  bus.setStreaming(false);
  assert.equal(bus.isPerfBusy(), false);

  // 4) Static check: home-ripple-host.js subscribes home-ripple-root with subtree: false
  const rippleSrc = fs.readFileSync(path.join(ROOT, 'home-ripple-host.js'), 'utf8');
  assert.match(rippleSrc, /home-ripple-root[\s\S]{0,280}subtree:\s*false/, 'home-ripple-host.js must subscribe home-ripple-root with subtree: false');

  uTree(); uAttr(); uBody();
  assert.equal(mos.filter((m) => m.connected).length, 0, 'All MOs disconnect when subscribers drop to 0');
  bus.dispose(doc, win);
});

test('omni-client: hover token cursor scopes to local hit element and never writes data-ag-omni-hover-token onto <html>', () => {
  const { html, doc, win } = createEnv();
  const makeHl = () => {
    const s = new Set();
    return s;
  };
  win.CSS = { highlights: new Map() };
  win.Highlight = class MockHighlight extends Set {};
  doc.createRange = () => ({
    setStart(n, o) { this.startContainer = n; this.startOffset = o; },
    setEnd(n, o) { this.endContainer = n; this.endOffset = o; },
    getClientRects() { return [{ left: 0, top: 0, right: 400, bottom: 30 }]; },
  });

  let caretNode = null;
  let caretOffset = 0;
  doc.caretPositionFromPoint = () => (caretNode ? { offsetNode: caretNode, offset: caretOffset } : null);

  const resp = doc.createElement('div', { 'data-testid': 'planner-response-text' });
  const p1 = doc.createElement('p');
  const t1 = doc.createTextNode('Visit https://example.com/one now');
  p1.appendChild(t1);
  const p2 = doc.createElement('p');
  const t2 = doc.createTextNode('Visit https://example.com/two now');
  p2.appendChild(t2);
  resp.appendChild(p1);
  resp.appendChild(p2);
  doc.body.appendChild(resp);

  const client = omniMod.createOmniClient({ window: win, document: doc });
  client.sync({ omniModule: 'on', linkTarget: 'builtin' });

  const styleEl = doc.getElementById('ag-prism-omni-css');
  assert.ok(styleEl, 'Omni CSS style element must mount');
  assert.equal(styleEl.textContent.includes('html[data-ag-omni-hover-token'), false, 'OMNI_CSS must not use html[data-ag-omni-hover-token] root selector');
  assert.ok(styleEl.textContent.includes('[data-ag-omni-hover-token="1"]{cursor:pointer}'));

  // Hover p1 -> only p1 gets attribute, <html> untouched
  caretNode = t1; caretOffset = 12;
  p1.dispatchEvent({ type: 'mousemove', bubbles: true, clientX: 50, clientY: 12 });
  assert.equal(p1.getAttribute('data-ag-omni-hover-token'), '1');
  assert.equal(html.hasAttribute('data-ag-omni-hover-token'), false);

  // Move directly to p2 -> p1 cleared, p2 marked, <html> still untouched
  caretNode = t2; caretOffset = 12;
  p2.dispatchEvent({ type: 'mousemove', bubbles: true, clientX: 50, clientY: 12 });
  assert.equal(p1.hasAttribute('data-ag-omni-hover-token'), false);
  assert.equal(p2.getAttribute('data-ag-omni-hover-token'), '1');
  assert.equal(html.hasAttribute('data-ag-omni-hover-token'), false);

  // Destroy clears local element attribute
  client.destroy();
  assert.equal(p2.hasAttribute('data-ag-omni-hover-token'), false);
  assert.equal(html.hasAttribute('data-ag-omni-hover-token'), false);
});
