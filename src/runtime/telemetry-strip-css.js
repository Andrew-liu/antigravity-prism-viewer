// Antigravity Prism Viewer — Optical CSS for 4-Icon Recolorable Bottom Telemetry Bar (Ch13)
// Strictly 100% ASCII CSS, zero :has(), GPU-only transitions, Light/Dark side-by-side color customizer.
(function (root, factory) {
  const api = factory();
  if (root) root.__agPrismTelemetryStripCss = api;
  if (typeof window !== 'undefined' && window && window !== root) {
    window.__agPrismTelemetryStripCss = api;
  }
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const DEFAULT_BAR_COLORS = Object.freeze({
    light: Object.freeze({
      token: '#2563EB',
      cache: '#059669',
      context: '#7C3AED',
      quota: '#D97706',
    }),
    dark: Object.freeze({
      token: '#60A5FA',
      cache: '#34D399',
      context: '#A78BFA',
      quota: '#FBBF24',
    }),
  });

  const COLOR_PRESETS = Object.freeze([
    { id: 'prism', light: { token: '#2563EB', cache: '#059669', context: '#7C3AED', quota: '#D97706' }, dark: { token: '#60A5FA', cache: '#34D399', context: '#A78BFA', quota: '#FBBF24' } },
    { id: 'ocean', light: { token: '#0284C7', cache: '#059669', context: '#4F46E5', quota: '#0891B2' }, dark: { token: '#38BDF8', cache: '#34D399', context: '#818CF8', quota: '#22D3EE' } },
    { id: 'amber', light: { token: '#B45309', cache: '#0F766E', context: '#9333EA', quota: '#C2410C' }, dark: { token: '#F59E0B', cache: '#2DD4BF', context: '#D8B4FE', quota: '#FB923C' } },
    { id: 'mono', light: { token: '#334155', cache: '#475569', context: '#1E293B', quota: '#64748B' }, dark: { token: '#E2E8F0', cache: '#CBD5E1', context: '#94A3B8', quota: '#F8FAFC' } },
  ]);

  const STRIP_CSS = [
    ':host,*,::before,::after{box-sizing:border-box}',
    ':host{display:inline-flex;align-items:center;position:relative;flex:0 0 auto;z-index:25;user-select:none;font:11.5px/16px Inter,system-ui,-apple-system,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums;--ag-bg:rgba(16,19,27,0.92);--ag-fg:#EEF1F7;--ag-muted:#94A3B8;--ag-bd:rgba(148,163,184,0.22);--ag-pill-bg:rgba(255,255,255,0.045);--ag-pill-hv:rgba(255,255,255,0.095);--ag-shadow:0 18px 44px rgba(0,0,0,0.44);--ag-ring-hole:#12151E;--ag-c-token:#60A5FA;--ag-c-cache:#34D399;--ag-c-context:#C084FC;--ag-c-quota:#FBBF24}',
    ':host([data-theme="light"]){--ag-bg:rgba(255,255,255,0.95);--ag-fg:#0F172A;--ag-muted:#475569;--ag-bd:rgba(15,23,42,0.14);--ag-pill-bg:rgba(15,23,42,0.04);--ag-pill-hv:rgba(15,23,42,0.085);--ag-shadow:0 16px 38px rgba(15,23,42,0.14);--ag-ring-hole:#FFFFFF}',
    ':host([hidden]),[hidden]{display:none!important}',
    '.ag-strip{display:inline-flex;align-items:center;gap:3px;position:relative;max-width:100%}',
    '.ag-pill{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 7px;border-radius:7px;border:1px solid transparent;background:var(--ag-pill-bg);color:var(--ag-fg);font:inherit;line-height:16px;white-space:nowrap;cursor:pointer;transition:background-color .16s ease,border-color .16s ease,transform .14s ease}',
    '.ag-pill:hover,.ag-pill[aria-expanded="true"]{background:var(--ag-pill-hv);border-color:var(--ag-bd)}',
    '.ag-pill:active{transform:scale(0.97)}',
    '.ag-pill-ico{display:inline-flex;align-items:center;justify-content:center;width:13px;height:13px;flex:0 0 13px}',
    '.ag-pill-ico svg{width:13px;height:13px;stroke:currentColor;stroke-width:1.7;fill:none;stroke-linecap:round;stroke-linejoin:round}',
    '.ag-pill-val{font-weight:600;letter-spacing:-0.01em}',
    '.ag-pill-sub{font-size:10px;color:var(--ag-muted);font-weight:500}',
    '.ag-pill[data-pill="token"] .ag-pill-ico,.ag-pill[data-pill="token"] .ag-pill-val{color:var(--ag-c-token)}',
    '.ag-pill[data-pill="cache"] .ag-pill-ico,.ag-pill[data-pill="cache"] .ag-pill-val{color:var(--ag-c-cache)}',
    '.ag-pill[data-pill="context"] .ag-pill-ico,.ag-pill[data-pill="context"] .ag-pill-val{color:var(--ag-c-context)}',
    '.ag-pill[data-pill="quota"] .ag-pill-ico,.ag-pill[data-pill="quota"] .ag-pill-val{color:var(--ag-c-quota)}',
    '.ag-pill[data-pill="token"]:hover,.ag-pill[data-pill="token"][aria-expanded="true"]{border-color:color-mix(in srgb,var(--ag-c-token) 45%,transparent)}',
    '.ag-pill[data-pill="cache"]:hover,.ag-pill[data-pill="cache"][aria-expanded="true"]{border-color:color-mix(in srgb,var(--ag-c-cache) 45%,transparent)}',
    '.ag-pill[data-pill="context"]:hover,.ag-pill[data-pill="context"][aria-expanded="true"]{border-color:color-mix(in srgb,var(--ag-c-context) 45%,transparent)}',
    '.ag-pill[data-pill="quota"]:hover,.ag-pill[data-pill="quota"][aria-expanded="true"]{border-color:color-mix(in srgb,var(--ag-c-quota) 45%,transparent)}',
    '.ag-ctx-ring{width:12px;height:12px;border-radius:50%;display:inline-block;position:relative;flex:0 0 12px;background:conic-gradient(var(--ag-c-context) var(--ctx-deg,36deg),rgba(148,163,184,0.28) 0)}',
    '.ag-ctx-ring::after{content:"";position:absolute;inset:2.4px;border-radius:50%;background:var(--ag-ring-hole)}',
    '.ag-pill[data-warn="1"]{box-shadow:inset 0 0 0 1px rgba(245,158,11,0.45)}',
    '.ag-pill[data-warn="2"]{box-shadow:inset 0 0 0 1px rgba(239,68,68,0.58)}',
    '.ag-pill-util{padding:0 5px;color:var(--ag-muted)}',
    '.ag-pill-util:hover{color:var(--ag-fg)}',
    '.ag-dot-strip{display:inline-flex;align-items:center;gap:2px}',
    '.ag-dot-strip i{display:inline-block;width:5px;height:5px;border-radius:50%}',
    // Adaptive density modes
    ':host([data-density="compact"]) .ag-pill-sub{display:none!important}',
    ':host([data-density="compact"]) .ag-pill{padding:0 5.5px;gap:3px}',
    ':host([data-density="icons"]) .ag-pill-val,:host([data-density="icons"]) .ag-pill-sub{display:none!important}',
    ':host([data-density="icons"]) .ag-pill{padding:0 5px;gap:0}',
    ':host([data-density="minimal"]) .ag-pill[data-pill="token"],:host([data-density="minimal"]) .ag-pill[data-pill="cache"],:host([data-density="minimal"]) .ag-pill-sub{display:none!important}',
    ':host([data-density="minimal"]) .ag-pill{padding:0 5px;gap:3px}',
    // Hover detail cards (rendered in body-level fixed portal to prevent composer overflow clipping)
    '.ag-card{position:fixed;right:16px;bottom:64px;pointer-events:auto;width:min(336px,calc(100vw - 24px));padding:13px 14px;border-radius:12px;border:1px solid var(--ag-bd);background:var(--ag-bg);color:var(--ag-fg);box-shadow:var(--ag-shadow);backdrop-filter:blur(18px) saturate(145%);-webkit-backdrop-filter:blur(18px) saturate(145%);z-index:2147483635;transform-origin:bottom center;animation:agCardIn .16s cubic-bezier(0.22,1,0.36,1)}',
    ':host([data-perf="performance"]) .ag-card,:host([data-motion="off"]) .ag-card{backdrop-filter:none;-webkit-backdrop-filter:none;animation:none}',
    '@keyframes agCardIn{from{opacity:0;transform:translateY(5px) scale(0.98)}to{opacity:1;transform:translateY(0) scale(1)}}',
    '.ag-card::after{content:"";position:absolute;left:0;right:0;top:100%;height:12px}',
    '.ag-card-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px}',
    '.ag-card-title{font-size:12px;font-weight:700;letter-spacing:-0.01em;display:inline-flex;align-items:center;gap:6px}',
    '.ag-card-title svg{width:14px;height:14px;flex:0 0 14px;stroke:currentColor;stroke-width:1.7;fill:none;stroke-linecap:round;stroke-linejoin:round}',
    '.ag-card-badge{font-size:10px;font-weight:600;padding:2px 7px;border-radius:999px;background:var(--ag-pill-bg);border:1px solid var(--ag-bd);color:var(--ag-muted)}',
    '.ag-card-badge[data-tone="ok"]{color:#10B981;border-color:rgba(16,185,129,0.35)}',
    '.ag-card-badge[data-tone="warn"]{color:#F59E0B;border-color:rgba(245,158,11,0.38)}',
    '.ag-card-badge[data-tone="err"]{color:#EF4444;border-color:rgba(239,68,68,0.45)}',
    '.ag-kv-grid{display:grid;grid-template-columns:1fr auto;gap:5px 12px;margin:0 0 9px;font-size:11.5px}',
    '.ag-kv-k{color:var(--ag-muted)}',
    '.ag-kv-v{font-weight:600;text-align:right}',
    '.ag-bar-track{height:6px;border-radius:999px;background:rgba(148,163,184,0.18);overflow:hidden;display:flex;margin:6px 0 9px}',
    '.ag-bar-seg{height:100%;transition:width .24s ease}',
    '.ag-cat-list{display:flex;flex-direction:column;gap:4px;margin:6px 0 9px;max-height:132px;overflow:auto}',
    '.ag-cat-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px}',
    '.ag-cat-left{display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.ag-cat-dot{width:7px;height:7px;border-radius:50%;flex:0 0 7px}',
    '.ag-tabs{display:inline-flex;gap:4px;flex-wrap:wrap;margin-bottom:8px}',
    '.ag-tab-btn{height:22px;padding:0 8px;border-radius:6px;border:1px solid var(--ag-bd);background:transparent;color:var(--ag-muted);font:inherit;font-size:10.5px;font-weight:600;cursor:pointer}',
    '.ag-tab-btn[aria-pressed="true"]{background:var(--ag-pill-hv);color:var(--ag-fg);border-color:var(--ag-c-quota)}',
    '.ag-q-row{display:flex;flex-direction:column;gap:3px;margin-bottom:7px}',
    '.ag-q-meta{display:flex;align-items:center;justify-content:space-between;font-size:11px}',
    '.ag-card-actions{display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:8px;border-top:1px solid var(--ag-bd);flex-wrap:wrap}',
    '.ag-act-btn{height:24px;padding:0 9px;border-radius:7px;border:1px solid var(--ag-bd);background:var(--ag-pill-bg);color:var(--ag-fg);font:inherit;font-size:11px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:4px}',
    '.ag-act-btn:hover{background:var(--ag-pill-hv)}',
    '.ag-act-btn[data-primary="1"]{border-color:color-mix(in srgb,var(--ag-c-token) 48%,var(--ag-bd));background:color-mix(in srgb,var(--ag-c-token) 16%,transparent)}',
    // Side-by-side Light / Dark 4-icon color customizer
    '.ag-card-colors{width:min(412px,calc(100vw - 24px))}',
    '.ag-col-compare{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px}',
    '.ag-col-preview{padding:8px 9px;border-radius:9px;border:1px solid var(--ag-bd);display:flex;flex-direction:column;gap:6px}',
    '.ag-col-preview[data-mode="light"]{background:#F8FAFC;color:#0F172A;border-color:rgba(15,23,42,0.14)}',
    '.ag-col-preview[data-mode="dark"]{background:#0F131D;color:#EEF1F7;border-color:rgba(148,163,184,0.24)}',
    '.ag-col-preview-lbl{font-size:10px;font-weight:700;opacity:0.72;text-transform:uppercase;letter-spacing:0.04em}',
    '.ag-col-preview-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap}',
    '.ag-col-chip{display:inline-flex;align-items:center;gap:3px;padding:2px 5px;border-radius:5px;font-size:10.5px;font-weight:700}',
    '.ag-col-preview[data-mode="light"] .ag-col-chip{background:rgba(15,23,42,0.06)}',
    '.ag-col-preview[data-mode="dark"] .ag-col-chip{background:rgba(255,255,255,0.08)}',
    '.ag-col-table{display:grid;grid-template-columns:minmax(72px,1fr) auto auto;gap:6px 10px;align-items:center;margin-bottom:10px}',
    '.ag-col-th{font-size:10px;font-weight:700;color:var(--ag-muted);text-transform:uppercase}',
    '.ag-col-item{font-size:11.5px;font-weight:600}',
    '.ag-col-pick{display:inline-flex;align-items:center;gap:5px;padding:2px 6px;border-radius:6px;border:1px solid var(--ag-bd);background:var(--ag-pill-bg)}',
    '.ag-col-pick input[type="color"]{width:18px;height:18px;padding:0;border:0;background:transparent;cursor:pointer}',
    '.ag-col-hex{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;color:var(--ag-muted)}',
    '.ag-presets-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap}',
  ].join('\n');

  return {
    DEFAULT_BAR_COLORS,
    COLOR_PRESETS,
    STRIP_CSS,
  };
});
