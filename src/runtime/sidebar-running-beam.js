// Antigravity Prism Viewer — Channel 19: Sidebar Running Task Beam Effects
// Adapted from WhiteBr1ck/agy-powertools (MIT): sweep, pulse-inner, pulse-outside + waiting amber tone.
// Strictly 0 innerHTML / outerHTML / insertAdjacentHTML, 0 :has(), 100% ASCII CSS.
(function (root, factory) {
  const api = factory(root);
  if (root) root.__agPrismSidebarBeam = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__agPrismSidebarBeam = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const STYLE_ID = 'ag-prism-sb-beam-css';
  const LAYER_ATTR = 'data-ag-prism-sb-beam';
  const BEAM_STYLES = Object.freeze(['sweep', 'pulse-inner', 'pulse-outside']);
  const PALETTE_DEFS = Object.freeze({
    gemini: Object.freeze(['#4285F4', '#9B72CB', '#EB4335', '#FA8C33', '#FABC05', '#34A853']),
    aurora: Object.freeze(['#29E09E', '#26BDFA', '#7561FA', '#DB70FA']),
    colorful: Object.freeze(['#33D170', '#2E94F2', '#AD57F2', '#FA57A3', '#FA9E38']),
    neon: Object.freeze(['#00D6FA', '#4766FF', '#D133FA', '#FA3394']),
    accent: Object.freeze(['var(--primary,#4285F4)', 'color-mix(in srgb,var(--primary,#4285F4) 72%,white)', 'var(--primary,#4285F4)']),
  });
  const ROW_SEL = '[data-testid="conversation-row-sidebar"],.agy-sidebar-row';
  const STOP_TID_RE = /(?:cancel|stop|abort)[-_]?(?:button|btn|run|task|agent|cascade|invocation|generation)/i;
  const STOP_LBL_RE = /^(?:stop|cancel|abort)(?:\s|$)|(?:停止|取消|中止)/i;
  const WAIT_RE = /(?:waiting|needs[-_\s]?input|approval|confirm|pending[-_\s]?user|待确认|等待确认|待確認|等待確認)/i;
  const GUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

  function isBeamStyle(v) {
    return BEAM_STYLES.includes(String(v || ''));
  }

  function resolvePalette(v) {
    const k = String(v || 'gemini');
    return PALETTE_DEFS[k] ? k : 'gemini';
  }

  function expandStops(colors) {
    const list = Array.isArray(colors) && colors.length ? colors : PALETTE_DEFS.gemini;
    if (list.length === 1) return Array.from({ length: 6 }, () => list[0]);
    return Array.from({ length: 6 }, (_, i) => {
      const pos = (i * (list.length - 1)) / 5;
      const lo = Math.floor(pos);
      const hi = Math.min(list.length - 1, lo + 1);
      const frac = pos - lo;
      if (lo === hi || frac < 0.001) return list[lo];
      if (frac > 0.999) return list[hi];
      const hiPct = Math.round(frac * 100);
      return `color-mix(in srgb,${list[lo]} ${100 - hiPct}%,${list[hi]} ${hiPct}%)`;
    });
  }

  function buildCss() {
    const palRules = Object.entries(PALETTE_DEFS)
      .map(([k, cols]) => `html[data-ag-cs-run-pal="${k}"]{${expandStops(cols).map((c, i) => `--ag-sb-stop-${i}:${c}`).join(';')}}`)
      .join('\n');
    return `${palRules}
@keyframes ag-sb-sweep{0%{transform:translate3d(-56%,0,0);opacity:0}10%{opacity:1}90%{opacity:1}100%{transform:translate3d(104%,0,0);opacity:0}}
@keyframes ag-sb-hue{0%{filter:hue-rotate(0deg)}100%{filter:hue-rotate(360deg)}}
@keyframes ag-sb-p1{0%{transform:translate3d(-36%,-44%,0) scale(.78,.86);opacity:.08}24%{transform:translate3d(-8%,-46%,0) scale(1.2,1.1);opacity:.94}52%{transform:translate3d(26%,-40%,0) scale(.96,.94);opacity:.44}74%{transform:translate3d(12%,42%,0) scale(.76,.85);opacity:.06}100%{transform:translate3d(-36%,-44%,0) scale(.78,.86);opacity:.08}}
@keyframes ag-sb-p2{0%{transform:translate3d(38%,44%,0) scale(.76,.86);opacity:.07}28%{transform:translate3d(12%,46%,0) scale(1.22,1.12);opacity:.96}58%{transform:translate3d(-28%,42%,0) scale(1.02,.96);opacity:.48}80%{transform:translate3d(-12%,-42%,0) scale(.75,.85);opacity:.06}100%{transform:translate3d(38%,44%,0) scale(.76,.86);opacity:.07}}
@keyframes ag-sb-p3{0%{transform:translate3d(44%,-26%,0) scale(.78,.88);opacity:.06}22%{transform:translate3d(32%,-44%,0) scale(1.16,1.08);opacity:.92}46%{transform:translate3d(42%,32%,0) scale(.88,.94);opacity:.22}68%{transform:translate3d(-34%,44%,0) scale(1.18,1.1);opacity:.88}88%{transform:translate3d(-44%,-22%,0) scale(.8,.86);opacity:.12}100%{transform:translate3d(44%,-26%,0) scale(.78,.88);opacity:.06}}
[data-ag-sb-running="1"]{position:relative!important;isolation:isolate;border-radius:var(--ag-cs-r-md,8px)!important}
html[data-ag-cs-style] [data-ag-sb-running="1"][data-ag-cs-row-running="1"][data-selected="true"]{background-image:radial-gradient(58% 130% at 0% 50%,color-mix(in srgb,var(--ag-cs-accent) 13%,transparent),transparent 68%)!important;box-shadow:var(--_sy)!important}
html[data-ag-cs-style] [data-ag-sb-running="1"][data-ag-cs-row-running="1"][data-selected="true"]::before{content:none!important;display:none!important}
html[data-ag-cs-style] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-ag-sb-running="1"] [data-testid="status-loading-spinner"]{contain:none!important;display:grid!important;background:0 0!important;box-shadow:none!important;overflow:visible!important;border-radius:0!important}
html[data-ag-cs-style] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-ag-sb-running="1"] [data-testid="status-loading-spinner"]::before,html[data-ag-cs-style] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-ag-sb-running="1"] [data-testid="status-loading-spinner"]::after{content:none!important;display:none!important;animation:none!important}
html[data-ag-cs-style] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-ag-sb-running="1"] [data-testid="status-loading-spinner"] [data-agent-state-dot]:nth-child(n+1){display:block!important;width:4px!important;height:4px!important;min-width:4px!important;min-height:4px!important;border-radius:999px!important;background:currentColor!important;box-shadow:none!important;opacity:revert!important;animation:revert!important}
[data-ag-sb-running="1"][data-ag-sb-state="waiting"]{--ag-sb-stop-0:#D97706;--ag-sb-stop-1:#F59E0B;--ag-sb-stop-2:#FCD34D;--ag-sb-stop-3:#FCD34D;--ag-sb-stop-4:#F59E0B;--ag-sb-stop-5:#D97706}
.ag-sb-beam-layer{position:absolute;inset:0;border-radius:inherit;pointer-events:none;overflow:hidden;z-index:20}
.ag-sb-beam-glow{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none}
.ag-sb-beam-border{position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;overflow:hidden;background:transparent;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude}
.ag-sb-fade{position:absolute;inset:0;pointer-events:none;-webkit-mask-image:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.42) 5%,#000 13%,#000 87%,rgba(0,0,0,.42) 95%,transparent 100%);mask-image:linear-gradient(90deg,transparent 0%,rgba(0,0,0,.42) 5%,#000 13%,#000 87%,rgba(0,0,0,.42) 95%,transparent 100%)}
.ag-sb-slide{position:absolute;inset:0;pointer-events:none;transform:translate3d(22%,0,0);opacity:.88;will-change:transform,opacity;animation:ag-sb-sweep 2.8s linear infinite}
.ag-sb-plume,.ag-sb-edge{position:absolute;left:0;background:linear-gradient(90deg,transparent 0%,var(--ag-sb-stop-0,#4285F4) 12%,var(--ag-sb-stop-1,#9B72CB) 28%,var(--ag-sb-stop-2,#EB4335) 44%,var(--ag-sb-stop-3,#FA8C33) 60%,var(--ag-sb-stop-4,#FABC05) 76%,var(--ag-sb-stop-5,#34A853) 88%,transparent 100%)}
.ag-sb-plume{bottom:-9px;width:52%;min-width:96px;max-width:152px;height:18px;filter:blur(9px);opacity:.34}
.ag-sb-edge{bottom:-1.5px;width:56%;min-width:104px;max-width:160px;height:4px;filter:blur(.45px);opacity:.92}
html[data-ag-cs-theme="dark"] .ag-sb-plume{opacity:.5}
html[data-ag-cs-theme="dark"] .ag-sb-edge{opacity:.98}
.ag-sb-p1,.ag-sb-p2,.ag-sb-p3{display:none}
html:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"]) [data-ag-sb-running="1"] .ag-sb-slide{transform:none;opacity:1;animation:ag-sb-hue 10s linear infinite;will-change:filter}
html:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"])[data-ag-cs-run-pal="accent"] [data-ag-sb-running="1"] .ag-sb-slide,html:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"]) [data-ag-sb-running="1"][data-ag-sb-state="waiting"] .ag-sb-slide{animation:none;filter:none}
html:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"]) [data-ag-sb-running="1"] .ag-sb-beam-border{padding:1px}
html:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"]) [data-ag-sb-running="1"] .ag-sb-beam-border .ag-sb-fade{-webkit-mask-image:none;mask-image:none}
html:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"]) [data-ag-sb-running="1"] .ag-sb-edge{inset:0;width:auto;min-width:0;max-width:none;height:auto;background:none;filter:saturate(1.4) brightness(.9);opacity:.96}
html[data-ag-cs-theme="dark"]:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"]) [data-ag-sb-running="1"] .ag-sb-edge{filter:saturate(1.25) brightness(1.12);opacity:.98}
html:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"]) [data-ag-sb-running="1"] :is(.ag-sb-p1,.ag-sb-p2,.ag-sb-p3){display:block;position:absolute;inset:0;pointer-events:none;background:var(--ag-sb-spot);will-change:transform,opacity}
html:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"]) [data-ag-sb-running="1"] .ag-sb-p1{--ag-sb-spot:radial-gradient(ellipse 32% 64% at 50% 50%,var(--ag-sb-stop-0,#4285F4) 0%,color-mix(in srgb,var(--ag-sb-stop-1,#9B72CB) 46%,transparent) 42%,transparent 74%);transform:translate3d(-24%,-44%,0) scale(1.06,1.04);opacity:.82;animation:ag-sb-p1 4.1s ease-in-out infinite}
html:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"]) [data-ag-sb-running="1"] .ag-sb-p2{--ag-sb-spot:radial-gradient(ellipse 34% 64% at 50% 50%,var(--ag-sb-stop-2,#EB4335) 0%,color-mix(in srgb,var(--ag-sb-stop-3,#FA8C33) 46%,transparent) 42%,transparent 74%);transform:translate3d(26%,44%,0) scale(1.08,1.04);opacity:.78;animation:ag-sb-p2 5.7s ease-in-out -1.9s infinite}
html:is([data-ag-cs-run-fx="pulse-inner"],[data-ag-cs-run-fx="pulse-outside"]) [data-ag-sb-running="1"] .ag-sb-p3{--ag-sb-spot:radial-gradient(ellipse 30% 66% at 50% 50%,var(--ag-sb-stop-4,#FABC05) 0%,color-mix(in srgb,var(--ag-sb-stop-5,#34A853) 46%,transparent) 42%,transparent 74%);transform:translate3d(38%,-36%,0) scale(.9,.92);opacity:.24;animation:ag-sb-p3 7.3s ease-in-out -3.8s infinite}
html[data-ag-cs-run-fx="pulse-inner"] [data-ag-sb-running="1"] .ag-sb-beam-glow .ag-sb-fade{-webkit-mask-image:linear-gradient(to bottom,#fff 0%,transparent 10px,transparent calc(100% - 10px),#fff 100%),linear-gradient(to right,#fff 0%,transparent 16px,transparent calc(100% - 16px),#fff 100%);-webkit-mask-composite:source-over;mask-image:linear-gradient(to bottom,#fff 0%,transparent 10px,transparent calc(100% - 10px),#fff 100%),linear-gradient(to right,#fff 0%,transparent 16px,transparent calc(100% - 16px),#fff 100%);mask-composite:add}
html[data-ag-cs-run-fx="pulse-inner"] [data-ag-sb-running="1"] .ag-sb-plume{inset:0;width:auto;min-width:0;max-width:none;height:auto;background:none;filter:blur(7px) saturate(1.3);opacity:.32}
html[data-ag-cs-theme="dark"][data-ag-cs-run-fx="pulse-inner"] [data-ag-sb-running="1"] .ag-sb-plume{filter:blur(7px) saturate(1.2);opacity:.42}
html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"]{overflow:visible!important}
html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-beam-layer{overflow:visible;z-index:auto}
html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-beam-border{z-index:20}
html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-beam-glow{inset:-4px -3px;padding:4px 3px;border-radius:11px / 12px;overflow:visible;z-index:-1;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude}
html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-beam-glow .ag-sb-fade{-webkit-mask-image:linear-gradient(to bottom,transparent 0%,#000 3.5px,#000 calc(100% - 3.5px),transparent 100%),linear-gradient(to right,transparent 0%,#000 2.5px,#000 calc(100% - 2.5px),transparent 100%);-webkit-mask-composite:source-in;mask-image:linear-gradient(to bottom,transparent 0%,#000 3.5px,#000 calc(100% - 3.5px),transparent 100%),linear-gradient(to right,transparent 0%,#000 2.5px,#000 calc(100% - 2.5px),transparent 100%);mask-composite:intersect}
html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-plume{inset:4px 3px;width:auto;min-width:0;max-width:none;height:auto;background:none;overflow:visible;filter:none;opacity:.48}
html[data-ag-cs-theme="dark"][data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-plume{opacity:.58}
html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-plume :is(.ag-sb-p1,.ag-sb-p2,.ag-sb-p3){background:none;overflow:visible}
html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-plume :is(.ag-sb-p1,.ag-sb-p2,.ag-sb-p3)::before,html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-plume :is(.ag-sb-p1,.ag-sb-p2,.ag-sb-p3)::after{content:"";position:absolute;pointer-events:none;background:var(--ag-sb-spot)}
html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-plume :is(.ag-sb-p1,.ag-sb-p2,.ag-sb-p3)::before{inset:-1px;filter:blur(4px) saturate(1.32) brightness(.94);opacity:.86}
html[data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-plume :is(.ag-sb-p1,.ag-sb-p2,.ag-sb-p3)::after{inset:-2px;filter:blur(6px) saturate(1.32) brightness(.94);opacity:.54}
html[data-ag-cs-theme="dark"][data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-plume :is(.ag-sb-p1,.ag-sb-p2,.ag-sb-p3)::before{filter:blur(4px) saturate(1.2)}
html[data-ag-cs-theme="dark"][data-ag-cs-run-fx="pulse-outside"] [data-ag-sb-running="1"] .ag-sb-plume :is(.ag-sb-p1,.ag-sb-p2,.ag-sb-p3)::after{filter:blur(6px) saturate(1.2)}
html:is([data-ag-cs-motion="off"],[data-ag-cs-sidebar-collapsed="1"]) [data-ag-sb-running="1"] :is(.ag-sb-slide,.ag-sb-p1,.ag-sb-p2,.ag-sb-p3){animation:none!important}
html[data-ag-cs-win-blur="1"]:is([data-ag-cs-perf-mode="performance"],[data-ag-cs-perf-mode="eco"]) [data-ag-sb-running="1"] :is(.ag-sb-slide,.ag-sb-p1,.ag-sb-p2,.ag-sb-p3){animation-play-state:paused!important}`;
  }

  function createSidebarBeamController(initialCfg = {}, opts = {}) {
    const W = opts.win || (typeof window !== 'undefined' ? window : G);
    const D = opts.doc || W?.document;
    let cfg = { ...(initialCfg || {}) };
    let destroyed = false;
    let obs = null;
    let syncTimer = 0;
    let pollTimer = 0;

    const getEffect = () => String(cfg?.sidebarRunningEffect || 'sweep');
    const getPalette = () => resolvePalette(cfg?.sidebarRunningPalette);

    const ensureStyle = () => {
      if (!D || !D.head) return;
      let st = D.getElementById?.(STYLE_ID);
      if (!st) {
        st = D.createElement('style');
        st.id = STYLE_ID;
        st.textContent = buildCss();
        D.head.appendChild(st);
      }
    };

    const removeStyle = () => {
      try { D?.getElementById?.(STYLE_ID)?.remove?.(); } catch {}
    };

    const buildBeamLayer = () => {
      const layer = D.createElement('span');
      layer.className = 'ag-sb-beam-layer';
      layer.setAttribute(LAYER_ATTR, '1');
      layer.setAttribute('aria-hidden', 'true');
      const mkTrack = (wrapCls, innerCls) => {
        const wrap = D.createElement('span');
        wrap.className = wrapCls;
        const fade = D.createElement('span');
        fade.className = 'ag-sb-fade';
        const slide = D.createElement('span');
        slide.className = 'ag-sb-slide';
        const inner = D.createElement('span');
        inner.className = innerCls;
        for (const cls of ['ag-sb-p1', 'ag-sb-p2', 'ag-sb-p3']) {
          const sp = D.createElement('span');
          sp.className = cls;
          inner.appendChild(sp);
        }
        slide.appendChild(inner);
        fade.appendChild(slide);
        wrap.appendChild(fade);
        return wrap;
      };
      layer.appendChild(mkTrack('ag-sb-beam-glow', 'ag-sb-plume'));
      layer.appendChild(mkTrack('ag-sb-beam-border', 'ag-sb-edge'));
      return layer;
    };

    const clearRow = (row) => {
      if (!row) return;
      row.removeAttribute?.('data-ag-sb-running');
      row.removeAttribute?.('data-ag-sb-state');
      const layers = row.querySelectorAll?.(`[${LAYER_ATTR}="1"]`) || [];
      for (let i = 0; i < layers.length; i++) layers[i].remove?.();
    };

    const clearAllRows = () => {
      if (!D) return;
      const marked = D.querySelectorAll?.(`[data-ag-sb-running="1"],[${LAYER_ATTR}="1"]`) || [];
      for (let i = 0; i < marked.length; i++) {
        const el = marked[i];
        if (el.getAttribute?.(LAYER_ATTR) === '1') el.remove?.();
        else clearRow(el);
      }
    };

    const readWaitingIdSet = () => {
      const set = new Set();
      try {
        const ref = G?.__agPrismStoreRef || W?.__agPrismStoreRef;
        const store = ref && typeof ref.deref === 'function' ? ref.deref() : ref;
        const sums = store?.getState?.()?.trajectorySummaries?.summaries;
        if (sums && typeof sums === 'object') {
          for (const [id, sum] of Object.entries(sums)) {
            if (!sum || typeof sum !== 'object') continue;
            const st = String(sum.status ?? '').toLowerCase();
            if ((Array.isArray(sum.waitingSteps) && sum.waitingSteps.length > 0) || st === '3' || /waiting|pending_user|approval/.test(st)) {
              set.add(id.toLowerCase());
            }
          }
        }
      } catch {}
      return set;
    };

    const getRowCid = (row) => {
      if (!row) return '';
      for (const a of ['data-cascade-id', 'data-conversation-id', 'data-id', 'href']) {
        const v = row.getAttribute?.(a);
        const m = typeof v === 'string' && v.match(GUID_RE);
        if (m) return m[0].toLowerCase();
      }
      try {
        const fk = Object.keys(row).find((k) => k.startsWith('__reactFiber$'));
        for (let f = fk && row[fk], d = 0; f && d < 5; f = f.return, d++) {
          const p = f.memoizedProps;
          if (!p || typeof p !== 'object') continue;
          for (const k of ['cascadeId', 'conversationId', 'trajectoryId', 'id']) {
            if (typeof p[k] === 'string' && GUID_RE.test(p[k])) return p[k].toLowerCase();
          }
        }
      } catch {}
      return '';
    };

    const isRowRunning = (row) => {
      if (!row) return false;
      if (row.getAttribute?.('data-ag-cs-row-running') === '1') return true;
      if (row.querySelector?.('[data-testid="status-loading-spinner"]')) return true;
      const btns = row.querySelectorAll?.('button,[role="button"]') || [];
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        const tid = b.getAttribute?.('data-testid') || '';
        const lbl = b.getAttribute?.('aria-label') || b.getAttribute?.('title') || '';
        if (STOP_TID_RE.test(tid) || STOP_LBL_RE.test(lbl)) return true;
      }
      return false;
    };

    const isRowWaiting = (row, waitingIds) => {
      if (!row) return false;
      const cid = waitingIds.size ? getRowCid(row) : '';
      if (cid && waitingIds.has(cid)) return true;
      const badges = row.querySelectorAll?.('[data-testid],[aria-label],[data-status],[data-state]') || [];
      for (let i = 0; i < badges.length; i++) {
        const b = badges[i];
        const hay = `${b.getAttribute?.('data-testid') || ''} ${b.getAttribute?.('aria-label') || ''} ${b.getAttribute?.('data-status') || ''} ${b.getAttribute?.('data-state') || ''}`;
        if (WAIT_RE.test(hay)) return true;
      }
      return false;
    };

    const syncRows = () => {
      if (destroyed || !D) return;
      const fx = getEffect();
      const html = D.documentElement;
      if (!isBeamStyle(fx)) {
        clearAllRows();
        removeStyle();
        return;
      }
      ensureStyle();
      if (html) {
        if (html.getAttribute('data-ag-cs-run-fx') !== fx) html.setAttribute('data-ag-cs-run-fx', fx);
        const pal = getPalette();
        if (html.getAttribute('data-ag-cs-run-pal') !== pal) html.setAttribute('data-ag-cs-run-pal', pal);
      }
      const waitingIds = readWaitingIdSet();
      const rows = D.querySelectorAll?.(ROW_SEL) || [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const waiting = isRowWaiting(row, waitingIds);
        const running = waiting || isRowRunning(row);
        if (!running) {
          if (row.getAttribute?.('data-ag-sb-running') === '1' || row.querySelector?.(`[${LAYER_ATTR}="1"]`)) {
            clearRow(row);
          }
          continue;
        }
        const st = waiting ? 'waiting' : 'running';
        if (row.getAttribute?.('data-ag-sb-running') !== '1') row.setAttribute?.('data-ag-sb-running', '1');
        if (row.getAttribute?.('data-ag-sb-state') !== st) row.setAttribute?.('data-ag-sb-state', st);
        if (!row.querySelector?.(`[${LAYER_ATTR}="1"]`)) {
          const layer = buildBeamLayer();
          if (typeof row.insertBefore === 'function') row.insertBefore(layer, row.firstChild || null);
          else row.appendChild?.(layer);
        }
      }
    };

    const scheduleSync = () => {
      if (destroyed || syncTimer) return;
      syncTimer = setTimeout(() => {
        syncTimer = 0;
        syncRows();
      }, 48);
    };

    const stopWatchers = () => {
      if (syncTimer) { clearTimeout(syncTimer); syncTimer = 0; }
      if (pollTimer) { clearInterval(pollTimer); pollTimer = 0; }
      try { obs?.disconnect?.(); } catch {}
      obs = null;
    };

    const startWatchers = () => {
      if (destroyed || !D || obs) return;
      if (typeof W?.MutationObserver === 'function' && D.body) {
        try {
          obs = new W.MutationObserver((muts) => {
            for (let i = 0; i < muts.length; i++) {
              const t = muts[i].target;
              if (t && t.getAttribute?.(LAYER_ATTR) === '1') continue;
              scheduleSync();
              return;
            }
          });
          obs.observe(D.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-ag-cs-row-running', 'data-selected', 'data-status', 'data-state'],
          });
        } catch {}
      }
      if (!pollTimer && opts.autoPoll !== false) {
        pollTimer = setInterval(() => {
          if (!destroyed && !D.hidden && isBeamStyle(getEffect())) syncRows();
        }, 2000);
        pollTimer?.unref?.();
      }
    };

    if (isBeamStyle(getEffect())) {
      syncRows();
      startWatchers();
    }

    return {
      sync(nextCfg) {
        if (destroyed) return;
        if (nextCfg && typeof nextCfg === 'object') cfg = { ...cfg, ...nextCfg };
        if (isBeamStyle(getEffect())) {
          syncRows();
          startWatchers();
        } else {
          stopWatchers();
          clearAllRows();
          removeStyle();
        }
      },
      refreshNow: syncRows,
      getDebugState() {
        return {
          destroyed,
          effect: getEffect(),
          palette: getPalette(),
          activeRows: D?.querySelectorAll?.('[data-ag-sb-running="1"]')?.length || 0,
          hasStyle: Boolean(D?.getElementById?.(STYLE_ID)),
        };
      },
      isDestroyed: () => destroyed,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        stopWatchers();
        clearAllRows();
        removeStyle();
      },
    };
  }

  return {
    STYLE_ID,
    BEAM_STYLES,
    PALETTE_DEFS,
    isBeamStyle,
    resolvePalette,
    buildCss,
    createSidebarBeamController,
  };
});
