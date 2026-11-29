import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function createSettingsMockEnv() {
  function matchTok(el, sel) {
    let rest = sel.trim();
    if (!rest || rest.includes(' ') || rest.includes('>')) return false;
    const tagM = rest.match(/^[a-zA-Z0-9-]+/);
    if (tagM) {
      if (el.tagName !== tagM[0].toUpperCase()) return false;
      rest = rest.slice(tagM[0].length);
    }
    for (const m of rest.matchAll(/#([a-zA-Z0-9_-]+)/g)) {
      if (el.getAttribute('id') !== m[1]) return false;
    }
    for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      const cls = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean);
      if (!cls.includes(m[1])) return false;
    }
    for (const m of rest.matchAll(/\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]\s]+)["']?)?\]/g)) {
      if (!el.hasAttribute(m[1])) return false;
      if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
    }
    return true;
  }
  function matchesSel(el, selector) {
    return String(selector).split(',').some((p) => matchTok(el, p.trim()));
  }
  function walk(root, cb) {
    for (const c of root.children || []) {
      cb(c);
      walk(c, cb);
    }
  }
  function mkNode(tag) {
    const attrs = new Map();
    const listeners = new Map();
    const styleProps = new Map();
    const style = {
      setProperty(k, v) { styleProps.set(k, String(v)); this[k] = String(v); },
      getPropertyValue(k) { return styleProps.get(k) || ''; },
      removeProperty(k) { styleProps.delete(k); delete this[k]; },
    };
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      children: [],
      parentNode: null,
      parentElement: null,
      isConnected: true,
      textContent: '',
      hidden: false,
      style,
      get id() { return attrs.get('id') || ''; },
      set id(v) { if (v) attrs.set('id', String(v)); else attrs.delete('id'); },
      get className() { return attrs.get('class') || ''; },
      set className(v) { attrs.set('class', String(v || '')); },
      get firstChild() { return el.children[0] || null; },
      setAttribute(k, v) { if (k === 'hidden') el.hidden = true; attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { if (k === 'hidden') el.hidden = false; attrs.delete(k); },
      appendChild(c) {
        if (c.parentNode) c.remove();
        c.parentNode = el;
        c.parentElement = el;
        el.children.push(c);
        return c;
      },
      insertBefore(c, ref) {
        if (!ref) return el.appendChild(c);
        const i = el.children.indexOf(ref);
        if (i < 0) return el.appendChild(c);
        if (c.parentNode) c.remove();
        c.parentNode = el;
        c.parentElement = el;
        el.children.splice(i, 0, c);
        return c;
      },
      removeChild(c) {
        const i = el.children.indexOf(c);
        if (i >= 0) {
          el.children.splice(i, 1);
          c.parentNode = c.parentElement = null;
        }
        return c;
      },
      remove() { if (el.parentNode) el.parentNode.removeChild(el); },
      getElementById(id) {
        let hit = null;
        walk(el, (n) => { if (!hit && n.getAttribute('id') === id) hit = n; });
        return hit;
      },
      querySelectorAll(sel) {
        const out = [];
        walk(el, (n) => { if (matchesSel(n, sel)) out.push(n); });
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      dispatchEvent(ev) {
        for (const fn of [...(listeners.get(ev.type) || [])]) {
          fn({ stopPropagation() {}, preventDefault() {}, target: el, ...ev });
        }
        return true;
      },
    };
    return el;
  }

  const html = mkNode('html');
  const head = mkNode('head');
  const body = mkNode('body');
  html.appendChild(head);
  html.appendChild(body);
  const doc = {
    hidden: false,
    documentElement: html,
    head,
    body,
    createElement: (t) => mkNode(t),
    getElementById: (id) => html.getElementById(id),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
  };
  const win = { document: doc };
  return { html, body, doc, win };
}

test('W6-Footer-UX: telemetryQuotaMode schema contract, 3-locale i18n-ext-beta4 strings, and settings-ext-beta4 live switch', () => {
  const cdp = require(path.join(ROOT, 'cdp.js'));
  const i18nExt = require(path.join(ROOT, 'src', 'runtime', 'i18n-ext-beta4.js'));
  const settingsExt = require(path.join(ROOT, 'src', 'runtime', 'settings-ext-beta4.js'));

  assert.equal(cdp.DEFAULT_CONFIG.telemetryQuotaMode, 'compact');
  assert.equal(cdp.validateConfigEntry('telemetryQuotaMode', 'compact'), true);
  assert.equal(cdp.validateConfigEntry('telemetryQuotaMode', 'both'), true);
  assert.equal(cdp.validateConfigEntry('telemetryQuotaMode', 'invalid'), false);

  const CANONICAL_3 = ['zh-CN', 'zh-TW', 'en'];
  const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  for (const loc of CANONICAL_3) {
    const d = i18nExt.getStrings(loc);
    for (const k of ['setTelemetryQuotaModeTitle', 'setTelemetryQuotaModeDesc', 'optQuotaCompact', 'optQuotaBoth']) {
      assert.ok(typeof d[k] === 'string' && d[k].trim().length > 0, `i18n-ext-beta4[${loc}].${k} must be non-empty`);
      if (loc === 'en') assert.equal(CJK_RE.test(d[k]), false, `i18n-ext-beta4[${loc}].${k} leaked CJK: ${d[k]}`);
    }
  }

  const env = createSettingsMockEnv();
  const sec = env.doc.createElement('div');
  sec.setAttribute('data-body-built', '1');
  const modGroup = env.doc.createElement('div');
  const telRow = env.doc.createElement('div');
  telRow.setAttribute('data-ag-cs-row', 'telemetryModule');
  modGroup.appendChild(telRow);
  sec.appendChild(modGroup);
  env.body.appendChild(sec);

  let syncedCfg = null;
  env.win.__agPrismTelemetry = { sync(cfg) { syncedCfg = cfg; } };
  const saved = [];
  const cfgState = { telemetryModule: 'on', telemetryQuotaMode: 'compact' };
  settingsExt.sync(sec, {
    doc: env.doc,
    win: env.win,
    lang: 'zh-CN',
    ui: {},
    effVal: (k) => cfgState[k],
    saveSetting: (k, v) => { cfgState[k] = v; saved.push([k, v]); },
    runGuardedMut: (fn) => fn(),
  });

  const qmRow = sec.querySelector('[data-ag-cs-row="telemetryQuotaMode"]');
  assert.ok(qmRow, 'settings-ext-beta4 must mount telemetryQuotaMode row under telemetryModule');
  const bothBtn = qmRow.querySelector('button[data-ag-cs-ext-qmode="both"]');
  assert.ok(bothBtn);
  bothBtn.dispatchEvent({ type: 'click' });
  assert.deepEqual(saved, [['telemetryQuotaMode', 'both']]);
  assert.equal(env.html.getAttribute('data-ag-cs-telemetry-quota'), 'both');
  assert.equal(syncedCfg?.telemetryQuotaMode, 'both');
});
