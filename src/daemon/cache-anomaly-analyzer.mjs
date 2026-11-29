// Antigravity Prism Viewer — Pure Cache Anomaly, Speed & Multi-Dimensional Usage Analytics
// Adapted from WhiteBr1ck/agy-powertools, wycocoyu/agy-context-dashboard, and superzzz123/agy-prism-suite (MIT).

const DAY_MS = 86_400_000;

// Approximate USD per 1M tokens (input / cacheRead / output) for cost estimation
const MODEL_PRICING_PER_M = [
  { re: /claude.*opus/i, input: 15, cacheRead: 1.5, output: 75 },
  { re: /claude.*sonnet/i, input: 3, cacheRead: 0.3, output: 15 },
  { re: /claude.*haiku/i, input: 0.8, cacheRead: 0.08, output: 4 },
  { re: /gemini.*flash/i, input: 0.15, cacheRead: 0.0375, output: 0.6 },
  { re: /gemini.*(?:pro|argon|carbon|hydrogen|neon|orchestrator)/i, input: 1.25, cacheRead: 0.3125, output: 10 },
  { re: /gpt-?5|o3|o4/i, input: 2.5, cacheRead: 0.625, output: 10 },
  { re: /gpt-?oss|gpt-?4/i, input: 1.5, cacheRead: 0.375, output: 6 },
];

export function modelIdentity(label = '') {
  const raw = String(label || '').trim();
  if (!raw) return { id: 'unknown', effort: '' };
  const effort = raw.match(
    /\((low|medium|high|xhigh|extra\s+high|max|minimal|thinking)\)|[-_\s](low|medium|high|xhigh|extra\s+high|max|minimal)$/i
  );
  const depth = (effort?.[1] || effort?.[2] || '').toLowerCase().replace(/^extra\s+high$/, 'xhigh');
  const orch = raw.match(/^orchestrator(?:\s*\(([^)]+)\)|\s+(.+))?$/i);
  if (orch) {
    const tail = (orch[1] || orch[2] || '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\s+(low|medium|high|xhigh|extra\s+high|max|minimal|thinking)$/i, '')
      .trim()
      .toLowerCase();
    if (/claude/i.test(tail)) {
      const norm = tail.replace(/\s+/g, '-').replace(/(claude-(?:opus|sonnet|haiku)-\d+)\.(\d+)/, '$1-$2');
      return { id: `orchestrator-${norm}`, effort: depth };
    }
    const g4 = tail.match(/(?:gemini[\s-]*4[\s-]*)?(neon|carbon|argon|hydrogen)$/);
    const variant = g4 ? g4[1] : tail.replace(/\s+/g, '-');
    const id = !variant || variant === 'carbon' ? 'gemini-pro-orchestrator' : `gemini-pro-orchestrator-${variant}`;
    return { id, effort: depth };
  }
  let id = raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-(low|medium|high|xhigh|extra-high|max|minimal)$/, '');
  id = id.replace(/(claude-(?:opus|sonnet|haiku)-\d+)\.(\d+)/, '$1-$2');
  return { id: id || 'unknown', effort: depth };
}

export function estimateRequestCostUsd(req) {
  if (!req) return null;
  const model = String(req.model || '');
  const tier = MODEL_PRICING_PER_M.find((p) => p.re.test(model));
  if (!tier) return null;
  const inTok = Math.max(0, Number(req.inputTokens) || 0);
  const cacheTok = Math.max(0, Number(req.cacheReadTokens) || 0);
  const outTok = Math.max(0, Number(req.outputTokens) || 0);
  const usd = (inTok * tier.input + cacheTok * tier.cacheRead + outTok * tier.output) / 1e6;
  return Number(usd.toFixed(6));
}

export function isBufferedTailFlush(outputTokens, streamingMs, durationMs) {
  return Boolean(
    durationMs > 0 &&
      streamingMs != null &&
      streamingMs < 1500 &&
      streamingMs / durationMs < 0.06 &&
      outputTokens >= 500
  );
}

export function resolveRequestSpeed({ outputTokens, ttftMs, streamingMs, durationMs } = {}) {
  const outTok = Number.isFinite(outputTokens) ? outputTokens : 0;
  const resolvedDurationMs =
    durationMs != null ? durationMs : ttftMs != null && streamingMs != null ? ttftMs + streamingMs : null;
  const bufferedTail = isBufferedTailFlush(outTok, streamingMs, resolvedDurationMs);
  const isStreamed = Boolean(streamingMs != null && streamingMs >= 500 && outTok >= 20 && !bufferedTail);
  const tpsDurationMs = isStreamed ? streamingMs : resolvedDurationMs;
  const tps = tpsDurationMs != null && tpsDurationMs > 0 ? Number(((outTok * 1000) / tpsDurationMs).toFixed(1)) : null;
  const wholeTps =
    resolvedDurationMs != null && resolvedDurationMs > 0
      ? Number(((outTok * 1000) / resolvedDurationMs).toFixed(1))
      : null;
  const tpsMode = tps == null ? null : isStreamed ? 'stream' : 'whole';
  return { durationMs: resolvedDurationMs, tpsDurationMs, tps, wholeTps, tpsMode, isStreamed };
}

function isAuxiliaryRequest(r) {
  return Boolean(r && (r.kind === 'compaction' || r.role === 'compaction' || r.kind === 'checkpoint' || r.role === 'checkpoint'));
}

export function robustPeakTps(rows, { minStreamMs = 3000, minOutputTokens = 100, iqrFactor = 1.5, minSamplesForFence = 5 } = {}) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const valid = [];
  for (const r of rows) {
    if (!r || isAuxiliaryRequest(r)) continue;
    const outTok = Number(r.outputTokens);
    if (!(outTok > 0)) continue;
    const fullDur =
      Number.isFinite(r.durationMs) && r.durationMs > 0
        ? r.durationMs
        : r.ttftMs != null && r.streamingMs != null && r.ttftMs + r.streamingMs > 0
          ? r.ttftMs + r.streamingMs
          : null;
    const bufferedTail =
      (r.tpsMode === 'stream' ||
        (r.tpsMode == null && r.tpsDurationMs != null && r.streamingMs != null && r.tpsDurationMs === r.streamingMs)) &&
      isBufferedTailFlush(outTok, r.streamingMs, fullDur);
    const tpsMode = bufferedTail ? 'whole' : r.tpsMode;
    const speedDur = bufferedTail ? fullDur : r.tpsDurationMs > 0 ? r.tpsDurationMs : fullDur;
    if (!(speedDur > 0)) continue;
    const wholeTps =
      Number.isFinite(r.wholeTps) && r.wholeTps > 0
        ? r.wholeTps
        : fullDur > 0
          ? Number(((outTok * 1000) / fullDur).toFixed(1))
          : null;
    const tps = bufferedTail ? wholeTps : Number.isFinite(r.tps) ? r.tps : (outTok * 1000) / speedDur;
    if (!(tps > 0) || !Number.isFinite(tps)) continue;
    valid.push({ outputTokens: outTok, streamingMs: r.streamingMs, tpsMode, tps, wholeTps });
  }
  if (!valid.length) return null;
  const sustained = valid.filter(
    (r) => r.streamingMs != null && r.streamingMs >= minStreamMs && r.outputTokens >= minOutputTokens && r.tpsMode !== 'whole'
  );
  const pool = sustained.length ? sustained : valid;
  const maxOf = (list) => {
    let peak = -Infinity;
    for (const item of list) if (item.tps > peak) peak = item.tps;
    return Number.isFinite(peak) ? Number(peak.toFixed(1)) : null;
  };
  if (pool.length < minSamplesForFence) return maxOf(pool);
  const sorted = pool.map((r) => r.tps).sort((a, b) => a - b);
  const quantile = (p) => {
    const pos = (sorted.length - 1) * p;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  };
  const q1 = quantile(0.25);
  const q3 = quantile(0.75);
  const fence = Math.max(q3 + iqrFactor * (q3 - q1), q3 * 1.25);
  const accepted = pool.filter((r) => r.tps <= fence || (r.wholeTps != null && r.wholeTps >= r.tps * 0.5));
  return accepted.length ? maxOf(accepted) : Number(sorted[sorted.length - 1].toFixed(1));
}

export function annotateCacheAnomalies(
  requests = [],
  { maxGapMs = 180_000, minPrevCache = 4000, minPrevHit = 50, minCurInput = 4000, minMissedInput = 16000, minKeepRatio = 0.6 } = {}
) {
  const anomalies = new Map();
  if (!Array.isArray(requests) || !requests.length) return anomalies;

  const ordered = requests
    .filter((r) => r && r.conversationId && Number.isFinite(r.timestampMs) && r.status !== 'error')
    .slice()
    .sort((a, b) => a.timestampMs - b.timestampMs || String(a.id || '').localeCompare(String(b.id || '')));

  const cachedModels = new Set();
  for (const r of ordered) {
    if ((r.cacheReadTokens || 0) > 0) cachedModels.add(modelIdentity(r.model).id);
  }

  const lastByKey = new Map();
  for (const r of ordered) {
    const scopePrefix = `${r.source || 'desktop'}::`;
    if (r.kind === 'compaction' || r.role === 'compaction') {
      const convPrefix = `${scopePrefix}${r.conversationId}::`;
      for (const k of [...lastByKey.keys()]) {
        if (k.startsWith(convPrefix)) lastByKey.delete(k);
      }
      continue;
    }
    if (r.kind === 'checkpoint' || r.role === 'checkpoint') continue;

    const modelId = modelIdentity(r.model).id;
    const key = `${scopePrefix}${r.conversationId}::${modelId}`;
    const curIn = r.inputTokens || 0;
    const curCache = r.cacheReadTokens || 0;
    const curTotalIn = curIn + curCache;
    const curHit = curTotalIn > 0 ? Number(((curCache / curTotalIn) * 100).toFixed(1)) : null;
    const prev = lastByKey.get(key);
    let anomalous = false;

    if (prev && curHit != null && curTotalIn >= minCurInput && curTotalIn >= prev.totalIn * minKeepRatio) {
      const gapMs = r.timestampMs - prev.timestampMs;
      if (gapMs >= 0 && gapMs <= maxGapMs) {
        if (prev.cache >= minPrevCache && prev.hit >= minPrevHit) {
          if (curCache === 0) {
            anomalies.set(r.id, {
              kind: 'cleared',
              gapMs,
              prevHit: prev.hit,
              curHit: 0,
              prevCache: prev.cache,
              curCache: 0,
              prevTotalIn: prev.totalIn,
            });
            anomalous = true;
          } else if (prev.hit - curHit >= 40 && curHit < 20 && curCache < prev.cache * 0.5) {
            anomalies.set(r.id, {
              kind: 'dropped',
              gapMs,
              prevHit: prev.hit,
              curHit,
              prevCache: prev.cache,
              curCache,
              prevTotalIn: prev.totalIn,
            });
            anomalous = true;
          }
        } else if (curCache === 0 && cachedModels.has(modelId) && (prev.anomalous || prev.totalIn >= minMissedInput)) {
          anomalies.set(r.id, {
            kind: 'missed',
            gapMs,
            prevHit: prev.hit,
            curHit: 0,
            prevCache: prev.cache,
            curCache: 0,
            prevTotalIn: prev.totalIn,
          });
          anomalous = true;
        }
      }
    }

    if (curTotalIn >= 2000 && curHit != null) {
      lastByKey.set(key, { timestampMs: r.timestampMs, cache: curCache, hit: curHit, totalIn: curTotalIn, anomalous });
    }
  }
  return anomalies;
}

export function buildDateRange(preset = '7d', now = Date.now(), custom = {}) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (preset === 'today') return { preset, start: +start, end: now };
  if (preset === '24h') return { preset, start: now - DAY_MS, end: now };
  if (preset === '7d' || preset === 'week') {
    const s = new Date(+start);
    s.setDate(s.getDate() - 6);
    return { preset, start: +s, end: now };
  }
  if (preset === '30d' || preset === 'month') {
    const s = new Date(+start);
    s.setDate(s.getDate() - 29);
    return { preset, start: +s, end: now };
  }
  if (preset === 'all') {
    return { preset, start: Number.isFinite(custom.oldestTimestamp) ? custom.oldestTimestamp : 0, end: now };
  }
  if (preset === 'custom' && custom.start && custom.end) {
    const a = Date.parse(`${custom.start}T00:00:00`);
    const b = Date.parse(`${custom.end}T23:59:59.999`);
    if (Number.isFinite(a) && Number.isFinite(b) && a <= b) return { preset, start: a, end: b };
  }
  return { preset: '7d', start: now - 7 * DAY_MS, end: now };
}

function formatDayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function buildHeatmap53Weeks(requests = [], now = Date.now()) {
  const endDay = new Date(now);
  endDay.setHours(0, 0, 0, 0);
  const endDow = endDay.getDay(); // 0=Sun..6=Sat
  const totalDays = 52 * 7 + endDow + 1;
  const startDay = new Date(+endDay - (totalDays - 1) * DAY_MS);

  const byDay = new Map();
  for (const r of requests) {
    if (!Number.isFinite(r?.timestampMs)) continue;
    const key = formatDayKey(r.timestampMs);
    let cell = byDay.get(key);
    if (!cell) {
      cell = { date: key, tokens: 0, requests: 0, costUsd: 0, anomalies: 0 };
      byDay.set(key, cell);
    }
    cell.tokens += (r.inputTokens || 0) + (r.cacheReadTokens || 0) + (r.outputTokens || 0);
    cell.requests += 1;
    cell.costUsd += r.costUsd || 0;
    if (r.cacheAnomaly) cell.anomalies += 1;
  }

  const cells = [];
  let maxTokens = 0;
  let activeDays = 0;
  for (let i = 0; i < totalDays; i++) {
    const ts = +startDay + i * DAY_MS;
    const key = formatDayKey(ts);
    const hit = byDay.get(key) || { date: key, tokens: 0, requests: 0, costUsd: 0, anomalies: 0 };
    if (hit.tokens > maxTokens) maxTokens = hit.tokens;
    if (hit.requests > 0) activeDays += 1;
    cells.push({
      date: key,
      dow: new Date(ts).getDay(),
      weekIndex: Math.floor(i / 7),
      tokens: hit.tokens,
      requests: hit.requests,
      costUsd: Number(hit.costUsd.toFixed(4)),
      anomalies: hit.anomalies,
    });
  }

  for (const c of cells) {
    if (c.tokens <= 0 || maxTokens <= 0) c.level = 0;
    else {
      const ratio = c.tokens / maxTokens;
      c.level = ratio >= 0.75 ? 4 : ratio >= 0.45 ? 3 : ratio >= 0.18 ? 2 : 1;
    }
  }

  return {
    weeks: Math.ceil(totalDays / 7),
    totalDays,
    activeDays,
    maxTokens,
    cells,
  };
}

export function buildDailyAndWeeklyActivity(requests = [], now = Date.now()) {
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const hourly = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    tokens: 0,
    inputTokens: 0,
    cacheReadTokens: 0,
    outputTokens: 0,
    requests: 0,
    costUsd: 0,
  }));

  const weeklyDays = [];
  const weekMap = new Map();
  for (let offset = 6; offset >= 0; offset--) {
    const ts = +todayStart - offset * DAY_MS;
    const key = formatDayKey(ts);
    const item = { date: key, tokens: 0, inputTokens: 0, cacheReadTokens: 0, outputTokens: 0, requests: 0, costUsd: 0, errors: 0, anomalies: 0 };
    weeklyDays.push(item);
    weekMap.set(key, item);
  }

  for (const r of requests) {
    if (!Number.isFinite(r?.timestampMs)) continue;
    const inT = r.inputTokens || 0;
    const cT = r.cacheReadTokens || 0;
    const outT = r.outputTokens || 0;
    const tot = inT + cT + outT;
    const key = formatDayKey(r.timestampMs);

    if (r.timestampMs >= +todayStart && r.timestampMs <= now) {
      const h = new Date(r.timestampMs).getHours();
      const b = hourly[h];
      if (b) {
        b.tokens += tot;
        b.inputTokens += inT;
        b.cacheReadTokens += cT;
        b.outputTokens += outT;
        b.requests += 1;
        b.costUsd += r.costUsd || 0;
      }
    }
    const wd = weekMap.get(key);
    if (wd) {
      wd.tokens += tot;
      wd.inputTokens += inT;
      wd.cacheReadTokens += cT;
      wd.outputTokens += outT;
      wd.requests += 1;
      wd.costUsd += r.costUsd || 0;
      if (r.status === 'error') wd.errors += 1;
      if (r.cacheAnomaly) wd.anomalies += 1;
    }
  }

  return { hourly, weeklyDays };
}

export function buildTrendSeries(requests = [], range, { bucketCount = 24 } = {}) {
  const start = Number.isFinite(range?.start) ? range.start : Date.now() - 7 * DAY_MS;
  const end = Number.isFinite(range?.end) && range.end > start ? range.end : start + DAY_MS;
  const span = end - start;
  const count = Math.max(6, Math.min(48, bucketCount));
  const step = span / count;

  const buckets = Array.from({ length: count }, (_, idx) => {
    const ts = Math.round(start + idx * step);
    const d = new Date(ts);
    const label =
      span <= 2 * DAY_MS
        ? `${String(d.getHours()).padStart(2, '0')}:00`
        : `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    return {
      index: idx,
      ts,
      label,
      tokens: 0,
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      requests: 0,
      costUsd: 0,
      desktopTokens: 0,
      cliTokens: 0,
      speedOut: 0,
      speedDur: 0,
      avgTps: 0,
      byModel: {},
    };
  });

  for (const r of requests) {
    if (!Number.isFinite(r?.timestampMs) || r.timestampMs < start || r.timestampMs > end) continue;
    const idx = Math.min(count - 1, Math.max(0, Math.floor(((r.timestampMs - start) / span) * count)));
    const b = buckets[idx];
    const inT = r.inputTokens || 0;
    const cT = r.cacheReadTokens || 0;
    const outT = r.outputTokens || 0;
    const tot = inT + cT + outT;
    b.tokens += tot;
    b.inputTokens += inT;
    b.cacheReadTokens += cT;
    b.outputTokens += outT;
    b.requests += 1;
    b.costUsd += r.costUsd || 0;
    if (r.source === 'cli') b.cliTokens += tot;
    else b.desktopTokens += tot;
    if (!isAuxiliaryRequest(r) && r.tpsDurationMs > 0 && outT > 0) {
      b.speedOut += outT;
      b.speedDur += r.tpsDurationMs;
    }
    const mId = modelIdentity(r.model).id;
    b.byModel[mId] = (b.byModel[mId] || 0) + tot;
  }

  for (const b of buckets) {
    b.costUsd = Number(b.costUsd.toFixed(4));
    b.avgTps = b.speedDur > 0 ? Number(((b.speedOut * 1000) / b.speedDur).toFixed(1)) : 0;
    delete b.speedOut;
    delete b.speedDur;
  }

  return buckets;
}

export function summarizeAnalytics(allRequests = [], { preset = '7d', now = Date.now(), customRange = {}, sourceFilter = 'all' } = {}) {
  const anomalyMap = annotateCacheAnomalies(allRequests);
  const annotated = allRequests.map((r) => {
    const anom = anomalyMap.get(r.id) || null;
    return anom ? { ...r, cacheAnomaly: anom } : r;
  });

  const sourceScoped =
    sourceFilter === 'desktop' || sourceFilter === 'cli'
      ? annotated.filter((r) => (r.source || 'desktop') === sourceFilter)
      : annotated;

  const oldestTs = sourceScoped.reduce((min, r) => (Number.isFinite(r.timestampMs) && r.timestampMs < min ? r.timestampMs : min), Infinity);
  const range = buildDateRange(preset, now, { ...customRange, oldestTimestamp: Number.isFinite(oldestTs) ? oldestTs : 0 });
  const selected = sourceScoped.filter((r) => Number.isFinite(r.timestampMs) && r.timestampMs >= range.start && r.timestampMs <= range.end);

  let totalTokens = 0;
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let thinkingTokens = 0;
  let totalCostUsd = 0;
  let successCount = 0;
  let errorCount = 0;
  let totalOutForSpeed = 0;
  let totalDurForSpeed = 0;
  let ttftSum = 0;
  let ttftCount = 0;
  const anomalyCounts = { cleared: 0, dropped: 0, missed: 0, compaction: 0, total: 0 };
  const sources = {
    desktop: { requests: 0, tokens: 0, costUsd: 0 },
    cli: { requests: 0, tokens: 0, costUsd: 0 },
  };
  const modelsMap = new Map();
  const modelRows = new Map();

  for (const r of selected) {
    const inT = r.inputTokens || 0;
    const cT = r.cacheReadTokens || 0;
    const outT = r.outputTokens || 0;
    const thT = r.thinkingTokens || 0;
    const tot = inT + cT + outT;
    totalTokens += tot;
    inputTokens += inT;
    cacheReadTokens += cT;
    outputTokens += outT;
    thinkingTokens += thT;
    if (Number.isFinite(r.costUsd)) totalCostUsd += r.costUsd;
    if (r.status === 'error') errorCount += 1;
    else if (r.status === 'success') successCount += 1;

    if (r.kind === 'compaction' || r.role === 'compaction') anomalyCounts.compaction += 1;
    if (r.cacheAnomaly?.kind) {
      anomalyCounts[r.cacheAnomaly.kind] = (anomalyCounts[r.cacheAnomaly.kind] || 0) + 1;
      anomalyCounts.total += 1;
    }

    const srcKey = r.source === 'cli' ? 'cli' : 'desktop';
    sources[srcKey].requests += 1;
    sources[srcKey].tokens += tot;
    sources[srcKey].costUsd += r.costUsd || 0;

    const { id } = modelIdentity(r.model);
    let m = modelsMap.get(id);
    if (!m) {
      m = {
        id,
        label: r.model || id,
        requests: 0,
        success: 0,
        errors: 0,
        anomalies: 0,
        tokens: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        speedOut: 0,
        speedDur: 0,
        ttftSum: 0,
        ttftCount: 0,
      };
      modelsMap.set(id, m);
      modelRows.set(id, []);
    }
    m.requests += 1;
    if (r.status === 'error') m.errors += 1;
    else if (r.status === 'success') m.success += 1;
    if (r.cacheAnomaly) m.anomalies += 1;
    m.tokens += tot;
    m.inputTokens += inT;
    m.cacheReadTokens += cT;
    m.outputTokens += outT;
    if (Number.isFinite(r.costUsd)) m.costUsd += r.costUsd;

    if (!isAuxiliaryRequest(r)) {
      if (r.tpsDurationMs > 0 && outT > 0) {
        totalOutForSpeed += outT;
        totalDurForSpeed += r.tpsDurationMs;
        m.speedOut += outT;
        m.speedDur += r.tpsDurationMs;
      }
      if (Number.isFinite(r.ttftMs) && r.ttftMs > 0) {
        ttftSum += r.ttftMs;
        ttftCount += 1;
        m.ttftSum += r.ttftMs;
        m.ttftCount += 1;
      }
      modelRows.get(id).push(r);
    }
  }

  const totalIn = inputTokens + cacheReadTokens;
  const cacheHitPercent = totalIn > 0 ? Number(((cacheReadTokens / totalIn) * 100).toFixed(1)) : null;

  const models = [...modelsMap.values()]
    .map((m) => {
      const mIn = m.inputTokens + m.cacheReadTokens;
      const rows = modelRows.get(m.id) || [];
      return {
        id: m.id,
        label: m.label,
        requests: m.requests,
        success: m.success,
        errors: m.errors,
        anomalies: m.anomalies,
        tokens: m.tokens,
        inputTokens: m.inputTokens,
        cacheReadTokens: m.cacheReadTokens,
        outputTokens: m.outputTokens,
        cacheHitPercent: mIn > 0 ? Number(((m.cacheReadTokens / mIn) * 100).toFixed(1)) : null,
        avgTps: m.speedDur > 0 ? Number(((m.speedOut * 1000) / m.speedDur).toFixed(1)) : null,
        peakTps: robustPeakTps(rows),
        avgTtftMs: m.ttftCount > 0 ? Math.round(m.ttftSum / m.ttftCount) : null,
        costUsd: Number(m.costUsd.toFixed(4)),
      };
    })
    .sort((a, b) => b.tokens - a.tokens || a.id.localeCompare(b.id));

  sources.desktop.costUsd = Number(sources.desktop.costUsd.toFixed(4));
  sources.cli.costUsd = Number(sources.cli.costUsd.toFixed(4));

  const activity = buildDailyAndWeeklyActivity(sourceScoped, now);
  const heatmap53w = buildHeatmap53Weeks(sourceScoped, now);
  const trend = buildTrendSeries(selected, range, { bucketCount: preset === 'today' || preset === '24h' ? 24 : 28 });

  return {
    range,
    kpi: {
      totalTokens,
      inputTokens,
      cacheReadTokens,
      outputTokens,
      thinkingTokens,
      cacheHitPercent,
      totalRequests: selected.length,
      successCount,
      errorCount,
      totalCostUsd: Number(totalCostUsd.toFixed(4)),
      avgTps: totalDurForSpeed > 0 ? Number(((totalOutForSpeed * 1000) / totalDurForSpeed).toFixed(1)) : null,
      peakTps: robustPeakTps(selected),
      avgTtftMs: ttftCount > 0 ? Math.round(ttftSum / ttftCount) : null,
      anomalyCounts,
    },
    sources,
    models,
    trend,
    heatmap53w,
    dailyActivity: activity.hourly,
    weeklyActivity: activity.weeklyDays,
    annotatedRequests: selected,
    allAnnotatedCount: sourceScoped.length,
  };
}
