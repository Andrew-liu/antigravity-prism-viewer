// Antigravity Prism Viewer — Optical SVG/DOM Charts for Fullscreen Dashboard (Ch17)
// Renders 5h/7d quota pools, 5-slot KPI bar, 5-dim stacked bar/line trend chart, model table, 53w heatmap & activity.
// Strictly 0 innerHTML / outerHTML / insertAdjacentHTML.
(function (root, factory) {
  const api = factory();
  if (root) root.__agPrismDashboardCharts = api;
  if (typeof window !== 'undefined' && window && window !== root) {
    window.__agPrismDashboardCharts = api;
  }
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(doc, tag, cls, txt) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function svgEl(doc, tag, attrs = {}) {
    const n = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) n.setAttribute(k, String(v));
    }
    return n;
  }

  function fmtTok(n) {
    if (!Number.isFinite(n) || n < 0) return '0';
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
    return String(Math.round(n));
  }

  function fmtUsd(v) {
    if (!Number.isFinite(v)) return '—';
    return `$${v >= 10 ? v.toFixed(2) : v.toFixed(3)}`;
  }

  function renderKpiStrip(doc, kpi = {}, sources = {}, L) {
    const grid = el(doc, 'div', 'd-kpi-grid');
    const anomTotal = kpi.anomalyCounts?.total || 0;
    const deskPct =
      (sources.desktop?.tokens || 0) + (sources.cli?.tokens || 0) > 0
        ? Math.round(((sources.desktop?.tokens || 0) / ((sources.desktop?.tokens || 0) + (sources.cli?.tokens || 0))) * 100)
        : 100;

    const cards = [
      {
        lbl: L.kpiTokens,
        val: fmtTok(kpi.totalTokens || 0),
        sub: `Desktop ${deskPct}% · CLI ${100 - deskPct}%`,
      },
      {
        lbl: L.kpiCache,
        val: Number.isFinite(kpi.cacheHitPercent) ? `${kpi.cacheHitPercent.toFixed(1)}%` : '—',
        sub: `Read ${fmtTok(kpi.cacheReadTokens || 0)} / In ${fmtTok(kpi.inputTokens || 0)}`,
      },
      {
        lbl: L.kpiSpeed,
        val: Number.isFinite(kpi.avgTps) ? `${kpi.avgTps.toFixed(1)} tok/s` : '—',
        sub: `Peak ${Number.isFinite(kpi.peakTps) ? `${kpi.peakTps.toFixed(1)}` : '—'} · TTFT ${Number.isFinite(kpi.avgTtftMs) ? `${(kpi.avgTtftMs / 1000).toFixed(2)}s` : '—'}`,
      },
      {
        lbl: L.kpiCost,
        val: fmtUsd(kpi.totalCostUsd || 0),
        sub: `Out ${fmtTok(kpi.outputTokens || 0)}`,
      },
      {
        lbl: L.kpiReqs,
        val: String(kpi.totalRequests || 0),
        sub: `Anom ${anomTotal} · Err ${kpi.errorCount || 0}`,
      },
    ];

    for (const c of cards) {
      const box = el(doc, 'div', 'd-kpi');
      box.appendChild(el(doc, 'span', 'd-kpi-lbl', c.lbl));
      box.appendChild(el(doc, 'span', 'd-kpi-val', c.val));
      box.appendChild(el(doc, 'span', 'd-kpi-sub', c.sub));
      grid.appendChild(box);
    }
    return grid;
  }

  function renderQuotaPools(doc, liveQuota, L) {
    const groups = Array.isArray(liveQuota?.groups) ? liveQuota.groups : Array.isArray(liveQuota) ? liveQuota : [];
    if (!groups.length) return null;

    const section = el(doc, 'div', 'd-card');
    const hd = el(doc, 'div', 'd-card-hd');
    hd.appendChild(el(doc, 'span', 'd-card-title', L.quotaTitle));
    section.appendChild(hd);

    const grid = el(doc, 'div', 'd-quota-grid');
    for (const g of groups.slice(0, 4)) {
      const card = el(doc, 'div', 'd-kpi');
      card.appendChild(el(doc, 'span', 'd-kpi-lbl', g.name || g.id || 'Quota Pool'));
      const w5 = g.windows?.['5h'] || g.fiveHour;
      const w7 = g.windows?.weekly || g.weekly;
      const addBar = (label, win) => {
        if (!win) return;
        const rem = Number(win.remaining ?? win.remainingFraction);
        if (!Number.isFinite(rem)) return;
        const pct = Math.round(Math.max(0, Math.min(1, rem)) * 100);
        const meta = el(doc, 'div', 'd-qmeta');
        meta.appendChild(el(doc, 'span', 'd-card-sub', label));
        meta.appendChild(el(doc, 'strong', '', `${pct}%`));
        const bar = el(doc, 'div', 'd-qbar');
        const fill = el(doc, 'i');
        fill.style.width = `${pct}%`;
        if (pct <= 15) fill.style.background = 'var(--d-err)';
        else if (pct <= 35) fill.style.background = 'var(--d-warn)';
        bar.appendChild(fill);
        card.appendChild(meta);
        card.appendChild(bar);
      };
      addBar('5h', w5);
      addBar('7d', w7);
      grid.appendChild(card);
    }
    section.appendChild(grid);
    return section;
  }

  function renderTrendChart(doc, trend = [], { metric = 'tokens', mode = 'bar', onChangeMetric, onChangeMode } = {}, L) {
    const card = el(doc, 'div', 'd-card');
    const hd = el(doc, 'div', 'd-card-hd');
    hd.appendChild(el(doc, 'span', 'd-card-title', L.trendTitle));

    const ctrl = el(doc, 'div', 'd-controls');
    const metricSeg = el(doc, 'div', 'd-seg');
    for (const [id, lbl] of [
      ['tokens', L.metricTokens],
      ['cost', L.metricCost],
      ['requests', L.metricReqs],
      ['speed', L.metricSpeed],
      ['traffic', L.metricTraffic],
    ]) {
      const b = el(doc, 'button', 'd-seg-btn', lbl);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(metric === id));
      b.addEventListener('click', () => onChangeMetric?.(id));
      metricSeg.appendChild(b);
    }
    const modeSeg = el(doc, 'div', 'd-seg');
    for (const [id, lbl] of [['bar', L.modeBar], ['line', L.modeLine]]) {
      const b = el(doc, 'button', 'd-seg-btn', lbl);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(mode === id));
      b.addEventListener('click', () => onChangeMode?.(id));
      modeSeg.appendChild(b);
    }
    ctrl.appendChild(metricSeg);
    ctrl.appendChild(modeSeg);
    hd.appendChild(ctrl);
    card.appendChild(hd);

    if (!trend.length) {
      card.appendChild(el(doc, 'div', 'd-empty', L.noData));
      return card;
    }

    const W = 880;
    const H = 190;
    const padR = 14;
    const padT = 14;
    const padB = 26;
    const plotH = H - padT - padB;

    const valueOf = (b) => {
      if (metric === 'cost') return b.costUsd || 0;
      if (metric === 'requests') return b.requests || 0;
      if (metric === 'speed') return b.avgTps || 0;
      return b.tokens || 0;
    };

    const maxVal = Math.max(1e-6, ...trend.map(valueOf));
    const yTicks = [];
    let maxTickChars = 0;
    for (let g = 0; g <= 3; g++) {
      const tickVal = maxVal * (1 - g / 3);
      const tLbl = metric === 'cost' ? fmtUsd(tickVal) : metric === 'speed' ? `${tickVal.toFixed(0)}` : fmtTok(tickVal);
      if (tLbl.length > maxTickChars) maxTickChars = tLbl.length;
      yTicks.push({ g, y: padT + (plotH * g) / 3, tLbl });
    }
    const padL = Math.max(54, Math.min(76, maxTickChars * 7 + 12));
    const plotW = W - padL - padR;

    const svg = svgEl(doc, 'svg', { class: 'd-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L.trendTitle });

    // Horizontal gridlines
    for (const { y, tLbl } of yTicks) {
      svg.appendChild(svgEl(doc, 'line', { x1: padL, y1: y, x2: W - padR, y2: y, stroke: 'var(--d-bd)', 'stroke-width': 1 }));
      const tx = svgEl(doc, 'text', { x: padL - 6, y: y + 3, 'text-anchor': 'end', fill: 'var(--d-muted)', 'font-size': 10 });
      tx.textContent = tLbl;
      svg.appendChild(tx);
    }

    const stepX = plotW / Math.max(1, trend.length);
    if (mode === 'line') {
      const pts = trend.map((b, i) => {
        const x = padL + stepX * i + stepX / 2;
        const y = padT + plotH - (valueOf(b) / maxVal) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      });
      const areaPts = `${padL + stepX / 2},${padT + plotH} ${pts.join(' ')} ${padL + stepX * (trend.length - 0.5)},${padT + plotH}`;
      svg.appendChild(svgEl(doc, 'polygon', { points: areaPts, fill: 'var(--d-accent-soft)' }));
      svg.appendChild(svgEl(doc, 'polyline', { points: pts.join(' '), fill: 'none', stroke: 'var(--d-accent)', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      trend.forEach((b, i) => {
        const x = padL + stepX * i + stepX / 2;
        const y = padT + plotH - (valueOf(b) / maxVal) * plotH;
        const c = svgEl(doc, 'circle', { cx: x, cy: y, r: 3, fill: 'var(--d-accent)' });
        const title = svgEl(doc, 'title');
        title.textContent = `${b.label}: ${metric === 'cost' ? fmtUsd(b.costUsd) : metric === 'speed' ? `${b.avgTps} tok/s` : metric === 'requests' ? b.requests : fmtTok(b.tokens)}`;
        c.appendChild(title);
        svg.appendChild(c);
      });
    } else {
      const barW = Math.max(4, stepX * 0.66);
      trend.forEach((b, i) => {
        const x = padL + stepX * i + (stepX - barW) / 2;
        const total = valueOf(b);
        const totalH = (total / maxVal) * plotH;
        const yTop = padT + plotH - totalH;
        if (metric === 'traffic' && total > 0) {
          const deskH = ((b.desktopTokens || 0) / maxVal) * plotH;
          const cliH = ((b.cliTokens || 0) / maxVal) * plotH;
          svg.appendChild(svgEl(doc, 'rect', { x, y: padT + plotH - deskH, width: barW, height: Math.max(0, deskH), rx: 2, fill: 'var(--d-accent)' }));
          svg.appendChild(svgEl(doc, 'rect', { x, y: padT + plotH - deskH - cliH, width: barW, height: Math.max(0, cliH), rx: 2, fill: 'var(--d-purple)' }));
        } else if (metric === 'tokens' && total > 0) {
          const cH = ((b.cacheReadTokens || 0) / maxVal) * plotH;
          const iH = ((b.inputTokens || 0) / maxVal) * plotH;
          const oH = ((b.outputTokens || 0) / maxVal) * plotH;
          svg.appendChild(svgEl(doc, 'rect', { x, y: padT + plotH - cH, width: barW, height: Math.max(0, cH), rx: 2, fill: 'var(--d-ok)' }));
          svg.appendChild(svgEl(doc, 'rect', { x, y: padT + plotH - cH - iH, width: barW, height: Math.max(0, iH), rx: 1, fill: 'var(--d-accent)' }));
          svg.appendChild(svgEl(doc, 'rect', { x, y: padT + plotH - cH - iH - oH, width: barW, height: Math.max(0, oH), rx: 2, fill: 'var(--d-purple)' }));
        } else {
          const rect = svgEl(doc, 'rect', { x, y: yTop, width: barW, height: Math.max(0, totalH), rx: 2.5, fill: 'var(--d-accent)' });
          svg.appendChild(rect);
        }
        const hit = svgEl(doc, 'rect', { x, y: padT, width: barW, height: plotH, fill: 'transparent' });
        const title = svgEl(doc, 'title');
        title.textContent = `${b.label} | Tok ${fmtTok(b.tokens)} | Reqs ${b.requests} | ${fmtUsd(b.costUsd)} | ${b.avgTps} tok/s`;
        hit.appendChild(title);
        svg.appendChild(hit);
      });
    }

    // X-axis sparse labels
    const labelEvery = Math.max(1, Math.ceil(trend.length / 8));
    trend.forEach((b, i) => {
      if (i % labelEvery !== 0 && i !== trend.length - 1) return;
      const x = padL + stepX * i + stepX / 2;
      const tx = svgEl(doc, 'text', { x, y: H - 6, 'text-anchor': 'middle', fill: 'var(--d-muted)', 'font-size': 10 });
      tx.textContent = b.label;
      svg.appendChild(tx);
    });

    const wrap = el(doc, 'div', 'd-chart-wrap');
    wrap.appendChild(svg);
    card.appendChild(wrap);
    return card;
  }

  function renderHeatmap53w(doc, heatmap53w, L) {
    const card = el(doc, 'div', 'd-card');
    const hd = el(doc, 'div', 'd-card-hd');
    hd.appendChild(el(doc, 'span', 'd-card-title', L.heatmapTitle));
    const right = el(doc, 'div', 'd-heat-legend');
    right.appendChild(el(doc, 'span', '', `${L.activeDays}: ${heatmap53w?.activeDays || 0}  ·  ${L.less}`));
    for (let lv = 0; lv <= 4; lv++) {
      const sw = el(doc, 'span', 'd-heat-sw');
      sw.style.background = `var(--d-heat${lv})`;
      right.appendChild(sw);
    }
    right.appendChild(el(doc, 'span', '', L.more));
    hd.appendChild(right);
    card.appendChild(hd);

    const cells = Array.isArray(heatmap53w?.cells) ? heatmap53w.cells : [];
    const weeks = Math.max(1, heatmap53w?.weeks || 53);
    const cellSize = 11;
    const gap = 2;
    const pitch = cellSize + gap;
    const W = weeks * pitch + 24;
    const H = 7 * pitch + 8;

    const svg = svgEl(doc, 'svg', { class: 'd-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L.heatmapTitle });
    for (const c of cells) {
      const x = 18 + c.weekIndex * pitch;
      const y = 4 + c.dow * pitch;
      const rect = svgEl(doc, 'rect', {
        x,
        y,
        width: cellSize,
        height: cellSize,
        rx: 2.2,
        fill: `var(--d-heat${c.level || 0})`,
      });
      const title = svgEl(doc, 'title');
      title.textContent = `${c.date}: ${fmtTok(c.tokens)} tok · ${c.requests} reqs`;
      rect.appendChild(title);
      svg.appendChild(rect);
    }

    const wrap = el(doc, 'div', 'd-heat-wrap');
    wrap.appendChild(svg);
    card.appendChild(wrap);
    return card;
  }

  function renderModelTable(doc, models = [], L) {
    const card = el(doc, 'div', 'd-card');
    const hd = el(doc, 'div', 'd-card-hd');
    hd.appendChild(el(doc, 'span', 'd-card-title', L.modelsTitle));
    hd.appendChild(el(doc, 'span', 'd-card-sub', `${models.length} models`));
    card.appendChild(hd);

    if (!models.length) {
      card.appendChild(el(doc, 'div', 'd-empty', L.noData));
      return card;
    }

    const wrap = el(doc, 'div', 'd-table-wrap');
    const tbl = el(doc, 'table', 'd-table');
    const thead = doc.createElement('thead');
    const hr = doc.createElement('tr');
    const cols = [
      [L.colModel, false],
      [L.colReqs, true],
      [L.colTokens, true],
      [L.colCache, true],
      [L.colAvgTps, true],
      [L.colPeakTps, true],
      [L.colTtft, true],
      [L.colCost, true],
      [L.colStatus, true],
    ];
    for (const [lbl, isNum] of cols) {
      hr.appendChild(el(doc, 'th', isNum ? 'd-num' : '', lbl));
    }
    thead.appendChild(hr);
    tbl.appendChild(thead);

    const tbody = doc.createElement('tbody');
    for (const m of models) {
      const tr = doc.createElement('tr');
      tr.appendChild(el(doc, 'td', '', m.label || m.id));
      tr.appendChild(el(doc, 'td', 'd-num', String(m.requests || 0)));
      tr.appendChild(el(doc, 'td', 'd-num', fmtTok(m.tokens || 0)));
      tr.appendChild(el(doc, 'td', 'd-num', Number.isFinite(m.cacheHitPercent) ? `${m.cacheHitPercent.toFixed(1)}%` : '—'));
      tr.appendChild(el(doc, 'td', 'd-num', Number.isFinite(m.avgTps) ? `${m.avgTps.toFixed(1)}` : '—'));
      tr.appendChild(el(doc, 'td', 'd-num', Number.isFinite(m.peakTps) ? `${m.peakTps.toFixed(1)}` : '—'));
      tr.appendChild(el(doc, 'td', 'd-num', Number.isFinite(m.avgTtftMs) ? `${(m.avgTtftMs / 1000).toFixed(2)}s` : '—'));
      tr.appendChild(el(doc, 'td', 'd-num', fmtUsd(m.costUsd)));

      const statusTd = el(doc, 'td', 'd-num');
      if (m.anomalies > 0) {
        const p = el(doc, 'span', 'd-pill', `${m.anomalies} anom`);
        p.setAttribute('data-tone', 'warn');
        statusTd.appendChild(p);
      }
      if (m.errors > 0) {
        const p = el(doc, 'span', 'd-pill', `${m.errors} err`);
        p.setAttribute('data-tone', 'err');
        statusTd.appendChild(p);
      }
      if (!m.anomalies && !m.errors) {
        const p = el(doc, 'span', 'd-pill', 'OK');
        p.setAttribute('data-tone', 'ok');
        statusTd.appendChild(p);
      }
      tr.appendChild(statusTd);
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);
    wrap.appendChild(tbl);
    card.appendChild(wrap);
    return card;
  }

  function renderActivityGrids(doc, dailyActivity = [], weeklyActivity = [], L) {
    const grid = el(doc, 'div', 'd-act-grid');

    const buildMiniBarCard = (title, items, labelKey) => {
      const card = el(doc, 'div', 'd-card');
      card.appendChild(el(doc, 'span', 'd-card-title', title));
      const maxTok = Math.max(1, ...items.map((x) => x.tokens || 0));
      const W = 440;
      const H = 135;
      const svg = svgEl(doc, 'svg', { class: 'd-svg', viewBox: `0 0 ${W} ${H}` });
      const step = (W - 20) / Math.max(1, items.length);
      const bw = Math.max(4, step * 0.68);
      items.forEach((it, idx) => {
        const h = ((it.tokens || 0) / maxTok) * 96;
        const x = 10 + idx * step + (step - bw) / 2;
        const y = 106 - h;
        const rect = svgEl(doc, 'rect', { x, y, width: bw, height: Math.max(2, h), rx: 2, fill: it.tokens > 0 ? 'var(--d-accent)' : 'var(--d-heat0)' });
        const t = svgEl(doc, 'title');
        t.textContent = `${it[labelKey]}: ${fmtTok(it.tokens)} tok · ${it.requests} reqs`;
        rect.appendChild(t);
        svg.appendChild(rect);
        if (items.length <= 7 || idx % 4 === 0) {
          const tx = svgEl(doc, 'text', { x: x + bw / 2, y: 124, 'text-anchor': 'middle', fill: 'var(--d-muted)', 'font-size': 9.5 });
          tx.textContent = String(it[labelKey] || '').slice(-5);
          svg.appendChild(tx);
        }
      });
      card.appendChild(svg);
      return card;
    };

    grid.appendChild(buildMiniBarCard(L.dailyTitle, dailyActivity, 'label'));
    grid.appendChild(buildMiniBarCard(L.weeklyTitle, weeklyActivity, 'date'));
    return grid;
  }

  return {
    fmtTok,
    fmtUsd,
    renderKpiStrip,
    renderQuotaPools,
    renderTrendChart,
    renderHeatmap53w,
    renderModelTable,
    renderActivityGrids,
  };
});
