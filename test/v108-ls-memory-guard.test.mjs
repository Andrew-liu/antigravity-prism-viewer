import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

import { PrismDaemon, hasRealUsageRecord } from '../sidecars/daemon/main.mjs';
import { AntigravityClient } from '../vendor/pulse-dashboard/sidecars/panel/client.mjs';
import { DelegatedUsage } from '../vendor/pulse-dashboard/sidecars/panel/delegated-usage.mjs';
import { MetricsStore } from '../vendor/pulse-dashboard/sidecars/panel/store.mjs';
import { buildRendererRpcExpression, normalizeRendererSummaries } from '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs';
import { discoverLocalConversations } from '../vendor/pulse-dashboard/sidecars/panel/local-conversations.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const usageCore = require(path.join(ROOT, 'usage-core.js'));
const settingsPanel = require(path.join(ROOT, 'settings-panel.js'));
const i18nCore = require(path.join(ROOT, 'i18n-core.js'));
const i18nLocales = require(path.join(ROOT, 'i18n-locales.js'));

const SUPPORTED_3 = ['zh-CN', 'zh-TW', 'en'];
const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeGuid(n) {
  return `90000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

function makeUsageRec(id, { total = 5000, calls = 2, stepCount = 12, lastModifiedSec = 1763500000, dbMtimeSec = 0, dbSize = 0, subagent = false, parentId = '' } = {}) {
  const dayKey = usageCore.homeDayKey(new Date(lastModifiedSec * 1000));
  return {
    cascadeId: id,
    stepCount,
    lastModifiedSec,
    ...(dbMtimeSec > 0 ? { dbMtimeSec } : {}),
    ...(dbSize > 0 ? { dbSize } : {}),
    gmCount: calls,
    subagent,
    workspace: 'obsidian-prism',
    parentId,
    calls,
    days: {
      [dayKey]: {
        calls,
        input: Math.floor(total * 0.7),
        output: Math.floor(total * 0.3),
        cacheRead: 0,
        cacheWrite: 0,
        total,
        hours: new Array(24).fill(0),
        models: { 'Gemini 4 Carbon': { input: Math.floor(total * 0.7), output: Math.floor(total * 0.3), cacheRead: 0, cacheWrite: 0, total, calls } },
      },
    },
  };
}

function createMiniDom() {
  const attrsMap = new WeakMap();
  const mkEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const cls = new Set();
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: '',
      _text: '',
      children: [],
      parentElement: null,
      parentNode: null,
      hidden: false,
      disabled: false,
      value: '',
      isConnected: true,
      style: {},
      get className() { return [...cls].join(' '); },
      set className(v) { cls.clear(); for (const c of String(v || '').split(/\s+/).filter(Boolean)) cls.add(c); },
      get textContent() { return el.children.length ? el._text + el.children.map((c) => c.textContent).join('') : el._text; },
      set textContent(v) { el._text = String(v ?? ''); el.children.length = 0; },
      classList: {
        add: (...a) => a.forEach((c) => c && cls.add(c)),
        remove: (...a) => a.forEach((c) => cls.delete(c)),
        contains: (c) => cls.has(c),
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') el.id = String(v);
        if (k === 'hidden') el.hidden = true;
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      hasAttribute: (k) => attrs.has(k),
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'hidden') el.hidden = false;
      },
      appendChild(c) {
        if (c.parentElement) c.remove();
        c.parentElement = el;
        c.parentNode = el;
        el.children.push(c);
        return c;
      },
      removeChild(c) {
        const i = el.children.indexOf(c);
        if (i >= 0) el.children.splice(i, 1);
        c.parentElement = null;
        c.parentNode = null;
        return c;
      },
      remove() {
        if (el.parentElement) el.parentElement.removeChild(el);
      },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (matches(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) {
            if (matches(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      querySelector: (sel) => el.querySelectorAll(sel)[0] || null,
      addEventListener(t, fn) {
        if (!listeners.has(t)) listeners.set(t, []);
        listeners.get(t).push(fn);
      },
      click() {
        for (const fn of listeners.get('click') || []) fn({ stopPropagation() {}, preventDefault() {} });
      },
    };
    attrsMap.set(el, attrs);
    return el;
  };
  const matchSimple = (el, raw) => {
    const s = raw.trim();
    if (!s) return false;
    if (s.startsWith('#')) return el.id === s.slice(1);
    let rest = s;
    const tm = rest.match(/^[a-zA-Z0-9-]+/);
    if (tm) {
      if (el.tagName !== tm[0].toUpperCase()) return false;
      rest = rest.slice(tm[0].length);
    }
    for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      if (!el.classList.contains(m[1])) return false;
    }
    for (const m of rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
      if (!el.hasAttribute(m[1])) return false;
      if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
    }
    return true;
  };
  const matches = (el, selList) =>
    selList.split(',').some((raw) => {
      const parts = raw.trim().split(/\s+/).filter(Boolean);
      if (!parts.length) return false;
      if (!matchSimple(el, parts[parts.length - 1])) return false;
      let cur = el.parentElement;
      for (let i = parts.length - 2; i >= 0; i -= 1) {
        while (cur && !matchSimple(cur, parts[i])) cur = cur.parentElement;
        if (!cur) return false;
        cur = cur.parentElement;
      }
      return true;
    });
  const doc = {
    documentElement: mkEl('html'),
    head: mkEl('head'),
    body: mkEl('body'),
    createElement: (t) => mkEl(t),
    getElementById: (id) => doc.documentElement.querySelector('#' + id),
    querySelectorAll: (s) => doc.documentElement.querySelectorAll(s),
    querySelector: (s) => doc.documentElement.querySelector(s),
  };
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  return { doc, mkEl };
}

test('Defense 1A: fixes v2.34+ stepCount=0 disk cache miss, ignores .db-shm mtime churn, and caps cold dormant .db wakeups', async () => {
  const tmpDir = mkTmp('prism-def1a-');
  try {
    const cacheFile = path.join(tmpDir, 'usage-cache.json');
    const cachedCid = makeGuid(1);
    const changedCid = makeGuid(2);
    const coldIds = Array.from({ length: 20 }, (_, i) => makeGuid(100 + i));
    const baseSec = 1763600000;

    // 1) discoverLocalConversations exposes main .db size and ignores .db-shm
    const fakeHome = path.join(tmpDir, 'home');
    const convDir = path.join(fakeHome, '.gemini', 'antigravity', 'conversations');
    fs.mkdirSync(convDir, { recursive: true });
    const dbFile = path.join(convDir, `${cachedCid}.db`);
    const shmFile = path.join(convDir, `${cachedCid}.db-shm`);
    fs.writeFileSync(dbFile, Buffer.alloc(4096, 7));
    const dbOldTime = new Date(baseSec * 1000);
    fs.utimesSync(dbFile, dbOldTime, dbOldTime);
    fs.writeFileSync(shmFile, Buffer.alloc(1024, 9));
    // Touch .db-shm to "now" as Antigravity does on restart
    fs.utimesSync(shmFile, new Date(), new Date());

    const disc = await discoverLocalConversations({ host: 'app', home: fakeHome });
    assert.equal(disc.conversations.length, 1);
    assert.equal(disc.conversations[0].dbSize, 4096);
    assert.equal(Math.floor(disc.conversations[0].dbMtimeMs / 1000), baseSec, '.db-shm restart touch must NOT alter dbMtimeMs');

    // 2) Daemon list-summaries backfills stepCount from diskCache when main .db mtime+size unchanged & caps cold wakeups to 12
    const daemon = new PrismDaemon({ rootDir: ROOT, usageCachePath: cacheFile, silent: true, enableStorageGuardTimer: false, enableAutoUpdateTimer: false });
    daemon._putUsageDiskCache(
      cachedCid,
      48,
      baseSec,
      makeUsageRec(cachedCid, { total: 42000, calls: 4, stepCount: 48, lastModifiedSec: baseSec, dbMtimeSec: baseSec, dbSize: 4096 }),
      'local',
      { dbMtimeSec: baseSec, dbSize: 4096 }
    );
    daemon._putUsageDiskCache(
      changedCid,
      10,
      baseSec - 100,
      makeUsageRec(changedCid, { total: 5000, calls: 1, stepCount: 10, lastModifiedSec: baseSec - 100, dbMtimeSec: baseSec - 100, dbSize: 2048 }),
      'local',
      { dbMtimeSec: baseSec - 100, dbSize: 2048 }
    );
    daemon._flushUsageDiskCache();

    let trajRpcCalls = [];
    daemon._lazyLsClient = {
      server: { port: 0, csrf: '', pid: 1, mode: 'renderer-proxy' },
      call: async (method) => {
        if (method === 'GetAllCascadeTrajectories') return { trajectorySummaries: {}, _scopeHint: 'local' };
        return {};
      },
      trajectory: async (id) => {
        trajRpcCalls.push(id);
        return {
          status: 'CASCADE_RUN_STATUS_1',
          numTotalSteps: 22,
          numTotalGeneratorMetadata: 1,
          trajectory: {
            cascadeId: id,
            steps: [{ metadata: { createdAt: new Date(baseSec * 1000).toISOString() } }],
            generatorMetadata: [
              { stepIndices: [0], chatModel: { modelDisplayName: 'Gemini 4 Carbon', usage: { inputTokens: 800, outputTokens: 200 } } },
            ],
          },
        };
      },
    };
    daemon._discoverLocalAppConversations = async () => ({
      conversations: [
        { id: cachedCid, dbMtimeMs: baseSec * 1000, mtimeMs: baseSec * 1000, dbSize: 4096 },
        // changedCid grew in size + mtime -> must invalidate cache
        { id: changedCid, dbMtimeMs: (baseSec + 50) * 1000, mtimeMs: (baseSec + 50) * 1000, dbSize: 8192 },
        // 20 uncached dormant .db files
        ...coldIds.map((id, idx) => ({ id, dbMtimeMs: (baseSec - 1000 - idx * 60) * 1000, mtimeMs: (baseSec - 1000 - idx * 60) * 1000, dbSize: 1024 + idx })),
      ],
    });

    const listRes = await daemon.fetchUsageRollupBatch([], { action: 'list-summaries', scopeKey: 'local' });
    assert.equal(listRes.ok, true);
    const cachedSummary = listRes.summaries.find((s) => s.id === cachedCid);
    assert.ok(cachedSummary, 'Cached local conversation must appear in summaries');
    assert.equal(cachedSummary.stepCount, 48, 'Unchanged local .db must backfill real stepCount (never 0)');
    assert.equal(cachedSummary.diskUnchanged, true);

    const dormantSummaries = listRes.summaries.filter((s) => s.dormant === true);
    const coldAllowed = listRes.summaries.filter((s) => !s.diskUnchanged && !s.dormant);
    assert.equal(coldAllowed.length, 12, 'Cold uncached disk wakeups must be strictly capped at 12');
    assert.equal(dormantSummaries.length, 9, 'Excess cold dormant .db files (21 - 12 = 9) must be marked dormant:true');

    // Even if a caller passes stepCount=0 for cachedCid with matching dbMtimeSec+dbSize, backend MUST hit diskCache with 0 GetCascadeTrajectory RPC
    const hitBatch = await daemon.fetchUsageRollupBatch(
      [{ id: cachedCid, stepCount: 0, lastModifiedSec: baseSec, dbMtimeSec: baseSec, dbSize: 4096 }],
      { action: 'fetch-batch', scopeKey: 'local' }
    );
    assert.equal(hitBatch.ok, true);
    assert.equal(hitBatch.records[0].mode, 'full');
    assert.equal(trajRpcCalls.length, 0, 'Unchanged local .db MUST hit diskCache with 0 GetCascadeTrajectory RPCs');

    // Changed .db (different size/mtime) MUST miss cache and fetch fresh trajectory
    const changedBatch = await daemon.fetchUsageRollupBatch(
      [{ id: changedCid, stepCount: 0, lastModifiedSec: baseSec + 50, dbMtimeSec: baseSec + 50, dbSize: 8192 }],
      { action: 'fetch-batch', scopeKey: 'local' }
    );
    assert.equal(changedBatch.ok, true);
    assert.deepEqual(trajRpcCalls, [changedCid]);
    await daemon.stop(false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Defense 1B & PR #41 (Issue #40): preserves persisted token usage after conversation deletion/archiving in backend with strict scope isolation', async () => {
  // 1) Backend hasRealUsageRecord check
  const realRec = makeUsageRec(makeGuid(10), { total: 12000, calls: 2 });
  const zeroRec = makeUsageRec(makeGuid(11), { total: 0, calls: 0 });
  const bigIntRec = { calls: 0n, days: { '2026-11-24': { total: 500n, calls: 1n } } };
  for (const [sample, expected] of [
    [realRec, true],
    [zeroRec, false],
    [bigIntRec, true],
    [null, false],
    [{}, false],
  ]) {
    assert.equal(hasRealUsageRecord(sample), expected);
  }

  const tmpDir = mkTmp('prism-pr41-');
  try {
    const cacheFile = path.join(tmpDir, 'usage-pr41.json');
    const liveMainId = makeGuid(20);
    const deletedSubId = makeGuid(21);
    const deletedZeroId = makeGuid(22);
    const sshDeletedId = makeGuid(23);
    const baseSec = 1763610000;

    const daemon = new PrismDaemon({ rootDir: ROOT, usageCachePath: cacheFile, silent: true, enableStorageGuardTimer: false, enableAutoUpdateTimer: false });
    daemon._putUsageDiskCache(liveMainId, 10, baseSec, makeUsageRec(liveMainId, { total: 30000, calls: 3, stepCount: 10, lastModifiedSec: baseSec }), 'local');
    daemon._putUsageDiskCache(deletedSubId, 15, baseSec - 300, makeUsageRec(deletedSubId, { total: 70000, calls: 5, stepCount: 15, lastModifiedSec: baseSec - 300, subagent: true, parentId: liveMainId }), 'local');
    daemon._putUsageDiskCache(deletedZeroId, 1, baseSec - 400, makeUsageRec(deletedZeroId, { total: 0, calls: 0, stepCount: 1, lastModifiedSec: baseSec - 400 }), 'local');
    daemon._putUsageDiskCache(sshDeletedId, 8, baseSec - 200, makeUsageRec(sshDeletedId, { total: 99000, calls: 4, stepCount: 8, lastModifiedSec: baseSec - 200 }), 'ssh:gpu-box');
    daemon._flushUsageDiskCache();

    let rpcTrajCalls = 0;
    daemon._lazyLsClient = {
      server: { port: 0, csrf: '', pid: 1, mode: 'renderer-proxy' },
      call: async (method) => {
        if (method === 'GetAllCascadeTrajectories') {
          return {
            _scopeHint: 'local',
            trajectorySummaries: {
              [liveMainId]: { stepCount: 10, lastModifiedTime: { seconds: String(baseSec) } },
            },
          };
        }
        return {};
      },
      trajectory: async () => { rpcTrajCalls += 1; return {}; },
    };
    daemon._discoverLocalAppConversations = async () => ({ conversations: [] });

    // Backend list-summaries returns live + archived real-usage local record, skips 0-token record, isolates ssh:* scope, and makes 0 RPCs
    const listRes = await daemon.fetchUsageRollupBatch([], { action: 'list-summaries', scopeKey: 'local' });
    assert.equal(listRes.ok, true);
    assert.equal(rpcTrajCalls, 0);
    const archivedLocal = listRes.records.find((r) => r.id === deletedSubId);
    assert.ok(archivedLocal && archivedLocal.archived === true, 'Deleted/archived local conversation with real tokens must be returned with archived:true');
    assert.equal(listRes.records.some((r) => r.id === deletedZeroId), false, '0-token deleted placeholder must NOT be returned as archived');
    assert.equal(listRes.records.some((r) => r.id === sshDeletedId), false, 'SSH scope records must NEVER leak into local scope');

    const agg = usageCore.aggregateUsageRollup(
      [
        makeUsageRec(liveMainId, { total: 30000, calls: 3, stepCount: 10, lastModifiedSec: baseSec }),
        archivedLocal.record,
      ],
      'all',
      0,
      'en',
      new Date((baseSec + 100) * 1000)
    );
    assert.equal(agg.tokens, 100000, 'Total tokens must stay 100% intact (30,000 + 70,000) after archiving/deletion');
    await daemon.stop(false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Defense 1C & 1D: dynamic 12s-20s TTL + PeekContextState for long active chats, and DelegatedUsage settled-child skip + per-pass cap', async () => {
  let nowMs = 5_000_000;
  let fullTrajCalls = 0;
  let peekCalls = 0;
  let peekPayload = {
    status: 'CASCADE_RUN_STATUS_2',
    stepCount: 245,
    contextWindowUsage: { estimatedTokensUsed: 180000, maxContextTokens: 512000, estimatedAfterCompaction: false },
  };
  const longCid = makeGuid(30);

  const client = new AntigravityClient({
    now: () => nowMs,
    paths: () => ({ log: '/nonexistent/ls.log', logCandidates: ['/nonexistent/ls.log'] }),
    readLog: async () => 'Language server listening on http://127.0.0.1:11244\n',
    processes: async () => [{ ProcessId: 88, CommandLine: 'language_server --standalone', Ports: [11244] }],
    rendererRpc: async (method) => {
      if (method === 'Probe') return { available: true };
      if (method === 'PeekContextState') {
        peekCalls += 1;
        return peekPayload;
      }
      if (method === 'GetCascadeTrajectory') {
        fullTrajCalls += 1;
        return {
          status: 'CASCADE_RUN_STATUS_2',
          numTotalSteps: 240,
          numTotalGeneratorMetadata: 20,
          contextWindowUsage: { estimatedTokensUsed: 150000, maxContextTokens: 512000, estimatedAfterCompaction: false },
          trajectory: { cascadeId: longCid, steps: [], generatorMetadata: [] },
        };
      }
      return {};
    },
  });

  try {
    // 1) Long active chat (>=200 steps) gets 20s TTL and refreshes contextWindowUsage via zero-LS-RPC PeekContextState
    const r1 = await client.trajectory(longCid);
    assert.equal(fullTrajCalls, 1);
    assert.equal(r1.contextWindowUsage.estimatedTokensUsed, 150000);

    nowMs += 6000; // 6s > old 4s TTL, but < 20s long-chat dynamic TTL
    const r2 = await client.trajectory(longCid);
    assert.equal(fullTrajCalls, 1, 'Long active chat (>200 steps) must reuse cache at 6s without full GetCascadeTrajectory');
    assert.equal(peekCalls, 1, 'Must probe zero-LS-RPC PeekContextState to keep context vial live');
    assert.equal(r2.contextWindowUsage.estimatedTokensUsed, 180000, 'PeekContextState must update contextWindowUsage in place');
    assert.equal(r2.numTotalSteps, 245);

    // When PeekContextState reports conversation became settled (status=1), bust cache immediately
    nowMs += 4000;
    peekPayload = { status: 'CASCADE_RUN_STATUS_1', stepCount: 250 };
    await client.trajectory(longCid);
    assert.equal(fullTrajCalls, 2, 'Transition to settled status in PeekContextState must bust cache immediately');
  } finally {
    client.dispose();
  }

  // 2) DelegatedUsage skips already-settled children and caps per-pass fetches in renderer-proxy mode
  const delFetches = [];
  let delNow = 10_000_000;
  const childIds = Array.from({ length: 10 }, (_, i) => makeGuid(40 + i));
  const fakeClient = {
    server: { mode: 'renderer-proxy' },
    reader: {
      summaries: Object.fromEntries(childIds.map((id) => [id, { status: 'CASCADE_RUN_STATUS_1', stepCount: 5, lastModifiedTime: '2026-11-24T00:00:00Z' }])),
    },
    trajectory: async (id) => {
      delFetches.push(id);
      return {
        status: 'CASCADE_RUN_STATUS_1',
        trajectory: {
          cascadeId: id,
          steps: [],
          generatorMetadata: [{ stepIndices: [0], chatModel: { usage: { inputTokens: 100, outputTokens: 50, responseId: `resp-${id}` } } }],
        },
      };
    },
  };
  const del = new DelegatedUsage(fakeClient, { now: () => delNow, refreshMs: 1000 });
  const parentRaw = { trajectory: { cascadeId: makeGuid(39), steps: [], generatorMetadata: [] } };
  del.request('scope-1', makeGuid(39), parentRaw, { knownIds: childIds });
  await del.idle();
  assert.equal(delFetches.length, 6, 'renderer-proxy DelegatedUsage pass must be capped at 6 children per pass');

  // Second pass fetches remaining 4, skipping the 6 already-settled children!
  delNow += 5000;
  del.request('scope-1', makeGuid(39), parentRaw, { knownIds: childIds });
  await del.idle();
  assert.equal(delFetches.length, 10, 'Settled children from pass 1 must NOT be re-fetched');

  // Third pass with unchanged settled children makes ZERO trajectory calls!
  delNow += 5000;
  del.request('scope-1', makeGuid(39), parentRaw, { knownIds: childIds });
  await del.idle();
  assert.equal(delFetches.length, 10, 'All settled children must stay skipped with 0 LS wakeups');

  // MetricsStore constructs tightened DelegatedUsage (maxAgents=24, refreshMs=30000)
  const tmpStoreDir = mkTmp('prism-store-tight-');
  try {
    const store = new MetricsStore(fakeClient, { dataDir: tmpStoreDir });
    assert.equal(store.delegated.maxAgents, 24);
    assert.equal(store.delegated.refreshMs, 30000);
    store.dispose();
  } finally {
    fs.rmSync(tmpStoreDir, { recursive: true, force: true });
  }
});
