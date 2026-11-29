// Antigravity Prism Viewer — Strictly read-only trajectory SQLite reader (ADR-007)
// Adapted from WhiteBr1ck/agy-powertools (MIT License).
// HARD INVARIANT: Only opens conversations/*.db with { readOnly: true } and PRAGMA query_only=ON.
// NEVER executes SQL writes or DDL, and NEVER touches host workspace DBs.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  decodeFields,
  firstField,
  nestedFields,
  fieldString,
  protobufTimestampToMs,
} from './protobuf-lite.mjs';
import { resolveRequestSpeed, estimateRequestCostUsd } from './cache-anomaly-analyzer.mjs';

let DatabaseSync = null;
try {
  const mod =
    (typeof process.getBuiltinModule === 'function' && process.getBuiltinModule('node:sqlite')) ||
    createRequire(import.meta.url)('node:sqlite');
  DatabaseSync = mod?.DatabaseSync || null;
} catch {
  DatabaseSync = null;
}

const KNOWN_MODEL_ENUMS = new Map([
  [342, 'GPT-OSS 120B (Medium)'],
  [1016, 'Gemini 3.1 Pro (High)'],
  [1026, 'Claude Opus 4.6 (Thinking)'],
  [1035, 'Claude Sonnet 4.6 (Thinking)'],
  [1071, 'Gemini 3.6 Flash (High)'],
  [1132, 'Gemini 3.5 Flash (High)'],
  [1298, 'Gemini 3.7 Flash'],
  [1318, 'Gemini 3.8 Flash'],
  [1319, 'Gemini 3.8 Flash (Medium)'],
  [1320, 'Gemini 3.8 Flash'],
  [1401, 'Claude Opus 5.5 (Medium)'],
  [1402, 'Claude Opus 5.5 (High)'],
  [1417, 'Gemini 4 Argon (High)'],
  [1418, 'Gemini 4 Argon (Medium)'],
  [1419, 'Gemini 4 Argon (Low)'],
  [1427, 'Gemini 4 Carbon (High)'],
  [1437, 'Gemini 4 Carbon (Medium)'],
  [1525, 'Gemini 4 Hydrogen (High)'],
  [1526, 'Gemini 4 Hydrogen (Medium)'],
  [1528, 'Gemini 4 Hydrogen (XHigh)'],
  [1530, 'Gemini 4 Hydrogen (High)'],
  [1532, 'Gemini 4 Neon (High)'],
  [1533, 'Gemini 4 Neon (Medium)'],
  [1535, 'Gemini 4 Neon (XHigh)'],
  [1537, 'Orchestrator (Neon)'],
  [1668, 'Orchestrator (Argon)'],
  [1669, 'Gemini 4 Hydrogen (Orchestrator)'],
]);

const DB_FILE_NAME_RE = /^[\w-]+\.db$/;
const MAX_CACHE_ENTRIES = 512;
const dbParseCache = new Map();

export function isSqliteAvailable() {
  return typeof DatabaseSync === 'function';
}

export function clearTrajectorySqliteCache() {
  dbParseCache.clear();
}

export function decodeGenerationMetadata(bytes) {
  const generation = decodeFields(bytes);
  const chat = nestedFields(generation, 1);
  const plannerConfig = nestedFields(generation, 3);
  const planExecute = nestedFields(plannerConfig, 60);
  const usage = nestedFields(chat, 4);
  const start = nestedFields(chat, 9);
  const context = nestedFields(start, 10);
  const breakdown = nestedFields(context, 3);
  const modelEnum = firstField(chat, 3, 0) || null;
  const executionModelEnum = firstField(planExecute, 1, 0) || null;

  const stepIndices = (generation.get(2) || []).flatMap((value) => {
    if (typeof value === 'number') return [value];
    const out = [];
    let index = 0;
    let shift = 0;
    for (const byte of value) {
      index |= (byte & 0x7f) << shift;
      if (byte & 0x80) shift += 7;
      else {
        out.push(index);
        index = 0;
        shift = 0;
      }
    }
    return out;
  });

  let requestId = '';
  for (const rawEntry of chat.get(20) || []) {
    if (typeof rawEntry === 'number') continue;
    const entry = decodeFields(rawEntry);
    if (fieldString(entry, 1) === 'request_id') {
      requestId = fieldString(entry, 2);
      break;
    }
  }

  const inputTokens = firstField(usage, 2, 0);
  const cacheReadTokens = firstField(usage, 5, 0);
  const outputTokens = firstField(usage, 3, 0);
  const thinkingTokens = firstField(usage, 9, 0);
  const responseTokens = firstField(usage, 10, 0);

  return {
    executionId: fieldString(generation, 4),
    error: fieldString(generation, 5),
    stepIndices,
    modelName: fieldString(chat, 21) || fieldString(chat, 19),
    modelEnum,
    executionModelEnum,
    role: executionModelEnum ? (modelEnum === executionModelEnum ? 'execution' : 'planner') : '',
    providerInputTokens: usage.has(2) || usage.has(5) ? inputTokens + cacheReadTokens : null,
    inputTokens,
    cacheReadTokens,
    outputTokens,
    thinkingTokens,
    responseTokens,
    requestId,
    retries: firstField(chat, 14, 0),
    retryErrors: (chat.get(17) || [])
      .map((raw) => (typeof raw === 'number' ? '' : fieldString(decodeFields(raw), 3)))
      .filter(Boolean),
    ttftMs: protobufTimestampToMs(firstField(chat, 11)),
    streamingMs: protobufTimestampToMs(firstField(chat, 12)),
    context:
      firstField(context, 4, 0) > 0
        ? {
            usedTokens: firstField(context, 1, 0),
            maxTokens: firstField(context, 4, 0),
            categories: (breakdown.get(1) || []).map((rawGroup, idx) => {
              const group = decodeFields(rawGroup);
              const children = (group.get(5) || []).map((rawChild) => {
                const child = decodeFields(rawChild);
                return { label: fieldString(child, 1), tokens: firstField(child, 3, 0) };
              });
              return {
                key: `group-${idx}`,
                label: fieldString(group, 1),
                tokens: firstField(group, 4, 0),
                children,
              };
            }),
          }
        : null,
  };
}

function estimateTextTokens(text = '') {
  if (!text) return 0;
  let cjk = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0xff00 && code <= 0xffef)
    ) {
      cjk++;
    }
  }
  return Math.ceil(cjk * 1.15 + (text.length - cjk) / 3.8);
}

export function classifyCheckpointPayload(stepPayload, { status = null, hasStatus = false, hasPayload = true } = {}) {
  if (!hasPayload) {
    return { isCompaction: !hasStatus || status === 3 || status === 5, summaryTokens: 0 };
  }
  if (stepPayload && stepPayload.length) {
    try {
      const payload = decodeFields(stepPayload);
      const cp = nestedFields(payload, 30);
      if (cp && cp.size) {
        const summary = fieldString(cp, 5);
        if (summary) {
          let tokens = estimateTextTokens(summary);
          for (const reqBuf of cp.get(30) || []) {
            if (typeof reqBuf === 'number') continue;
            tokens += estimateTextTokens(fieldString(decodeFields(reqBuf), 1));
          }
          tokens += Math.min((cp.get(14) || []).length, 200) * 35;
          return { isCompaction: true, summaryTokens: tokens > 0 ? Math.max(500, tokens) : 0 };
        }
        return { isCompaction: false, summaryTokens: 0 };
      }
      if (hasStatus && status === 5) return { isCompaction: true, summaryTokens: 0 };
      return { isCompaction: false, summaryTokens: 0 };
    } catch {
      return { isCompaction: false, summaryTokens: 0 };
    }
  }
  if (hasStatus && status === 5) return { isCompaction: true, summaryTokens: 0 };
  return { isCompaction: false, summaryTokens: 0 };
}

function fileStamp(p) {
  try {
    const st = fs.statSync(p);
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return '';
  }
}

function putBoundedCache(key, value) {
  if (dbParseCache.has(key)) dbParseCache.delete(key);
  dbParseCache.set(key, value);
  while (dbParseCache.size > MAX_CACHE_ENTRIES) {
    const oldest = dbParseCache.keys().next().value;
    dbParseCache.delete(oldest);
  }
}

export function readConversationDb(appDataDir, conversationId, { force = false } = {}) {
  if (!DatabaseSync || !appDataDir || !conversationId) return null;
  const safeId = path.basename(String(conversationId));
  const dbPath = path.join(appDataDir, 'conversations', `${safeId}.db`);
  if (!fs.existsSync(dbPath)) return null;

  const stamp = `${fileStamp(dbPath)}|${fileStamp(`${dbPath}-wal`)}`;
  const cached = dbParseCache.get(dbPath);
  if (!force && cached && cached.stamp === stamp) return cached.value;

  let db = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1000;');

    const generations = [];
    const enumToName = new Map(KNOWN_MODEL_ENUMS);
    const coveredSteps = new Set();
    const coveredRequestIds = new Set();

    const tables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map((r) => r.name)
    );

    if (tables.has('gen_metadata')) {
      for (const row of db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx').all()) {
        try {
          const g = { index: row.idx, ...decodeGenerationMetadata(row.data) };
          generations.push(g);
          if (g.modelEnum && g.modelName) enumToName.set(g.modelEnum, g.modelName);
          for (const si of g.stepIndices || []) coveredSteps.add(si);
          if (g.requestId) coveredRequestIds.add(g.requestId);
        } catch {
          // Skip partially written record
        }
      }
    }

    const genModelsByStep = [];
    for (const g of generations) {
      const resolved = g.modelName || (g.modelEnum ? enumToName.get(g.modelEnum) || '' : '');
      if (!resolved) continue;
      const maxStep = Array.isArray(g.stepIndices) && g.stepIndices.length ? Math.max(...g.stepIndices) : -1;
      genModelsByStep.push({ step: maxStep, genIndex: g.index, modelName: resolved });
    }
    const resolvePrecedingModel = (stepIdx) => {
      let best = null;
      for (const item of genModelsByStep) {
        if (item.step >= 0 && item.step < stepIdx) {
          if (!best || item.step > best.step || (item.step === best.step && item.genIndex > best.genIndex)) {
            best = item;
          }
        }
      }
      return best?.modelName || genModelsByStep[0]?.modelName || '';
    };

    const times = new Map();
    const checkpointSteps = [];
    const checkpointRequests = [];
    const checkpointRows = [];
    let latestCheckpoint = null;

    if (tables.has('steps')) {
      const cols = db
        .prepare('PRAGMA table_info(steps)')
        .all()
        .map((c) => c.name);
      const hasStepType = cols.includes('step_type');
      const hasStatus = cols.includes('status');
      const hasPayload = cols.includes('step_payload');
      const stepQuery = hasStepType
        ? `SELECT idx, step_type${hasStatus ? ', status' : ''}, metadata FROM steps ORDER BY idx`
        : 'SELECT idx, metadata FROM steps ORDER BY idx';

      for (const row of db.prepare(stepQuery).all()) {
        try {
          const f = decodeFields(row.metadata);
          const createdMs = protobufTimestampToMs(firstField(f, 1));
          const viewableMs = protobufTimestampToMs(firstField(f, 6));
          const finishedMs = protobufTimestampToMs(firstField(f, 7));
          const completedMs = protobufTimestampToMs(firstField(f, 8));
          const startedMs = protobufTimestampToMs(firstField(f, 32));
          times.set(row.idx, { createdMs, viewableMs, finishedMs, completedMs, startedMs });
          if (hasStepType && row.step_type === 23) {
            checkpointRows.push({
              idx: row.idx,
              status: hasStatus ? row.status : null,
              metaFields: f,
              createdMs,
              finishedMs,
              completedMs,
              startedMs,
            });
          }
        } catch {
          if (hasStepType && row.step_type === 23) {
            checkpointRows.push({
              idx: row.idx,
              status: hasStatus ? row.status : null,
              metaFields: null,
              createdMs: null,
              finishedMs: null,
              completedMs: null,
              startedMs: null,
            });
          }
        }
      }

      const payloadStmt =
        hasPayload && checkpointRows.length ? db.prepare('SELECT step_payload FROM steps WHERE idx = ?') : null;

      for (const row of checkpointRows) {
        let stepPayload = null;
        if (payloadStmt) {
          try {
            stepPayload = payloadStmt.get(row.idx)?.step_payload ?? null;
          } catch {}
        }
        const { isCompaction, summaryTokens } = classifyCheckpointPayload(stepPayload, {
          status: row.status,
          hasStatus,
          hasPayload,
        });
        if (isCompaction) {
          checkpointSteps.push(row.idx);
          if (!hasStatus || row.status === 3) {
            latestCheckpoint = { stepIndex: row.idx, summaryTokens };
          }
        }
        const f = row.metaFields;
        if (f && !coveredSteps.has(row.idx)) {
          const usage9 = f.has(9) ? nestedFields(f, 9) : null;
          const hasUsage9 = Boolean(
            usage9 &&
              usage9.size &&
              (firstField(usage9, 2, 0) > 0 || firstField(usage9, 3, 0) > 0 || firstField(usage9, 5, 0) > 0)
          );
          const usage = hasUsage9 ? usage9 : nestedFields(nestedFields(f, 28), 2);
          if (usage && usage.size) {
            const modelEnum = firstField(usage, 1, 0) || null;
            const inputTokens = firstField(usage, 2, 0);
            const outputTokens = firstField(usage, 3, 0);
            const cacheReadTokens = firstField(usage, 5, 0);
            const thinkingTokens = firstField(usage, 9, 0);
            const responseTokens = firstField(usage, 10, 0);
            const requestId = fieldString(usage, 7) || fieldString(usage, 11) || fieldString(f, 35) || '';
            if (
              (inputTokens > 0 || outputTokens > 0 || cacheReadTokens > 0) &&
              (!requestId || !coveredRequestIds.has(requestId))
            ) {
              const endMs = row.completedMs ?? row.finishedMs;
              const startAnchorMs = Number.isFinite(row.createdMs) ? row.createdMs : row.startedMs;
              const durationMs =
                Number.isFinite(startAnchorMs) && Number.isFinite(endMs) && endMs >= startAnchorMs
                  ? endMs - startAnchorMs
                  : null;
              const modelName =
                (modelEnum && enumToName.get(modelEnum)) ||
                resolvePrecedingModel(row.idx) ||
                (modelEnum ? `model-${modelEnum}` : '');
              checkpointRequests.push({
                stepIndex: row.idx,
                modelEnum,
                modelName,
                requestId,
                timestampMs: Number.isFinite(startAnchorMs) ? startAnchorMs : Number.isFinite(endMs) ? endMs : null,
                durationMs,
                inputTokens,
                cacheReadTokens,
                outputTokens,
                thinkingTokens,
                responseTokens,
                isCompaction,
              });
            }
          }
        }
      }
    }

    const value = {
      conversationId: safeId,
      generations,
      times,
      checkpointSteps,
      checkpointRequests,
      latestCheckpoint,
      latestContext: [...generations].reverse().find((g) => g.context)?.context || null,
    };
    putBoundedCache(dbPath, { stamp, value });
    return value;
  } catch {
    return null;
  } finally {
    try {
      db?.close?.();
    } catch {}
  }
}

export function buildRequestEventsFromDb(database, conversationId, source = 'desktop') {
  if (!database) return [];
  const generations = (database.generations || []).filter((g) => g.modelName || g.error || g.outputTokens);
  const knownExecEnum = generations.find((g) => g.executionModelEnum)?.executionModelEnum || null;

  const genEvents = generations.map((g) => {
    const times = (g.stepIndices || []).map((idx) => database.times?.get?.(idx)).filter(Boolean);
    const created = times.map((t) => t.createdMs).filter(Number.isFinite);
    const timestampMs = created.length ? Math.min(...created) : null;
    const role =
      g.role || (knownExecEnum && g.modelEnum ? (g.modelEnum === knownExecEnum ? 'execution' : 'planner') : '');
    const speed = resolveRequestSpeed({
      outputTokens: g.outputTokens,
      ttftMs: g.ttftMs,
      streamingMs: g.streamingMs,
    });
    const stepIndex = (g.stepIndices || []).reduce(
      (first, idx) => (Number.isInteger(idx) && (first == null || idx < first) ? idx : first),
      null
    );
    const totalIn = (g.inputTokens || 0) + (g.cacheReadTokens || 0);
    const ev = {
      stepIndex,
      id: g.requestId || `${g.executionId || source}:${g.index}:${timestampMs || 0}:${g.modelName}`,
      conversationId,
      source,
      timestampMs,
      model: g.modelName || (g.modelEnum ? KNOWN_MODEL_ENUMS.get(g.modelEnum) || `model-${g.modelEnum}` : 'unknown'),
      role,
      kind: 'generation',
      inputTokens: g.inputTokens || 0,
      cacheReadTokens: g.cacheReadTokens || 0,
      outputTokens: g.outputTokens || 0,
      cacheHitPercent: totalIn > 0 ? Number(((g.cacheReadTokens / totalIn) * 100).toFixed(1)) : null,
      thinkingTokens: g.thinkingTokens || 0,
      responseTokens: g.responseTokens || 0,
      ttftMs: g.ttftMs,
      streamingMs: g.streamingMs,
      durationMs: speed.durationMs,
      tpsDurationMs: speed.tpsDurationMs,
      tps: speed.tps,
      wholeTps: speed.wholeTps,
      tpsMode: speed.tpsMode,
      context: g.context || null,
      error: g.error || '',
      status: g.error ? 'error' : g.outputTokens > 0 ? 'success' : 'recorded',
      retries: g.retries || 0,
      retryErrors: Array.isArray(g.retryErrors) ? g.retryErrors : [],
    };
    ev.costUsd = estimateRequestCostUsd(ev);
    return ev;
  });

  const cpEvents = (database.checkpointRequests || []).map((cp) => {
    const isCompaction = cp.isCompaction !== false;
    const speed = resolveRequestSpeed({ outputTokens: cp.outputTokens, durationMs: cp.durationMs });
    const inputTokens = cp.inputTokens || 0;
    const cacheReadTokens = cp.cacheReadTokens || 0;
    const outputTokens = cp.outputTokens || 0;
    const totalIn = inputTokens + cacheReadTokens;
    const ev = {
      stepIndex: cp.stepIndex,
      id: cp.requestId || `checkpoint:${conversationId}:${cp.stepIndex}:${cp.timestampMs || 0}`,
      conversationId,
      source,
      timestampMs: cp.timestampMs ?? null,
      model: cp.modelName || 'checkpoint',
      role: isCompaction ? 'compaction' : 'checkpoint',
      kind: isCompaction ? 'compaction' : 'checkpoint',
      inputTokens,
      cacheReadTokens,
      outputTokens,
      cacheHitPercent: totalIn > 0 ? Number(((cacheReadTokens / totalIn) * 100).toFixed(1)) : null,
      thinkingTokens: cp.thinkingTokens || 0,
      responseTokens: cp.responseTokens || 0,
      ttftMs: null,
      streamingMs: null,
      durationMs: speed.durationMs,
      tpsDurationMs: speed.tpsDurationMs,
      tps: speed.tps,
      wholeTps: speed.wholeTps,
      tpsMode: speed.tpsMode,
      context: null,
      error: '',
      status: outputTokens > 0 ? 'success' : 'recorded',
      retries: 0,
      retryErrors: [],
    };
    ev.costUsd = estimateRequestCostUsd(ev);
    return ev;
  });

  if (!cpEvents.length) return genEvents;
  return genEvents
    .concat(cpEvents)
    .sort((a, b) => (a.timestampMs || 0) - (b.timestampMs || 0) || (a.stepIndex ?? 0) - (b.stepIndex ?? 0));
}

export function resolveAntigravityDataDirs({ appDataDir = '', cliDataDir = '', includeCli = true, env = process.env } = {}) {
  const home = os.homedir();
  const primary = appDataDir
    ? path.resolve(appDataDir)
    : env?.ANTIGRAVITY_DATA_DIR
      ? path.resolve(env.ANTIGRAVITY_DATA_DIR)
      : path.join(home, '.gemini', 'antigravity');

  const entries = [{ dir: primary, source: 'desktop' }];
  if (includeCli) {
    const cliDir = cliDataDir
      ? path.resolve(cliDataDir)
      : env?.ANTIGRAVITY_CLI_DATA_DIR
        ? path.resolve(env.ANTIGRAVITY_CLI_DATA_DIR)
        : path.join(path.dirname(primary), 'antigravity-cli');
    entries.push({ dir: cliDir, source: 'cli' });
  }

  const seen = new Set();
  const unique = [];
  for (const item of entries) {
    const key = process.platform === 'win32' ? item.dir.toLowerCase() : item.dir;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }
  return unique;
}

export function scanAllConversationRequests(options = {}) {
  const dirs = resolveAntigravityDataDirs(options);
  const force = options.force === true;
  const maxFiles = Number.isInteger(options.maxFiles) && options.maxFiles > 0 ? options.maxFiles : 400;
  const unique = new Map();
  const sessionsMeta = new Map();
  let scannedDbCount = 0;

  for (const { dir, source } of dirs) {
    const convDir = path.join(dir, 'conversations');
    let files = [];
    try {
      files = fs
        .readdirSync(convDir)
        .filter((name) => DB_FILE_NAME_RE.test(name))
        .map((name) => {
          const full = path.join(convDir, name);
          let mtimeMs = 0;
          try {
            mtimeMs = fs.statSync(full).mtimeMs;
          } catch {}
          return { name, mtimeMs };
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs)
        .slice(0, maxFiles);
    } catch {
      continue;
    }

    for (const { name, mtimeMs } of files) {
      const id = name.slice(0, -3);
      const db = readConversationDb(dir, id, { force });
      if (!db) continue;
      scannedDbCount += 1;
      const events = buildRequestEventsFromDb(db, id, source);
      sessionsMeta.set(id, {
        conversationId: id,
        source,
        mtimeMs,
        requestCount: events.length,
        latestContext: db.latestContext,
        compactionCount: db.checkpointSteps.length,
      });
      for (const ev of events) {
        if (!unique.has(ev.id)) unique.set(ev.id, ev);
      }
    }
  }

  const requests = [...unique.values()].sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
  return {
    requests,
    sessionsMeta,
    scannedDbCount,
    sqliteAvailable: isSqliteAvailable(),
    updatedAtMs: Date.now(),
  };
}
