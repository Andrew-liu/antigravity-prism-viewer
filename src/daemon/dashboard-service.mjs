// Antigravity Prism Viewer — Unified Hybrid Read-Only Dashboard Service
// Merges live LS RPC quota/context metrics with read-only trajectory SQLite analytics & cache anomalies.

import { scanAllConversationRequests, readConversationDb, buildRequestEventsFromDb } from './trajectory-sqlite-reader.mjs';
import { summarizeAnalytics, annotateCacheAnomalies } from './cache-anomaly-analyzer.mjs';
import { sanitizeSecretText } from './logger.mjs';

function cleanErrorText(v) {
  return typeof v === 'string' && v ? sanitizeSecretText(v) : v || '';
}

function cleanErrorList(list) {
  return Array.isArray(list) ? list.map((x) => cleanErrorText(x)).filter(Boolean) : [];
}

const SCAN_CACHE_TTL_MS = 15_000;

let cachedScan = null;
let cachedScanKey = '';

function getOrScanRequests(opts = {}) {
  const force = opts.force === true;
  const key = `${opts.appDataDir || ''}|${opts.cliDataDir || ''}|${opts.includeCli !== false ? 1 : 0}`;
  const now = Date.now();
  if (!force && cachedScan && cachedScanKey === key && now - cachedScan.updatedAtMs < SCAN_CACHE_TTL_MS) {
    return cachedScan;
  }
  const next = scanAllConversationRequests(opts);
  cachedScan = next;
  cachedScanKey = key;
  return next;
}

export function resetDashboardServiceCache() {
  cachedScan = null;
  cachedScanKey = '';
}

function filterRequestsList(requests = [], filters = {}) {
  let list = requests;
  const source = typeof filters.source === 'string' ? filters.source.trim().toLowerCase() : 'all';
  if (source === 'desktop' || source === 'cli') {
    list = list.filter((r) => (r.source || 'desktop') === source);
  }
  const model = typeof filters.model === 'string' ? filters.model.trim().toLowerCase() : '';
  if (model && model !== 'all') {
    list = list.filter((r) => String(r.model || '').toLowerCase().includes(model));
  }
  const convId = typeof filters.conversationId === 'string' ? filters.conversationId.trim() : '';
  if (convId && convId !== 'all') {
    list = list.filter((r) => r.conversationId === convId);
  }
  const kind = typeof filters.filter === 'string' ? filters.filter.trim().toLowerCase() : 'all';
  if (kind === 'anomalies') {
    list = list.filter((r) => Boolean(r.cacheAnomaly));
  } else if (kind === 'cleared' || kind === 'dropped' || kind === 'missed') {
    list = list.filter((r) => r.cacheAnomaly?.kind === kind);
  } else if (kind === 'errors') {
    list = list.filter((r) => r.status === 'error' || Boolean(r.error) || (Array.isArray(r.retryErrors) && r.retryErrors.length > 0));
  } else if (kind === 'compaction') {
    list = list.filter((r) => r.kind === 'compaction' || r.role === 'compaction');
  }
  const search = typeof filters.search === 'string' ? filters.search.trim().toLowerCase() : '';
  if (search) {
    list = list.filter(
      (r) =>
        String(r.model || '').toLowerCase().includes(search) ||
        String(r.conversationId || '').toLowerCase().includes(search) ||
        String(r.error || '').toLowerCase().includes(search) ||
        String(r.id || '').toLowerCase().includes(search)
    );
  }
  return list;
}

function buildCurrentSessionSummary(requests = [], sessionsMeta = new Map(), activeConvId = '', liveMetrics = null) {
  let targetId = typeof activeConvId === 'string' && activeConvId.trim() ? activeConvId.trim() : '';
  if (!targetId && requests.length > 0) {
    targetId = requests[0].conversationId || '';
  }
  const sessionReqs = targetId ? requests.filter((r) => r.conversationId === targetId) : [];
  const anomalyMap = annotateCacheAnomalies(sessionReqs);
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let thinkingTokens = 0;
  let costUsd = 0;
  let errorCount = 0;
  let anomalyCount = 0;

  const turns = sessionReqs.map((r) => {
    inputTokens += r.inputTokens || 0;
    cacheReadTokens += r.cacheReadTokens || 0;
    outputTokens += r.outputTokens || 0;
    thinkingTokens += r.thinkingTokens || 0;
    if (Number.isFinite(r.costUsd)) costUsd += r.costUsd;
    if (r.status === 'error') errorCount += 1;
    const anom = anomalyMap.get(r.id) || r.cacheAnomaly || null;
    if (anom) anomalyCount += 1;
    return {
      id: r.id,
      stepIndex: r.stepIndex,
      timestampMs: r.timestampMs,
      model: r.model,
      kind: r.kind,
      inputTokens: r.inputTokens,
      cacheReadTokens: r.cacheReadTokens,
      outputTokens: r.outputTokens,
      cacheHitPercent: r.cacheHitPercent,
      tps: r.tps,
      ttftMs: r.ttftMs,
      durationMs: r.durationMs,
      costUsd: r.costUsd,
      status: r.status,
      error: r.error,
      cacheAnomaly: anom,
    };
  });

  const totalIn = inputTokens + cacheReadTokens;
  const meta = targetId ? sessionsMeta.get(targetId) : null;
  const liveCid = String(liveMetrics?.speed?.conversationId || liveMetrics?.conversationId || '').trim().toLowerCase();
  const liveMatches = !targetId || !liveCid || liveCid === targetId.toLowerCase();
  const liveCtx = liveMatches ? liveMetrics?.context || liveMetrics?.speed?.context || null : null;
  const latestContext = meta?.latestContext || sessionReqs.find((r) => r.context)?.context || liveCtx || null;

  return {
    conversationId: targetId,
    source: meta?.source || sessionReqs[0]?.source || 'desktop',
    requestCount: sessionReqs.length,
    totalTokens: inputTokens + cacheReadTokens + outputTokens,
    inputTokens,
    cacheReadTokens,
    outputTokens,
    thinkingTokens,
    cacheHitPercent: totalIn > 0 ? Number(((cacheReadTokens / totalIn) * 100).toFixed(1)) : null,
    costUsd: Number(costUsd.toFixed(4)),
    errorCount,
    anomalyCount,
    compactionCount: meta?.compactionCount || 0,
    context: latestContext,
    turns: turns.slice(0, 80),
  };
}

async function readLiveTelemetrySnapshot(telemetrySubsystem, entry, skipLive = false, conversationId = '') {
  if (!telemetrySubsystem || skipLive) return null;
  try {
    const collector = await telemetrySubsystem.ensureMetricsCollector?.();
    if (typeof collector === 'function') {
      const reqInput = conversationId
        ? { includeConversations: false, conversationId }
        : { includeConversations: false };
      const res = await Promise.race([
        Promise.resolve(collector(reqInput)),
        new Promise((resolve) => {
          const t = setTimeout(() => resolve(null), 1500);
          t?.unref?.();
        }),
      ]);
      return res && typeof res === 'object' ? res : null;
    }
    if (collector && typeof collector.getSnapshot === 'function') {
      return await collector.getSnapshot({ entry, cachedOnly: true });
    }
  } catch {}
  return null;
}

export async function handleDashboardAction(telemetrySubsystem, action = 'overview', input = {}, entry = null) {
  const act = typeof action === 'string' && action.trim() ? action.trim() : 'overview';
  const scanOpts = {
    appDataDir: input?.appDataDir || undefined,
    cliDataDir: input?.cliDataDir || undefined,
    includeCli: input?.includeCli !== false,
    force: act === 'refresh' || input?.force === true,
  };

  if (act === 'current-session' && input?.conversationId && input?.appDataDir) {
    const db = readConversationDb(input.appDataDir, input.conversationId, { force: scanOpts.force });
    const reqs = db ? buildRequestEventsFromDb(db, input.conversationId, input.source || 'desktop') : [];
    const sessionsMeta = new Map();
    if (db) {
      sessionsMeta.set(input.conversationId, {
        conversationId: input.conversationId,
        source: input.source || 'desktop',
        latestContext: db.latestContext,
        compactionCount: db.checkpointSteps.length,
      });
    }
    return {
      ok: true,
      action: act,
      currentSession: buildCurrentSessionSummary(reqs, sessionsMeta, input.conversationId, null),
      updatedAtMs: Date.now(),
    };
  }

  const scan = getOrScanRequests(scanOpts);
  const preset = typeof input?.preset === 'string' ? input.preset : '7d';
  const sourceFilter = typeof input?.source === 'string' ? input.source : 'all';
  const summary = summarizeAnalytics(scan.requests, {
    preset,
    sourceFilter,
    customRange: input?.customRange || {},
  });

  if (act === 'requests') {
    const filtered = filterRequestsList(summary.annotatedRequests, input);
    const limit = Math.max(10, Math.min(200, Number(input?.limit) || 60));
    const offset = Math.max(0, Number(input?.offset) || 0);
    return {
      ok: true,
      action: act,
      total: filtered.length,
      offset,
      limit,
      anomalyCounts: summary.kpi.anomalyCounts,
      items: filtered.slice(offset, offset + limit).map((r) => ({
        id: r.id,
        conversationId: r.conversationId,
        source: r.source || 'desktop',
        stepIndex: r.stepIndex,
        timestampMs: r.timestampMs,
        model: r.model,
        kind: r.kind,
        role: r.role,
        inputTokens: r.inputTokens,
        cacheReadTokens: r.cacheReadTokens,
        outputTokens: r.outputTokens,
        cacheHitPercent: r.cacheHitPercent,
        tps: r.tps,
        ttftMs: r.ttftMs,
        durationMs: r.durationMs,
        costUsd: r.costUsd,
        status: r.status,
        error: cleanErrorText(r.error),
        retries: r.retries,
        retryErrors: cleanErrorList(r.retryErrors),
        cacheAnomaly: r.cacheAnomaly || null,
      })),
      updatedAtMs: scan.updatedAtMs,
    };
  }

  const reqConvId = typeof input?.conversationId === 'string' ? input.conversationId.trim() : '';
  const liveMetrics = await readLiveTelemetrySnapshot(telemetrySubsystem, entry, Boolean(input?.skipLiveTelemetry), reqConvId);
  const activeConvId = reqConvId || liveMetrics?.speed?.conversationId || liveMetrics?.conversationId || '';
  const currentSession = buildCurrentSessionSummary(scan.requests, scan.sessionsMeta, activeConvId, liveMetrics);

  if (act === 'current-session') {
    return {
      ok: true,
      action: act,
      currentSession,
      updatedAtMs: scan.updatedAtMs,
    };
  }

  const recentAnomalies = summary.annotatedRequests
    .filter((r) => Boolean(r.cacheAnomaly) || r.status === 'error' || r.kind === 'compaction')
    .slice(0, 40)
    .map((r) => ({
      id: r.id,
      conversationId: r.conversationId,
      source: r.source || 'desktop',
      timestampMs: r.timestampMs,
      model: r.model,
      kind: r.kind,
      inputTokens: r.inputTokens,
      cacheReadTokens: r.cacheReadTokens,
      outputTokens: r.outputTokens,
      cacheHitPercent: r.cacheHitPercent,
      tps: r.tps,
      ttftMs: r.ttftMs,
      status: r.status,
      error: cleanErrorText(r.error),
      cacheAnomaly: r.cacheAnomaly || null,
    }));

  return {
    ok: true,
    action: act,
    sqliteAvailable: scan.sqliteAvailable,
    scannedDbCount: scan.scannedDbCount,
    range: summary.range,
    kpi: summary.kpi,
    sources: summary.sources,
    models: summary.models,
    trend: summary.trend,
    heatmap53w: summary.heatmap53w,
    dailyActivity: summary.dailyActivity,
    weeklyActivity: summary.weeklyActivity,
    currentSession,
    recentAnomalies,
    recentRequests: summary.annotatedRequests.slice(0, 50).map((r) => ({
      id: r.id,
      conversationId: r.conversationId,
      source: r.source || 'desktop',
      timestampMs: r.timestampMs,
      model: r.model,
      kind: r.kind,
      inputTokens: r.inputTokens,
      cacheReadTokens: r.cacheReadTokens,
      outputTokens: r.outputTokens,
      cacheHitPercent: r.cacheHitPercent,
      tps: r.tps,
      ttftMs: r.ttftMs,
      durationMs: r.durationMs,
      costUsd: r.costUsd,
      status: r.status,
      error: cleanErrorText(r.error),
      retryErrors: cleanErrorList(r.retryErrors),
      cacheAnomaly: r.cacheAnomaly || null,
    })),
    liveQuota: Array.isArray(liveMetrics?.groups) && liveMetrics.groups.length
      ? { groups: liveMetrics.groups }
      : (liveMetrics?.quota ||
        liveMetrics?.quotaSummary ||
        (Array.isArray(telemetrySubsystem?._lazyStore?.quota) && telemetrySubsystem._lazyStore.quota.length
          ? { groups: telemetrySubsystem._lazyStore.quota }
          : null)),
    updatedAtMs: scan.updatedAtMs,
  };
}
