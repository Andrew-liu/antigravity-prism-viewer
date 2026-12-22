// Antigravity Prism Viewer — 4-Icon Hover Detail Cards & Light/Dark Side-by-Side Color Customizer
// Strictly 0 innerHTML / outerHTML / insertAdjacentHTML; pure DOM & SVG construction.
(function (root, factory) {
  const api = factory(root);
  if (root) root.__agPrismTelemetryStripCards = api;
  if (typeof window !== 'undefined' && window && window !== root) {
    window.__agPrismTelemetryStripCards = api;
  }
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ITEMS = Object.freeze(['token', 'cache', 'context', 'quota']);
  const CAT_PALETTE = Object.freeze(['#60A5FA', '#34D399', '#C084FC', '#FBBF24', '#F472B6', '#38BDF8', '#FB923C', '#94A3B8']);
  const CONV_GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const PATH_CONV_RE = /\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i;

  function normConvId(raw) {
    const s = typeof raw === 'string' ? raw.trim() : '';
    return s && CONV_GUID_RE.test(s) ? s.toLowerCase() : '';
  }

  function resolveActiveConversationId(doc, win, hostEl) {
    try {
      const localCv = hostEl && typeof hostEl.closest === 'function' ? hostEl.closest('[data-testid="conversation-view"]') : null;
      const fromLocal = normConvId(localCv?.getAttribute?.('data-cascade-id'));
      if (fromLocal) return fromLocal;
    } catch {}
    try {
      const cv =
        doc?.querySelector?.('[data-testid="conversation-view"][data-cascade-id]') ||
        doc?.querySelector?.('[data-testid="conversation-view"]');
      const fromDom = normConvId(cv?.getAttribute?.('data-cascade-id'));
      if (fromDom) return fromDom;
    } catch {}
    try {
      const m = PATH_CONV_RE.exec(String(win?.location?.pathname || ''));
      const fromPath = normConvId(m && m[1]);
      if (fromPath) return fromPath;
    } catch {}
    try {
      const fromApi = normConvId((win?.__agPrism || G?.__agPrism)?.getActiveConversationId?.());
      if (fromApi) return fromApi;
    } catch {}
    return '';
  }

  function resetSessionState(state, nextConvId) {
    if (!state || typeof state !== 'object') return;
    state.activeConvId = normConvId(nextConvId);
    state.model = '';
    state.tps = null;
    state.latestTps = null;
    state.ttftSec = null;
    state.totalTokens = 0;
    state.inputTokens = 0;
    state.cacheReadTokens = 0;
    state.cacheHitPct = null;
    state.ownTokens = 0;
    state.subagentTokens = 0;
    state.subagentCount = 0;
    state.usedFraction = 0;
    state.usedTokens = 0;
    state.maxTokens = 0;
    state.categories = [];
  }

  function applyMetricsPayload(state, payload, expectedConvId) {
    if (!state || !payload || typeof payload !== 'object') return false;
    const sp = payload.speed || payload;
    const expected = normConvId(expectedConvId);
    const incoming = normConvId(sp?.conversationId || payload.conversationId);
    if (expected && incoming && incoming !== expected) return false;
    const targetCid = incoming || expected;
    if (targetCid && targetCid !== state.activeConvId) {
      resetSessionState(state, targetCid);
    }
    const cx = sp?.context || payload.context || null;
    if (cx) {
      if (Number.isFinite(cx.usedFraction)) state.usedFraction = cx.usedFraction;
      if (Number.isFinite(cx.usedTokens)) state.usedTokens = cx.usedTokens;
      if (Number.isFinite(cx.maxTokens) && cx.maxTokens > 0) state.maxTokens = cx.maxTokens;
      if (cx.model) state.model = cx.model;
      if (Array.isArray(cx.categories) && cx.categories.length) state.categories = cx.categories;
    }
    if (sp?.model && !state.model) state.model = sp.model;
    if (Number.isFinite(sp?.tps)) state.tps = sp.tps;
    if (Number.isFinite(sp?.latestTps)) state.latestTps = sp.latestTps;
    if (Number.isFinite(sp?.ttftSeconds)) state.ttftSec = sp.ttftSeconds;

    const tu = sp?.taskUsage || payload.taskUsage || null;
    if (tu) {
      const own = tu.own || {};
      const del = tu.delegated || {};
      const tot = tu.total || own;
      state.ownTokens = Number(own.totalTokens) || 0;
      state.subagentTokens = Number(del.totalTokens) || Math.max(0, (Number(tot.totalTokens) || 0) - state.ownTokens);
      state.subagentCount = Number(tu.subagents) || 0;
      state.totalTokens = Number(tot.totalTokens) || state.ownTokens + state.subagentTokens;
      state.inputTokens = Number(tot.inputTokens) || 0;
      state.cacheReadTokens = Number(tot.cacheReadTokens) || 0;
      const totIn = state.inputTokens + state.cacheReadTokens;
      if (totIn > 0) state.cacheHitPct = Number(((state.cacheReadTokens / totIn) * 100).toFixed(1));
    } else if (Number.isFinite(sp?.cacheHitPercent)) {
      state.cacheHitPct = sp.cacheHitPercent;
    }
    return true;
  }

  const LABELS = Object.freeze({
    'zh-CN': {
      token: 'Token',
      cache: '缓存',
      context: '上下文',
      quota: '5h 额度',
      quota7d: '7d 额度',
      tokenTitle: 'Token 与吞吐速率',
      cacheTitle: '缓存命中与子代理分摊',
      contextTitle: '上下文窗口构成',
      quotaTitle: '五小时与周配额',
      colorsTitle: '四项自由换色（浅/深色对照）',
      lightMode: '浅色模式',
      darkMode: '深色模式',
      throughput: '当前吞吐',
      latestRate: '最近速率',
      ttft: '首字延迟',
      totalTok: '本会话总计',
      hitRate: '缓存命中率',
      cacheRead: '缓存读取',
      uncachedIn: '未缓存输入',
      mainVsSub: '主会话 / 子代理',
      ctxUsed: '上下文已用',
      ctxFree: '剩余空间',
      activeModel: '当前模型',
      fiveHour: '5 小时额度',
      weekly: '7 天周额度',
      resetting: '即将刷新',
      healthy: '充裕',
      tight: '偏紧',
      low: '偏低',
      openDash: '全屏统计大盘',
      openSide: '侧栏四视图',
      openAnom: '缓存异常日志',
      compactBtn: '填入 /compact',
      resetColors: '恢复默认配色',
      metricCol: '图标项',
    },
    'zh-TW': {
      token: 'Token',
      cache: '快取',
      context: '上下文',
      quota: '5h 額度',
      quota7d: '7d 額度',
      tokenTitle: 'Token 與吞吐速率',
      cacheTitle: '快取命中與子代理分攤',
      contextTitle: '上下文視窗構成',
      quotaTitle: '五小時與週配額',
      colorsTitle: '四項自由換色（淺/深色對照）',
      lightMode: '淺色模式',
      darkMode: '深色模式',
      throughput: '目前吞吐',
      latestRate: '最近速率',
      ttft: '首字延遲',
      totalTok: '本工作階段總計',
      hitRate: '快取命中率',
      cacheRead: '快取讀取',
      uncachedIn: '未快取輸入',
      mainVsSub: '主會話 / 子代理',
      ctxUsed: '上下文已用',
      ctxFree: '剩餘空間',
      activeModel: '目前模型',
      fiveHour: '5 小時額度',
      weekly: '7 天週額度',
      resetting: '即將刷新',
      healthy: '充裕',
      tight: '偏緊',
      low: '偏低',
      openDash: '全螢幕統計大盤',
      openSide: '側欄四視圖',
      openAnom: '快取異常日誌',
      compactBtn: '填入 /compact',
      resetColors: '恢復預設配色',
      metricCol: '圖示項',
    },
    en: {
      token: 'Token',
      cache: 'Cache',
      context: 'Context',
      quota: '5h Quota',
      quota7d: '7d Quota',
      tokenTitle: 'Tokens & Throughput',
      cacheTitle: 'Cache Hit & Subagent Split',
      contextTitle: 'Context Window Breakdown',
      quotaTitle: '5-Hour & Weekly Quota',
      colorsTitle: '4-Icon Colors (Light vs Dark)',
      lightMode: 'Light Mode',
      darkMode: 'Dark Mode',
      throughput: 'Throughput',
      latestRate: 'Latest Rate',
      ttft: 'TTFT',
      totalTok: 'Session Total',
      hitRate: 'Cache Hit Rate',
      cacheRead: 'Cache Read',
      uncachedIn: 'Uncached Input',
      mainVsSub: 'Main / Subagents',
      ctxUsed: 'Context Used',
      ctxFree: 'Remaining',
      activeModel: 'Active Model',
      fiveHour: '5h Quota',
      weekly: 'Weekly Quota',
      resetting: 'Resetting',
      healthy: 'Healthy',
      tight: 'Tight',
      low: 'Low',
      openDash: 'Full Dashboard',
      openSide: 'Sidebar Views',
      openAnom: 'Cache Anomalies',
      compactBtn: 'Insert /compact',
      resetColors: 'Reset Defaults',
      metricCol: 'Item',
    },
  });

  function resolveLabels(lang) {
    const raw = String(lang || '').toLowerCase();
    if (raw.startsWith('zh-tw') || raw.startsWith('zh-hk') || raw.startsWith('zh-hant')) return LABELS['zh-TW'];
    if (raw.startsWith('zh') || raw === 'yue') return LABELS['zh-CN'];
    return LABELS.en;
  }

  function el(doc, tag, cls, txt) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (txt !== undefined && txt !== null) node.textContent = String(txt);
    return node;
  }

  function svgIcon(doc, kind) {
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    const add = (t, attrs) => {
      const n = doc.createElementNS(SVG_NS, t);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      svg.appendChild(n);
    };
    if (kind === 'token') {
      add('path', { d: 'M9 1.8L3.6 9h4.1L7 14.2 12.4 7H8.3L9 1.8Z' });
    } else if (kind === 'cache') {
      add('ellipse', { cx: 8, cy: 4.1, rx: 5, ry: 2 });
      add('path', { d: 'M3 4.1v7.8c0 1.4 10 1.4 10 0V4.1' });
      add('path', { d: 'M3 8c0 1.4 10 1.4 10 0' });
    } else if (kind === 'context') {
      add('circle', { cx: 8, cy: 8, r: 5.5 });
      add('path', { d: 'M8 2.5V8l4.4 2.6' });
    } else if (kind === 'quota') {
      add('circle', { cx: 8, cy: 8, r: 5.5 });
      add('path', { d: 'M8 4.6v3.5l2.4 1.5' });
    } else if (kind === 'dashboard') {
      add('rect', { x: 2.2, y: 2.2, width: 4.8, height: 5.2, rx: 1.1 });
      add('rect', { x: 9, y: 2.2, width: 4.8, height: 3.2, rx: 1.1 });
      add('rect', { x: 9, y: 7.4, width: 4.8, height: 6.4, rx: 1.1 });
      add('rect', { x: 2.2, y: 9.4, width: 4.8, height: 4.4, rx: 1.1 });
    } else if (kind === 'colors') {
      add('circle', { cx: 8, cy: 8, r: 5.6 });
      add('circle', { cx: 6.1, cy: 6.4, r: 0.9 });
      add('circle', { cx: 9.7, cy: 6.2, r: 0.9 });
      add('circle', { cx: 6.3, cy: 9.8, r: 0.9 });
    }
    return svg;
  }

  function fmtTok(n) {
    if (!Number.isFinite(n) || n < 0) return '—';
    if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}k`;
    return String(Math.round(n));
  }

  function fmtEta(ms, resettingTxt) {
    if (!Number.isFinite(ms) || ms <= 0) return resettingTxt || '0m';
    const secs = Math.max(1, Math.round(ms / 1000));
    const d = Math.floor(secs / 86400);
    const h = Math.floor((secs % 86400) / 3600);
    const m = Math.floor((secs % 3600) / 60);
    if (d > 0) return `${d}d${h}h`;
    if (h > 0) return `${h}h${m}m`;
    return `${Math.max(1, m)}m`;
  }

  function parseQuotaWindow(b, nowMs = Date.now()) {
    if (!b || b.available === false || b.disabled) return null;
    if (b.expired) return { rem: 1, resetMs: 0, expired: true };
    const v = Number(b.remaining ?? b.remainingFraction);
    if (!Number.isFinite(v)) return null;
    const resetAt = typeof b.resetAt === 'number' ? b.resetAt : Date.parse(b.resetAt || b.resetTime || '');
    const hasReset = Number.isFinite(resetAt) && resetAt > 0;
    if (hasReset && resetAt <= nowMs) return { rem: 1, resetMs: 0, expired: true };
    return { rem: Math.max(0, Math.min(1, v)), resetMs: hasReset ? Math.max(0, resetAt - nowMs) : 0, expired: false };
  }

  function addKv(doc, grid, k, v) {
    grid.appendChild(el(doc, 'span', 'ag-kv-k', k));
    grid.appendChild(el(doc, 'span', 'ag-kv-v', v));
  }

  function mkActionBtn(doc, label, onClick, primary = false) {
    const b = el(doc, 'button', 'ag-act-btn', label);
    b.type = 'button';
    if (primary) b.setAttribute('data-primary', '1');
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      onClick();
    });
    return b;
  }

  function renderDetailCard(doc, cardKind, state, actions) {
    const L = resolveLabels(state.lang);
    const card = el(doc, 'div', cardKind === 'colors' ? 'ag-card ag-card-colors' : 'ag-card');
    card.setAttribute('data-card-kind', cardKind);

    if (cardKind === 'token') {
      const hd = el(doc, 'div', 'ag-card-hd');
      const title = el(doc, 'span', 'ag-card-title');
      title.appendChild(svgIcon(doc, 'token'));
      title.appendChild(el(doc, 'span', '', L.tokenTitle));
      const badge = el(doc, 'span', 'ag-card-badge', state.model || '—');
      hd.appendChild(title);
      hd.appendChild(badge);
      card.appendChild(hd);

      const hero = el(doc, 'div', 'ag-hero');
      const hMain = el(doc, 'div', 'ag-hero-main');
      hMain.appendChild(el(doc, 'span', 'ag-hero-val', Number.isFinite(state.tps) ? state.tps.toFixed(1) : fmtTok(state.totalTokens)));
      hMain.appendChild(el(doc, 'span', 'ag-hero-unit', Number.isFinite(state.tps) ? 'tok/s' : 'tokens'));
      const hSide = el(doc, 'div', 'ag-hero-side');
      hSide.appendChild(el(doc, 'span', '', L.totalTok));
      hSide.appendChild(el(doc, 'strong', '', fmtTok(state.totalTokens)));
      hero.appendChild(hMain);
      hero.appendChild(hSide);
      card.appendChild(hero);

      const stats = el(doc, 'div', 'ag-stat-pills');
      for (const [lbl, val] of [
        [L.latestRate, Number.isFinite(state.latestTps) ? `${state.latestTps.toFixed(1)} tok/s` : '—'],
        [L.ttft, Number.isFinite(state.ttftSec) ? `${state.ttftSec.toFixed(2)}s` : '—'],
      ]) {
        const box = el(doc, 'div', 'ag-stat-box');
        box.appendChild(el(doc, 'span', 'ag-stat-lbl', lbl));
        box.appendChild(el(doc, 'span', 'ag-stat-num', val));
        stats.appendChild(box);
      }
      card.appendChild(stats);

      const foot = el(doc, 'div', 'ag-card-actions');
      foot.appendChild(mkActionBtn(doc, L.openDash, () => actions.openDashboard('overview'), true));
      card.appendChild(foot);
      return card;
    }

    if (cardKind === 'cache') {
      const hd = el(doc, 'div', 'ag-card-hd');
      const title = el(doc, 'span', 'ag-card-title');
      title.appendChild(svgIcon(doc, 'cache'));
      title.appendChild(el(doc, 'span', '', L.cacheTitle));
      const hitStr = Number.isFinite(state.cacheHitPct) ? `${state.cacheHitPct.toFixed(1)}%` : '—';
      const badge = el(doc, 'span', 'ag-card-badge', Number.isFinite(state.cacheHitPct) ? (state.cacheHitPct >= 60 ? L.healthy : state.cacheHitPct >= 25 ? L.tight : L.low) : '—');
      if (Number.isFinite(state.cacheHitPct)) {
        badge.setAttribute('data-tone', state.cacheHitPct >= 60 ? 'ok' : state.cacheHitPct >= 25 ? 'warn' : 'err');
      }
      hd.appendChild(title);
      hd.appendChild(badge);
      card.appendChild(hd);

      const hero = el(doc, 'div', 'ag-hero');
      const hMain = el(doc, 'div', 'ag-hero-main');
      hMain.appendChild(el(doc, 'span', 'ag-hero-val', hitStr));
      hMain.appendChild(el(doc, 'span', 'ag-hero-unit', L.hitRate));
      const hSide = el(doc, 'div', 'ag-hero-side');
      hSide.appendChild(el(doc, 'span', '', L.cacheRead));
      hSide.appendChild(el(doc, 'strong', '', fmtTok(state.cacheReadTokens)));
      hero.appendChild(hMain);
      hero.appendChild(hSide);
      card.appendChild(hero);

      const pctHit = Math.max(0, Math.min(100, Number(state.cacheHitPct) || 0));
      const track = el(doc, 'div', 'ag-bar-track');
      const fillHit = el(doc, 'div', 'ag-bar-seg');
      fillHit.style.width = `${pctHit}%`;
      fillHit.style.background = 'var(--ag-c-cache)';
      const fillMiss = el(doc, 'div', 'ag-bar-seg');
      fillMiss.style.width = `${Math.max(0, 100 - pctHit)}%`;
      fillMiss.style.background = 'rgba(148,163,184,0.34)';
      track.appendChild(fillHit);
      track.appendChild(fillMiss);
      card.appendChild(track);

      const grid = el(doc, 'div', 'ag-kv-grid');
      addKv(doc, grid, L.cacheRead, fmtTok(state.cacheReadTokens));
      addKv(doc, grid, L.uncachedIn, fmtTok(state.inputTokens));
      if (state.subagentCount > 0) {
        addKv(doc, grid, L.mainVsSub, `${fmtTok(state.ownTokens)} / ${fmtTok(state.subagentTokens)} (${state.subagentCount})`);
      }
      card.appendChild(grid);

      const foot = el(doc, 'div', 'ag-card-actions');
      foot.appendChild(mkActionBtn(doc, L.openAnom, () => actions.openDashboard('requests'), true));
      card.appendChild(foot);
      return card;
    }

    if (cardKind === 'context') {
      const pct = Math.round(Math.max(0, Math.min(100, (state.usedFraction || 0) * 100)));
      const hd = el(doc, 'div', 'ag-card-hd');
      const title = el(doc, 'span', 'ag-card-title');
      title.appendChild(svgIcon(doc, 'context'));
      title.appendChild(el(doc, 'span', '', L.contextTitle));
      const badge = el(doc, 'span', 'ag-card-badge', `${pct}%`);
      if (pct >= 85) badge.setAttribute('data-tone', 'err');
      else if (pct >= 70) badge.setAttribute('data-tone', 'warn');
      else badge.setAttribute('data-tone', 'ok');
      hd.appendChild(title);
      hd.appendChild(badge);
      card.appendChild(hd);

      const maxTok = Math.max(1, state.maxTokens || 200000);
      const freeTok = Math.max(0, maxTok - (state.usedTokens || 0));
      const hero = el(doc, 'div', 'ag-hero');
      const hMain = el(doc, 'div', 'ag-hero-main');
      hMain.appendChild(el(doc, 'span', 'ag-hero-val', `${pct}%`));
      hMain.appendChild(el(doc, 'span', 'ag-hero-unit', `${fmtTok(state.usedTokens)} / ${fmtTok(maxTok)}`));
      const hSide = el(doc, 'div', 'ag-hero-side');
      hSide.appendChild(el(doc, 'span', '', L.ctxFree));
      hSide.appendChild(el(doc, 'strong', '', fmtTok(freeTok)));
      hero.appendChild(hMain);
      hero.appendChild(hSide);
      card.appendChild(hero);

      const cats = Array.isArray(state.categories) && state.categories.length > 0
        ? state.categories.slice(0, 8)
        : [{ label: L.ctxUsed, tokens: state.usedTokens || 0 }];

      const track = el(doc, 'div', 'ag-bar-track');
      cats.forEach((c, idx) => {
        const seg = el(doc, 'div', 'ag-bar-seg');
        const w = Math.max(0, Math.min(100, ((c.tokens || 0) / maxTok) * 100));
        seg.style.width = `${w.toFixed(2)}%`;
        seg.style.background = CAT_PALETTE[idx % CAT_PALETTE.length];
        track.appendChild(seg);
      });
      card.appendChild(track);

      const list = el(doc, 'div', 'ag-cat-list');
      cats.forEach((c, idx) => {
        const row = el(doc, 'div', 'ag-cat-row');
        const left = el(doc, 'span', 'ag-cat-left');
        const dot = el(doc, 'span', 'ag-cat-dot');
        dot.style.background = CAT_PALETTE[idx % CAT_PALETTE.length];
        left.appendChild(dot);
        left.appendChild(el(doc, 'span', '', c.label || `Group ${idx + 1}`));
        row.appendChild(left);
        row.appendChild(el(doc, 'span', 'ag-kv-v', fmtTok(c.tokens)));
        list.appendChild(row);
      });
      card.appendChild(list);

      const foot = el(doc, 'div', 'ag-card-actions');
      if (pct >= 80 && typeof actions.insertCompact === 'function') {
        foot.appendChild(mkActionBtn(doc, L.compactBtn, () => actions.insertCompact(), true));
        foot.appendChild(mkActionBtn(doc, L.openDash, () => actions.openDashboard('session')));
      } else {
        foot.appendChild(mkActionBtn(doc, L.openDash, () => actions.openDashboard('session'), true));
      }
      card.appendChild(foot);
      return card;
    }

    if (cardKind === 'quota') {
      const hd = el(doc, 'div', 'ag-card-hd');
      const title = el(doc, 'span', 'ag-card-title');
      title.appendChild(svgIcon(doc, 'quota'));
      title.appendChild(el(doc, 'span', '', L.quotaTitle));
      const activeQ = resolveDisplayedQuota(state, L);
      const remCur = Number.isFinite(activeQ.rem) ? activeQ.rem : null;
      const tone = remCur == null ? '' : remCur <= 0.15 ? 'err' : remCur <= 0.35 ? 'warn' : 'ok';
      const badge = el(doc, 'span', 'ag-card-badge', remCur == null ? '—' : remCur <= 0.15 ? L.low : remCur <= 0.35 ? L.tight : L.healthy);
      if (tone) badge.setAttribute('data-tone', tone);
      hd.appendChild(title);
      hd.appendChild(badge);
      card.appendChild(hd);

      if (Array.isArray(state.quotaGroups) && state.quotaGroups.length > 1) {
        const tabs = el(doc, 'div', 'ag-tabs');
        for (const grp of state.quotaGroups) {
          const gid = grp.id || grp.name || '';
          const tb = el(doc, 'button', 'ag-tab-btn', grp.shortName || grp.name || gid);
          tb.type = 'button';
          tb.setAttribute('aria-pressed', String(gid === state.activeQuotaGroupId));
          tb.addEventListener('click', (ev) => {
            ev.stopPropagation();
            actions.selectQuotaGroup(gid);
          });
          tabs.appendChild(tb);
        }
        card.appendChild(tabs);
      }

      const addQuotaBar = (winKey, lbl, rem, resetMs) => {
        const row = el(doc, 'button', 'ag-q-row');
        row.type = 'button';
        row.setAttribute('data-quota-win', winKey);
        row.setAttribute('aria-pressed', String(activeQ.window === winKey));
        row.addEventListener('click', (ev) => {
          ev.stopPropagation();
          actions.selectQuotaWindow?.(winKey);
        });
        const meta = el(doc, 'div', 'ag-q-meta');
        const lblWrap = el(doc, 'span', 'ag-q-lbl');
        lblWrap.appendChild(el(doc, 'span', 'ag-q-dot'));
        lblWrap.appendChild(el(doc, 'span', 'ag-kv-k', lbl));
        meta.appendChild(lblWrap);
        const pctVal = rem == null ? '—' : `${Math.round(rem * 100)}%`;
        const etaStr = resetMs > 0 ? ` · ${fmtEta(resetMs, L.resetting)}` : '';
        meta.appendChild(el(doc, 'span', 'ag-kv-v', `${pctVal}${etaStr}`));
        const trk = el(doc, 'div', 'ag-bar-track');
        const seg = el(doc, 'div', 'ag-bar-seg');
        seg.style.width = `${rem == null ? 0 : Math.round(rem * 100)}%`;
        seg.style.background = rem != null && rem <= 0.15 ? '#EF4444' : rem != null && rem <= 0.35 ? '#F59E0B' : 'var(--ag-c-quota)';
        trk.appendChild(seg);
        row.appendChild(meta);
        row.appendChild(trk);
        card.appendChild(row);
      };

      addQuotaBar('5h', L.fiveHour, state.fiveHourRemaining, state.fiveHourResetMs);
      if (state.weeklyRemaining != null) {
        addQuotaBar('7d', L.weekly, state.weeklyRemaining, state.weeklyResetMs);
      }

      const foot = el(doc, 'div', 'ag-card-actions');
      foot.appendChild(mkActionBtn(doc, L.openDash, () => actions.openDashboard('overview'), true));
      card.appendChild(foot);
      return card;
    }

    // Light vs Dark side-by-side 4-icon color customizer card
    const hd = el(doc, 'div', 'ag-card-hd');
    const title = el(doc, 'span', 'ag-card-title');
    title.appendChild(svgIcon(doc, 'colors'));
    title.appendChild(el(doc, 'span', '', L.colorsTitle));
    hd.appendChild(title);
    card.appendChild(hd);

    const compare = el(doc, 'div', 'ag-col-compare');
    for (const mode of ['light', 'dark']) {
      const box = el(doc, 'div', 'ag-col-preview');
      box.setAttribute('data-mode', mode);
      box.appendChild(el(doc, 'span', 'ag-col-preview-lbl', mode === 'light' ? L.lightMode : L.darkMode));
      const row = el(doc, 'div', 'ag-col-preview-row');
      for (const item of ITEMS) {
        const chip = el(doc, 'span', 'ag-col-chip');
        chip.setAttribute('data-preview', `${mode}-${item}`);
        const hex = state.colors?.[mode]?.[item] || '#60A5FA';
        chip.style.color = hex;
        const ico = el(doc, 'span', 'ag-pill-ico');
        ico.appendChild(svgIcon(doc, item));
        chip.appendChild(ico);
        chip.appendChild(el(doc, 'span', '', L[item]));
        row.appendChild(chip);
      }
      box.appendChild(row);
      compare.appendChild(box);
    }
    card.appendChild(compare);

    const table = el(doc, 'div', 'ag-col-table');
    table.appendChild(el(doc, 'span', 'ag-col-th', L.metricCol));
    table.appendChild(el(doc, 'span', 'ag-col-th', L.lightMode));
    table.appendChild(el(doc, 'span', 'ag-col-th', L.darkMode));

    for (const item of ITEMS) {
      table.appendChild(el(doc, 'span', 'ag-col-item', L[item]));
      for (const mode of ['light', 'dark']) {
        const wrap = el(doc, 'label', 'ag-col-pick');
        const hex = state.colors?.[mode]?.[item] || '#60A5FA';
        const inp = doc.createElement('input');
        inp.type = 'color';
        inp.value = hex;
        inp.setAttribute('data-color-mode', mode);
        inp.setAttribute('data-color-item', item);
        const hexSpan = el(doc, 'span', 'ag-col-hex', hex.toUpperCase());
        inp.addEventListener('input', (ev) => {
          ev.stopPropagation();
          const val = String(inp.value || '').toUpperCase();
          hexSpan.textContent = val;
          const prevChip = card.querySelector(`[data-preview="${mode}-${item}"]`);
          if (prevChip) prevChip.style.color = val;
          actions.updateColor(mode, item, val);
        });
        wrap.appendChild(inp);
        wrap.appendChild(hexSpan);
        table.appendChild(wrap);
      }
    }
    card.appendChild(table);

    const foot = el(doc, 'div', 'ag-card-actions');
    const presetsWrap = el(doc, 'div', 'ag-presets-row');
    const presets = (G?.__agPrismTelemetryStripCss?.COLOR_PRESETS || []);
    for (const preset of presets) {
      const pb = mkActionBtn(doc, preset.id.toUpperCase(), () => actions.applyColorPreset(preset));
      presetsWrap.appendChild(pb);
    }
    foot.appendChild(presetsWrap);
    foot.appendChild(mkActionBtn(doc, L.resetColors, () => actions.resetColors()));
    card.appendChild(foot);
    return card;
  }

  function computeSafeCardHorizontalBounds(win, doc) {
    const vw = Number(win?.innerWidth || doc?.documentElement?.clientWidth || 1280);
    const pad = 12;
    const base = { minLeft: pad, maxRight: Math.max(pad + 220, vw - pad) };
    if (!doc || vw <= 0) return base;
    const body = doc.body;
    const bodyHole =
      body?.getAttribute?.('data-has-browser-hole') === 'true' ||
      body?.getAttribute?.('data-has-drawer-browser-hole') === 'true';
    const readR = (n) => {
      if (!n || typeof n.getBoundingClientRect !== 'function') return null;
      try {
        const r = n.getBoundingClientRect();
        if (!r || !Number.isFinite(r.width) || !Number.isFinite(r.height)) return null;
        const left = Number.isFinite(r.left) ? r.left : Number(r.x) || 0;
        const right = Number.isFinite(r.right) ? r.right : left + r.width;
        return r.width >= 80 && r.height >= 80 && r.width < vw * 0.96 ? { left, right, width: r.width } : null;
      } catch {
        return null;
      }
    };
    let hole = null;
    try {
      const nodes =
        typeof doc.querySelectorAll === 'function'
          ? doc.querySelectorAll(
              '[data-side-panel-body][data-has-browser-hole="true"],[data-pane-id][data-has-browser-hole="true"],[data-testid="aux-pane-split"] [data-has-browser-hole="true"],.browser-hole-ancestor[data-has-browser-hole="true"],webview'
            )
          : [];
      for (const n of Array.from(nodes || [])) {
        if (!n || n === body || n === doc.documentElement) continue;
        const r = readR(n);
        if (r && (!hole || r.width < hole.width)) hole = r;
      }
    } catch {}
    if (bodyHole || hole) {
      try {
        const aux = doc.querySelector?.('[data-testid="aux-pane-split"]');
        const kids = aux ? Array.from(aux.children || []).filter((c) => c && c.nodeType === 1) : [];
        if (kids.length >= 2) {
          const ar = readR(kids[kids.length - 1]);
          if (ar && (!hole || (hole.left >= ar.left - 8 && hole.right <= ar.right + 8))) hole = ar;
        }
      } catch {}
    }
    if (!hole) return base;
    const leftAvail = Math.max(0, Math.floor(hole.left));
    const rightAvail = Math.max(0, Math.floor(vw - hole.right));
    if (leftAvail >= rightAvail && leftAvail >= 260) {
      return { minLeft: pad, maxRight: Math.max(pad + 220, leftAvail - pad) };
    }
    if (rightAvail > leftAvail && rightAvail >= 260) {
      return { minLeft: Math.min(vw - 232, Math.ceil(hole.right) + pad), maxRight: Math.max(pad + 220, vw - pad) };
    }
    return base;
  }

  const QUOTA_WIN_STORAGE_KEY = 'ag-prism:quotaWindow.v1';

  function readSavedQuotaWindow(win) {
    try {
      const v = win?.localStorage?.getItem?.(QUOTA_WIN_STORAGE_KEY);
      return v === '7d' ? '7d' : '5h';
    } catch {
      return '5h';
    }
  }

  function saveQuotaWindow(win, winKey) {
    const clean = winKey === '7d' ? '7d' : '5h';
    try { win?.localStorage?.setItem?.(QUOTA_WIN_STORAGE_KEY, clean); } catch {}
    return clean;
  }

  function resolveDisplayedQuota(state, L) {
    const pref = state?.activeQuotaWindow === '7d' ? '7d' : '5h';
    if (pref === '7d' && Number.isFinite(state?.weeklyRemaining)) {
      return { window: '7d', rem: state.weeklyRemaining, resetMs: state.weeklyResetMs || 0, label: L?.quota7d || '7d' };
    }
    return {
      window: '5h',
      rem: Number.isFinite(state?.fiveHourRemaining) ? state.fiveHourRemaining : null,
      resetMs: state?.fiveHourResetMs || 0,
      label: L?.quota || '5h',
    };
  }

  return {
    ITEMS,
    QUOTA_WIN_STORAGE_KEY,
    resolveLabels,
    svgIcon,
    fmtTok,
    fmtEta,
    parseQuotaWindow,
    renderDetailCard,
    resolveActiveConversationId,
    resetSessionState,
    applyMetricsPayload,
    computeSafeCardHorizontalBounds,
    readSavedQuotaWindow,
    saveQuotaWindow,
    resolveDisplayedQuota,
  };
});
