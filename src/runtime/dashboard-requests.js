// Antigravity Prism Viewer — Request Log & Cache Anomaly Diagnostics View (Ch17)
// Adapted from WhiteBr1ck/agy-powertools (MIT License). Strictly 0 innerHTML.
(function (root, factory) {
  const api = factory();
  if (root) root.__agPrismDashboardRequests = api;
  if (typeof window !== 'undefined' && window && window !== root) {
    window.__agPrismDashboardRequests = api;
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

  function fmtTime(ts) {
    if (!Number.isFinite(ts)) return '—';
    const d = new Date(ts);
    const pad = (v) => String(v).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function fmtTok(n) {
    if (!Number.isFinite(n) || n <= 0) return '0';
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
    return String(Math.round(n));
  }

  function renderAnomalyPill(doc, r) {
    if (r.kind === 'compaction' || r.role === 'compaction') {
      const p = el(doc, 'span', 'd-pill', 'COMPACTION');
      p.setAttribute('data-tone', 'cyan');
      return p;
    }
    if (r.cacheAnomaly?.kind) {
      const a = r.cacheAnomaly;
      const gapSec = Math.round((a.gapMs || 0) / 1000);
      const label = `${a.kind.toUpperCase()} ${gapSec}s (${a.prevHit ?? 0}%->${a.curHit ?? 0}%)`;
      const p = el(doc, 'span', 'd-pill', label);
      p.setAttribute('data-tone', a.kind === 'cleared' ? 'err' : a.kind === 'dropped' ? 'warn' : 'purple');
      return p;
    }
    if (r.status === 'error' || r.error) {
      const p = el(doc, 'span', 'd-pill', 'ERROR');
      p.setAttribute('data-tone', 'err');
      return p;
    }
    const p = el(doc, 'span', 'd-pill', 'OK');
    p.setAttribute('data-tone', 'ok');
    return p;
  }

  function createRequestRow(doc, r, handlers, L) {
    const tr = doc.createElement('tr');
    tr.appendChild(el(doc, 'td', '', fmtTime(r.timestampMs)));

    const srcTd = doc.createElement('td');
    const srcPill = el(doc, 'span', 'd-pill', r.source === 'cli' ? 'CLI' : 'Desktop');
    srcPill.setAttribute('data-tone', r.source === 'cli' ? 'purple' : 'cyan');
    srcTd.appendChild(srcPill);
    tr.appendChild(srcTd);

    const modTd = doc.createElement('td');
    modTd.appendChild(el(doc, 'div', '', r.model || 'unknown'));
    if (r.conversationId) {
      modTd.appendChild(el(doc, 'span', 'd-card-sub', String(r.conversationId).slice(0, 12)));
    }
    tr.appendChild(modTd);

    tr.appendChild(
      el(doc, 'td', 'd-num', `${fmtTok(r.inputTokens)} / ${fmtTok(r.cacheReadTokens)} / ${fmtTok(r.outputTokens)}`)
    );
    tr.appendChild(
      el(doc, 'td', 'd-num', Number.isFinite(r.cacheHitPercent) ? `${r.cacheHitPercent.toFixed(1)}%` : '—')
    );
    const tpsTxt = Number.isFinite(r.tps) ? `${r.tps.toFixed(1)}/s` : '—';
    const ttftTxt = Number.isFinite(r.ttftMs) ? `${(r.ttftMs / 1000).toFixed(2)}s` : '—';
    tr.appendChild(el(doc, 'td', 'd-num', `${tpsTxt} · ${ttftTxt}`));

    const stTd = doc.createElement('td');
    stTd.appendChild(renderAnomalyPill(doc, r));
    if (r.error) {
      const errBox = el(doc, 'div', 'd-err-box');
      errBox.appendChild(el(doc, 'span', '', String(r.error).slice(0, 220)));
      const cpBtn = el(doc, 'button', 'd-icon-btn', L.copyErr);
      cpBtn.type = 'button';
      cpBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        try {
          handlers.onCopyError?.(String(r.error));
          cpBtn.textContent = L.copied;
          setTimeout(() => { cpBtn.textContent = L.copyErr; }, 1200);
        } catch {}
      });
      errBox.appendChild(cpBtn);
      stTd.appendChild(errBox);
    }
    tr.appendChild(stTd);
    return tr;
  }

  function formatLoadText(tpl, n, total) {
    return String(tpl || 'Showing {n} / {total}').replace('{n}', String(n)).replace('{total}', String(total));
  }

  function updateLoadFooter(doc, footerEl, loaded, total, loadingMore, handlers, L) {
    if (!footerEl) return;
    while (footerEl.firstChild) footerEl.removeChild(footerEl.firstChild);
    const hasMore = total > loaded;
    const infoTxt = hasMore
      ? formatLoadText(L.loadedCount || 'Showing {n} / {total}', loaded, total)
      : formatLoadText(L.allLoaded || 'All {total} records loaded', loaded, total);
    footerEl.appendChild(el(doc, 'span', 'd-card-sub', infoTxt));
    if (hasMore) {
      const btn = el(doc, 'button', 'd-icon-btn', loadingMore ? (L.loadingMore || 'Loading...') : (L.loadMore || 'Load More'));
      btn.type = 'button';
      btn.setAttribute('data-req-load-more', '1');
      if (loadingMore) btn.disabled = true;
      btn.addEventListener('click', () => handlers.onLoadMore?.());
      footerEl.appendChild(btn);
    }
  }

  function renderRequestsView(doc, data, uiState, handlers, L) {
    const card = el(doc, 'div', 'd-card');
    card.setAttribute('data-req-view', '1');
    const counts = data?.anomalyCounts || {};
    const items = Array.isArray(data?.items) ? data.items : [];
    const total = Number.isFinite(data?.total) ? data.total : items.length;

    const bar = el(doc, 'div', 'd-filter-bar');
    const filterSeg = el(doc, 'div', 'd-seg');
    const filters = [
      ['all', `${L.filterAll} (${total})`],
      ['anomalies', `${L.filterAnom} (${counts.total || 0})`],
      ['cleared', `${L.filterCleared} (${counts.cleared || 0})`],
      ['dropped', `${L.filterDropped} (${counts.dropped || 0})`],
      ['missed', `${L.filterMissed} (${counts.missed || 0})`],
      ['compaction', `${L.filterCompaction} (${counts.compaction || 0})`],
      ['errors', L.filterErrors],
    ];
    for (const [id, lbl] of filters) {
      const b = el(doc, 'button', 'd-seg-btn', lbl);
      b.type = 'button';
      b.setAttribute('aria-pressed', String((uiState.reqFilter || 'all') === id));
      b.addEventListener('click', () => handlers.onFilterChange(id));
      filterSeg.appendChild(b);
    }

    const search = doc.createElement('input');
    search.type = 'search';
    search.className = 'd-search';
    search.placeholder = L.searchPh;
    search.value = uiState.reqSearch || '';
    search.addEventListener('input', () => handlers.onSearchChange(search.value));

    bar.appendChild(filterSeg);
    bar.appendChild(search);
    card.appendChild(bar);

    if (!items.length) {
      card.appendChild(el(doc, 'div', 'd-empty', L.noData));
      return card;
    }

    const wrap = el(doc, 'div', 'd-table-wrap');
    const tbl = el(doc, 'table', 'd-table');
    const thead = doc.createElement('thead');
    const hr = doc.createElement('tr');
    for (const [lbl, isNum] of [
      [L.colTime || 'Time', false],
      [L.colSource || 'Src', false],
      [L.colModel, false],
      [L.colTokenSplit || 'In / Cache / Out', true],
      [L.colCache, true],
      [L.colSpeed || 'TPS / TTFT', true],
      [L.colStatus, false],
    ]) {
      hr.appendChild(el(doc, 'th', isNum ? 'd-num' : '', lbl));
    }
    thead.appendChild(hr);
    tbl.appendChild(thead);

    const tbody = doc.createElement('tbody');
    tbody.setAttribute('data-req-tbody', '1');
    for (const r of items) {
      tbody.appendChild(createRequestRow(doc, r, handlers, L));
    }

    tbl.appendChild(tbody);
    wrap.appendChild(tbl);
    card.appendChild(wrap);

    const foot = el(doc, 'div', 'd-load-more');
    foot.setAttribute('data-req-footer', '1');
    updateLoadFooter(doc, foot, items.length, total, Boolean(uiState.reqLoadingMore), handlers, L);
    card.appendChild(foot);
    return card;
  }

  return { renderRequestsView, renderAnomalyPill, createRequestRow, updateLoadFooter };
});
