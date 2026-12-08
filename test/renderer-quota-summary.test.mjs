import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import {
  buildRendererRpcExpression,
  normalizeRendererQuotaSummary,
} from '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs';
import { quotaMetrics } from '../vendor/pulse-dashboard/sidecars/panel/metrics.mjs';
import { fallbackQuotaFromUserStatus } from '../vendor/pulse-dashboard/sidecars/panel/store.mjs';
import { createSettingsMiniDom } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const usageCore = require('../usage-core.js');
const cardsMod = require('../src/runtime/telemetry-strip-cards.js');

function makeQuotaPayload(nowSec = Math.floor(Date.now() / 1000)) {
  return {
    response: {
      groups: [
        {
          displayName: 'Gemini Models',
          description: 'Gemini 4 shared pool',
          buckets: [
            {
              bucketId: 'gemini-5h',
              window: '5h',
              remaining: { case: 'remainingFraction', value: 0.42 },
              resetTime: { seconds: String(nowSec + 3600), nanos: 0 },
              disabled: false,
            },
            {
              bucketId: 'gemini-weekly',
              window: 'weekly',
              remaining: { case: 'remainingFraction', value: 0.78 },
              resetTime: { seconds: String(nowSec + 5 * 86400), nanos: 0 },
              disabled: false,
            },
          ],
        },
        {
          displayName: 'Claude / GPT',
          description: 'Third-party shared pool',
          buckets: [
            {
              bucketId: '3p-5h',
              window: '5h',
              remaining: { case: 'remainingFraction', value: 0.91 },
              resetTime: { seconds: String(nowSec + 7200), nanos: 0 },
            },
            {
              bucketId: '3p-weekly',
              window: 'weekly',
              remaining: { case: 'remainingFraction', value: 0.64 },
              resetTime: { seconds: String(nowSec + 4 * 86400), nanos: 0 },
            },
          ],
        },
      ],
    },
  };
}

function makeFiberHost({ ls = null, cloudCodeService = null, cloudCodeDirect = null, store = null } = {}) {
  const leaf = {
    memoizedProps: {},
    child: null,
    sibling: null,
    return: null,
  };
  let top = leaf;
  const wrapProvider = (props) => {
    const node = {
      memoizedProps: props,
      child: top,
      sibling: null,
      return: null,
    };
    top.return = node;
    top = node;
  };
  if (ls) wrapProvider({ value: ls });
  if (cloudCodeService) wrapProvider({ value: { core: { cloudCodeService } } });
  if (cloudCodeDirect) wrapProvider({ value: { cloudCodeService: cloudCodeDirect } });
  if (store) wrapProvider({ store, value: { store } });

  const rootEl = {
    '__reactContainer$test': top,
  };
  const anchorEl = {
    '__reactFiber$test': leaf,
  };
  const doc = {
    getElementById(id) {
      return id === 'root' ? rootEl : null;
    },
    body: rootEl,
    querySelectorAll() {
      return [anchorEl];
    },
  };
  const sandbox = {
    document: doc,
    location: { href: 'http://127.0.0.1/', pathname: '/' },
    WeakRef,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  return {
    ctx,
    sandbox,
    replaceTree(next) {
      const nextHost = makeFiberHost(next);
      doc.getElementById = nextHost.sandbox.document.getElementById;
      doc.body = nextHost.sandbox.document.body;
      doc.querySelectorAll = nextHost.sandbox.document.querySelectorAll;
    },
    async run(method, body = {}) {
      const expr = buildRendererRpcExpression(method, body);
      return await vm.runInContext(expr, ctx);
    },
  };
}

test('Antigravity 2.39+: RetrieveUserQuotaSummary resolves core.cloudCodeService with boolean forceRefresh and renders both 5h and weekly bars', async () => {
  const ccsArgs = [];
  const payload = makeQuotaPayload();
  const host = makeFiberHost({
    // Antigravity 2.39+ LS facade has getUserStatus/getCascadeTrajectory but no retrieveUserQuotaSummary
    ls: {
      getUserStatus: async () => ({}),
      getCascadeTrajectory: async () => ({}),
    },
    cloudCodeService: {
      retrieveUserQuotaSummary: async (forceRefresh) => {
        ccsArgs.push(forceRefresh);
        return payload;
      },
    },
  });

  const resPassive = await host.run('RetrieveUserQuotaSummary', {});
  assert.equal(resPassive.ok, true);
  assert.deepEqual(ccsArgs, [false]);

  const resForced = await host.run('RetrieveUserQuotaSummary', { forceRefresh: true });
  assert.equal(resForced.ok, true);
  assert.deepEqual(ccsArgs, [false, true]);

  const normalized = normalizeRendererQuotaSummary(resForced.data);
  const groups = quotaMetrics(normalized);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].windows['5h'].available, true);
  assert.equal(groups[0].windows['5h'].remaining, 0.42);
  assert.equal(groups[0].windows.weekly.available, true);
  assert.equal(groups[0].windows.weekly.remaining, 0.78);

  // Verify the telemetry-strip quota detail card renders BOTH 5h and 7d weekly rows
  const dom = createSettingsMiniDom();
  dom.doc.createElementNS = (_ns, tag) => dom.doc.createElement(tag);
  const card = cardsMod.renderDetailCard(
    dom.doc,
    'quota',
    {
      lang: 'zh-CN',
      quotaGroups: groups,
      activeQuotaGroupId: groups[0].id,
      fiveHourRemaining: groups[0].windows['5h'].remaining,
      fiveHourResetMs: 3600_000,
      weeklyRemaining: groups[0].windows.weekly.remaining,
      weeklyResetMs: 5 * 86400_000,
    },
    { selectQuotaGroup() {}, openDashboard() {} }
  );
  const rows = card.querySelectorAll('.ag-q-row');
  assert.equal(rows.length, 2, 'Quota card must render both 5h and weekly quota bars');
  assert.ok(rows[0].textContent.includes('5 小时额度'));
  assert.ok(rows[1].textContent.includes('7 天周额度'));
});

test('Antigravity 2.33-2.38: legacy activeLs.retrieveUserQuotaSummary takes precedence with object args', async () => {
  const lsArgs = [];
  const ccsArgs = [];
  const payload = makeQuotaPayload();
  const host = makeFiberHost({
    ls: {
      getUserStatus: async () => ({}),
      getCascadeTrajectory: async () => ({}),
      retrieveUserQuotaSummary: async (arg) => {
        lsArgs.push(arg);
        return payload;
      },
    },
    cloudCodeService: {
      retrieveUserQuotaSummary: async (arg) => {
        ccsArgs.push(arg);
        return payload;
      },
    },
  });

  const r1 = await host.run('RetrieveUserQuotaSummary', {});
  const r2 = await host.run('RetrieveUserQuotaSummary', { forceRefresh: true });
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(lsArgs)), [{}, { forceRefresh: true }]);
  assert.deepEqual(ccsArgs, []);
});

test('Antigravity 2.39+: resolves cloudCodeService even when conversation ls is unmounted and recovers from stale cached cloudCodeService', async () => {
  const payload = makeQuotaPayload();
  let staleCalls = 0;
  let freshCalls = 0;
  const host = makeFiberHost({
    ls: null,
    cloudCodeDirect: {
      retrieveUserQuotaSummary: async () => {
        staleCalls += 1;
        return staleCalls === 1 ? payload : undefined;
      },
    },
  });

  // 1) Works even with ls === null (e.g. Home screen / early boot)
  const r1 = await host.run('RetrieveUserQuotaSummary', {});
  assert.equal(r1.ok, true);
  assert.equal(r1.data.response.groups.length, 2);

  // 2) Replace mounted cloudCodeService while cached ref now returns undefined -> must rescan & succeed
  host.replaceTree({
    ls: null,
    cloudCodeService: {
      retrieveUserQuotaSummary: async (force) => {
        freshCalls += 1;
        assert.equal(force, true);
        return payload;
      },
    },
  });
  const r2 = await host.run('RetrieveUserQuotaSummary', { forceRefresh: true });
  assert.equal(r2.ok, true);
  assert.equal(staleCalls, 2);
  assert.equal(freshCalls, 1);
});

test('Antigravity 2.39+: discovers Redux store directly from Fiber for modelQuotaApi fallback and skips readFailed entries', async () => {
  const payload = makeQuotaPayload();
  const host = makeFiberHost({
    ls: {
      getUserStatus: async () => ({}),
      getCascadeTrajectory: async () => ({}),
    },
    cloudCodeService: {
      retrieveUserQuotaSummary: async () => undefined,
    },
    store: {
      getState: () => ({
        modelQuotaApi: {
          queries: {
            all: { data: { readFailed: true, groups: [{ displayName: 'Stale Failed', buckets: [] }] } },
            secondary: { data: payload.response },
          },
        },
      }),
    },
  });

  // Note: __agPrismStoreRef has NEVER been cached before calling RetrieveUserQuotaSummary
  const res = await host.run('RetrieveUserQuotaSummary', {});
  assert.equal(res.ok, true);
  assert.equal(res.data.response.groups[0].displayName, 'Gemini Models');
  assert.equal(res.data.response.groups[0].buckets.length, 2);

  // If ONLY a readFailed entry exists and cloudCodeService returns undefined, report unavailable instead of serving readFailed cache
  const failedHost = makeFiberHost({
    ls: {
      getUserStatus: async () => ({}),
      getCascadeTrajectory: async () => ({}),
    },
    cloudCodeService: {
      retrieveUserQuotaSummary: async () => undefined,
    },
    store: {
      getState: () => ({
        modelQuotaApi: {
          queries: {
            all: { data: { readFailed: true, groups: payload.response.groups } },
          },
        },
      }),
    },
  });
  const failedRes = await failedHost.run('RetrieveUserQuotaSummary', {});
  assert.equal(failedRes.ok, false);
  assert.equal(failedRes.error, 'renderer_quota_unavailable');
});

test('Flat root.buckets projection, empty/unspecified window cadence fallback, and Neon/Orchestrator group classification', async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const flatHost = makeFiberHost({
    ls: null,
    cloudCodeService: {
      retrieveUserQuotaSummary: async () => ({
        response: {
          buckets: [
            {
              bucketId: 'gemini-5h',
              displayName: 'Gemini Models',
              window: '',
              remainingFraction: 0.35,
              resetTime: { seconds: String(nowSec + 1800), nanos: 0 },
            },
            {
              bucketId: 'gemini-weekly',
              displayName: 'Gemini Models',
              window: 'QUOTA_WINDOW_UNSPECIFIED',
              remainingFraction: 0.82,
              resetTime: { seconds: String(nowSec + 3 * 86400), nanos: 0 },
            },
            {
              bucketId: 'other-5h',
              displayName: 'Other Monthly',
              window: 'monthly',
              remainingFraction: 0.5,
              resetTime: { seconds: String(nowSec + 86400), nanos: 0 },
            },
          ],
        },
      }),
    },
  });

  const res = await flatHost.run('RetrieveUserQuotaSummary', {});
  assert.equal(res.ok, true);
  const norm = normalizeRendererQuotaSummary(res.data);
  const groups = quotaMetrics(norm);
  const gemini = groups.find((g) => g.id === 'gemini');
  assert.ok(gemini, 'Flat buckets must group into gemini family');
  assert.equal(gemini.windows['5h'].available, true);
  assert.equal(gemini.windows['5h'].remaining, 0.35);
  assert.equal(gemini.windows.weekly.available, true);
  assert.equal(gemini.windows.weekly.remaining, 0.82);

  const other = groups.find((g) => g.id === 'other');
  assert.ok(other);
  assert.equal(other.windows['5h'].available, false, 'Explicit non-standard window="monthly" must remain rejected');

  // Fallback quota classification: Orchestrator (Neon) & Gemini 4 Neon map to Gemini, Orchestrator (Argon) maps to Gemini (Argon)
  const futureIso = new Date((nowSec + 3600) * 1000).toISOString();
  const fb = fallbackQuotaFromUserStatus({
    userStatus: {
      cascadeModelConfigData: {
        clientModelConfigs: [
          { label: 'Gemini 4 Neon (High)', modelId: 'model_placeholder_m532', quotaInfo: { remainingFraction: 0.7, resetTime: futureIso } },
          { label: 'Orchestrator (Neon)', modelId: 'model_placeholder_m537', quotaInfo: { remainingFraction: 0.5, resetTime: futureIso } },
          { label: 'Orchestrator (Argon)', modelId: 'model_placeholder_m681', quotaInfo: { remainingFraction: 0.9, resetTime: futureIso } },
          { label: 'Claude Opus 4.6', modelId: 'model_placeholder_m26', quotaInfo: { remainingFraction: 0.4, resetTime: futureIso } },
        ],
      },
    },
  });
  assert.deepEqual(
    fb.map((g) => g.name),
    ['Gemini', 'Gemini (Argon)', 'Claude / GPT'],
    'Orchestrator (Neon) must merge into Gemini rather than creating a 4th standalone tab'
  );
  assert.equal(fb.find((g) => g.id === 'gemini').windows['5h'].remaining, 0.5);

  assert.equal(usageCore.chooseQuotaGroup(fb, 'Orchestrator (Neon)')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(fb, 'Gemini 4 Neon (XHigh)')?.id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(fb, 'Orchestrator (Argon)')?.id, 'gemini-argon');
});
