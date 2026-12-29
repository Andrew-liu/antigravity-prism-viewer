// Antigravity Prism Viewer — Fullscreen Optical Dashboard & Sidebar Host Controller (Ch17)
// Pure host-native Shadow DOM mount (0 MCP, 0 innerHTML). Bridges DASHBOARD_BINDING to daemon.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    try { root.__agPrismDashboard?.destroy?.(); } catch {}
    const api = factory(root);
    root.__agPrismDashboard = api;
    if (typeof window !== 'undefined') window.__agPrismDashboard = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const OVERLAY_HOST_ID = 'ag-prism-dashboard-host';
  const NAV_BTN_ID = 'ag-prism-dashboard-nav-btn';
  const DASH_CALL = '__agPrismDashboardCall';
  const DASH_RESOLVE = '__agPrismDashboardResolve';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function createDashboardClient(opts = {}) {
    const W = opts.win || (typeof window !== 'undefined' ? window : G);
    const D = opts.doc || W?.document;
    const cssMod = opts.cssMod || W?.__agPrismDashboardCss || G?.__agPrismDashboardCss;
    const chartsMod = opts.chartsMod || W?.__agPrismDashboardCharts || G?.__agPrismDashboardCharts;
    const reqsMod = opts.reqsMod || W?.__agPrismDashboardRequests || G?.__agPrismDashboardRequests;
    const sideMod = opts.sideMod || W?.__agPrismDashboardSidebar || G?.__agPrismDashboardSidebar;

    let destroyed = false;
    let hostEl = null;
    let shadow = null;
    let mountSlot = null;
    let fsShell = null;
    let lastRenderedTab = '';
    let lastBodySig = '';
    let navBtnEl = null;
    let navObserver = null;
    let openSeq = 0;
    const safeBoundsCtrl = sideMod?.createSafeBoundsController?.(W, D, () => fsShell?.backdrop) || null;
    const borrowCtrl =
      sideMod?.createDialogBorrowController?.(W, D, {
        onExternalClose: () => {
          if (!destroyed && uiState.surface !== 'closed') {
            uiState.surface = 'closed';
            openSeq++;
            render();
          }
        },
      }) || null;
    let reqSeq = 1;
    let cfg = opts.initialConfig && typeof opts.initialConfig === 'object' ? { ...opts.initialConfig } : {};

    const uiState = {
      surface: 'closed', // 'closed' | 'fullscreen'
      tab: 'overview', // 'overview' | 'session' | 'activity' | 'models' | 'requests'
      preset: '7d',
      source: 'all',
      trendMetric: 'tokens',
      trendMode: 'bar',
      reqFilter: 'all',
      reqSearch: '',
      reqLoadingMore: false,
      overview: null,
      requestsData: null,
      loading: false,
      loadError: '',
      overviewSeq: 0,
      requestsSeq: 0,
    };

    const detectTheme = () => {
      const de = D?.documentElement;
      const a = de?.getAttribute?.('data-ag-cs-theme');
      if (a === 'light') return 'light';
      if (a === 'dark') return 'dark';
      return /\b(?:light|theme-light|light-theme)\b/.test(`${de?.className || ''} ${D?.body?.className || ''}`) ? 'light' : 'dark';
    };

    const detectLang = () => {
      const live = (W?.__agPrism || G?.__agPrism)?.getState?.()?.cfg || cfg;
      const raw = live?.language || D?.documentElement?.getAttribute?.('data-ag-cs-lang') || W?.navigator?.language || 'en';
      return raw === 'auto' ? W?.navigator?.language || 'en' : raw;
    };

    const pendingDash = new Map();
    let prevDashResolve = null;
    const dispatchDash = (rid, data) => {
      const p = pendingDash.get(rid);
      if (p) {
        pendingDash.delete(rid);
        clearTimeout(p.t);
        p.r(data || { ok: false });
        return;
      }
      if (typeof prevDashResolve === 'function') prevDashResolve(rid, data);
    };
    const ensureDashResolver = () => {
      if (W[DASH_RESOLVE] === dispatchDash) return;
      if (typeof W[DASH_RESOLVE] === 'function') prevDashResolve = W[DASH_RESOLVE];
      W[DASH_RESOLVE] = dispatchDash;
    };

    const callDaemon = (action, input = {}) => {
      if (typeof opts.invokeAction === 'function') {
        return Promise.resolve(opts.invokeAction(action, input));
      }
      const bridge = W?.__agPrismDashboardBridge;
      if (bridge && typeof bridge.call === 'function') {
        return Promise.resolve(bridge.call({ action, input }));
      }
      const fn = W?.[DASH_CALL];
      if (typeof fn !== 'function') {
        return Promise.resolve({ ok: false, offline: true });
      }
      return new Promise((resolve) => {
        const id = 700_000_000 + reqSeq++;
        ensureDashResolver();
        const timeoutMs = action === 'overview' || action === 'refresh' ? 15000 : 8000;
        const t = setTimeout(() => {
          if (!pendingDash.delete(id)) return;
          resolve({ ok: false, timeout: true });
        }, timeoutMs);
        t?.unref?.();
        pendingDash.set(id, { t, r: resolve });
        try {
          fn(JSON.stringify({ id, action, input }));
        } catch {
          pendingDash.delete(id);
          clearTimeout(t);
          resolve({ ok: false });
        }
      });
    };

    const ensureHost = (mountParent = null) => {
      if (!D || !D.body) return null;
      const targetParent = mountParent && mountParent.isConnected !== false ? mountParent : D.body;
      if (hostEl) {
        if (hostEl.parentNode !== targetParent) {
          targetParent.appendChild(hostEl);
        }
        return hostEl;
      }
      const h = D.createElement('div');
      h.id = OVERLAY_HOST_ID;
      h.setAttribute('data-ag-no-i18n', '');
      h.setAttribute('translate', 'no');
      const sr = typeof h.attachShadow === 'function' ? h.attachShadow({ mode: 'open' }) : h;
      const st = D.createElement('style');
      st.textContent = cssMod?.DASHBOARD_CSS || '';
      sr.appendChild(st);
      const slot = D.createElement('div');
      sr.appendChild(slot);
      targetParent.appendChild(h);
      hostEl = h;
      shadow = sr;
      mountSlot = slot;
      return h;
    };

    const syncHostAttrs = () => {
      if (!hostEl) return;
      hostEl.setAttribute('data-theme', detectTheme());
      hostEl.setAttribute('data-perf', D?.documentElement?.getAttribute?.('data-ag-cs-perf-mode') || 'balanced');
      hostEl.setAttribute('data-motion', D?.documentElement?.getAttribute?.('data-ag-cs-motion') || 'ultra');
    };

    const overviewFingerprint = (ov) => {
      if (!ov) return 'null';
      const k = ov.kpi || {};
      const cs = ov.currentSession || {};
      return `${k.totalTokens || 0}|${k.totalRequests || 0}|${k.anomalyCounts?.total || 0}|${k.errorCount || 0}|${ov.models?.length || 0}|${ov.trend?.length || 0}|${cs.conversationId || ''}|${cs.requestCount || 0}|${cs.totalTokens || 0}`;
    };

    const resolveActiveConvId = () => {
      const fromCards = (W?.__agPrismTelemetryStripCards || G?.__agPrismTelemetryStripCards)?.resolveActiveConversationId?.(D, W);
      if (fromCards) return fromCards;
      try {
        const cv = D?.querySelector?.('[data-testid="conversation-view"][data-cascade-id]') || D?.querySelector?.('[data-testid="conversation-view"]');
        const attr = String(cv?.getAttribute?.('data-cascade-id') || '').trim();
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attr)) return attr.toLowerCase();
        const m = /\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i.exec(String(W?.location?.pathname || ''));
        if (m && m[1]) return m[1].toLowerCase();
      } catch {}
      return '';
    };

    const requestsFingerprint = (rd) => {
      if (!rd) return 'null';
      const items = Array.isArray(rd.items) ? rd.items : [];
      const firstId = items[0]?.id || items[0]?.timestampMs || '';
      return `${rd.total || 0}|${items.length}|${firstId}|${rd.anomalyCounts?.total || 0}`;
    };

    const loadOverview = async (force = false) => {
      uiState.loading = true;
      const activeCid = resolveActiveConvId();
      const res = await callDaemon(force ? 'refresh' : 'overview', {
        preset: uiState.preset,
        source: uiState.source,
        force,
        ...(activeCid ? { conversationId: activeCid } : {}),
      });
      uiState.loading = false;
      if (res && res.ok) {
        const changed = force || overviewFingerprint(res) !== overviewFingerprint(uiState.overview);
        uiState.loadError = '';
        uiState.overview = res;
        if (!uiState.requestsData || force) {
          uiState.requestsData = {
            total: res.recentRequests?.length || 0,
            anomalyCounts: res.kpi?.anomalyCounts || {},
            items: res.recentRequests || [],
          };
          uiState.requestsSeq++;
        }
        if (changed) uiState.overviewSeq++;
      } else {
        uiState.loadError = res?.offline ? 'offline' : res?.timeout ? 'timeout' : String(res?.error || 'error');
      }
      render();
    };

    const REQ_PAGE_SIZE = 100;
    let reqEpoch = 0;

    const makeReqHandlers = () => ({
      onFilterChange: (f) => { uiState.reqFilter = f; void loadRequests(); },
      onSearchChange: (q) => { uiState.reqSearch = q; void loadRequests(); },
      onCopyError: (txt) => { try { W?.navigator?.clipboard?.writeText?.(txt); } catch {} },
      onLoadMore: () => { void loadMoreRequests(); },
    });

    const loadRequests = async () => {
      const epoch = ++reqEpoch;
      uiState.reqLoadingMore = false;
      const res = await callDaemon('requests', {
        preset: uiState.preset,
        source: uiState.source,
        filter: uiState.reqFilter,
        search: uiState.reqSearch,
        limit: REQ_PAGE_SIZE,
        offset: 0,
      });
      if (epoch !== reqEpoch) return;
      if (res && res.ok) {
        const changed = requestsFingerprint(res) !== requestsFingerprint(uiState.requestsData);
        uiState.requestsData = res;
        if (changed) uiState.requestsSeq++;
      }
      render();
    };

    const loadMoreRequests = async () => {
      if (destroyed || uiState.tab !== 'requests' || uiState.reqLoadingMore) return;
      const cur = uiState.requestsData;
      const curItems = Array.isArray(cur?.items) ? cur.items : [];
      const total = Number.isFinite(cur?.total) ? cur.total : curItems.length;
      if (curItems.length >= total) return;

      const epoch = reqEpoch;
      uiState.reqLoadingMore = true;
      const L = cssMod?.resolveLabels(detectLang());
      const syncFooter = () => {
        const foot = fsShell?.bodyEl?.querySelector?.('[data-req-footer="1"]');
        if (foot && reqsMod?.updateLoadFooter) {
          const itemsNow = Array.isArray(uiState.requestsData?.items) ? uiState.requestsData.items : [];
          const totalNow = Number.isFinite(uiState.requestsData?.total) ? uiState.requestsData.total : itemsNow.length;
          reqsMod.updateLoadFooter(D, foot, itemsNow.length, totalNow, uiState.reqLoadingMore, makeReqHandlers(), L);
        }
      };
      syncFooter();

      const res = await callDaemon('requests', {
        preset: uiState.preset,
        source: uiState.source,
        filter: uiState.reqFilter,
        search: uiState.reqSearch,
        limit: REQ_PAGE_SIZE,
        offset: curItems.length,
      });
      if (epoch !== reqEpoch || destroyed) return;
      uiState.reqLoadingMore = false;
      const added = res && res.ok && Array.isArray(res.items) ? res.items : [];
      if (added.length > 0) {
        const merged = curItems.concat(added);
        uiState.requestsData = {
          ...res,
          offset: 0,
          items: merged,
          total: Number.isFinite(res.total) ? res.total : merged.length,
        };
        const tbody = fsShell?.bodyEl?.querySelector?.('[data-req-tbody="1"]');
        if (tbody && reqsMod?.createRequestRow && uiState.tab === 'requests') {
          const frag = typeof D.createDocumentFragment === 'function' ? D.createDocumentFragment() : null;
          const target = frag || tbody;
          const h = makeReqHandlers();
          for (const r of added) target.appendChild(reqsMod.createRequestRow(D, r, h, L));
          if (frag) tbody.appendChild(frag);
          syncFooter();
          return;
        }
        uiState.requestsSeq++;
        render();
        return;
      }
      syncFooter();
    };

    const ensureFullscreenShell = (L, langKey) => {
      if (fsShell && fsShell.backdrop?.isConnected && fsShell.langKey === langKey) {
        return fsShell;
      }
      if (mountSlot) while (mountSlot.firstChild) mountSlot.removeChild(mountSlot.firstChild);

      const backdrop = D.createElement('div');
      backdrop.className = 'd-backdrop';
      backdrop.addEventListener('click', (ev) => {
        if (ev.target === backdrop) close();
      });

      const shell = D.createElement('section');
      shell.className = 'd-shell';
      shell.setAttribute('role', 'dialog');
      shell.setAttribute('aria-modal', 'true');
      shell.setAttribute('aria-label', L.title);

      // Header (persistent across tab switches -> 0 flicker)
      const hd = D.createElement('div');
      hd.className = 'd-header';
      const brand = D.createElement('div');
      brand.className = 'd-brand';
      const titleEl = D.createElement('span');
      titleEl.className = 'd-brand-title';
      titleEl.textContent = L.title;
      const subEl = D.createElement('span');
      subEl.className = 'd-brand-sub';
      subEl.textContent = L.subtitle;
      brand.appendChild(titleEl);
      brand.appendChild(subEl);

      const ctrls = D.createElement('div');
      ctrls.className = 'd-controls';

      const srcBtns = new Map();
      const srcSeg = D.createElement('div');
      srcSeg.className = 'd-seg';
      for (const [id, lbl] of [['all', L.sourceAll], ['desktop', L.sourceDesktop], ['cli', L.sourceCli]]) {
        const b = D.createElement('button');
        b.type = 'button';
        b.className = 'd-seg-btn';
        b.textContent = lbl;
        b.addEventListener('click', () => {
          if (uiState.source === id) return;
          uiState.source = id;
          syncShellControls();
          void loadOverview(false);
          if (uiState.tab === 'requests') void loadRequests();
        });
        srcBtns.set(id, b);
        srcSeg.appendChild(b);
      }

      const rangeBtns = new Map();
      const rangeSeg = D.createElement('div');
      rangeSeg.className = 'd-seg';
      for (const [id, lbl] of [
        ['today', L.rangeToday],
        ['24h', L.range24h],
        ['7d', L.range7d],
        ['30d', L.range30d],
        ['all', L.rangeAll],
      ]) {
        const b = D.createElement('button');
        b.type = 'button';
        b.className = 'd-seg-btn';
        b.textContent = lbl;
        b.addEventListener('click', () => {
          if (uiState.preset === id) return;
          uiState.preset = id;
          syncShellControls();
          void loadOverview(false);
          if (uiState.tab === 'requests') void loadRequests();
        });
        rangeBtns.set(id, b);
        rangeSeg.appendChild(b);
      }

      const refBtn = D.createElement('button');
      refBtn.type = 'button';
      refBtn.className = 'd-icon-btn';
      refBtn.textContent = L.refresh;
      refBtn.addEventListener('click', () => {
        void loadOverview(true);
        if (uiState.tab === 'requests') void loadRequests();
      });

      const closeBtn = D.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'd-icon-btn';
      closeBtn.textContent = L.close;
      closeBtn.addEventListener('click', () => close());

      ctrls.appendChild(srcSeg);
      ctrls.appendChild(rangeSeg);
      ctrls.appendChild(refBtn);
      ctrls.appendChild(closeBtn);
      hd.appendChild(brand);
      hd.appendChild(ctrls);
      shell.appendChild(hd);

      // Persistent Tab Bar
      const tabs = D.createElement('div');
      tabs.className = 'd-tabs';
      tabs.setAttribute('role', 'tablist');
      const tabBtns = new Map();
      let anomBadge = null;
      for (const [id, lbl] of [
        ['overview', L.tabOverview],
        ['session', L.tabSession],
        ['activity', L.tabActivity],
        ['models', L.tabModels],
        ['requests', L.tabRequests],
      ]) {
        const tb = D.createElement('button');
        tb.type = 'button';
        tb.className = 'd-tab';
        tb.setAttribute('role', 'tab');
        tb.setAttribute('data-tab', id);
        tb.appendChild(D.createTextNode ? D.createTextNode(lbl) : (() => { const s = D.createElement('span'); s.textContent = lbl; return s; })());
        if (id === 'requests') {
          anomBadge = D.createElement('span');
          anomBadge.className = 'd-tab-badge';
          anomBadge.hidden = true;
          anomBadge.setAttribute('hidden', '');
          tb.appendChild(anomBadge);
        }
        tb.addEventListener('click', () => {
          if (uiState.tab === id) return;
          uiState.tab = id;
          render();
          if (id === 'requests') void loadRequests();
        });
        tabBtns.set(id, tb);
        tabs.appendChild(tb);
      }
      shell.appendChild(tabs);

      const bodyEl = D.createElement('div');
      bodyEl.className = 'd-body';
      bodyEl.addEventListener?.('scroll', () => {
        if (destroyed || uiState.tab !== 'requests' || uiState.reqLoadingMore) return;
        const rem = (bodyEl.scrollHeight || 0) - (bodyEl.clientHeight || 0) - (bodyEl.scrollTop || 0);
        if (rem <= 180) void loadMoreRequests();
      }, { passive: true });
      shell.appendChild(bodyEl);
      backdrop.appendChild(shell);
      mountSlot.appendChild(backdrop);

      fsShell = { backdrop, shell, srcBtns, rangeBtns, tabBtns, anomBadge, bodyEl, langKey };
      lastBodySig = '';
      lastRenderedTab = '';
      return fsShell;
    };

    const syncShellControls = () => {
      if (!fsShell) return;
      for (const [id, b] of fsShell.srcBtns.entries()) {
        b.setAttribute('aria-pressed', String(uiState.source === id));
      }
      for (const [id, b] of fsShell.rangeBtns.entries()) {
        b.setAttribute('aria-pressed', String(uiState.preset === id));
      }
      for (const [id, tb] of fsShell.tabBtns.entries()) {
        tb.setAttribute('aria-selected', String(uiState.tab === id));
      }
      if (fsShell.anomBadge) {
        const anomCnt = uiState.overview?.kpi?.anomalyCounts?.total || 0;
        if (anomCnt > 0) {
          fsShell.anomBadge.textContent = String(anomCnt);
          fsShell.anomBadge.hidden = false;
          fsShell.anomBadge.removeAttribute?.('hidden');
        } else {
          fsShell.anomBadge.hidden = true;
          fsShell.anomBadge.setAttribute('hidden', '');
        }
      }
    };

    const renderBodyContent = (body, L) => {
      const ov = uiState.overview;
      const frag = typeof D.createDocumentFragment === 'function' ? D.createDocumentFragment() : null;
      const target = frag || body;
      while (body.firstChild) body.removeChild(body.firstChild);

      if (uiState.loading && !ov) {
        const st = D.createElement('div');
        st.className = 'd-status';
        st.setAttribute('data-dash-status', 'loading');
        st.textContent = L.loadingOverview || 'Loading…';
        target.appendChild(st);
      } else if (uiState.loadError) {
        const st = D.createElement('div');
        st.className = 'd-status';
        st.setAttribute('data-tone', 'warn');
        st.setAttribute('data-dash-status', uiState.loadError);
        const msg = D.createElement('span');
        msg.textContent =
          uiState.loadError === 'offline'
            ? (L.daemonOffline || 'Daemon offline')
            : uiState.loadError === 'timeout'
              ? (L.daemonTimeout || 'Daemon timeout')
              : (L.daemonErr || 'Load failed');
        const retry = D.createElement('button');
        retry.type = 'button';
        retry.className = 'd-icon-btn';
        retry.textContent = L.refresh;
        retry.addEventListener('click', () => { void loadOverview(true); });
        st.appendChild(msg);
        st.appendChild(retry);
        target.appendChild(st);
      }

      if (uiState.tab === 'overview') {
        const qCard = chartsMod.renderQuotaPools(D, ov?.liveQuota, L);
        if (qCard) target.appendChild(qCard);
        target.appendChild(chartsMod.renderKpiStrip(D, ov?.kpi, ov?.sources, L));
        target.appendChild(
          chartsMod.renderTrendChart(
            D,
            ov?.trend || [],
            {
              metric: uiState.trendMetric,
              mode: uiState.trendMode,
              onChangeMetric: (m) => { if (uiState.trendMetric !== m) { uiState.trendMetric = m; render(); } },
              onChangeMode: (m) => { if (uiState.trendMode !== m) { uiState.trendMode = m; render(); } },
            },
            L
          )
        );
        target.appendChild(chartsMod.renderModelTable(D, ov?.models || [], L));
        target.appendChild(chartsMod.renderHeatmap53w(D, ov?.heatmap53w, L));
      } else if (uiState.tab === 'session') {
        target.appendChild(sideMod.renderCurrentSessionSection(D, ov?.currentSession, chartsMod, L));
      } else if (uiState.tab === 'activity') {
        target.appendChild(chartsMod.renderActivityGrids(D, ov?.dailyActivity || [], ov?.weeklyActivity || [], L));
        target.appendChild(chartsMod.renderHeatmap53w(D, ov?.heatmap53w, L));
      } else if (uiState.tab === 'models') {
        target.appendChild(chartsMod.renderModelTable(D, ov?.models || [], L));
      } else if (uiState.tab === 'requests') {
        target.appendChild(
          reqsMod.renderRequestsView(
            D,
            uiState.requestsData,
            uiState,
            makeReqHandlers(),
            L
          )
        );
      }
      if (frag) body.appendChild(frag);
    };

    const render = () => {
      if (destroyed || !D || borrowCtrl?.isPending?.()) return;
      if (uiState.surface === 'closed') {
        safeBoundsCtrl?.detach?.();
        if (mountSlot) while (mountSlot.firstChild) mountSlot.removeChild(mountSlot.firstChild);
        if (hostEl && hostEl.parentNode && hostEl.parentNode !== D.body) {
          try { hostEl.remove?.(); } catch {}
        }
        hostEl?.removeAttribute?.('data-borrowed');
        fsShell = null;
        lastBodySig = '';
        lastRenderedTab = '';
        return;
      }
      const borrowedDlg = borrowCtrl?.getDialog?.() || null;
      if (!ensureHost(borrowedDlg || D.body) || !mountSlot || !cssMod || !chartsMod || !reqsMod || !sideMod) return;
      if (borrowedDlg) hostEl.setAttribute('data-borrowed', '1');
      else hostEl.removeAttribute?.('data-borrowed');
      syncHostAttrs();
      const langKey = detectLang();
      const L = cssMod.resolveLabels(langKey);
      const shell = ensureFullscreenShell(L, langKey);
      if (borrowedDlg) {
        safeBoundsCtrl?.detach?.();
        shell.backdrop.style?.setProperty?.('--d-safe-right', '0px');
        shell.backdrop.style?.setProperty?.('--d-safe-left', '0px');
        shell.backdrop.removeAttribute?.('data-occluded');
        shell.backdrop.removeAttribute?.('data-occluded-side');
      } else {
        safeBoundsCtrl?.sync?.();
        safeBoundsCtrl?.attach?.();
      }
      syncShellControls();

      const nextBodySig = `${langKey}|${uiState.tab}|${uiState.preset}|${uiState.source}|${uiState.trendMetric}|${uiState.trendMode}|${uiState.reqFilter}|${uiState.reqSearch}|${uiState.overviewSeq}|${uiState.requestsSeq}|${uiState.loading ? 1 : 0}|${uiState.loadError}`;
      if (nextBodySig === lastBodySig) return;
      const tabChanged = lastRenderedTab !== uiState.tab;
      const prevScroll = shell.bodyEl.scrollTop || 0;
      const activeSearch = uiState.tab === 'requests' && shadow?.activeElement?.className === 'd-search';
      const selStart = activeSearch ? shadow.activeElement.selectionStart : null;
      const selEnd = activeSearch ? shadow.activeElement.selectionEnd : null;

      renderBodyContent(shell.bodyEl, L);
      lastBodySig = nextBodySig;
      lastRenderedTab = uiState.tab;

      if (tabChanged) shell.bodyEl.scrollTop = 0;
      else if (prevScroll > 0) shell.bodyEl.scrollTop = prevScroll;

      if (activeSearch) {
        const nextInput = shell.bodyEl.querySelector?.('.d-search');
        if (nextInput) {
          try {
            nextInput.focus?.();
            if (selStart != null && typeof nextInput.setSelectionRange === 'function') {
              nextInput.setSelectionRange(selStart, selEnd ?? selStart);
            }
          } catch {}
        }
      }
    };

    const ensureSidebarNavEntry = () => {
      if (destroyed || !D) return false;
      const live = (W?.__agPrism || G?.__agPrism)?.getState?.()?.cfg || cfg;
      if (live?.dashboardModule === 'off' || live?.dashboardModule === false) {
        try { navBtnEl?.remove?.(); } catch {}
        navBtnEl = null;
        return false;
      }
      if (navBtnEl && navBtnEl.isConnected) return true;
      const navContainer =
        D.querySelector?.('nav[aria-label]') ||
        D.querySelector?.('aside nav') ||
        D.querySelector?.('[data-testid="sidebar-nav"]');
      if (!navContainer) return false;

      const L = cssMod?.resolveLabels(detectLang()) || { navBtn: 'Usage Dashboard' };
      const btn = D.createElement('button');
      btn.id = NAV_BTN_ID;
      btn.type = 'button';
      btn.setAttribute('data-ag-prism-dashboard-nav', '1');
      btn.setAttribute('data-no-drag', '');
      btn.style.cssText = 'display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;width:auto;height:28px;margin:0 6px;padding:0 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.22);background:rgba(96,165,250,0.1);color:inherit;font:600 12px/16px inherit;cursor:pointer;white-space:nowrap;-webkit-app-region:no-drag;app-region:no-drag;';
      const svg = D.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('width', '14');
      svg.setAttribute('height', '14');
      svg.setAttribute('viewBox', '0 0 16 16');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.6');
      for (const attrs of [
        { x: 2, y: 2, width: 5, height: 5, rx: 1 },
        { x: 9, y: 2, width: 5, height: 3, rx: 1 },
        { x: 9, y: 7, width: 5, height: 7, rx: 1 },
        { x: 2, y: 9, width: 5, height: 5, rx: 1 },
      ]) {
        const r = D.createElementNS(SVG_NS, 'rect');
        for (const [k, v] of Object.entries(attrs)) r.setAttribute(k, String(v));
        svg.appendChild(r);
      }
      const lbl = D.createElement('span');
      lbl.textContent = L.navBtn;
      btn.appendChild(svg);
      btn.appendChild(lbl);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openFullscreen('overview');
      });
      navContainer.appendChild(btn);
      navBtnEl = btn;
      return true;
    };

    const openFullscreen = (tab = 'overview') => {
      if (destroyed) return;
      const seq = ++openSeq;
      uiState.surface = 'fullscreen';
      uiState.tab = ['overview', 'session', 'activity', 'models', 'requests'].includes(tab) ? tab : 'overview';
      if (!uiState.overview) uiState.loading = true;
      void loadOverview(false);
      if (uiState.tab === 'requests') void loadRequests();
      if (borrowCtrl?.needsBorrow?.()) {
        void borrowCtrl.tryBorrow().then(() => {
          if (destroyed || seq !== openSeq || uiState.surface === 'closed') return;
          render();
        });
        return;
      }
      render();
    };

    const openSidebar = (view = 'session') => {
      if (destroyed) return;
      const tab = view === 'insights' ? 'overview' : ['session', 'activity', 'models', 'requests'].includes(view) ? view : 'overview';
      openFullscreen(tab);
    };

    const close = (closeOpts = {}) => {
      openSeq++;
      const wasPending = Boolean(borrowCtrl?.isPending?.());
      const wasBorrowed = Boolean(borrowCtrl?.isBorrowed?.());
      uiState.surface = 'closed';
      if (wasPending) borrowCtrl?.release?.(closeOpts);
      render();
      if (wasBorrowed) borrowCtrl?.release?.(closeOpts);
    };

    const onKeyDown = (ev) => {
      if (ev?.key === 'Escape' && uiState.surface !== 'closed') close({ fromEscape: true });
    };
    if (D?.addEventListener) D.addEventListener('keydown', onKeyDown, true);

    let navMutTimer = null;
    if (typeof W?.MutationObserver === 'function' && D?.body) {
      try {
        navObserver = new W.MutationObserver(() => {
          if (destroyed || (navBtnEl && navBtnEl.isConnected) || navMutTimer !== null) return;
          navMutTimer = setTimeout(() => {
            navMutTimer = null;
            if (!destroyed && (!navBtnEl || !navBtnEl.isConnected)) ensureSidebarNavEntry();
          }, 80);
        });
        navObserver.observe(D.body, { childList: true, subtree: true });
      } catch {}
    }

    ensureSidebarNavEntry();

    return {
      openFullscreen,
      openSidebar,
      close,
      refresh: () => loadOverview(true),
      sync(nextCfg) {
        if (destroyed) return;
        if (nextCfg && typeof nextCfg === 'object') cfg = { ...cfg, ...nextCfg };
        ensureSidebarNavEntry();
        if (uiState.surface !== 'closed') render();
      },
      getDebugState() {
        return {
          destroyed,
          surface: uiState.surface,
          tab: uiState.tab,
          preset: uiState.preset,
          source: uiState.source,
          navMounted: Boolean(navBtnEl && navBtnEl.isConnected),
          safeBounds: safeBoundsCtrl ? safeBoundsCtrl.getLast() : null,
          borrowed: Boolean(borrowCtrl?.isBorrowed?.()),
        };
      },
      isDestroyed: () => destroyed,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        openSeq++;
        safeBoundsCtrl?.detach?.();
        if (hostEl && hostEl.parentNode && hostEl.parentNode !== D?.body) {
          try { hostEl.remove?.(); } catch {}
        }
        borrowCtrl?.destroy?.();
        for (const p of pendingDash.values()) { clearTimeout(p.t); p.r({ ok: false, destroyed: true }); }
        pendingDash.clear();
        if (W && W[DASH_RESOLVE] === dispatchDash) {
          if (prevDashResolve) W[DASH_RESOLVE] = prevDashResolve;
          else try { delete W[DASH_RESOLVE]; } catch { W[DASH_RESOLVE] = undefined; }
        }
        prevDashResolve = null;
        if (navMutTimer !== null) { clearTimeout(navMutTimer); navMutTimer = null; }
        try { navObserver?.disconnect?.(); } catch {}
        if (D?.removeEventListener) D.removeEventListener('keydown', onKeyDown, true);
        try { navBtnEl?.remove?.(); } catch {}
        try { hostEl?.remove?.(); } catch {}
        navBtnEl = hostEl = shadow = mountSlot = fsShell = null;
        lastBodySig = lastRenderedTab = '';
        try { if (W?.__agPrismDashboard?.isDestroyed?.()) delete W.__agPrismDashboard; } catch {}
        try { if (G?.__agPrismDashboard?.isDestroyed?.()) delete G.__agPrismDashboard; } catch {}
      },
    };
  }

  const inst = typeof document !== 'undefined' && typeof module !== 'object' ? createDashboardClient() : null;
  if (inst) return inst;
  return { OVERLAY_HOST_ID, NAV_BTN_ID, createDashboardClient };
});
