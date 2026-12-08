// antigravity-prism-viewer Binding RPC 表驱动分发器与统一主帧上下文鉴权（Tier 2，无原型 Mixin）
import { OMNI_BINDING } from '../../vendor/omni-viewer/omni-server.mjs';
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import {
  METRICS_BINDING,
  REPO_BINDING,
  USAGE_BINDING,
  INLINE_DIFF_BINDING,
  DASHBOARD_BINDING,
} from './constants.mjs';
import { serializeJsonForEval, formatJsonArgForEval } from './fs-atomic.mjs';
import { isAutomatedTestRuntime } from './pid-lock.mjs';
import { INLINE_DIFF_MAX_PAYLOAD_BYTES, INLINE_DIFF_MAX_URI_LENGTH } from './inline-diff-filter.mjs';
import { readSafeInlineDiff } from './inline-diff-service.mjs';

function sendFireAndForgetEval(session, expr, executionContextId = null, timeoutMs = 0, { rethrow = false } = {}) {
  if (!session || session.closed || !expr) return Promise.resolve();
  const trimmed = String(expr).trim().replace(/;+\s*$/, '');
  const params = {
    expression: `${trimmed};void 0`,
    returnByValue: false,
    awaitPromise: false,
  };
  if (typeof executionContextId === 'number' && executionContextId > 0) {
    params.contextId = executionContextId;
  }
  const p = timeoutMs > 0 ? session.send('Runtime.evaluate', params, timeoutMs) : session.send('Runtime.evaluate', params);
  return rethrow ? p : p.catch(() => {});
}

export function isTrustedMainFrameBindingCall(entry, executionContextId) {
  if (!entry) return false;
  const hasCtxId = typeof executionContextId === 'number';
  const contexts = entry.contextFrames instanceof Map ? entry.contextFrames : null;
  const meta = hasCtxId && contexts ? contexts.get(executionContextId) : null;

  if (meta) {
    if (meta.isDefault !== true) return false;
    if (meta.type && meta.type !== 'default') return false;
    if (!entry.mainFrameId || !meta.frameId || meta.frameId !== entry.mainFrameId) return false;
    return true;
  }

  if (entry.hasFrameTree || entry.mainFrameId) return false;
  if (contexts && contexts.size > 0) return false;
  if (hasCtxId) return false;
  if (!isAutomatedTestRuntime()) return false;
  return true;
}

export function isTrustedHostContext(
  entry,
  ctxId,
  expectedDocGen = null,
  {
    stopped = false,
    expectedContext = undefined,
    requireTrackedFrames = false,
    strictContextType = false,
  } = {}
) {
  if (stopped || !entry || entry.session?.closed) return false;
  if (entry.sidebarHostVerified !== true) return false;

  const contexts = entry.contextFrames instanceof Map ? entry.contextFrames : null;
  const hasTrackedFrames = Boolean(entry.hasFrameTree || entry.mainFrameId || (contexts && contexts.size > 0));

  if (!requireTrackedFrames && !hasTrackedFrames) {
    if (!isTrustedMainFrameBindingCall(entry, ctxId)) return false;
    return isAutomatedTestRuntime();
  }

  if (typeof ctxId !== 'number' || !contexts) return false;
  const currentMeta = contexts.get(ctxId);
  if (!currentMeta) return false;
  if (expectedContext !== undefined && currentMeta !== expectedContext) return false;
  if (currentMeta.isDefault !== true) return false;
  if (strictContextType ? currentMeta.type !== 'default' : currentMeta.type && currentMeta.type !== 'default') {
    return false;
  }
  if (!entry.mainFrameId || currentMeta.frameId !== entry.mainFrameId) return false;

  if (typeof entry.sidebarDocument === 'number') {
    if (typeof entry.sidebarVerifiedDocument === 'number' && entry.sidebarVerifiedDocument !== entry.sidebarDocument) {
      return false;
    }
    if (expectedDocGen !== null && entry.sidebarDocument !== expectedDocGen) {
      return false;
    }
    if (typeof currentMeta.docGen === 'number' && currentMeta.docGen !== entry.sidebarDocument) {
      return false;
    }
  }

  if (typeof entry.sidebarHostContextId === 'number' && entry.sidebarHostContextId !== ctxId) {
    return false;
  }

  return true;
}

export function resolveTrustedBroadcastContextId(other) {
  if (!other || other.session?.closed || other.sidebarHostVerified !== true) {
    return { ok: false, contextId: undefined };
  }
  const contexts = other.contextFrames instanceof Map ? other.contextFrames : null;
  const hasTrackedFrames = Boolean(other.hasFrameTree || other.mainFrameId || (contexts && contexts.size > 0));
  if (!hasTrackedFrames) {
    return isAutomatedTestRuntime()
      ? { ok: true, contextId: typeof other.sidebarHostContextId === 'number' ? other.sidebarHostContextId : undefined }
      : { ok: false, contextId: undefined };
  }
  if (!isTrustedHostContext(other, other.sidebarHostContextId, null, { requireTrackedFrames: true })) {
    return { ok: false, contextId: undefined };
  }
  return { ok: true, contextId: other.sidebarHostContextId };
}

async function handleSettingBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 8192) return;
  try {
    const parsed = JSON.parse(payload);
    if (!parsed || typeof parsed !== 'object') return;
    if (parsed.action === 'request-settings-panel') {
      await rpc.channelOrchestrator.deliverSettingsChannelToEntry(entry, executionContextId);
      return;
    }
    const updated =
      parsed.action === 'patch-batch' && parsed.entries && typeof parsed.entries === 'object'
        ? rpc.channelOrchestrator.updateConfigBatch(parsed.entries)
        : rpc.channelOrchestrator.updateConfigSetting(parsed.key, parsed.value);
    if (updated) {
      if (entry && Number.isSafeInteger(parsed.clientEpoch) && parsed.clientEpoch > 0) {
        entry.pendingAckEpoch = parsed.clientEpoch;
      }
      await rpc.invokeBroadcastConfigRefresh();
    }
  } catch {}
}

async function handleRepoBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 4096) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  const action =
    parsed?.action || parsed?.type || parsed?.input?.action || parsed?.payload?.action || 'status';

  const inputPayload =
    parsed?.input && typeof parsed.input === 'object' && !Array.isArray(parsed.input)
      ? { ...parsed.input }
      : parsed?.payload && typeof parsed.payload === 'object' && !Array.isArray(parsed.payload)
        ? { ...parsed.payload }
        : {};
  delete inputPayload._testOverrides;
  delete inputPayload.forceBusy;

  const passthroughKeys = [
    'confirm', 'purgeData', 'force', 'manual', 'version',
    'value', 'lang', 'mode',
    'addonId', 'manifestUrl', 'expectedManifestSha256',
  ];
  for (const k of passthroughKeys) {
    if (inputPayload[k] === undefined && parsed?.[k] !== undefined) inputPayload[k] = parsed[k];
  }
  if (inputPayload.version === undefined && typeof parsed?.input === 'string') inputPayload.version = parsed.input;

  const result = await rpc.invokeExecuteRepoAction({ ...inputPayload, action });
  if (reqId !== null) {
    const safeId = Number(reqId) | 0;
    const payloadExpr = formatJsonArgForEval(result);
    const expr = `(() => {
      const r = ${payloadExpr};
      if (window.__agPrismRepoBridge && typeof window.__agPrismRepoBridge.resolve === 'function') {
        window.__agPrismRepoBridge.resolve(${safeId}, r);
      } else if (typeof window.__agPrismRepoResolve === 'function') {
        window.__agPrismRepoResolve(${safeId}, r);
      }
    })()`;
    await sendFireAndForgetEval(entry.session, expr, executionContextId);
  }
}

async function handleMetricsBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 4096) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (!reqId) return;

  const tel = rpc.telemetrySubsystem;
  let result;
  if (!tel._customMetricsProvider && tel.isDisabled()) {
    tel.releaseIdle(true);
    result = { connection: 'disabled', speed: null, groups: [] };
  } else {
    tel.beginActivity();
    try {
      const collector = await tel.ensureMetricsCollector();
      result = await collector(parsed.input || {});
    } catch (err) {
      result = { connection: 'offline', error: sanitizeSecretText(err?.message || 'Metrics unavailable'), speed: null, groups: [] };
    } finally {
      tel.endActivity();
      if (!tel._customMetricsProvider && tel.isDisabled() && tel._telemetryInFlight === 0) {
        tel.releaseIdle(true);
      }
    }
  }
  const includeConversations = parsed?.input?.includeConversations !== false;
  if (!includeConversations && result && typeof result === 'object' && Array.isArray(result.conversations) && result.conversations.length > 0) {
    result = { ...result, conversations: [] };
  }
  const reqConvId = typeof parsed?.input?.conversationId === 'string' ? parsed.input.conversationId.trim().toLowerCase() : '';
  const existingTu = result?.speed?.taskUsage || result?.taskUsage || null;
  const hasCacheTokens = Number(existingTu?.total?.cacheReadTokens || existingTu?.own?.cacheReadTokens || 0) > 0;
  if (
    !tel._customMetricsProvider &&
    result &&
    typeof result === 'object' &&
    !hasCacheTokens &&
    typeof tel.handleDashboardAction === 'function'
  ) {
    try {
      const ov = await tel.handleDashboardAction('overview', {
        preset: 'today',
        skipLiveTelemetry: true,
        ...(reqConvId ? { conversationId: reqConvId } : {}),
      });
      const act = ov?.currentSession || ov?.activeSession || null;
      const actConvId = typeof act?.conversationId === 'string' ? act.conversationId.trim().toLowerCase() : '';
      const convMatches = !reqConvId || (actConvId && actConvId === reqConvId);
      if (act && convMatches && (Number(act.totalTokens) > 0 || Number(act.cacheReadTokens) > 0)) {
        const own = {
          ...(existingTu?.own || {}),
          totalTokens: Number(existingTu?.own?.totalTokens) || Number(act.totalTokens) || 0,
          inputTokens: Number(act.inputTokens) || 0,
          outputTokens: Number(act.outputTokens) || 0,
          cacheReadTokens: Number(act.cacheReadTokens) || 0,
        };
        const total = {
          ...(existingTu?.total || own),
          totalTokens: Number(existingTu?.total?.totalTokens) || Number(act.totalTokens) || 0,
          inputTokens: Number(act.inputTokens) || 0,
          outputTokens: Number(act.outputTokens) || 0,
          cacheReadTokens: Number(act.cacheReadTokens) || 0,
        };
        const enrichedTu = { ...(existingTu || {}), own, total, subagents: Number(existingTu?.subagents) || 0 };
        result = result.speed && typeof result.speed === 'object'
          ? { ...result, speed: { ...result.speed, taskUsage: enrichedTu }, taskUsage: enrichedTu }
          : { ...result, taskUsage: enrichedTu };
      }
    } catch {}
  }
  const safeId = Number(reqId) | 0;
  const expr = `window.__agPrismMetricsResolve && window.__agPrismMetricsResolve(${safeId}, ${formatJsonArgForEval(result)})`;
  await sendFireAndForgetEval(entry.session, expr, executionContextId);
}

async function handleUsageBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 65536) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (reqId === null) return;
  const tel = rpc.telemetrySubsystem;
  tel.beginActivity();
  let result;
  try {
    const reqScopeKey = typeof parsed.scopeKey === 'string' && parsed.scopeKey.trim() ? parsed.scopeKey.trim() : '';
    result = await tel.fetchUsageRollupBatch(parsed.items, {
      action: parsed.action || 'fetch-batch',
      includeSummaries: Boolean(parsed.includeSummaries),
      entry,
      ...(reqScopeKey ? { scopeKey: reqScopeKey } : {}),
    });
  } catch (err) {
    result = { ok: false, error: sanitizeSecretText(err?.message || err), records: [] };
  } finally {
    tel.endActivity();
  }
  if (!entry.session.closed) {
    const safeId = Number(reqId) | 0;
    const resolveExpr = `window.__agPrismUsageResolve && window.__agPrismUsageResolve(${safeId}, ${formatJsonArgForEval(result)})`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
}

async function handleDashboardBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 65536) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (reqId === null) return;
  if (!rpc.channelOrchestrator.isChannelEnabled('dashboard')) {
    const offRes = { ok: false, error: 'dashboard_disabled' };
    if (!entry.session.closed) {
      const safeId = Number(reqId) | 0;
      const resolveExpr = `(() => { const r = ${formatJsonArgForEval(offRes)}; const b = window.__agPrismDashboardBridge; if (b && typeof b.resolve === 'function') b.resolve(${safeId}, r); else if (typeof window.__agPrismDashboardResolve === 'function') window.__agPrismDashboardResolve(${safeId}, r); })()`;
      await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
    }
    return offRes;
  }
  const action = typeof parsed.action === 'string' ? parsed.action.trim() : 'overview';
  const rawInput = parsed.input && typeof parsed.input === 'object' && !Array.isArray(parsed.input) ? { ...parsed.input } : {};
  delete rawInput.appDataDir;
  delete rawInput.cliDataDir;
  delete rawInput.maxFiles;
  let result;
  try {
    if (typeof rpc.invokeDashboardAction === 'function') {
      result = await rpc.invokeDashboardAction(action, rawInput, entry);
    } else {
      result = { ok: false, error: 'dashboard_service_unavailable' };
    }
  } catch (err) {
    result = { ok: false, error: sanitizeSecretText(err?.message || err) };
  }
  if (!entry.session.closed) {
    const safeId = Number(reqId) | 0;
    const jsonRes = formatJsonArgForEval(result);
    const resolveExpr = `(() => { const r = ${jsonRes}; const b = window.__agPrismDashboardBridge; if (b && typeof b.resolve === 'function') b.resolve(${safeId}, r); else if (typeof window.__agPrismDashboardResolve === 'function') window.__agPrismDashboardResolve(${safeId}, r); })()`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
  return result;
}

async function handleInlineDiffBinding(_rpc, entry, payload, executionContextId) {
  const initialCtx = typeof executionContextId === 'number' ? entry.contextFrames?.get(executionContextId) : undefined;
  const expectedDocGen = typeof entry.sidebarDocument === 'number' ? entry.sidebarDocument : null;
  const checkCtx = () =>
    isTrustedHostContext(entry, executionContextId, expectedDocGen, {
      expectedContext: initialCtx,
      requireTrackedFrames: true,
    });
  if (!checkCtx()) return;
  if (typeof payload !== 'string' || payload.length > INLINE_DIFF_MAX_PAYLOAD_BYTES) return;
  if (Buffer.byteLength(payload, 'utf8') > INLINE_DIFF_MAX_PAYLOAD_BYTES) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  if (!Number.isSafeInteger(parsed.id) || parsed.id < 0) return;
  if (parsed.action !== 'readInlineDiff') return;
  if (typeof parsed.uri !== 'string' || parsed.uri.length > INLINE_DIFF_MAX_URI_LENGTH) return;

  const reqId = serializeJsonForEval(Math.trunc(Number(parsed.id)));
  const hints =
    parsed.hints && typeof parsed.hints === 'object' && !Array.isArray(parsed.hints)
      ? {
          additions: Number.isSafeInteger(parsed.hints.additions) && parsed.hints.additions >= 0 ? parsed.hints.additions : 0,
          deletions: Number.isSafeInteger(parsed.hints.deletions) && parsed.hints.deletions >= 0 ? parsed.hints.deletions : 0,
          ...(parsed.hints.isCreated === true ? { isCreated: true } : {}),
        }
      : undefined;
  const rpcOpts = {};
  if (hints) rpcOpts.hints = hints;
  if (parsed.expand === true) rpcOpts.expand = true;
  let resp;
  try {
    resp = await readSafeInlineDiff(parsed.uri, rpcOpts);
  } catch {
    resp = { ok: false, error: 'internal_error' };
  }
  if (checkCtx()) {
    const resolveExpr = `window.__agPrismInlineDiffResolve?.(${reqId}, ${formatJsonArgForEval(resp)})`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
  return resp;
}

async function handleOmniBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 65536) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (reqId === null) return;
  const action = typeof parsed.action === 'string' ? parsed.action : '';
  const mergedParams = {
    ...parsed,
    ...(parsed.params && typeof parsed.params === 'object' ? parsed.params : {}),
    ...(parsed.input && typeof parsed.input === 'object' ? parsed.input : {}),
    ...(parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {}),
  };
  let result;
  if (!rpc.channelOrchestrator.isChannelEnabled('omni')) {
    result = { ok: false, error: 'omni_disabled' };
  } else {
    try {
      const srv = await rpc.channelOrchestrator.ensureOmniServer();
      result = await srv.handleRpcAction(action, mergedParams);
    } catch (err) {
      result = { ok: false, error: sanitizeSecretText(err?.message || err) };
    }
  }
  if (!entry.session.closed) {
    const safeId = Number(reqId) | 0;
    const jsonRes = formatJsonArgForEval(result);
    const resolveExpr = `(() => { const r = ${jsonRes}; const b = window.__agPrismOmniBridge; if (b && typeof b.resolve === 'function') b.resolve(${safeId}, r); if (typeof window.__agPrismOmniResolve === 'function' && (!b || window.__agPrismOmniResolve !== b.resolve)) window.__agPrismOmniResolve(${safeId}, r); })()`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
}

const STATIC_BINDING_TABLE = Object.freeze({
  [REPO_BINDING]: handleRepoBinding,
  [METRICS_BINDING]: handleMetricsBinding,
  [USAGE_BINDING]: handleUsageBinding,
  [INLINE_DIFF_BINDING]: handleInlineDiffBinding,
  [OMNI_BINDING]: handleOmniBinding,
  [DASHBOARD_BINDING]: handleDashboardBinding,
});

export class RpcDispatcher {
  constructor({
    getCdp = () => null,
    sessionRegistry = null,
    channelOrchestrator = null,
    telemetrySubsystem = null,
    updateStorageSubsystem = null,
    invokeExecuteRepoAction = null,
    invokeBroadcastConfigRefresh = null,
    invokeEnsureMainFrameId = null,
    invokeDashboardAction = null,
  } = {}) {
    this._getCdp = getCdp;
    this.sessionRegistry = sessionRegistry;
    this.channelOrchestrator = channelOrchestrator;
    this.telemetrySubsystem = telemetrySubsystem;
    this.updateStorageSubsystem = updateStorageSubsystem;
    this._invokeExecuteRepoAction = invokeExecuteRepoAction;
    this._invokeBroadcastConfigRefresh = invokeBroadcastConfigRefresh;
    this._invokeEnsureMainFrameId = invokeEnsureMainFrameId;
    this._invokeDashboardAction = invokeDashboardAction;
  }

  getCdp() { return this._getCdp(); }

  invokeExecuteRepoAction(payload) {
    if (typeof this._invokeExecuteRepoAction === 'function') return this._invokeExecuteRepoAction(payload);
    return this.updateStorageSubsystem.executeRepoAction(payload);
  }

  invokeBroadcastConfigRefresh() {
    if (typeof this._invokeBroadcastConfigRefresh === 'function') return this._invokeBroadcastConfigRefresh();
    return this.channelOrchestrator.broadcastConfigRefresh();
  }

  invokeEnsureMainFrameId(entry, timeoutMs, retries) {
    if (typeof this._invokeEnsureMainFrameId === 'function') return this._invokeEnsureMainFrameId(entry, timeoutMs, retries);
    return this.sessionRegistry.ensureMainFrameId(entry, timeoutMs, retries);
  }

  invokeDashboardAction(action, input, entry) {
    if (typeof this._invokeDashboardAction === 'function') return this._invokeDashboardAction(action, input, entry);
    if (typeof this.telemetrySubsystem?.handleDashboardAction === 'function') {
      return this.telemetrySubsystem.handleDashboardAction(action, input, entry);
    }
    return { ok: false, error: 'dashboard_service_unavailable' };
  }

  async handleBindingCall(entry, { name, payload, executionContextId }) {
    if (!isTrustedMainFrameBindingCall(entry, executionContextId)) {
      if (!entry || entry.mainFrameId || entry.session?.closed) return;
      const hasCtxId = typeof executionContextId === 'number';
      const meta = hasCtxId && entry.contextFrames instanceof Map ? entry.contextFrames.get(executionContextId) : null;
      if (meta && (meta.isDefault !== true || (meta.type && meta.type !== 'default'))) return;
      await this.invokeEnsureMainFrameId(entry, 3000, 0);
      if (!isTrustedMainFrameBindingCall(entry, executionContextId)) return;
    }

    const cdp = this.getCdp();
    if (name === cdp?.SETTING_BINDING || name === cdp?.LEGACY_SETTING_BINDING) {
      return handleSettingBinding(this, entry, payload, executionContextId);
    }
    const handler = STATIC_BINDING_TABLE[name];
    if (typeof handler === 'function') {
      return handler(this, entry, payload, executionContextId);
    }
  }
}
