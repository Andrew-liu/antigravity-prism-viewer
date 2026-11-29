// Antigravity Prism Viewer — Prism Settings 4-Icon Light/Dark Color Comparison Editor (Ch9)
// Unified single source of truth for Light/Dark 4-icon colors + presets. Strictly 0 innerHTML.
(function (root, factory) {
  const api = factory(root);
  if (root) root.__agPrismSettingsBarColors = api;
  if (typeof window !== 'undefined' && window && window !== root) {
    window.__agPrismSettingsBarColors = api;
  }
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const STYLE_ID = 'ag-prism-settings-bar-colors-css';
  const ROW_ATTR = 'barColorsMatrix';
  const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

  const DEFAULTS = Object.freeze({
    barColorLightToken: '#2563EB',
    barColorLightCache: '#059669',
    barColorLightContext: '#7C3AED',
    barColorLightQuota: '#D97706',
    barColorDarkToken: '#60A5FA',
    barColorDarkCache: '#34D399',
    barColorDarkContext: '#A78BFA',
    barColorDarkQuota: '#FBBF24',
  });

  const PRESETS = Object.freeze([
    { id: 'prism', label: 'Prism', patch: DEFAULTS },
    {
      id: 'ocean',
      label: 'Ocean',
      patch: Object.freeze({
        barColorLightToken: '#0284C7',
        barColorLightCache: '#059669',
        barColorLightContext: '#4F46E5',
        barColorLightQuota: '#0891B2',
        barColorDarkToken: '#38BDF8',
        barColorDarkCache: '#34D399',
        barColorDarkContext: '#818CF8',
        barColorDarkQuota: '#22D3EE',
      }),
    },
    {
      id: 'amber',
      label: 'Amber',
      patch: Object.freeze({
        barColorLightToken: '#B45309',
        barColorLightCache: '#0F766E',
        barColorLightContext: '#9333EA',
        barColorLightQuota: '#C2410C',
        barColorDarkToken: '#F59E0B',
        barColorDarkCache: '#2DD4BF',
        barColorDarkContext: '#D8B4FE',
        barColorDarkQuota: '#FB923C',
      }),
    },
    {
      id: 'mono',
      label: 'Mono',
      patch: Object.freeze({
        barColorLightToken: '#334155',
        barColorLightCache: '#475569',
        barColorLightContext: '#1E293B',
        barColorLightQuota: '#64748B',
        barColorDarkToken: '#E2E8F0',
        barColorDarkCache: '#CBD5E1',
        barColorDarkContext: '#94A3B8',
        barColorDarkQuota: '#F8FAFC',
      }),
    },
  ]);

  const ROWS = Object.freeze([
    { id: 'token', lightKey: 'barColorLightToken', darkKey: 'barColorDarkToken' },
    { id: 'cache', lightKey: 'barColorLightCache', darkKey: 'barColorDarkCache' },
    { id: 'context', lightKey: 'barColorLightContext', darkKey: 'barColorDarkContext' },
    { id: 'quota', lightKey: 'barColorLightQuota', darkKey: 'barColorDarkQuota' },
  ]);

  const COPY = Object.freeze({
    'zh-CN': {
      title: '四图标配色方案（浅 / 深色独立对照）',
      desc: '分别为浅色与深色模式定制 Token、缓存、上下文、5h 额度颜色，修改后实时同步到底部四图标条。',
      light: '浅色模式',
      dark: '深色模式',
      item: '指标项',
      presets: '快捷配色',
      reset: '恢复默认',
      token: 'Token',
      cache: '缓存',
      context: '上下文',
      quota: '5h 额度',
    },
    'zh-TW': {
      title: '四圖示配色方案（淺 / 深色獨立對照）',
      desc: '分別為淺色與深色模式自訂 Token、快取、上下文、5h 額度顏色，修改後即時同步到底部四圖示條。',
      light: '淺色模式',
      dark: '深色模式',
      item: '指標項',
      presets: '快捷配色',
      reset: '恢復預設',
      token: 'Token',
      cache: '快取',
      context: '上下文',
      quota: '5h 額度',
    },
    en: {
      title: '4-Icon Color Palette (Light vs Dark)',
      desc: 'Customize independent colors for Token, Cache, Context, and 5h Quota across Light and Dark modes, synced live to the bottom bar.',
      light: 'Light Mode',
      dark: 'Dark Mode',
      item: 'Metric',
      presets: 'Presets',
      reset: 'Reset',
      token: 'Token',
      cache: 'Cache',
      context: 'Context',
      quota: '5h Quota',
    },
  });

  const CSS = [
    '.ag-bc-box{padding:12px 15px;display:flex;flex-direction:column;gap:10px}',
    '.ag-bc-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}',
    '.ag-bc-preview-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
    '@media (max-width:560px){.ag-bc-preview-grid{grid-template-columns:1fr}}',
    '.ag-bc-prev{padding:8px 10px;border-radius:9px;display:flex;flex-direction:column;gap:6px;border:1px solid var(--ag-cs-border-1,rgba(148,163,184,0.22))}',
    '.ag-bc-prev[data-mode="light"]{background:#F8FAFC;color:#0F172A;border-color:rgba(15,23,42,0.14)}',
    '.ag-bc-prev[data-mode="dark"]{background:#0F131D;color:#EEF1F7;border-color:rgba(148,163,184,0.24)}',
    '.ag-bc-prev-lbl{font-size:10.5px;font-weight:700;opacity:0.7}',
    '.ag-bc-prev-pills{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
    '.ag-bc-prev-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:6px;font-size:11px;font-weight:700}',
    '.ag-bc-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:currentColor;flex-shrink:0}',
    '.ag-bc-prev[data-mode="light"] .ag-bc-prev-pill{background:rgba(15,23,42,0.06)}',
    '.ag-bc-prev[data-mode="dark"] .ag-bc-prev-pill{background:rgba(255,255,255,0.08)}',
    '.ag-bc-matrix{display:grid;grid-template-columns:minmax(90px,1fr) auto auto;gap:6px 12px;align-items:center}',
    '.ag-bc-th{font-size:11px;font-weight:600;color:var(--muted-foreground,#94A3B8)}',
    '.ag-bc-item{font-size:12.5px;font-weight:500;color:var(--foreground)}',
    '.ag-bc-cell{display:inline-flex;align-items:center;gap:6px;padding:3px 7px;border-radius:7px;border:1px solid var(--ag-cs-border-1,rgba(148,163,184,0.24));background:var(--ag-cs-pill-bg,rgba(148,163,184,0.08));cursor:pointer}',
    '.ag-bc-cell input[type="color"]{width:18px;height:18px;padding:0;border:0;background:transparent;cursor:pointer}',
    '.ag-bc-hex{font-family:var(--ag-cs-mono-stack,ui-monospace,monospace);font-size:11px;color:var(--muted-foreground)}',
    '.ag-bc-presets{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:2px}',
    '.ag-bc-presets-lbl{font-size:11px;font-weight:600;color:var(--muted-foreground,#94A3B8);margin-right:2px}',
  ].join('\n');

  function getCopy(lang) {
    const s = String(lang || '').toLowerCase();
    if (s.startsWith('zh-tw') || s.startsWith('zh-hk') || s.startsWith('zh-hant')) return COPY['zh-TW'];
    if (s.startsWith('zh') || s === 'yue') return COPY['zh-CN'];
    return COPY.en;
  }

  function ensureStyle(doc) {
    if (!doc?.head) return;
    let st = doc.getElementById?.(STYLE_ID);
    if (!st) {
      st = doc.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      doc.head.appendChild(st);
    } else if (st.textContent !== CSS) {
      st.textContent = CSS;
    }
  }

  function sync(rootEl, ctx = {}) {
    const doc = ctx.doc || (typeof document !== 'undefined' ? document : null);
    if (!rootEl || !doc) return;
    const modCard = rootEl.querySelector?.('[data-ag-cs-group="modules"] .ag-cs-settings-card');
    if (!modCard) return;
    ensureStyle(doc);

    const copy = getCopy(ctx.lang);
    const readHex = (k) => {
      const v = typeof ctx.effVal === 'function' ? ctx.effVal(k, ctx.lang) : null;
      return typeof v === 'string' && HEX_RE.test(v) ? v.toUpperCase() : DEFAULTS[k];
    };
    const isTelOff = typeof ctx.effVal === 'function' && ctx.effVal('telemetryModule', ctx.lang) === 'off';

    let box = modCard.querySelector?.(`[data-ag-cs-row="${ROW_ATTR}"]`);
    if (!box) {
      box = doc.createElement('div');
      box.className = 'ag-bc-box';
      box.setAttribute('data-ag-cs-row', ROW_ATTR);
      modCard.appendChild(box);
    }
    if (box.style) box.style.opacity = isTelOff ? '0.55' : '';

    const rebuild = () => {
      while (box.firstChild) box.removeChild(box.firstChild);

      const hd = doc.createElement('div');
      hd.className = 'ag-bc-head';
      const meta = doc.createElement('div');
      meta.className = 'flex-1';
      const t = doc.createElement('span');
      t.setAttribute('data-k', 't');
      t.textContent = copy.title;
      const d = doc.createElement('span');
      d.setAttribute('data-k', 'd');
      d.textContent = copy.desc;
      meta.appendChild(t);
      meta.appendChild(d);

      const resetBtn = doc.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'ag-cs-cfg-btn';
      resetBtn.textContent = copy.reset;
      resetBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (typeof ctx.saveSettingsBatch === 'function') ctx.saveSettingsBatch({ ...DEFAULTS });
        else if (typeof ctx.saveSetting === 'function') {
          for (const [k, v] of Object.entries(DEFAULTS)) ctx.saveSetting(k, v);
        }
        box.__bcSig = '';
        rebuild();
      });
      hd.appendChild(meta);
      hd.appendChild(resetBtn);
      box.appendChild(hd);

      const prevGrid = doc.createElement('div');
      prevGrid.className = 'ag-bc-preview-grid';
      for (const mode of ['light', 'dark']) {
        const prev = doc.createElement('div');
        prev.className = 'ag-bc-prev';
        prev.setAttribute('data-mode', mode);
        const lbl = doc.createElement('span');
        lbl.className = 'ag-bc-prev-lbl';
        lbl.textContent = mode === 'light' ? copy.light : copy.dark;
        const pills = doc.createElement('div');
        pills.className = 'ag-bc-prev-pills';
        for (const r of ROWS) {
          const p = doc.createElement('span');
          p.className = 'ag-bc-prev-pill';
          p.setAttribute('data-bc-prev', `${mode}-${r.id}`);
          const hex = readHex(mode === 'light' ? r.lightKey : r.darkKey);
          p.style.color = hex;
          const dot = doc.createElement('span');
          dot.className = 'ag-bc-dot';
          const lblSpan = doc.createElement('span');
          lblSpan.textContent = copy[r.id];
          p.appendChild(dot);
          p.appendChild(lblSpan);
          pills.appendChild(p);
        }
        prev.appendChild(lbl);
        prev.appendChild(pills);
        prevGrid.appendChild(prev);
      }
      box.appendChild(prevGrid);

      const matrix = doc.createElement('div');
      matrix.className = 'ag-bc-matrix';
      for (const hTxt of [copy.item, copy.light, copy.dark]) {
        const th = doc.createElement('span');
        th.className = 'ag-bc-th';
        th.textContent = hTxt;
        matrix.appendChild(th);
      }

      for (const r of ROWS) {
        const name = doc.createElement('span');
        name.className = 'ag-bc-item';
        name.textContent = copy[r.id];
        matrix.appendChild(name);

        for (const mode of ['light', 'dark']) {
          const cfgKey = mode === 'light' ? r.lightKey : r.darkKey;
          const cell = doc.createElement('label');
          cell.className = 'ag-bc-cell';
          const inp = doc.createElement('input');
          inp.type = 'color';
          const curHex = readHex(cfgKey);
          inp.value = curHex;
          inp.setAttribute('data-ag-bc-key', cfgKey);
          const hexSpan = doc.createElement('span');
          hexSpan.className = 'ag-bc-hex';
          hexSpan.textContent = curHex;
          inp.addEventListener('input', (ev) => {
            ev.stopPropagation();
            const val = String(inp.value || '').toUpperCase();
            if (!HEX_RE.test(val)) return;
            hexSpan.textContent = val;
            const chip = box.querySelector(`[data-bc-prev="${mode}-${r.id}"]`);
            if (chip) chip.style.color = val;
            if (typeof ctx.saveSetting === 'function') ctx.saveSetting(cfgKey, val);
          });
          cell.appendChild(inp);
          cell.appendChild(hexSpan);
          matrix.appendChild(cell);
        }
      }
      box.appendChild(matrix);

      const pRow = doc.createElement('div');
      pRow.className = 'ag-bc-presets';
      const pLbl = doc.createElement('span');
      pLbl.className = 'ag-bc-presets-lbl';
      pLbl.textContent = copy.presets;
      pRow.appendChild(pLbl);
      for (const pr of PRESETS) {
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-cs-thought-prof-chip';
        btn.setAttribute('data-ag-bc-preset', pr.id);
        const isMatch = Object.entries(pr.patch).every(([k, v]) => readHex(k) === v);
        if (isMatch) btn.setAttribute('data-active', '1');
        btn.textContent = pr.label;
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (typeof ctx.saveSettingsBatch === 'function') ctx.saveSettingsBatch({ ...pr.patch });
          else if (typeof ctx.saveSetting === 'function') {
            for (const [k, v] of Object.entries(pr.patch)) ctx.saveSetting(k, v);
          }
          box.__bcSig = '';
          rebuild();
        });
        pRow.appendChild(btn);
      }
      box.appendChild(pRow);
    };

    const sig = `${ctx.lang}|${isTelOff ? 1 : 0}|${Object.keys(DEFAULTS).map(readHex).join(',')}`;
    if (box.__bcSig === sig) return;
    box.__bcSig = sig;
    if (typeof ctx.runGuardedMut === 'function') ctx.runGuardedMut(rebuild);
    else rebuild();
  }

  return { DEFAULTS, PRESETS, ROWS, sync };
});
