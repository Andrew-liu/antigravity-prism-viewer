import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { AntigravityClient } from '../vendor/pulse-dashboard/sidecars/panel/client.mjs';
import { MetricsStore } from '../vendor/pulse-dashboard/sidecars/panel/store.mjs';
import { TrajectoryReader } from '../vendor/pulse-dashboard/sidecars/panel/trajectory-reader.mjs';
import { trajectoryMetrics } from '../vendor/pulse-dashboard/sidecars/panel/metrics.mjs';
import { ensureMetricsCollector } from '../src/daemon/telemetry-cache.mjs';

const CID_1 = '11111111-2222-4333-8444-555555555555';
const CID_2 = '22222222-3333-4444-8555-666666666666';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeChatGen(stepIdx, createdIso, usedTokens, maxTokens = 512000, respId = 'r-1') {
  return {
    stepIndices: [stepIdx],
    chatModel: {
      model: 1427,
      modelDisplayName: 'Gemini 4 Carbon (High)',
      responseModel: 'gemini-4-carbon',
      timeToFirstToken: { seconds: 1, nanos: 100000000 },
      streamingDuration: { seconds: 3, nanos: 0 },
      usage: {
        model: 1427,
        inputTokens: '4000',
        outputTokens: '500',
        responseOutputTokens: '350',
        thinkingOutputTokens: '150',
        cacheReadTokens: '28000',
        cacheWriteTokens: '0',
        apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
        responseId: respId,
      },
      chatStartMetadata: {
        createdAt: createdIso,
        startStepIndex: Math.max(0, stepIdx - 1),
        contextWindowMetadata: { estimatedTokensUsed: usedTokens, maxContextTokens: maxTokens },
      },
    },
  };
}

function makeTrajectory(cid, {
  status = 'CASCADE_RUN_STATUS_IDLE',
  numTotalSteps = 4,
  usedTokens = 460800,
  maxTokens = 512000,
  createdIso = '2026-11-26T10:00:00.000Z',
  completedIso = '2026-11-26T10:00:05.000Z',
  checkpoint = null,
  cwu = null,
} = {}) {
  const steps = [
    { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: createdIso } },
    {
      type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE',
      metadata: { createdAt: createdIso, completedAt: completedIso },
      plannerResponse: { response: 'ok', toolCalls: [] },
    },
  ];
  if (checkpoint) steps.push(checkpoint);
  return {
    status,
    numTotalSteps,
    numTotalGeneratorMetadata: 1,
    ...(cwu ? { contextWindowUsage: cwu } : {}),
    trajectory: { cascadeId: cid, steps, generatorMetadata: [makeChatGen(1, createdIso, usedTokens, maxTokens)] },
  };
}

function createProxyClient(rendererRpc) {
  const client = new AntigravityClient({ rendererRpc });
  client.server = { mode: 'renderer-proxy', pid: 0, port: 0, csrf: '' };
  client.discoveredAt = client.now();
  return client;
}

// 1. 后端 Renderer-Proxy：freshContext 立即穿透 4.5s store 冷却 + 3.5s client peek 门禁，且 0 次触发配额/会话列表强刷
test('U9 Backend: freshContext bypasses 4.5s store cache & 3.5s client peek gate without forcing quota refresh', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-u9-store-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  let getUserStatusCalls = 0, listConvCalls = 0, peekCalls = 0, getTrajCalls = 0, compacted = false;
  const store = new MetricsStore({
    dataDir: tmpDir,
    rendererRpc: async (method) => {
      if (method === 'GetUserStatus') {
        getUserStatusCalls++;
        return {
          userStatus: {
            cascadeModelConfigData: {
              clientModelConfigs: [{
                label: 'Gemini 4 Carbon (High)',
                modelOrAlias: { model: 'gemini-4-carbon' },
                quotaInfo: { remainingFraction: 0.82, resetTime: '2026-11-26T15:00:00.000Z' },
              }],
            },
          },
        };
      }
      if (method === 'GetAllCascadeTrajectories') {
        listConvCalls++;
        return {
          trajectorySummaries: {
            [CID_1]: {
              cascadeId: CID_1,
              summary: 'Compact test',
              status: 'CASCADE_RUN_STATUS_IDLE',
              stepCount: compacted ? 5 : 4,
              lastModifiedTime: compacted ? '2026-11-26T10:01:00.000Z' : '2026-11-26T10:00:05.000Z',
            },
          },
        };
      }
      if (method === 'PeekContextState') {
        peekCalls++;
        return compacted
          ? {
            status: 'CASCADE_RUN_STATUS_IDLE',
            stepCount: 5,
            lastModifiedTime: '2026-11-26T10:01:00.000Z',
            contextWindowUsage: { estimatedTokensUsed: 26000, maxContextTokens: 512000, estimatedAfterCompaction: true, lastStepIndex: 4 },
          }
          : {
            status: 'CASCADE_RUN_STATUS_IDLE',
            stepCount: 4,
            lastModifiedTime: '2026-11-26T10:00:05.000Z',
            contextWindowUsage: { estimatedTokensUsed: 460800, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 1 },
          };
      }
      if (method === 'GetCascadeTrajectory') {
        getTrajCalls++;
        if (compacted) {
          return makeTrajectory(CID_1, {
            numTotalSteps: 5,
            usedTokens: 460800,
            completedIso: '2026-11-26T10:00:05.000Z',
            checkpoint: {
              type: 'CORTEX_STEP_TYPE_CHECKPOINT',
              status: 'CORTEX_STEP_STATUS_DONE',
              metadata: { createdAt: '2026-11-26T10:01:00.000Z', completedAt: '2026-11-26T10:01:00.000Z' },
              checkpoint: { checkpointIndex: 1, intentOnly: false, summaryTokens: 26000 },
            },
            cwu: { estimatedTokensUsed: 26000, maxContextTokens: 512000, estimatedAfterCompaction: true, lastStepIndex: 4 },
          });
        }
        return makeTrajectory(CID_1, { numTotalSteps: 4, usedTokens: 460800 });
      }
      return null;
    },
  });
  store.client.server = { mode: 'renderer-proxy', pid: 0, port: 0, csrf: '' };
  store.client.discoveredAt = store.client.now();
  t.after(() => store.dispose());

  const snap1 = await store.snapshot({ conversationId: CID_1 });
  assert.equal(snap1.speed.context.usedTokens, 460800);
  const initListCalls = listConvCalls;
  assert.equal(getUserStatusCalls, 1);
  assert.equal(getTrajCalls, 1);

  // 模拟 /compact 在 50ms 后完成（远短于 4.5s store 冷却与 3.5s client peek 门禁）
  compacted = true;
  await sleep(50);

  // 普通 snapshot 仍命中 4.5s 热缓存（空闲 0 额外开销）
  const cachedSnap = await store.snapshot({ conversationId: CID_1, force: false });
  assert.equal(cachedSnap.speed.context.usedTokens, 460800);
  assert.equal(getTrajCalls, 1);

  // freshContext: true 立即击穿 store 4.5s 缓存 + client 3.5s 门禁并回落水位
  const freshSnap = await store.snapshot({ conversationId: CID_1, freshContext: true });
  assert.equal(freshSnap.speed.context.usedTokens, 26000);
  assert.equal(freshSnap.speed.context.compacted, true);
  assert.ok(freshSnap.speed.context.usedFraction < 0.06);
  assert.equal(peekCalls, 1, 'should execute 1 lightweight PeekContextState');
  assert.equal(getTrajCalls, 2, 'should re-fetch trajectory immediately on compaction');
  assert.equal(getUserStatusCalls, 1, 'freshContext must NEVER trigger quota force-refresh');
  assert.equal(listConvCalls, initListCalls, 'freshContext must NEVER force listConversations');
});

// 2. 长对话运行中（>=200 步，20s 动态 TTL）：普通 token 上升原地复用，/compact 或骤降立即击穿
test('U9 Backend: long running conversation (>=200 steps) keeps 20s TTL on normal growth but breaks immediately on compaction or sharp drop', async () => {
  let trajCalls = 0, trajUsed = 380000, trajCwu = null;
  let peekState = {
    status: 'CASCADE_RUN_STATUS_RUNNING',
    stepCount: 220,
    lastModifiedTime: '2026-11-26T10:05:00.000Z',
    contextWindowUsage: { estimatedTokensUsed: 395000, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 219 },
  };
  const client = createProxyClient(async (method) => {
    if (method === 'PeekContextState') return peekState;
    if (method === 'GetCascadeTrajectory') {
      trajCalls++;
      return makeTrajectory(CID_1, { status: peekState.status, numTotalSteps: peekState.stepCount, usedTokens: trajUsed, cwu: trajCwu });
    }
    return null;
  });

  const t1 = await client.trajectory(CID_1);
  assert.equal(trajCalls, 1);
  assert.equal(t1.numTotalSteps, 220);

  // 普通 token 增长（380k -> 395k）原地刷新，不重拉全量轨迹
  const cacheKey = `local::${CID_1.toLowerCase()}`;
  const entry = client._proxyTrajCache.get(cacheKey);
  entry.at = Date.now() - 5000;
  entry.peekAt = Date.now() - 5000;
  const t2 = await client.trajectory(CID_1);
  assert.equal(trajCalls, 1, 'normal token growth must reuse cached trajectory in-place');
  assert.equal(t2.contextWindowUsage.estimatedTokensUsed, 395000);

  // 场景 A：estimatedAfterCompaction=true 立即击穿 20s TTL
  trajUsed = 395000;
  trajCwu = { estimatedTokensUsed: 28000, maxContextTokens: 512000, estimatedAfterCompaction: true, lastStepIndex: 220 };
  peekState = { status: 'CASCADE_RUN_STATUS_RUNNING', stepCount: 221, lastModifiedTime: '2026-11-26T10:05:08.000Z', contextWindowUsage: trajCwu };
  const t3 = await client.trajectory(CID_1, { freshContext: true });
  assert.equal(trajCalls, 2, 'estimatedAfterCompaction must immediately bust 20s TTL');
  assert.equal(t3.contextWindowUsage.estimatedTokensUsed, 28000);

  // 场景 B：无 estimatedAfterCompaction 布尔值，但 token 骤降 >=30% 且 >=10k -> 同样击穿 20s TTL
  const entry2 = client._proxyTrajCache.get(cacheKey);
  entry2.ctxSig.used = 300000;
  entry2.ctxSig.afterCompact = false;
  entry2.at = Date.now() - 4000;
  entry2.peekAt = Date.now() - 4000;
  trajCwu = { estimatedTokensUsed: 32000, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 221 };
  peekState = { status: 'CASCADE_RUN_STATUS_RUNNING', stepCount: 222, lastModifiedTime: '2026-11-26T10:05:15.000Z', contextWindowUsage: trajCwu };
  const t4 = await client.trajectory(CID_1);
  assert.equal(trajCalls, 3, 'sharp token drop (>=30% & >=10k) must bust 20s TTL even without freshContext');
  assert.equal(t4.contextWindowUsage.estimatedTokensUsed, 32000);
});

// 3. settled 缓存首次 peekMod 变更 & IDLE -> RUNNING 转换不再被空 peekMod 吞掉
test('U9 Backend: settled cache detects first lastModifiedTime change and IDLE->RUNNING transition', async () => {
  let trajCalls = 0;
  let peekPayload = { status: 'CASCADE_RUN_STATUS_IDLE', stepCount: 4, lastModifiedTime: '2026-11-26T10:00:05.000Z', contextWindowUsage: null };
  const client = createProxyClient(async (method) => {
    if (method === 'PeekContextState') return peekPayload;
    if (method === 'GetCascadeTrajectory') {
      trajCalls++;
      return makeTrajectory(CID_1, { status: peekPayload.status, numTotalSteps: peekPayload.stepCount, completedIso: '2026-11-26T10:00:05.000Z' });
    }
    return null;
  });

  await client.trajectory(CID_1);
  assert.equal(trajCalls, 1);

  peekPayload = { status: 'CASCADE_RUN_STATUS_IDLE', stepCount: 4, lastModifiedTime: '2026-11-26T10:00:20.000Z', contextWindowUsage: null };
  await client.trajectory(CID_1, { freshContext: true });
  assert.equal(trajCalls, 2, 'first peekMod newer than lastStepMs must invalidate settled cache');

  peekPayload = { status: 'CASCADE_RUN_STATUS_RUNNING', stepCount: 4, lastModifiedTime: '2026-11-26T10:00:20.000Z', contextWindowUsage: null };
  await client.trajectory(CID_1, { freshContext: true });
  assert.equal(trajCalls, 3, 'IDLE -> RUNNING transition must invalidate settled cache');
});

// 4. metrics.mjs cwuSharpDrop 兜底 & 新回合无缝恢复
test('U9 Metrics: cwuSharpDrop recovers context occupancy without estimatedAfterCompaction flag and restores on next chat turn', () => {
  const t0 = '2026-11-26T10:00:00.000Z', t2 = '2026-11-26T10:01:00.000Z';
  const dropped = trajectoryMetrics(makeTrajectory(CID_1, {
    usedTokens: 460800,
    createdIso: t0,
    completedIso: t0,
    cwu: { estimatedTokensUsed: 25600, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 1 },
  }));
  assert.equal(dropped.context.usedTokens, 25600);
  assert.equal(dropped.context.compacted, true);

  const nextTurn = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 4,
    numTotalGeneratorMetadata: 2,
    contextWindowUsage: { estimatedTokensUsed: 25600, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 1 },
    trajectory: {
      cascadeId: CID_1,
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: t0 } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: t0, completedAt: t0 }, plannerResponse: { response: 'a', toolCalls: [] } },
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: t2 } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: t2, completedAt: t2 }, plannerResponse: { response: 'b', toolCalls: [] } },
      ],
      generatorMetadata: [makeChatGen(1, t0, 460800, 512000, 'r-1'), makeChatGen(3, t2, 52000, 512000, 'r-2')],
    },
  });
  assert.equal(nextTurn.context.usedTokens, 52000);
  assert.equal(nextTurn.context.compacted, undefined);
});

// 5. HTTP 直连 TrajectoryReader + backgroundOnly 30s 冷却绕过 + 进行中 CHECKPOINT 同步数回退重采
test('U9 HTTP Direct: TrajectoryReader freshContext bypasses 6s/30s summary throttle, rewinds pending CHECKPOINT, and MetricsStore bypasses 30s backgroundOnly cooldown', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-u9-http-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  let summaryCalls = 0, checkpointDone = false, nowMs = 1795600000000;
  const stepsCallOffsets = [];
  const mockClient = {
    now: () => nowMs,
    async discover() { return { pid: 100, port: 43210, csrf: 'tok' }; },
    async call(method, body) {
      if (method === 'GetAllCascadeTrajectories') {
        summaryCalls++;
        return {
          trajectorySummaries: {
            [CID_1]: {
              cascadeId: CID_1,
              stepCount: 4,
              status: checkpointDone ? 'CASCADE_RUN_STATUS_IDLE' : 'CASCADE_RUN_STATUS_RUNNING',
              lastModifiedTime: checkpointDone ? '2026-11-26T10:02:10.000Z' : '2026-11-26T10:02:00.000Z',
            },
          },
        };
      }
      if (method === 'GetCascadeTrajectorySteps') {
        const offset = Number(body?.stepOffset || 0);
        stepsCallOffsets.push(offset);
        const all = [
          { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-11-26T10:00:00.000Z' } },
          { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-11-26T10:00:02.000Z', completedAt: '2026-11-26T10:00:05.000Z' }, plannerResponse: { response: 'hi', toolCalls: [] } },
          {
            type: 'CORTEX_STEP_TYPE_CHECKPOINT',
            status: checkpointDone ? 'CORTEX_STEP_STATUS_DONE' : 'CORTEX_STEP_STATUS_RUNNING',
            metadata: { createdAt: '2026-11-26T10:02:00.000Z', ...(checkpointDone ? { completedAt: '2026-11-26T10:02:10.000Z' } : {}) },
            checkpoint: { checkpointIndex: 1, intentOnly: false, summaryTokens: 18000 },
          },
          { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-11-26T10:02:05.000Z', completedAt: '2026-11-26T10:02:06.000Z' }, plannerResponse: { response: 'next', toolCalls: [] } },
        ];
        return { steps: all.slice(offset), numTotalSteps: all.length };
      }
      if (method === 'GetCascadeTrajectoryGeneratorMetadata') {
        const offset = Number(body?.generatorMetadataOffset || 0);
        // 末条 generatorMetadata 指向 step 3：若无 pending CHECKPOINT 扫描，增量 offset=3 会跳过 step 2
        const all = [makeChatGen(3, '2026-11-26T10:02:05.000Z', 420000)];
        return { generatorMetadata: all.slice(offset), numTotalGeneratorMetadata: all.length };
      }
      return {};
    },
  };

  const reader = new TrajectoryReader(mockClient);
  const r1 = await reader.read(CID_1, { force: false });
  assert.equal(summaryCalls, 1);
  assert.equal(r1.trajectory.steps[2].status, 'CORTEX_STEP_STATUS_RUNNING');

  checkpointDone = true;
  nowMs += 500;
  const r2 = await reader.read(CID_1, { force: false, freshContext: true });
  assert.equal(summaryCalls, 2, 'freshContext must bypass 6s summary cache & 30s force throttle');
  assert.ok(stepsCallOffsets.includes(2), 'pending CHECKPOINT at index 2 must rewind stepOffset from 3 back to 2');
  assert.equal(r2.trajectory.steps[2].status, 'CORTEX_STEP_STATUS_DONE');

  // MetricsStore backgroundOnly 30s 冷却绕过验证
  const bgSummaryFreshArgs = [];
  let bgStarted = 0;
  const bgStore = new MetricsStore({ dataDir: tmpDir });
  t.after(() => bgStore.dispose());
  bgStore.client.server = { pid: 100, port: 43210, csrf: 'tok' };
  bgStore.client.reader.summary = async (_id, _prov, force, freshContext) => {
    bgSummaryFreshArgs.push({ force, freshContext });
    return { stepCount: 1801, lastModifiedTime: '2026-11-26T10:03:00.000Z', status: 'CASCADE_RUN_STATUS_IDLE' };
  };
  bgStore.background = { state: () => ({ state: 'idle' }), request: () => { bgStarted++; return true; }, dispose: () => {} };
  bgStore.sessions.set(CID_1, {
    data: { context: { usedTokens: 450000, maxTokens: 512000, usedFraction: 0.88 } },
    updatedAt: Date.now() - 5000,
    backgroundOnly: true,
    backgroundReady: true,
    backgroundCompletedAt: Date.now() - 1000,
    backgroundCheckedAt: Date.now() - 100,
    backgroundRevision: JSON.stringify([1800, '2026-11-26T10:00:00.000Z', 'CASCADE_RUN_STATUS_IDLE', null]),
    pending: null,
  });

  await bgStore.session(CID_1, false, { freshContext: true });
  assert.equal(bgSummaryFreshArgs.length, 1, 'freshContext must bypass 30s backgroundOnly cooldown');
  assert.equal(bgSummaryFreshArgs[0].freshContext, true);
  assert.equal(bgStarted, 1, 'changed revision under freshContext must immediately restart background refresh');
});

// 6. Daemon telemetry-cache.mjs：向 _lazyStore.snapshot 透传 freshContext 且不误置 force
test('U9 Daemon: ensureMetricsCollector forwards freshContext to _lazyStore.snapshot without escalating force', async () => {
  const received = [];
  const collect = await ensureMetricsCollector({
    _lazyStore: {
      async snapshot(input) {
        received.push(input);
        return { groups: [], speed: { context: { usedTokens: 20000, maxTokens: 512000, usedFraction: 0.04 } } };
      },
    },
  });
  await collect({ conversationId: CID_1, force: false, freshContext: true });
  assert.equal(received.length, 1);
  assert.equal(received[0].freshContext, true);
  assert.equal(received[0].force, false);
  assert.equal(received[0].conversationId, CID_1);
});
