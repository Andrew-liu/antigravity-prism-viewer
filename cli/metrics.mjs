// Antigravity Prism Viewer — agy CLI Statusline Metrics Normalizer
// Adapted from wycocoyu/agy-context-dashboard (MIT License). Zero dependencies.

const asObj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const asNum = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const asTok = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : null);

export const STATES = Object.freeze(['idle', 'thinking', 'working', 'tool_use', 'initializing']);
const KNOWN_QUOTA_IDS = new Set(['gemini-5h', 'gemini-weekly', '3p-5h', '3p-weekly', 'gemini-argon-wtu-weekly']);
const CLI_15X_RE = /^1\.5\.\d+(?:\.\d+)*$/;

const MODEL_ALIASES = new Map([
  ['model_placeholder_m318', 'Gemini 3.8 Flash (High)'],
  ['model_placeholder_m319', 'Gemini 3.8 Flash (Medium)'],
  ['model_placeholder_m320', 'Gemini 3.8 Flash (Low)'],
  ['model_placeholder_m532', 'Gemini 4 Neon (High)'],
  ['model_placeholder_m533', 'Gemini 4 Neon (Medium)'],
  ['model_placeholder_m534', 'Gemini 4 Neon (Low)'],
  ['model_placeholder_m535', 'Gemini 4 Neon (XHigh)'],
  ['model_placeholder_m427', 'Gemini 4 Carbon (High)'],
  ['model_placeholder_m437', 'Gemini 4 Carbon (Medium)'],
  ['model_placeholder_m417', 'Gemini 4 Argon (High)'],
  ['model_placeholder_m418', 'Gemini 4 Argon (Medium)'],
  ['model_placeholder_m525', 'Gemini 4 Hydrogen (High)'],
  ['model_placeholder_m526', 'Gemini 4 Hydrogen (Medium)'],
  ['model_placeholder_m528', 'Gemini 4 Hydrogen (XHigh)'],
  ['model_placeholder_m537', 'Orchestrator (Neon)'],
  ['model_placeholder_m667', 'Orchestrator (Carbon)'],
  ['model_placeholder_m681', 'Orchestrator (Argon)'],
  ['model_placeholder_m669', 'Gemini 4 Hydrogen (Orchestrator)'],
  ['model_placeholder_m35', 'Claude Sonnet 4.6 (Thinking)'],
  ['model_placeholder_m26', 'Claude Opus 4.6 (Thinking)'],
  ['model_placeholder_m405', 'Claude Sonnet 5.5 (High)'],
  ['model_openai_gpt_oss_120b_medium', 'GPT-OSS 120B (Medium)'],
]);

const EFFORT_LABELS = Object.freeze({
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'XHigh',
  'extra-high': 'XHigh',
  extrahigh: 'XHigh',
  extra: 'XHigh',
  max: 'Max',
  thinking: 'Thinking',
  orchestrator: 'Orchestrator',
});

const titleCase = (v) =>
  v
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((p) => (/^[a-z]/i.test(p) ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p))
    .join(' ');

function formatEffort(parsed, explicit) {
  const tok = (parsed && parsed !== 'n' ? parsed : explicit || '').toLowerCase();
  if (!tok || tok === 'n' || tok === 'none' || tok === 'default') return '';
  return EFFORT_LABELS[tok] ? ` (${EFFORT_LABELS[tok]})` : '';
}

export function cleanText(value, limit = 120) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\|$)/g, '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

export function identifyModel(rawModel, explicitEffort = null) {
  const raw = cleanText(rawModel, 256);
  if (!raw) return null;
  const effort = cleanText(explicitEffort, 32);
  const wordPrefixed = /^word\//i.test(raw);
  let cand = wordPrefixed ? raw.slice(5).trim() : raw;
  if (!cand) return null;
  cand = MODEL_ALIASES.get(cand.toLowerCase()) || cand;

  const norm = cand
    .replace(/@(?:default|\d{8})$/i, '')
    .toLowerCase()
    .replace(/(\d)[._-](\d)/g, '$1.$2')
    .replace(/[\s()_]+/g, '-')
    .replace(/-+$/, '');

  let m = norm.match(/^gemini-4-(hydrogen|argon|carbon|neon)(?:-(trial))?(?:-(n|extra-?high|xhigh|extra|high|medium|low|max|orchestrator))?(?:-(trial))?$/);
  if (m) {
    const tier = m[1];
    const trial = m[2] || m[4] ? ' (Trial)' : '';
    return {
      key: `gemini-4-${tier}`,
      quotaGroup: tier === 'argon' ? 'gemini-argon' : 'gemini',
      display: `Gemini 4 ${titleCase(tier)}${formatEffort(m[3], effort)}${trial}`,
      verified15x: !wordPrefixed,
    };
  }

  m = norm.match(/^claude-(opus|sonnet|haiku)-(4(?:\.[5678])?|5\.5)(?:-(thinking|extra-?high|xhigh|extra|high|medium|low|max))?(?:-\d{8})?$/);
  if (m) {
    return {
      key: `claude-${m[1]}-${m[2]}`,
      quotaGroup: '3p',
      display: `Claude ${titleCase(m[1])} ${m[2]}${formatEffort(m[3], effort)}`,
      verified15x: !wordPrefixed,
    };
  }

  m = norm.match(/^gemini-(2\.5|3(?:\.\d)?)-(pro|flash)(?:-(n|high|medium|low))?$/);
  if (m) {
    return {
      key: `gemini-${m[1]}-${m[2]}`,
      quotaGroup: 'gemini',
      display: `Gemini ${m[1]} ${titleCase(m[2])}${formatEffort(m[3], effort)}`,
      verified15x: !wordPrefixed,
    };
  }

  const quotaGroup = /\bargon\b/i.test(cand)
    ? 'gemini-argon'
    : /^(?:gemini\b|model_google_gemini_)/i.test(cand) || /\b(?:hydrogen|carbon|neon|orchestrator)\b/i.test(cand)
      ? 'gemini'
      : /^(?:claude\b|gpt\b|o[134](?:-|$))/i.test(cand)
        ? '3p'
        : null;
  return { key: null, quotaGroup, display: cand, verified15x: !wordPrefixed };
}

export function quotaGroupForModel(model) {
  return identifyModel(model)?.quotaGroup ?? null;
}

function computeCacheRate(model, version, input, read, write, state) {
  const unavailable = (reason) => ({ percentage: null, basis: null, reason });
  if (input === null || read === null) return unavailable('missing-counts');
  if (read === 0 && ['thinking', 'working', 'tool_use', 'initializing'].includes(state)) {
    return unavailable('awaiting-stable-usage');
  }
  const total = input + read + (write || 0);
  if (!Number.isSafeInteger(total) || total === 0) return unavailable('empty-input');
  if (read === 0) return { percentage: 0, basis: 'zero-read', reason: null };
  if (write && write > 0) return unavailable('unverified-cache-write');
  const verOk = !version || version === '1.3.2' || version === '1.3.3' || CLI_15X_RE.test(String(version));
  if (!verOk) return unavailable('unverified-cli-version');
  return { percentage: (read / total) * 100, basis: `cli-${version || 'auto'}`, reason: null };
}

export function normalize(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid status payload');
  }
  const ctx = asObj(payload.context_window);
  const usage = asObj(ctx.current_usage);
  const model = asObj(payload.model);
  const modelLabel = cleanText(model.display_name || model.id, 256);
  const identified = identifyModel(modelLabel, model.effort);
  const input = asTok(usage.input_tokens);
  const read = asTok(usage.cache_read_input_tokens);
  const write = asTok(usage.cache_creation_input_tokens) ?? 0;
  const used = asNum(ctx.used_percentage);
  const rem = asNum(ctx.remaining_percentage);

  const qEntries = Object.entries(asObj(payload.quota));
  const selectedQuotas = [
    ...qEntries.filter(([k]) => KNOWN_QUOTA_IDS.has(k)),
    ...qEntries.filter(([k]) => !KNOWN_QUOTA_IDS.has(k)),
  ].slice(0, 16);

  const quotas = selectedQuotas
    .map(([key, raw]) => {
      const val = asObj(raw);
      const frac = asNum(val.remaining_fraction);
      const reset = typeof val.reset_time === 'string' ? Date.parse(val.reset_time) : NaN;
      return {
        id: cleanText(key, 64),
        bucketId: KNOWN_QUOTA_IDS.has(key) ? key : null,
        disabled: val.disabled === true,
        remaining: val.disabled !== true && frac !== null && frac <= 1 ? frac * 100 : null,
        resetInSeconds: asNum(val.reset_in_seconds),
        resetTime: Number.isFinite(reset) ? reset : null,
      };
    })
    .filter((q) => q.id);

  const subagents = (Array.isArray(payload.subagents) ? payload.subagents : [])
    .slice(0, 16)
    .map((raw) => {
      const item = asObj(raw);
      const name = cleanText(item.name, 64) || null;
      const role = cleanText(item.role, 64) || null;
      const subModel = cleanText(identifyModel(item.model)?.display || item.model, 120) || null;
      const status = cleanText(item.status, 32).toLowerCase() || null;
      return name || role || subModel || status ? { name, role, model: subModel, status } : null;
    })
    .filter(Boolean);

  return {
    model: cleanText(identified?.display || modelLabel, 120) || null,
    modelId: cleanText(model.id, 120) || null,
    state: STATES.includes(payload.agent_state) ? payload.agent_state : null,
    width: Number.isInteger(payload.terminal_width) && payload.terminal_width > 0 ? Math.min(500, payload.terminal_width) : 80,
    context: {
      usedPercentage: used ?? (rem !== null && rem <= 100 ? 100 - rem : null),
      capacity: asTok(ctx.context_window_size) || null,
    },
    cacheReadTokens: read,
    cacheCreationTokens: write,
    cacheRate: computeCacheRate(model, payload.version, input, read, write, payload.agent_state),
    inputTokens: input,
    outputTokens: asTok(usage.output_tokens),
    quotas,
    subagents,
  };
}

export function compact(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  for (const [base, suffix, nextBase, nextSuffix] of [
    [1e12, 'T', 0, ''],
    [1e9, 'B', 1e12, 'T'],
    [1e6, 'M', 1e9, 'B'],
    [1e3, 'K', 1e6, 'M'],
  ]) {
    if (value >= base) {
      const rounded = Number((value / base).toFixed(1));
      return nextBase && rounded * base >= nextBase ? `1${nextSuffix}` : `${rounded}${suffix}`;
    }
  }
  return String(Math.round(value));
}

export function percentage(value) {
  return value === null || value === undefined ? '--' : `${Number(value.toFixed(1))}%`;
}

export function countdown(quota, now = Date.now()) {
  const secs = quota.resetTime !== null ? Math.max(0, (quota.resetTime - now) / 1000) : quota.resetInSeconds;
  if (secs === null || !Number.isFinite(secs)) return null;
  if (secs < 60) return '<1m';
  if (secs < 3600) return `${Math.ceil(secs / 60)}m`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h${Math.floor((secs % 3600) / 60)}m`;
  return `${Math.floor(secs / 86400)}d${Math.floor((secs % 86400) / 3600)}h`;
}
