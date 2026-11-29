// Antigravity Prism Viewer — agy CLI Statusline ANSI Renderer (zh-CN / zh-TW / en)
// Adapted from wycocoyu/agy-context-dashboard (MIT License). Fixed order: Token | Cache | Context | 5h Quota.

import { compact, percentage, countdown, quotaGroupForModel } from './metrics.mjs';

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const clusters = (text) => [...segmenter.segment(text)].map((item) => item.segment);

function cellWidth(cluster) {
  if (/^\p{Mark}+$/u.test(cluster)) return 0;
  if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(cluster)) return 2;
  const code = cluster.codePointAt(0);
  return code >= 0x1100 &&
    (code <= 0x115f ||
      code === 0x2329 ||
      code === 0x232a ||
      (code >= 0x2e80 && code <= 0xa4cf && code !== 0x303f) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe10 && code <= 0xfe19) ||
      (code >= 0xfe30 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x20000 && code <= 0x3fffd))
    ? 2
    : 1;
}

export const displayWidth = (text) => clusters(text).reduce((sum, item) => sum + cellWidth(item), 0);

const LABELS = Object.freeze({
  en: {
    token: 'Tok',
    cache: 'Cache',
    context: 'Ctx',
    read: 'read',
    capacity: 'Cap',
    input: 'In',
    output: 'Out',
    left: 'left',
    quota: 'Quota',
    week: 'wk',
    disabled: 'Off',
    unknown: 'Unknown',
    idle: 'Ready',
    thinking: 'Thinking',
    working: 'Working',
    tool_use: 'Tool',
    initializing: 'Init',
    subagents: 'Sub',
  },
  'zh-CN': {
    token: 'Token',
    cache: '缓存',
    context: '上下文',
    read: '读取',
    capacity: '容量',
    input: '输入',
    output: '输出',
    left: '剩余',
    quota: '额度',
    week: '周',
    disabled: '不可用',
    unknown: '未知',
    idle: '就绪',
    thinking: '思考中',
    working: '生成中',
    tool_use: '工具',
    initializing: '启动中',
    subagents: '子代理',
  },
  'zh-TW': {
    token: 'Token',
    cache: '快取',
    context: '上下文',
    read: '讀取',
    capacity: '容量',
    input: '輸入',
    output: '輸出',
    left: '剩餘',
    quota: '額度',
    week: '週',
    disabled: '不可用',
    unknown: '未知',
    idle: '就緒',
    thinking: '思考中',
    working: '生成中',
    tool_use: '工具',
    initializing: '啟動中',
    subagents: '子代理',
  },
});

export function render(
  metrics,
  { language = 'en', width = metrics.width || 80, color = true, details = false, now = Date.now() } = {}
) {
  const l = LABELS[language] || LABELS.en;
  const maxW = Math.max(20, Math.min(500, width));
  const part = (text, code = 39, bold = false, dim = false) => ({ text, code, bold, dim });
  const subtle = (text) => part(text, 39, false, true);
  const plain = (parts) => parts.map((item) => item.text).join('');

  const fit = (parts) => {
    if (displayWidth(plain(parts)) <= maxW) return parts;
    const out = [];
    let left = maxW - 1;
    for (const item of parts) {
      let text = '';
      for (const ch of clusters(item.text)) {
        const w = cellWidth(ch);
        if (w > left) break;
        text += ch;
        left -= w;
      }
      if (text) out.push({ ...item, text });
      if (text !== item.text) break;
    }
    return [...out, subtle('…')];
  };

  const paint = (parts) =>
    fit(parts)
      .map((item) =>
        color ? `\x1b[${item.bold ? '1;' : item.dim ? '2;' : ''}${item.code}m${item.text}\x1b[0m` : item.text
      )
      .join('');

  const bar = (value, code, size) => {
    if (value === null || value === undefined) return [];
    const filled = Math.min(size, Math.max(0, Math.round((value / 100) * size)));
    return [part('█'.repeat(filled), code), subtle('░'.repeat(size - filled))];
  };

  // Primary row in fixed 4-metric order: Token -> Cache -> Context -> State
  const totTok = (metrics.inputTokens || 0) + (metrics.cacheReadTokens || 0) + (metrics.outputTokens || 0);
  const rate = metrics.cacheRate?.percentage ?? null;
  const used = metrics.context.usedPercentage;
  const ctxColor = used !== null && used >= 90 ? 31 : used !== null && used >= 60 ? 33 : 35;

  const buildMain = (withBar, withRead) => {
    const row = [
      part(`${l.token} `, 34, false),
      part(compact(totTok), 34, true),
      subtle(' │ '),
      part(`${l.cache} `, 32, false),
      part(percentage(rate), rate === null ? 39 : 32, true),
    ];
    if (withRead && metrics.cacheReadTokens !== null) {
      row.push(subtle(` (${compact(metrics.cacheReadTokens)} ${l.read})`));
    }
    row.push(subtle(' │ '), part(`${l.context} `, ctxColor, false), part(percentage(used), used === null ? 39 : ctxColor, true));
    if (used !== null && used >= 90) row.push(part('!', 31, true));
    if (withBar && used !== null) row.push(subtle(' '), ...bar(used, ctxColor, 6));
    if (metrics.state) {
      row.push(subtle(' · '), part(l[metrics.state] || l.unknown, metrics.state === 'idle' ? 32 : 33));
    }
    return row;
  };

  let main = buildMain(maxW >= 72, maxW >= 62);
  if (displayWidth(plain(main)) > maxW) main = buildMain(false, true);
  if (displayWidth(plain(main)) > maxW) main = buildMain(false, false);

  const lines = [paint(main)];

  // Quota row(s) — 5h first, then weekly
  const known = {
    'gemini-5h': ['gemini', 'Gemini', '5h', 36],
    'gemini-weekly': ['gemini', 'Gemini', l.week, 36],
    'gemini-argon-wtu-weekly': ['gemini-argon', 'Argon', l.week, 34],
    '3p-5h': ['3p', 'Claude', '5h', 33],
    '3p-weekly': ['3p', 'Claude', l.week, 33],
  };

  const groups = new Map();
  for (const q of metrics.quotas || []) {
    const map = known[q.bucketId];
    const [id, name, win, code] = map || [q.id, q.id, null, 36];
    const key = (map ? 'family:' : 'bucket:') + id;
    if (!groups.has(key)) groups.set(key, { id, name, code, known: Boolean(map), windows: [] });
    groups.get(key).windows.push({ ...q, window: win });
  }

  const targetGroup = quotaGroupForModel(metrics.modelId || metrics.model);
  const sorted = [...groups.values()].sort(
    (a, b) => (b.id === targetGroup ? 1 : 0) - (a.id === targetGroup ? 1 : 0) || a.name.localeCompare(b.name)
  );

  if (!sorted.length) {
    lines.push(paint([subtle(`${l.quota} --`)]));
  } else {
    for (const grp of sorted.slice(0, 3)) {
      const row = [part(`${grp.name.padEnd(7)} `, grp.code, true), subtle(`${l.left} `)];
      const wins = [...grp.windows].sort((a, b) => (a.window === '5h' ? -1 : 1) - (b.window === '5h' ? -1 : 1));
      wins.forEach((q, idx) => {
        if (idx > 0) row.push(subtle(' │ '));
        if (q.window) row.push(part(`${q.window} `));
        const code = q.remaining === null ? 39 : q.remaining >= 70 ? 32 : q.remaining >= 30 ? 33 : 31;
        row.push(part(q.disabled ? l.disabled : percentage(q.remaining), code, true));
        const eta = q.disabled ? null : countdown(q, now);
        if (eta && maxW >= 68) row.push(subtle(` ↻${eta}`));
      });
      lines.push(paint(row));
    }
  }

  if (details) {
    const det = [
      metrics.model || 'Antigravity',
      `${l.capacity} ${compact(metrics.context.capacity)}`,
      `${l.input} ${compact(metrics.inputTokens)}`,
      `${l.output} ${compact(metrics.outputTokens)}`,
    ];
    if (metrics.subagents?.length) det.push(`${l.subagents} ${metrics.subagents.length}`);
    lines.push(paint([subtle(det.join(' · '))]));
  }

  return lines.join('\n');
}
