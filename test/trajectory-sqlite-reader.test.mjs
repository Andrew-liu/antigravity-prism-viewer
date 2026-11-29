import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  decodeFields,
  firstField,
  nestedFields,
  fieldString,
  protobufTimestampToMs,
} from '../src/daemon/protobuf-lite.mjs';
import {
  isSqliteAvailable,
  readConversationDb,
  buildRequestEventsFromDb,
  scanAllConversationRequests,
  clearTrajectorySqliteCache,
} from '../src/daemon/trajectory-sqlite-reader.mjs';

const require = createRequire(import.meta.url);

function encodeVarint(num) {
  let n = BigInt(num);
  if (n < 0n) n = BigInt.asUintN(64, n);
  const out = [];
  while (n >= 0x80n) {
    out.push(Number((n & 0x7fn) | 0x80n));
    n >>= 7n;
  }
  out.push(Number(n));
  return Buffer.from(out);
}

function pbVarint(fieldNum, value) {
  return Buffer.concat([encodeVarint((fieldNum << 3) | 0), encodeVarint(value)]);
}

function pbBytes(fieldNum, buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf), 'utf8');
  return Buffer.concat([encodeVarint((fieldNum << 3) | 2), encodeVarint(b.length), b]);
}

function pbTimestamp(ms) {
  const secs = Math.floor(ms / 1000);
  const nanos = Math.round((ms - secs * 1000) * 1e6);
  return Buffer.concat([pbVarint(1, secs), pbVarint(2, nanos)]);
}

function buildMockGenBlob({
  modelName = 'Claude Opus 4.6 (Thinking)',
  inputTokens = 12000,
  cacheReadTokens = 38000,
  outputTokens = 1400,
  thinkingTokens = 400,
  ttftMs = 850,
  streamingMs = 4200,
  requestId = 'req-1',
  stepIndex = 2,
  error = '',
  contextUsed = 50000,
  contextMax = 200000,
} = {}) {
  const usage = Buffer.concat([
    pbVarint(2, inputTokens),
    pbVarint(3, outputTokens),
    pbVarint(5, cacheReadTokens),
    pbVarint(9, thinkingTokens),
    pbVarint(10, Math.max(0, outputTokens - thinkingTokens)),
  ]);
  const group1 = Buffer.concat([pbBytes(1, 'System & Tools'), pbVarint(4, 14000)]);
  const group2 = Buffer.concat([pbBytes(1, 'Conversation'), pbVarint(4, Math.max(0, contextUsed - 14000))]);
  const breakdown = Buffer.concat([pbBytes(1, group1), pbBytes(1, group2)]);
  const ctxMsg = Buffer.concat([pbVarint(1, contextUsed), pbBytes(3, breakdown), pbVarint(4, contextMax)]);
  const startMsg = pbBytes(10, ctxMsg);
  const reqIdEntry = Buffer.concat([pbBytes(1, 'request_id'), pbBytes(2, requestId)]);

  const chat = Buffer.concat([
    pbVarint(3, 1026),
    pbBytes(4, usage),
    pbBytes(9, startMsg),
    pbBytes(11, pbTimestamp(ttftMs)),
    pbBytes(12, pbTimestamp(streamingMs)),
    pbBytes(20, reqIdEntry),
    pbBytes(21, modelName),
  ]);

  const parts = [pbBytes(1, chat), pbVarint(2, stepIndex), pbBytes(4, 'exec-1')];
  if (error) parts.push(pbBytes(5, error));
  return Buffer.concat(parts);
}

test('protobuf-lite decodes varints, nested messages, strings, and timestamps accurately', () => {
  const tsMs = 1_760_000_123_456;
  const inner = Buffer.concat([pbBytes(1, 'hello'), pbVarint(2, 42)]);
  const outer = Buffer.concat([pbBytes(1, inner), pbBytes(2, pbTimestamp(tsMs))]);
  const map = decodeFields(outer);
  assert.equal(fieldString(nestedFields(map, 1), 1), 'hello');
  assert.equal(firstField(nestedFields(map, 1), 2), 42);
  assert.equal(Math.round(protobufTimestampToMs(firstField(map, 2))), tsMs);
});

test('trajectory-sqlite-reader reads desktop and cli conversations/*.db strictly read-only', () => {
  assert.equal(isSqliteAvailable(), true, 'Node >= 22.13 built-in node:sqlite must be available');
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite') || require('node:sqlite');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-traj-ro-'));
  try {
    const desktopDir = path.join(tmpRoot, 'antigravity');
    const cliDir = path.join(tmpRoot, 'antigravity-cli');
    fs.mkdirSync(path.join(desktopDir, 'conversations'), { recursive: true });
    fs.mkdirSync(path.join(cliDir, 'conversations'), { recursive: true });

    const nowMs = Date.now() - 60_000;
    const deskDbPath = path.join(desktopDir, 'conversations', 'conv-desk-1.db');
    const deskDb = new DatabaseSync(deskDbPath);
    deskDb.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);');
    deskDb.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);');
    deskDb
      .prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)')
      .run(0, buildMockGenBlob({ requestId: 'desk-req-1', stepIndex: 1, inputTokens: 8000, cacheReadTokens: 32000, outputTokens: 1200 }));
    deskDb
      .prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)')
      .run(1, 5, 3, pbBytes(1, pbTimestamp(nowMs)), null);
    deskDb.close();

    const cliDbPath = path.join(cliDir, 'conversations', 'conv-cli-1.db');
    const cliDb = new DatabaseSync(cliDbPath);
    cliDb.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);');
    cliDb.exec('CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);');
    cliDb
      .prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)')
      .run(0, buildMockGenBlob({ modelName: 'Gemini 3.1 Pro (High)', requestId: 'cli-req-1', stepIndex: 1, inputTokens: 6000, cacheReadTokens: 24000, outputTokens: 900 }));
    cliDb
      .prepare('INSERT INTO steps (idx, step_type, status, metadata, step_payload) VALUES (?, ?, ?, ?, ?)')
      .run(1, 5, 3, pbBytes(1, pbTimestamp(nowMs + 5000)), null);
    cliDb.close();

    clearTrajectorySqliteCache();
    const parsed = readConversationDb(desktopDir, 'conv-desk-1');
    assert.ok(parsed);
    assert.equal(parsed.generations.length, 1);
    assert.equal(parsed.generations[0].modelName, 'Claude Opus 4.6 (Thinking)');
    assert.equal(parsed.latestContext.maxTokens, 200000);
    assert.equal(parsed.latestContext.categories.length, 2);

    const events = buildRequestEventsFromDb(parsed, 'conv-desk-1', 'desktop');
    assert.equal(events.length, 1);
    assert.equal(events[0].cacheHitPercent, 80);
    assert.ok(events[0].tps > 200);
    assert.ok(events[0].costUsd > 0);

    const scan = scanAllConversationRequests({ appDataDir: desktopDir, cliDataDir: cliDir, force: true });
    assert.equal(scan.scannedDbCount, 2);
    assert.equal(scan.requests.length, 2);
    assert.deepEqual(
      scan.requests.map((r) => r.source).sort(),
      ['cli', 'desktop']
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
