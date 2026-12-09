import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import {
  buildRendererRpcExpression,
  normalizeRendererQuotaSummary,
} from '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs';
import { quotaMetrics } from '../vendor/pulse-dashboard/sidecars/panel/metrics.mjs';

function runRendererRpcInSandbox(fiberRoot, method, body = {}) {
  const rootEl = { '__reactContainer$test': fiberRoot };
  const sandbox = {
    document: {
      getElementById: (id) => (id === 'root' ? rootEl : null),
      body: rootEl,
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    location: { href: 'https://127.0.0.1:52228/c/test', pathname: '/c/test', hash: '' },
    WeakRef,
    Set,
    Map,
    Promise,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Math,
    Error,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  const expr = buildRendererRpcExpression(method, body);
  return vm.runInNewContext(expr, sandbox, { timeout: 3000 });
}

const SAMPLE_QUOTA_RESPONSE = {
  response: {
    groups: [
      {
        displayName: 'Gemini Models',
        description: 'Gemini 4 family',
        buckets: [
          {
            bucketId: 'gemini-weekly',
            displayName: 'Weekly Limit Remaining',
            description: 'Weekly remaining',
            window: 'weekly',
            disabled: false,
            remaining: { case: 'remainingFraction', value: 0.42 },
            resetTime: { seconds: 1797124798n, nanos: 0 },
          },
          {
            bucketId: 'gemini-5h',
            displayName: 'Five Hour Limit Remaining',
            description: '5h remaining',
            window: '5h',
            disabled: false,
            remaining: { case: 'remainingFraction', value: 0.96 },
            resetTime: { seconds: 1796833514n, nanos: 0 },
          },
        ],
      },
    ],
  },
};

test('RetrieveUserQuotaSummary: prefers core.cloudCodeService with boolean arg on Antigravity >=2.39', async () => {
  const calls = [];
  const lsNoQuota = {
    getUserStatus: async () => ({ userStatus: {} }),
    getCascadeTrajectory: async () => ({ trajectory: {} }),
  };
  const cloudCodeService = {
    retrieveUserQuotaSummary: async (forceRefresh) => {
      calls.push(forceRefresh);
      if (typeof forceRefresh !== 'boolean') {
        throw new Error('expected boolean, got ' + typeof forceRefresh);
      }
      return SAMPLE_QUOTA_RESPONSE;
    },
  };
  const fiberRoot = {
    memoizedProps: { value: lsNoQuota },
    child: {
      memoizedProps: { value: { core: { cloudCodeService }, editor: {} } },
      child: null,
      sibling: null,
    },
    sibling: null,
  };

  const res = await runRendererRpcInSandbox(fiberRoot, 'RetrieveUserQuotaSummary', { forceRefresh: false });
  assert.equal(res.ok, true);
  assert.deepEqual(calls, [false]);
  const norm = normalizeRendererQuotaSummary(res.data);
  const groups = quotaMetrics(norm, Date.UTC(2026, 11, 9, 12, 0, 0));
  assert.equal(groups.length, 1);
  assert.equal(groups[0].windows['5h'].available, true);
  assert.equal(groups[0].windows['5h'].remaining, 0.96);
  assert.equal(groups[0].windows.weekly.available, true);
  assert.equal(groups[0].windows.weekly.remaining, 0.42);

  const resForce = await runRendererRpcInSandbox(fiberRoot, 'RetrieveUserQuotaSummary', { forceRefresh: true });
  assert.equal(resForce.ok, true);
  assert.deepEqual(calls, [false, true]);
});

test('RetrieveUserQuotaSummary: preserves legacy activeLs.retrieveUserQuotaSummary({ forceRefresh }) on Antigravity <=2.38', async () => {
  const calls = [];
  const legacyLs = {
    getUserStatus: async () => ({ userStatus: {} }),
    getCascadeTrajectory: async () => ({ trajectory: {} }),
    retrieveUserQuotaSummary: async (arg) => {
      calls.push(arg);
      return SAMPLE_QUOTA_RESPONSE;
    },
  };
  const fiberRoot = { memoizedProps: { value: legacyLs }, child: null, sibling: null };

  const res = await runRendererRpcInSandbox(fiberRoot, 'RetrieveUserQuotaSummary', { forceRefresh: true });
  assert.equal(res.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.forceRefresh, true);
});

test('RetrieveUserQuotaSummary: falls back to Redux modelQuotaApi function and cached data when cloudCodeService is absent', async () => {
  const lsNoQuota = {
    getUserStatus: async () => ({ userStatus: {} }),
    getCascadeTrajectory: async () => ({ trajectory: {} }),
  };

  // Case A: Redux modelQuotaApi bound function
  const fnCalls = [];
  const storeWithFn = {
    getState: () => ({
      modelQuotaApi: {
        queries: {
          all: {
            originalArgs: {
              retrieveUserQuotaSummary: async (force) => {
                fnCalls.push(force);
                return SAMPLE_QUOTA_RESPONSE;
              },
            },
          },
        },
      },
    }),
  };
  const fiberFn = {
    memoizedProps: { value: lsNoQuota },
    child: { memoizedProps: { value: { store: storeWithFn } }, child: null, sibling: null },
    sibling: null,
  };
  const resFn = await runRendererRpcInSandbox(fiberFn, 'RetrieveUserQuotaSummary', { forceRefresh: false });
  assert.equal(resFn.ok, true);
  assert.deepEqual(fnCalls, [false]);
  assert.equal(resFn.data.response.groups[0].buckets.length, 2);

  // Case B: Redux modelQuotaApi cached data only
  const storeWithData = {
    getState: () => ({
      modelQuotaApi: {
        queries: {
          all: {
            data: SAMPLE_QUOTA_RESPONSE.response,
          },
        },
      },
    }),
  };
  const fiberData = {
    memoizedProps: { value: lsNoQuota },
    child: { memoizedProps: { value: { store: storeWithData } }, child: null, sibling: null },
    sibling: null,
  };
  const resData = await runRendererRpcInSandbox(fiberData, 'RetrieveUserQuotaSummary', { forceRefresh: false });
  assert.equal(resData.ok, true);
  const groups = quotaMetrics(normalizeRendererQuotaSummary(resData.data), Date.UTC(2026, 11, 9, 12, 0, 0));
  assert.equal(groups[0].windows.weekly.available, true);
  assert.equal(groups[0].windows.weekly.remaining, 0.42);
});
