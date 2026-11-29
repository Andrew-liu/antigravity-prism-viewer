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

  function renderSidebarDrawer(doc, overview, activeView, handlers, chartsMod, L) {
    const drawer = el(doc, 'aside', 'd-drawer');
    drawer.setAttribute('role', 'complementary');
    drawer.setAttribute('aria-label', L.sidebarTitle);

    const hd = el(doc, 'div', 'd-drawer-hd');
    hd.appendChild(el(doc, 'span', 'd-brand-title', L.sidebarTitle));
    const ctrls = el(doc, 'div', 'd-controls');
    const expBtn = el(doc, 'button', 'd-icon-btn', L.expandFull);
    expBtn.type = 'button';
    expBtn.addEventListener('click', () => handlers.onOpenFullscreen());
    const closeBtn = el(doc, 'button', 'd-icon-btn', L.close);
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => handlers.onClose());
    ctrls.appendChild(expBtn);
    ctrls.appendChild(closeBtn);
    hd.appendChild(ctrls);
    drawer.appendChild(hd);

    const tabs = el(doc, 'div', 'd-drawer-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const [id, lbl] of [
      ['session', L.viewSession],
      ['insights', L.viewInsights],
      ['activity', L.viewActivity],
      ['models', L.viewModels],
    ]) {
      const tb = el(doc, 'button', 'd-drawer-tab', lbl);
      tb.type = 'button';
      tb.setAttribute('role', 'tab');
      tb.setAttribute('aria-selected', String(activeView === id));
      tb.addEventListener('click', () => handlers.onSelectView(id));
      tabs.appendChild(tb);
    }
    drawer.appendChild(tabs);

    const body = el(doc, 'div', 'd-drawer-body');
    if (!overview) {
      body.appendChild(el(doc, 'div', 'd-empty', L.noData));
      drawer.appendChild(body);
      return drawer;
    }

    if (activeView === 'session') {
      body.appendChild(renderCurrentSessionSection(doc, overview.currentSession, chartsMod, L));
    } else if (activeView === 'insights') {
      const kpi = overview.kpi || {};
      const box = el(doc, 'div', 'd-card');
      box.appendChild(el(doc, 'span', 'd-card-title', L.tabOverview));
      for (const [k, v] of [
        [L.kpiTokens, chartsMod.fmtTok(kpi.totalTokens || 0)],
        [L.kpiCache, Number.isFinite(kpi.cacheHitPercent) ? `${kpi.cacheHitPercent.toFixed(1)}%` : '—'],
        [L.kpiSpeed, Number.isFinite(kpi.avgTps) ? `${kpi.avgTps.toFixed(1)} tok/s` : '—'],
        [L.kpiCost, chartsMod.fmtUsd(kpi.totalCostUsd || 0)],
        [L.kpiReqs, `${kpi.totalRequests || 0} · ${kpi.anomalyCounts?.total || 0} anom`],
      ]) {
        const row = el(doc, 'div', 'd-qmeta');
        row.appendChild(el(doc, 'span', 'd-card-sub', k));
        row.appendChild(el(doc, 'strong', '', v));
        box.appendChild(row);
      }
      body.appendChild(box);
      const qCard = chartsMod.renderQuotaPools(doc, overview.liveQuota, L);
      if (qCard) body.appendChild(qCard);
    } else if (activeView === 'activity') {
      body.appendChild(chartsMod.renderActivityGrids(doc, overview.dailyActivity, overview.weeklyActivity, L));
    } else if (activeView === 'models') {
      const models = Array.isArray(overview.models) ? overview.models : [];
      const box = el(doc, 'div', 'd-card');
      box.appendChild(el(doc, 'span', 'd-card-title', L.modelsTitle));
      if (!models.length) {
        box.appendChild(el(doc, 'div', 'd-empty', L.noData));
      } else {
        const maxTok = Math.max(1, ...models.map((m) => m.tokens || 0));
        for (const m of models.slice(0, 10)) {
          const meta = el(doc, 'div', 'd-qmeta');
          meta.appendChild(el(doc, 'span', '', m.label || m.id));
          meta.appendChild(el(doc, 'span', 'd-card-sub', `${chartsMod.fmtTok(m.tokens)} · ${Number.isFinite(m.avgTps) ? `${m.avgTps}t/s` : '—'}`));
          const bar = el(doc, 'div', 'd-qbar');
          const fill = el(doc, 'i');
          fill.style.width = `${Math.max(4, Math.round(((m.tokens || 0) / maxTok) * 100))}%`;
          bar.appendChild(fill);
          box.appendChild(meta);
          box.appendChild(bar);
        }
      }
      body.appendChild(box);
    }

    drawer.appendChild(body);
    return drawer;
  }

  return { renderCurrentSessionSection, renderSidebarDrawer };
});
