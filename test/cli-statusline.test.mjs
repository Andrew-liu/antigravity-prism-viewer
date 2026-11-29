import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { normalize } from '../cli/metrics.mjs';
import { render } from '../cli/render.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const STATUSLINE_BIN = path.join(ROOT, 'cli', 'statusline.mjs');

test('agy CLI statusline renders fixed Token -> Cache -> Context -> 5h Quota order across zh-CN / zh-TW / en', () => {
  const sample = {
    version: '1.5.9',
    model: { id: 'claude-opus-4.6-thinking', display_name: 'Claude Opus 4.6 (Thinking)' },
    agent_state: 'working',
    terminal_width: 96,
    context_window: {
      used_percentage: 45,
      context_window_size: 200000,
      current_usage: { input_tokens: 2000, output_tokens: 1000, cache_read_input_tokens: 48000 },
    },
    quota: {
      '3p-5h': { remaining_fraction: 0.82, reset_in_seconds: 7200 },
      '3p-weekly': { remaining_fraction: 0.91, reset_in_seconds: 172800 },
    },
  };
  const m = normalize(sample);
  assert.equal(m.context.usedPercentage, 45);
  assert.equal(m.cacheRate.percentage, 96);

  const zhCn = render(m, { language: 'zh-CN', color: false, width: 100, details: true });
  const iTok = zhCn.indexOf('Token');
  const iCache = zhCn.indexOf('缓存');
  const iCtx = zhCn.indexOf('上下文');
  const iQuota = zhCn.indexOf('5h');
  assert.ok(iTok >= 0 && iCache > iTok && iCtx > iCache && iQuota > iCtx, `Unexpected zh-CN order:\n${zhCn}`);

  const zhTw = render(m, { language: 'zh-TW', color: false, width: 100 });
  assert.ok(zhTw.includes('快取') && zhTw.includes('剩餘'), `Expected zh-TW labels:\n${zhTw}`);

  const en = render(m, { language: 'en', color: false, width: 100, details: true });
  assert.equal(/[\u4E00-\u9FFF]/.test(en), false, `English CLI statusline must contain 0 CJK chars:\n${en}`);
  assert.ok(en.indexOf('Tok') < en.indexOf('Cache') && en.indexOf('Cache') < en.indexOf('Ctx'));
});

test('agy CLI statusline CLI supports --preview, --json, and stdin JSON cleanly', () => {
  const previewOut = execFileSync(process.execPath, [STATUSLINE_BIN, '--preview', '--language', 'zh-CN', '--no-color'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.ok(previewOut.includes('Token') && previewOut.includes('缓存') && previewOut.includes('上下文') && previewOut.includes('5h'));

  const jsonOut = execFileSync(process.execPath, [STATUSLINE_BIN, '--preview', '--json'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const parsed = JSON.parse(jsonOut);
  assert.equal(parsed.context.usedPercentage, 42.5);

  const stdinPayload = JSON.stringify({
    model: { id: 'gemini-3-pro', display_name: 'Gemini 3 Pro' },
    context_window: { used_percentage: 20, context_window_size: 1000000, current_usage: { input_tokens: 500, output_tokens: 200, cache_read_input_tokens: 4500 } },
    quota: { 'gemini-5h': { remaining_fraction: 0.95, reset_in_seconds: 3600 } },
  });
  const stdinOut = execFileSync(process.execPath, [STATUSLINE_BIN, '--language', 'en', '--no-color'], {
    input: stdinPayload,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.ok(stdinOut.includes('Tok') && stdinOut.includes('Cache 90%') && stdinOut.includes('Ctx 20%') && stdinOut.includes('Gemini'));
});
