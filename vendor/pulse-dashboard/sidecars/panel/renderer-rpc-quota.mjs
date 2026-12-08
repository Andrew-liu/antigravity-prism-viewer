// Obsidian Prism — Quota Summary Normalization & Antigravity 2.39+ Renderer Quota Resolver
// Leaf helper module (0 external deps, 0 local imports) shared by renderer-rpc-adapter.mjs.

const isObj = (v) => Boolean(v && typeof v === 'object');
const strOr = (v, fb = '') => (typeof v === 'string' ? v : fb);

function quotaProtoTimestampToIso(val) {
  if (val === undefined || val === null || val === '') return undefined;
  if (typeof val === 'bigint' || typeof val === 'number') {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return undefined;
    const d = new Date(num > 1e11 ? num : num * 1000);
    return Number.isFinite(d.getTime()) ? d.toISOString() : undefined;
  }
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
  }
  if (typeof val === 'object') {
    const sec = Number(val.seconds ?? 0);
    const nanos = Number(val.nanos ?? 0);
    if (!Number.isFinite(sec) || sec <= 0) return undefined;
    const ms = sec * 1000 + (Number.isFinite(nanos) && nanos >= 0 ? Math.floor(nanos / 1e6) : 0);
    if (!Number.isFinite(ms)) return undefined;
    const d = new Date(ms);
    return Number.isFinite(d.getTime()) ? d.toISOString() : undefined;
  }
  return undefined;
}

function normalizeQuotaBucket(b) {
  const out = {
    bucketId: strOr(b.bucketId),
    displayName: strOr(b.displayName),
    description: strOr(b.description),
    disabled: b.disabled === true,
  };
  if (typeof b.window === 'string' && b.window.trim()) out.window = b.window;
  if (isObj(b.remaining)) {
    if (b.remaining.case === 'remainingFraction' && b.remaining.value !== undefined) {
      out.remainingFraction = b.remaining.value;
    } else if (b.remaining.case === 'remainingAmount' && b.remaining.value !== undefined) {
      out.remainingAmount = b.remaining.value;
    } else {
      if (b.remaining.remainingFraction !== undefined) out.remainingFraction = b.remaining.remainingFraction;
      if (b.remaining.remainingAmount !== undefined) out.remainingAmount = b.remaining.remainingAmount;
    }
  }
  if (b.remainingFraction !== undefined) out.remainingFraction = b.remainingFraction;
  if (b.remainingAmount !== undefined) out.remainingAmount = b.remainingAmount;
  const iso = quotaProtoTimestampToIso(b.resetTime);
  if (iso) out.resetTime = iso;
  return out;
}

export function normalizeRendererQuotaSummary(raw) {
  const root = isObj(raw?.response) ? raw.response : isObj(raw) ? raw : {};
  const groups = Array.isArray(root.groups)
    ? root.groups.filter(isObj).map((g) => ({
        displayName: strOr(g.displayName),
        description: strOr(g.description),
        buckets: Array.isArray(g.buckets) ? g.buckets.filter(isObj).map(normalizeQuotaBucket) : [],
      }))
    : [];
  const buckets = Array.isArray(root.buckets) ? root.buckets.filter(isObj).map(normalizeQuotaBucket) : [];
  return { response: { groups, ...(buckets.length ? { buckets } : {}) } };
}

// In-renderer read-only quota resolver injected into RENDERER_RPC_DISPATCHER_FN.
// Supports:
//   1. Legacy Antigravity 2.33-2.38 LS facade: activeLs.retrieveUserQuotaSummary({ forceRefresh })
//   2. Antigravity 2.39+: core.cloudCodeService.retrieveUserQuotaSummary(Boolean(forceRefresh))
//   3. Read-only Redux fallback: store.getState().modelQuotaApi.queries (filtering readFailed)
export const RENDERER_QUOTA_RESOLVER_SNIPPET = `
const isCloudCodeQuotaSvc = (v) => Boolean(v && typeof v === 'object' && typeof v.retrieveUserQuotaSummary === 'function');
const pickCloudCodeSvc = (v) => {
  if (!v || typeof v !== 'object') return null;
  if (isCloudCodeQuotaSvc(v.core && v.core.cloudCodeService)) return v.core.cloudCodeService;
  if (isCloudCodeQuotaSvc(v.cloudCodeService)) return v.cloudCodeService;
  return null;
};
const isReduxStore = (s) => Boolean(s && typeof s.getState === 'function');
const pickReduxStore = (v) => {
  if (!v || typeof v !== 'object') return null;
  if (isReduxStore(v.store)) return v.store;
  if (v.value && typeof v.value === 'object' && isReduxStore(v.value.store)) return v.value.store;
  return null;
};
const findReduxStore = (predicate, allowRootBfs = false) => {
  const match = (st) => (isReduxStore(st) ? (typeof predicate === 'function' ? predicate(st) : st) : null);
  try {
    const cached = readCachedRef('__agPrismStoreRef');
    const hit = match(cached);
    if (hit) return { store: cached, value: hit };
    if (!cached && g && g.__agPrismStoreRef) clearCachedRef('__agPrismStoreRef');
  } catch {}
  try {
    if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') {
      const anchors = document.querySelectorAll('[data-testid="new-conversation-button"], [data-testid="home-greeting"], [data-testid="agent-input-box"], [data-testid="conversation-view"], [data-testid="conversation-row-sidebar"], [aria-label="Message input"], #root > *');
      for (let i = 0; i < anchors.length; i += 1) {
        const el = anchors[i];
        const fk = el && Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        for (let f = fk && el[fk], depth = 0; f && depth < 80; f = f.return, depth += 1) {
          const st1 = pickReduxStore(f.memoizedProps);
          const v1 = match(st1);
          if (v1) {
            saveCachedStore(st1);
            return { store: st1, value: v1 };
          }
          for (let d = f.dependencies && f.dependencies.firstContext; d; d = d.next) {
            const st2 = pickReduxStore(d.memoizedValue);
            const v2 = match(st2);
            if (v2) {
              saveCachedStore(st2);
              return { store: st2, value: v2 };
            }
          }
        }
      }
    }
  } catch {}
  if (allowRootBfs) {
    try {
      const root = typeof document !== 'undefined' && document ? (document.getElementById('root') || document.body) : null;
      const fk = root && Object.keys(root).find((k) => k.startsWith('__reactContainer$') || k.startsWith('__reactFiber$'));
      if (fk && root[fk]) {
        const q = [root[fk]];
        const seen = new Set();
        for (let qi = 0, vis = 0; qi < q.length && vis < 4000;) {
          const f = q[qi++];
          if (!f || seen.has(f)) continue;
          seen.add(f);
          vis += 1;
          const st = pickReduxStore(f.memoizedProps);
          const val = match(st);
          if (val) {
            saveCachedStore(st);
            return { store: st, value: val };
          }
          if (f.stateNode && f.stateNode.current && f.stateNode.current !== f) q.push(f.stateNode.current);
          if (f.child) q.push(f.child);
          if (f.sibling) q.push(f.sibling);
        }
      }
    } catch {}
  }
  return null;
};
let usedCloudCodeCache = false;
const clearCachedCloudCode = () => clearCachedRef('__agPrismCloudCodeRef');
const saveCachedCloudCode = (v) => saveCachedRef('__agPrismCloudCodeRef', v);
const findCloudCodeService = (forceRescan = false) => {
  if (!forceRescan) {
    try {
      const cached = readCachedRef('__agPrismCloudCodeRef');
      if (isCloudCodeQuotaSvc(cached)) {
        usedCloudCodeCache = true;
        return cached;
      }
      if (g && g.__agPrismCloudCodeRef) clearCachedCloudCode();
    } catch {}
  }
  usedCloudCodeCache = false;
  try {
    if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') {
      const anchors = document.querySelectorAll('[data-testid="conversation-view"], [data-testid="agent-input-box"], [data-testid="new-conversation-button"], [data-testid="home-greeting"], [aria-label="Message input"], #root > *, body > *');
      for (let i = 0; i < anchors.length; i += 1) {
        const el = anchors[i];
        const fk = el && Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        for (let f = fk && el[fk], depth = 0; f && depth < 120; f = f.return, depth += 1) {
          const hit1 = pickCloudCodeSvc(f.memoizedProps && f.memoizedProps.value);
          if (hit1) {
            saveCachedCloudCode(hit1);
            return hit1;
          }
          for (let d = f.dependencies && f.dependencies.firstContext; d; d = d.next) {
            const hit2 = pickCloudCodeSvc(d.memoizedValue);
            if (hit2) {
              saveCachedCloudCode(hit2);
              return hit2;
            }
          }
        }
      }
    }
  } catch {}
  try {
    const root = typeof document !== 'undefined' && document ? (document.getElementById('root') || document.body) : null;
    const fk = root && Object.keys(root).find((k) => k.startsWith('__reactContainer$') || k.startsWith('__reactFiber$'));
    if (fk && root[fk]) {
      const q = [root[fk]];
      const seen = new Set();
      for (let qi = 0, vis = 0; qi < q.length && vis < 6000;) {
        const f = q[qi++];
        if (!f || seen.has(f)) continue;
        seen.add(f);
        vis += 1;
        const hit = pickCloudCodeSvc(f.memoizedProps && f.memoizedProps.value);
        if (hit) {
          saveCachedCloudCode(hit);
          return hit;
        }
        if (f.stateNode && f.stateNode.current && f.stateNode.current !== f) q.push(f.stateNode.current);
        if (f.child) q.push(f.child);
        if (f.sibling) q.push(f.sibling);
      }
    }
  } catch {}
  return null;
};
const hasQuotaEntries = (raw) => {
  const root = (raw && raw.response && typeof raw.response === 'object') ? raw.response : (raw && typeof raw === 'object' ? raw : null);
  if (!root) return false;
  return (Array.isArray(root.groups) && root.groups.length > 0) || (Array.isArray(root.buckets) && root.buckets.length > 0);
};
const extractStoreQuotaData = (st) => {
  try {
    const s = st && typeof st.getState === 'function' ? st.getState() : null;
    const queries = s && s.modelQuotaApi && s.modelQuotaApi.queries;
    if (!queries || typeof queries !== 'object') return null;
    const keys = Object.keys(queries);
    const ordered = Object.prototype.hasOwnProperty.call(queries, 'all')
      ? ['all', ...keys.filter((k) => k !== 'all')]
      : keys;
    for (let i = 0; i < ordered.length; i += 1) {
      const entry = queries[ordered[i]];
      const d = entry && entry.data;
      if (!d || typeof d !== 'object' || d.readFailed === true) continue;
      if (hasQuotaEntries(d)) return (d.response && typeof d.response === 'object') ? d.response : d;
    }
  } catch {}
  return null;
};
const readQuotaFromStore = () => {
  const hit = findReduxStore(extractStoreQuotaData, true);
  return hit ? hit.value : null;
};
const projectQuotaBucket = (b) => ({
  bucketId: b && b.bucketId,
  displayName: b && b.displayName,
  description: b && b.description,
  window: b && b.window,
  disabled: Boolean(b && b.disabled),
  remaining: b && b.remaining ? { case: b.remaining.case, value: b.remaining.value !== undefined ? numVal(b.remaining.value) : undefined } : undefined,
  remainingFraction: b && b.remainingFraction,
  remainingAmount: b && b.remainingAmount !== undefined ? numStr(b.remainingAmount) : undefined,
  resetTime: ts(b && b.resetTime),
});
const projectQuotaResponse = (raw) => {
  const root = (raw && raw.response && typeof raw.response === 'object') ? raw.response : (raw && typeof raw === 'object' ? raw : {});
  const groups = Array.isArray(root.groups) ? root.groups.map((grp) => ({
    displayName: grp && grp.displayName,
    description: grp && grp.description,
    buckets: Array.isArray(grp && grp.buckets) ? grp.buckets.map(projectQuotaBucket) : [],
  })) : [];
  const buckets = Array.isArray(root.buckets) ? root.buckets.map(projectQuotaBucket) : [];
  return { response: { groups, ...(buckets.length ? { buckets } : {}) } };
};
const resolveQuotaSummary = async (activeLs, forceRefresh) => {
  let emptyReply = null;
  let lastErr = null;
  if (activeLs && typeof activeLs.retrieveUserQuotaSummary === 'function') {
    const reqArg = forceRefresh ? { forceRefresh: true } : {};
    try {
      const r = await activeLs.retrieveUserQuotaSummary(reqArg);
      if (hasQuotaEntries(r)) return { ok: true, data: projectQuotaResponse(r) };
      if (r && typeof r === 'object') emptyReply = r;
    } catch (err) {
      lastErr = err;
      if (usedCache) {
        clearCachedLs();
        const retryLs = findLs(true);
        if (retryLs && retryLs !== activeLs && typeof retryLs.retrieveUserQuotaSummary === 'function') {
          try {
            const r2 = await retryLs.retrieveUserQuotaSummary(reqArg);
            if (hasQuotaEntries(r2)) return { ok: true, data: projectQuotaResponse(r2) };
            if (r2 && typeof r2 === 'object') emptyReply = emptyReply || r2;
          } catch (retryErr) {
            lastErr = retryErr;
          }
        }
      }
    }
  }
  const ccs = findCloudCodeService(false);
  if (ccs) {
    let r = null;
    try {
      r = await ccs.retrieveUserQuotaSummary(Boolean(forceRefresh));
    } catch (err) {
      lastErr = err;
    }
    if (!hasQuotaEntries(r) && usedCloudCodeCache) {
      clearCachedCloudCode();
      const retryCcs = findCloudCodeService(true);
      if (retryCcs && retryCcs !== ccs) {
        try {
          r = await retryCcs.retrieveUserQuotaSummary(Boolean(forceRefresh));
        } catch (retryErr) {
          lastErr = retryErr;
        }
      }
    }
    if (hasQuotaEntries(r)) return { ok: true, data: projectQuotaResponse(r) };
    if (r && typeof r === 'object') emptyReply = emptyReply || r;
  }
  const storeData = readQuotaFromStore();
  if (storeData) return { ok: true, data: projectQuotaResponse(storeData) };
  if (emptyReply) return { ok: true, data: projectQuotaResponse(emptyReply) };
  return {
    ok: false,
    error: lastErr ? String((lastErr && lastErr.message) || lastErr) : (!activeLs ? 'renderer_ls_unavailable' : 'renderer_quota_unavailable'),
  };
};
`;
