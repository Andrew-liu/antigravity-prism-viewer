// Obsidian Prism — Pure Protobuf-ES / Renderer Payload Normalizers (leaf helper for renderer-rpc-adapter.mjs)

const isObj = (v) => Boolean(v && typeof v === 'object');
const strOr = (v, fb = '') => (typeof v === 'string' ? v : fb);

export function protoTimestampToIso(val) {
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

export function protoDurationToObject(val) {
  if (val === null || val === undefined) return undefined;
  if (typeof val === 'number') return Number.isFinite(val) && val >= 0 ? val : undefined;
  if (typeof val === 'string') return /^\d+(?:\.\d+)?s$/.test(val) ? val : undefined;
  if (typeof val === 'object') {
    if (val.seconds === undefined && val.nanos === undefined) return undefined;
    const sec = Math.trunc(Number(val.seconds ?? 0));
    const nanos = Math.trunc(Number(val.nanos ?? 0));
    if (!Number.isSafeInteger(sec) || sec < 0 || !Number.isInteger(nanos) || nanos < 0 || nanos >= 1e9) {
      return undefined;
    }
    return { seconds: sec, nanos };
  }
  return undefined;
}

export function camelToUpperSnake(str) {
  const s = String(str || '').trim();
  if (!s) return '';
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

export function normalizeApiProvider(provider, meta = {}) {
  if (typeof provider === 'string' && /GOOGLE_GEMINI|OPENAI|ANTHROPIC/i.test(provider)) {
    return provider;
  }
  const hint = `${meta.modelDisplayName || ''} ${meta.responseModel || ''} ${meta.responseModelFull || ''}`.toLowerCase();
  const custom = meta.customMetadata && typeof meta.customMetadata === 'object' ? meta.customMetadata : {};
  if (custom.used_claude === 'true' || /\bclaude\b|anthropic|\bsonnet\b|\bopus\b|\bhaiku\b/.test(hint)) {
    return 'API_PROVIDER_ANTHROPIC';
  }
  if (/\bgpt\b|openai|\bo[134]\b/.test(hint)) {
    return 'API_PROVIDER_OPENAI';
  }
  if (/\bgemini\b|neon|carbon|argon|hydrogen|orchestrator/.test(hint) || Number(provider) === 24) {
    return 'API_PROVIDER_GOOGLE_GEMINI';
  }
  return typeof provider === 'string' ? provider : '';
}

export function extractModelLabelMap(userStatusPayload) {
  const map = new Map();
  const configs = userStatusPayload?.userStatus?.cascadeModelConfigData?.clientModelConfigs;
  if (!Array.isArray(configs)) return map;
  for (const cfg of configs) {
    if (!cfg || typeof cfg !== 'object') continue;
    const label = typeof cfg.label === 'string' ? cfg.label.trim() : '';
    if (!label) continue;
    const modelVal = cfg.modelOrAlias?.choice?.value ?? cfg.modelOrAlias?.model;
    if (modelVal !== undefined && modelVal !== null) {
      map.set(String(modelVal), label);
    }
    if (typeof cfg.modelId === 'string' && cfg.modelId.trim()) {
      map.set(cfg.modelId.trim(), label);
    }
  }
  return map;
}

export function normalizeRendererUserStatus(raw) {
  const us = raw?.userStatus && typeof raw.userStatus === 'object' ? raw.userStatus : {};
  const configs = Array.isArray(us?.cascadeModelConfigData?.clientModelConfigs)
    ? us.cascadeModelConfigData.clientModelConfigs.map((cfg) => ({
        label: typeof cfg?.label === 'string' ? cfg.label : '',
        modelId: typeof cfg?.modelId === 'string' ? cfg.modelId : '',
        modelOrAlias: cfg?.modelOrAlias || undefined,
        quotaInfo: cfg?.quotaInfo
          ? {
              remainingFraction: cfg.quotaInfo.remainingFraction,
              resetTime: protoTimestampToIso(cfg.quotaInfo.resetTime),
            }
          : undefined,
      }))
    : [];
  return {
    userStatus: {
      email: typeof us.email === 'string' ? us.email : undefined,
      name: typeof us.name === 'string' ? us.name : undefined,
      cascadeModelConfigData: { clientModelConfigs: configs },
    },
  };
}

export function normalizeRendererQuotaSummary(raw) {
  const root = isObj(raw?.response) ? raw.response : isObj(raw) ? raw : {};
  const groups = Array.isArray(root.groups)
    ? root.groups.filter(isObj).map((g) => ({
        displayName: strOr(g.displayName), description: strOr(g.description),
        buckets: Array.isArray(g.buckets) ? g.buckets.filter(isObj).map((b) => {
          const out = { bucketId: strOr(b.bucketId), displayName: strOr(b.displayName), description: strOr(b.description), disabled: b.disabled === true };
          if (typeof b.window === 'string') out.window = b.window;
          if (isObj(b.remaining)) {
            if (b.remaining.case === 'remainingFraction' && b.remaining.value !== undefined) out.remainingFraction = b.remaining.value;
            else if (b.remaining.case === 'remainingAmount' && b.remaining.value !== undefined) out.remainingAmount = b.remaining.value;
            else {
              if (b.remaining.remainingFraction !== undefined) out.remainingFraction = b.remaining.remainingFraction;
              if (b.remaining.remainingAmount !== undefined) out.remainingAmount = b.remaining.remainingAmount;
            }
          }
          if (b.remainingFraction !== undefined) out.remainingFraction = b.remainingFraction;
          if (b.remainingAmount !== undefined) out.remainingAmount = b.remainingAmount;
          const iso = protoTimestampToIso(b.resetTime);
          if (iso) out.resetTime = iso;
          return out;
        }) : [],
      }))
    : [];
  return { response: { groups } };
}
