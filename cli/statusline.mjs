#!/usr/bin/env node
// Antigravity Prism Viewer — agy CLI Statusline Entrypoint (zero dependencies)
// Reads official Antigravity CLI statusLine JSON from stdin. No network or harness writes.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalize } from './metrics.mjs';
import { render } from './render.mjs';

const MAX_INPUT_BYTES = 256 * 1024;
const HELP = `Antigravity Prism Viewer — agy CLI Statusline (Node.js 22+)
Reads the official statusLine JSON from stdin. Pure read-only UI display.
  --preview                 Render synthetic Gemini/Claude statusline preview
  --language en|zh-CN|zh-TW Override display language
  --width 20..500           Override terminal width
  --details                 Include model, capacity, and input/output breakdown
  --no-color                Disable ANSI colors
  --json                    Print normalized JSON metrics
  --help                    Show this help
`;

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (['--preview', '--details', '--json', '--help', '--no-color'].includes(arg)) {
      opts[arg.slice(2)] = true;
    } else if (arg === '--language') {
      const v = argv[++i];
      if (!['en', 'zh-CN', 'zh-TW'].includes(v)) throw new Error('Invalid --language');
      opts.language = v;
    } else if (arg === '--width') {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 20 || n > 500) throw new Error('Invalid --width');
      opts.width = n;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return opts;
}

function readSharedLanguage() {
  const candidates = [
    path.join(os.homedir(), '.gemini', 'config', 'plugins', 'obsidian-prism', 'config.json'),
    path.join(os.homedir(), '.gemini', 'config', 'plugins', 'antigravity-prism-viewer', 'config.json'),
  ];
  for (const p of candidates) {
    try {
      const cfg = JSON.parse(fs.readFileSync(p, 'utf8'));
      const raw = String(cfg?.language || '').trim();
      if (['zh-CN', 'zh-TW', 'en'].includes(raw)) return raw;
    } catch {}
  }
  const envLang = String(process.env.LANG || process.env.LC_ALL || '').toLowerCase();
  if (envLang.includes('zh_tw') || envLang.includes('zh_hk')) return 'zh-TW';
  if (envLang.includes('zh')) return 'zh-CN';
  return 'en';
}

async function readStdinJson() {
  let total = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    total += chunk.length;
    if (total > MAX_INPUT_BYTES) throw new Error('Oversized stdin');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, ''));
}

function buildPreviewPayload() {
  return {
    version: '1.5.9',
    model: { id: 'claude-opus-4.6-thinking', display_name: 'Claude Opus 4.6 (Thinking)', effort: 'high' },
    agent_state: 'working',
    terminal_width: 96,
    context_window: {
      used_percentage: 42.5,
      context_window_size: 200000,
      current_usage: { input_tokens: 1800, output_tokens: 950, cache_read_input_tokens: 46200, cache_creation_input_tokens: 0 },
    },
    quota: {
      '3p-5h': { remaining_fraction: 0.78, reset_in_seconds: 9300 },
      '3p-weekly': { remaining_fraction: 0.86, reset_in_seconds: 345600 },
      'gemini-5h': { remaining_fraction: 0.92, reset_in_seconds: 12000 },
    },
  };
}

try {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write(HELP);
  } else {
    const raw = opts.preview ? buildPreviewPayload() : await readStdinJson();
    const metrics = normalize(raw);
    const language = opts.language || readSharedLanguage();
    const output = opts.json
      ? JSON.stringify(metrics)
      : render(metrics, {
          language,
          width: opts.width || metrics.width,
          details: Boolean(opts.details),
          color: !opts['no-color'] && !Object.prototype.hasOwnProperty.call(process.env, 'NO_COLOR') && process.env.TERM !== 'dumb',
        });
    process.stdout.write(`${output}\n`);
  }
} catch {
  process.stdout.write('Antigravity Prism Viewer: --\n');
  process.exitCode = 1;
}
