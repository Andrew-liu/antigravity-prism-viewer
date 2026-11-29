// Antigravity Prism Viewer — Lightweight Right-Sidebar 4-View Panel (Ch17)
// Adapted from wycocoyu/agy-context-dashboard (MIT): Current Session, Global Insights, Daily/Weekly Activity, Model Usage.
// Strictly 0 innerHTML / outerHTML / insertAdjacentHTML.
(function (root, factory) {
  const api = factory();
  if (root) root.__agPrismDashboardSidebar = api;
  if (typeof window !== 'undefined' && window && window !== root) {
    window.__agPrismDashboardSidebar = api;
  }
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function el(doc, tag, cls, txt) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function renderCurrentSessionSection(doc, session, chartsMod, L) {
    const wrap = el(doc, 'div', 'd-card');
    if (!session || (!session.requestCount && !session.context)) {
      wrap.appendChild(el(doc, 'div', 'd-empty', L.noData));
      return wrap;
    }

    const hd = el(doc, 'div', 'd-card-hd');
    hd.appendChild(el(doc, 'span', 'd-card-title', L.viewSession));
    const badge = el(doc, 'span', 'd-pill', `${session.source === 'cli' ? 'CLI' : 'Desktop'} · ${String(session.conversationId || '').slice(0, 8)}`);
    badge.setAttribute('data-tone', session.source === 'cli' ? 'purple' : 'cyan');
    hd.appendChild(badge);
    wrap.appendChild(hd);

    const kpiRow = el(doc, 'div', 'd-act-grid');
    const mkMini = (lbl, val) => {
      const b = el(doc, 'div', 'd-kpi');
      b.appendChild(el(doc, 'span', 'd-kpi-lbl', lbl));
      b.appendChild(el(doc, 'span', 'd-kpi-val', val));
      return b;
    };
    kpiRow.appendChild(mkMini(L.kpiTokens, chartsMod.fmtTok(session.totalTokens || 0)));
    kpiRow.appendChild(mkMini(L.kpiCache, Number.isFinite(session.cacheHitPercent) ? `${session.cacheHitPercent.toFixed(1)}%` : '—'));
    kpiRow.appendChild(mkMini(L.kpiCost, chartsMod.fmtUsd(session.costUsd || 0)));
    kpiRow.appendChild(mkMini(L.kpiReqs, `${session.requestCount || 0} (${session.anomalyCount || 0} anom)`));
    wrap.appendChild(kpiRow);

    if (session.context && session.context.maxTokens > 0) {
      const pct = Math.round(((session.context.usedTokens || 0) / session.context.maxTokens) * 100);
      const meta = el(doc, 'div', 'd-qmeta');
      meta.appendChild(el(doc, 'span', 'd-card-sub', `Context ${chartsMod.fmtTok(session.context.usedTokens)} / ${chartsMod.fmtTok(session.context.maxTokens)}`));
      meta.appendChild(el(doc, 'strong', '', `${pct}%`));
      const bar = el(doc, 'div', 'd-qbar');
      const fill = el(doc, 'i');
      fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      bar.appendChild(fill);
      wrap.appendChild(meta);
      wrap.appendChild(bar);

      if (Array.isArray(session.context.categories) && session.context.categories.length) {
        for (const cat of session.context.categories.slice(0, 8)) {
          const r = el(doc, 'div', 'd-qmeta');
          r.appendChild(el(doc, 'span', 'd-card-sub', cat.label || cat.key));
          r.appendChild(el(doc, 'span', '', chartsMod.fmtTok(cat.tokens || 0)));
          wrap.appendChild(r);
        }
      }
    }

    return wrap;
  }

  return { renderCurrentSessionSection };
});
