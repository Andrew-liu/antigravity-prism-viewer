import test from 'node:test';
import assert from 'node:assert/strict';
import {
  annotateCacheAnomalies,
  summarizeAnalytics,
  resolveRequestSpeed,
  robustPeakTps,
  buildHeatmap53Weeks,
} from '../src/daemon/cache-anomaly-analyzer.mjs';
import { handleDashboardAction, resetDashboardServiceCache } from '../src/daemon/dashboard-service.mjs';

test('cache-anomaly-analyzer detects cleared, dropped, missed anomalies and resets baseline on compaction', () => {
  const t0 = Date.now() - 120_000;
  const requests = [
    // Normal warm cache hit (80%)
    { id: 'r1', conversationId: 'c1', source: 'desktop', model: 'Claude Opus 4.6 (Thinking)', timestampMs: t0, inputTokens: 8000, cacheReadTokens: 32000, outputTokens: 800, status: 'success' },
    // Short gap (30s): cache cleared to 0 -> cleared
    { id: 'r2', conversationId: 'c1', source: 'desktop', model: 'Claude Opus 4.6 (Thinking)', timestampMs: t0 + 30_000, inputTokens: 42000, cacheReadTokens: 0, outputTokens: 900, status: 'success' },
    // Short gap (20s): stays at 0 after previous anomaly -> missed
    { id: 'r3', conversationId: 'c1', source: 'desktop', model: 'Claude Opus 4.6 (Thinking)', timestampMs: t0 + 50_000, inputTokens: 45000, cacheReadTokens: 0, outputTokens: 700, status: 'success' },
    // Compaction step resets baseline
    { id: 'cp1', conversationId: 'c1', source: 'desktop', model: 'Claude Opus 4.6 (Thinking)', kind: 'compaction', role: 'compaction', timestampMs: t0 + 60_000, inputTokens: 10000, cacheReadTokens: 0, outputTokens: 500, status: 'success' },
    // Post-compaction cold start should NOT be flagged as anomaly
    { id: 'r4', conversationId: 'c1', source: 'desktop', model: 'Claude Opus 4.6 (Thinking)', timestampMs: t0 + 70_000, inputTokens: 20000, cacheReadTokens: 0, outputTokens: 600, status: 'success' },
    // Warm cache again (85%)
    { id: 'r5', conversationId: 'c1', source: 'desktop', model: 'Claude Opus 4.6 (Thinking)', timestampMs: t0 + 90_000, inputTokens: 6000, cacheReadTokens: 34000, outputTokens: 600, status: 'success' },
    // Sudden drop from 85% to 10% -> dropped
    { id: 'r6', conversationId: 'c1', source: 'desktop', model: 'Claude Opus 4.6 (Thinking)', timestampMs: t0 + 110_000, inputTokens: 36000, cacheReadTokens: 4000, outputTokens: 600, status: 'success' },
  ];

  const anomalies = annotateCacheAnomalies(requests);
  assert.equal(anomalies.get('r1'), undefined);
  assert.equal(anomalies.get('r2')?.kind, 'cleared');
  assert.equal(anomalies.get('r3')?.kind, 'missed');
  assert.equal(anomalies.get('r4'), undefined, 'Post-compaction turn must not be falsely flagged');
  assert.equal(anomalies.get('r6')?.kind, 'dropped');
});

test('summarizeAnalytics computes KPIs, 53-week gapless heatmap, speed metrics, and source breakdown', () => {
  const now = new Date(2026, 11, 5, 12, 0, 0).getTime();
  const sampleReqs = [
    {
      id: 'a1',
      conversationId: 'c1',
      source: 'desktop',
      model: 'Claude Opus 4.6 (Thinking)',
      timestampMs: now - 3600_000,
      inputTokens: 5000,
      cacheReadTokens: 25000,
      outputTokens: 1500,
      ttftMs: 600,
      streamingMs: 5000,
      durationMs: 5600,
      tpsDurationMs: 5000,
      tps: 300,
      wholeTps: 267.9,
      tpsMode: 'stream',
      costUsd: 0.225,
      status: 'success',
    },
    {
      id: 'a2',
      conversationId: 'c2',
      source: 'cli',
      model: 'Gemini 3.1 Pro (High)',
      timestampMs: now - 1800_000,
      inputTokens: 10000,
      cacheReadTokens: 10000,
      outputTokens: 1000,
      ttftMs: 400,
      streamingMs: 4000,
      durationMs: 4400,
      tpsDurationMs: 4000,
      tps: 250,
      wholeTps: 227.3,
      tpsMode: 'stream',
      costUsd: 0.025,
      status: 'success',
    },
  ];

  const spd = resolveRequestSpeed({ outputTokens: 1500, ttftMs: 600, streamingMs: 5000 });
  assert.equal(spd.tps, 300);
  assert.equal(spd.tpsMode, 'stream');
  assert.equal(robustPeakTps(sampleReqs), 300);

  const summary = summarizeAnalytics(sampleReqs, { preset: '7d', now });
  assert.equal(summary.kpi.totalRequests, 2);
  assert.equal(summary.kpi.totalTokens, 52500);
  assert.equal(summary.kpi.cacheHitPercent, 70);
  assert.equal(summary.models.length, 2);
  assert.equal(summary.sources.desktop.requests, 1);
  assert.equal(summary.sources.cli.requests, 1);
  assert.equal(summary.dailyActivity.length, 24);
  assert.equal(summary.weeklyActivity.length, 7);

  const hm = buildHeatmap53Weeks(sampleReqs, now);
  assert.ok(hm.weeks >= 52 && hm.weeks <= 53);
  assert.equal(hm.activeDays, 1);
});

test('handleDashboardAction responds gracefully on empty appDataDir for overview and requests', async () => {
  resetDashboardServiceCache();
  const res = await handleDashboardAction(null, 'overview', { appDataDir: 'Z:/nonexistent-prism-dir', includeCli: false });
  assert.equal(res.ok, true);
  assert.equal(res.kpi.totalRequests, 0);
  assert.equal(res.dailyActivity.length, 24);
  assert.equal(res.weeklyActivity.length, 7);

  const reqRes = await handleDashboardAction(null, 'requests', { appDataDir: 'Z:/nonexistent-prism-dir', includeCli: false, filter: 'anomalies' });
  assert.equal(reqRes.ok, true);
  assert.equal(reqRes.total, 0);
  assert.deepEqual(reqRes.items, []);
});

test('handleDashboardAction forwards conversationId to live telemetry collector and isolates mismatched live context', async () => {
  resetDashboardServiceCache();
  const CID_TARGET = 'aaaaaaaa-1111-4222-8333-444444444444';
  const CID_OTHER = 'bbbbbbbb-2222-4333-8444-555555555555';
  const seenInputs = [];
  const fakeTel = {
    async ensureMetricsCollector() {
      return async (input) => {
        seenInputs.push(input);
        return {
          speed: {
            conversationId: CID_OTHER,
            context: { usedTokens: 99999, maxTokens: 512000, usedFraction: 0.2 },
          },
        };
      };
    },
  };

  const res = await handleDashboardAction(fakeTel, 'overview', {
    appDataDir: 'Z:/nonexistent-prism-dir',
    includeCli: false,
    conversationId: CID_TARGET,
  });
  assert.equal(res.ok, true);
  assert.equal(seenInputs.length, 1);
  assert.equal(seenInputs[0].conversationId, CID_TARGET);
  assert.equal(res.currentSession.conversationId, CID_TARGET);
  assert.equal(res.currentSession.context, null, 'Live context from a different conversation must not bleed into target currentSession');
});
