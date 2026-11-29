import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const usageCore = require('../usage-core.js');

test('formatCompactTokens matches expected units and rounding', () => {
  assert.equal(usageCore.formatCompactTokens(0), '0');
  assert.equal(usageCore.formatCompactTokens(949), '949');
  assert.equal(usageCore.formatCompactTokens(1540), '1.5k');
  assert.equal(usageCore.formatCompactTokens(999990), '1M');
  assert.equal(usageCore.formatCompactTokens(647800000), '647.8M');
  assert.equal(usageCore.formatCompactTokens(2500000000), '2.5B');
});

test('formatHomeHour formats AM/PM in zh and en', () => {
  assert.equal(usageCore.formatHomeHour(0, true), '上午 12 点');
  assert.equal(usageCore.formatHomeHour(12, true), '下午 12 点');
  assert.equal(usageCore.formatHomeHour(15, true), '下午 3 点');
  assert.equal(usageCore.formatHomeHour(0, false), '12 AM');
  assert.equal(usageCore.formatHomeHour(14, false), '2 PM');
});

test('analyzeTrajectoryForUsage extracts calls, days, hours, models, and retryInfos fallback', () => {
  const t0 = Math.floor(new Date(2026, 10, 10, 14, 15, 0).getTime() / 1000);
  const t1 = Math.floor(new Date(2026, 10, 11, 9, 30, 0).getTime() / 1000);
  const traj = {
    trajectory: {
      steps: [
        { metadata: { createdAt: { seconds: String(t0), nanos: 0 } } },
        { metadata: { createdAt: { seconds: String(t1), nanos: 0 } } },
      ],
      generatorMetadata: [
        {
          stepIndices: [0],
          metadata: {
            value: {
              modelDisplayName: 'Gemini 4 Argon (High)',
              usage: { inputTokens: '1000', cacheReadTokens: '4000', outputTokens: '500' },
            },
          },
        },
        {
          stepIndices: [1],
          metadata: {
            value: {
              responseModel: 'claude-opus-5.5',
              retryInfos: [
                { usage: { inputTokens: '100', outputTokens: '10' } },
                { usage: { inputTokens: '2000', cacheReadTokens: '8000', cacheWriteTokens: '500', outputTokens: '1000' } },
              ],
            },
          },
        },
      ],
    },
  };
  const rec = usageCore.analyzeTrajectoryForUsage(traj, { stepCount: 2, lastModifiedTime: { seconds: String(t1) } }, 'c1');
  assert.equal(rec.cascadeId, 'c1');
  assert.equal(rec.subagent, false);
  assert.equal(rec.calls, 2);
  assert.equal(rec.days['2026-11-10'].total, 5500);
  assert.equal(rec.days['2026-11-10'].hours[14], 1);
  assert.equal(rec.days['2026-11-11'].total, 11500);
  assert.equal(rec.days['2026-11-11'].hours[9], 1);
  assert.equal(rec.days['2026-11-11'].models['claude-opus-5.5'].total, 11500);
});

test('aggregateUsageRollup excludes subagents from sessions, filters ranges, and picks book yardstick', () => {
  const now = new Date(2026, 10, 14, 12, 0, 0);
  const dToday = usageCore.homeDayKey(now);
  const d10 = usageCore.homeDayKey(new Date(2026, 10, 4, 12, 0, 0));
  const d45 = usageCore.homeDayKey(new Date(2026, 8, 25, 12, 0, 0));

  const records = [
    {
      cascadeId: 'main-1',
      subagent: false,
      days: {
        [dToday]: {
          calls: 3,
          input: 10000,
          output: 2000,
          cacheRead: 30000,
          cacheWrite: 0,
          total: 42000,
          hours: (() => { const a = new Array(24).fill(0); a[15] = 3; return a; })(),
          models: { 'Gemini 4 Argon': { input: 10000, output: 2000, cacheRead: 30000, cacheWrite: 0, total: 42000, calls: 3 } },
        },
        [d45]: {
          calls: 1,
          input: 5000,
          output: 1000,
          cacheRead: 0,
          cacheWrite: 0,
          total: 6000,
          hours: (() => { const a = new Array(24).fill(0); a[8] = 1; return a; })(),
          models: { 'Claude Opus': { input: 5000, output: 1000, cacheRead: 0, cacheWrite: 0, total: 6000, calls: 1 } },
        },
      },
    },
    {
      cascadeId: 'sub-1',
      subagent: true,
      days: {
        [d10]: {
          calls: 2,
          input: 8000,
          output: 2000,
          cacheRead: 0,
          cacheWrite: 0,
          total: 10000,
          hours: (() => { const a = new Array(24).fill(0); a[15] = 2; return a; })(),
          models: { 'Gemini 4 Argon': { input: 8000, output: 2000, cacheRead: 0, cacheWrite: 0, total: 10000, calls: 2 } },
        },
      },
    },
  ];

  const all = usageCore.aggregateUsageRollup(records, 'all', 0.0, true, now);
  assert.equal(all.sessions, 1); // sub-1 excluded!
  assert.equal(all.calls, 6);
  assert.equal(all.tokens, 58000);
  assert.equal(all.activeDays, 3);
  assert.equal(all.peakHour, '下午 3 点');
  assert.equal(all.model, 'Gemini 4 Argon');
  assert.match(all.funBook, /《道德经》/);

  const seven = usageCore.aggregateUsageRollup(records, '7d', 0.0, true, now);
  assert.equal(seven.sessions, 1);
  assert.equal(seven.calls, 3);
  assert.equal(seven.tokens, 42000);
  assert.equal(seven.activeDays, 1);

  const thirty = usageCore.aggregateUsageRollup(records, '30d', 0.0, false, now);
  assert.equal(thirty.tokens, 52000);
  assert.equal(thirty.activeDays, 2);
});

test('homeHeatGrid produces Sunday-aligned 26+ week cells with levels 0..5', () => {
  const now = new Date(2026, 10, 14, 12, 0, 0); // Saturday
  const dToday = usageCore.homeDayKey(now);
  const dPrev = usageCore.homeDayKey(new Date(2026, 10, 13, 12, 0, 0));
  const grid = usageCore.homeHeatGrid({ [dToday]: 10000, [dPrev]: 1500 }, now);
  assert.ok(grid.cells.length >= 26 * 7);
  assert.equal(grid.cells[0].date.length, 10);
  const last = grid.cells[grid.cells.length - 1];
  assert.equal(last.date, dToday);
  assert.equal(last.level, 5);
  const prevCell = grid.cells.find((c) => c.date === dPrev);
  assert.equal(prevCell.level, 1);
});

test('homeChartTicks never produce overlapping labels', () => {
  const widths = new Array(30).fill(42);
  const ticks = usageCore.homeChartTicks(widths, 420, 8, 2);
  assert.ok(ticks.length >= 1);
  assert.equal(ticks[ticks.length - 1].index, 29);
  for (let i = 1; i < ticks.length; i++) {
    assert.ok(ticks[i - 1].left + widths[ticks[i - 1].index] + 8 <= ticks[i].left);
  }
});

test('analyzeTrajectoryForUsage metadata-only span interpolation & mergeUsageRecordDelta O(delta) accumulation', () => {
  const cSec = Math.floor(new Date(2026, 10, 10, 10, 0, 0).getTime() / 1000);
  const mSec = Math.floor(new Date(2026, 10, 12, 16, 0, 0).getTime() / 1000);
  const sum1 = { stepCount: 100, createdTime: { seconds: cSec }, lastModifiedTime: { seconds: mSec } };
  const base = usageCore.analyzeTrajectoryForUsage(
    {
      numTotalSteps: 100,
      numTotalGeneratorMetadata: 2,
      trajectory: {
        cascadeId: 'conv-inc',
        steps: [],
        generatorMetadata: [
          { stepIndices: [5], metadata: { value: { modelDisplayName: 'Gemini 4 Carbon', usage: { inputTokens: 1000, outputTokens: 200 } } } },
          { stepIndices: [95], metadata: { value: { modelDisplayName: 'Gemini 4 Carbon', usage: { inputTokens: 2000, outputTokens: 300 } } } },
        ],
      },
    },
    sum1,
    'conv-inc'
  );
  assert.equal(base.gmCount, 2);
  assert.equal(base.calls, 2);

  const mSec2 = Math.floor(new Date(2026, 10, 12, 17, 0, 0).getTime() / 1000);
  const delta = usageCore.analyzeTrajectoryForUsage(
    {
      numTotalSteps: 110,
      numTotalGeneratorMetadata: 3,
      trajectory: {
        cascadeId: 'conv-inc',
        steps: [],
        generatorMetadata: [
          { stepIndices: [108], metadata: { value: { modelDisplayName: 'Gemini 4 Carbon', usage: { inputTokens: 500, outputTokens: 100 } } } },
        ],
      },
    },
    { stepCount: 110, createdTime: { seconds: mSec2 }, lastModifiedTime: { seconds: mSec2 } },
    'conv-inc'
  );
  const merged = usageCore.mergeUsageRecordDelta(base, delta, {
    cascadeId: 'conv-inc',
    stepCount: 110,
    lastModifiedSec: mSec2,
    gmCount: 3,
    subagent: false,
  });
  assert.equal(merged.gmCount, 3);
  assert.equal(merged.stepCount, 110);
  assert.equal(merged.calls, 3);
  const rollup = usageCore.aggregateUsageRollup([merged], 'all', 0, true, new Date(2026, 10, 14, 12, 0, 0));
  assert.equal(rollup.tokens, 4100);
  assert.equal(rollup.calls, 3);
});

test('v0.9.1 chatModel parsing, Swarm subagent token split, cacheHitRate, and workspace filtering with parent inheritance', () => {
  const isoDay = '2026-11-15T10:30:00.000Z';
  const mainRec = usageCore.analyzeTrajectoryForUsage(
    {
      trajectory: {
        steps: [{ metadata: { createdAt: isoDay } }],
        generatorMetadata: [
          {
            stepIndices: [0],
            chatModel: {
              modelDisplayName: 'Gemini 4 Carbon (High)',
              usage: { inputTokens: 2000, cacheReadTokens: 18000, cacheWriteTokens: 0, outputTokens: 1000 },
            },
          },
        ],
      },
    },
    {
      stepCount: 1,
      lastModifiedTime: isoDay,
      workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c%3A/projects/obsidian-prism/' }],
    },
    'conv-main'
  );
  assert.equal(mainRec.workspace, 'obsidian-prism');
  assert.equal(mainRec.subagent, false);
  assert.equal(mainRec.calls, 1);

  const subRec = usageCore.analyzeTrajectoryForUsage(
    {
      trajectory: {
        steps: [{ metadata: { createdAt: isoDay } }],
        generatorMetadata: [
          {
            stepIndices: [0],
            chatModel: {
              modelDisplayName: 'Gemini 4 Hydrogen (High)',
              usage: { inputTokens: 5000, cacheReadTokens: 15000, cacheWriteTokens: 0, outputTokens: 2000 },
            },
          },
        ],
      },
    },
    {
      stepCount: 1,
      lastModifiedTime: isoDay,
      trajectoryMetadata: { parentConversationId: 'conv-main', nestingDepth: 1 },
    },
    'conv-sub-1'
  );
  assert.equal(subRec.subagent, true);
  assert.equal(subRec.parentId, 'conv-main');
  assert.equal(subRec.workspace, ''); // subagent summary lacks workspace, should inherit from parentId during rollup

  const otherWsRec = usageCore.analyzeTrajectoryForUsage(
    {
      trajectory: {
        steps: [{ metadata: { createdAt: isoDay } }],
        generatorMetadata: [
          {
            stepIndices: [0],
            chatModel: {
              modelDisplayName: 'Claude Opus 4.6',
              usage: { inputTokens: 4000, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 1000 },
            },
          },
        ],
      },
    },
    {
      stepCount: 1,
      lastModifiedTime: isoDay,
      workspaceUri: 'file:///Users/dev/another-repo',
    },
    'conv-other'
  );
  assert.equal(otherWsRec.workspace, 'another-repo');

  const now = new Date('2026-11-16T12:00:00.000Z');
  const fullRollup = usageCore.aggregateUsageRollup([mainRec, subRec, otherWsRec], 'all', 0, 'zh-CN', now);
  assert.equal(fullRollup.sessions, 2);
  assert.equal(fullRollup.subagentSessions, 1);
  assert.equal(fullRollup.mainTokens, 21000 + 5000);
  assert.equal(fullRollup.subagentTokens, 22000);
  assert.equal(fullRollup.tokens, 48000);
  // Total input = (2000+18000) + (5000+15000) + 4000 = 44000, cacheRead = 33000 -> 0.75
  assert.ok(Math.abs(fullRollup.cacheHitRate - 0.75) < 1e-6);
  assert.equal(fullRollup.workspaces.length, 2);
  assert.equal(fullRollup.workspaces[0].id, 'obsidian-prism');
  assert.equal(fullRollup.workspaces[0].tokens, 43000); // includes inherited subagent!

  // Filtered by obsidian-prism workspace
  const wsRollup = usageCore.aggregateUsageRollup([mainRec, subRec, otherWsRec], 'all', 0, 'zh-CN', now, {
    workspace: 'obsidian-prism',
  });
  assert.equal(wsRollup.sessions, 1);
  assert.equal(wsRollup.subagentSessions, 1);
  assert.equal(wsRollup.tokens, 43000);
  assert.equal(wsRollup.subagentTokens, 22000);
});

test('v0.9.1 quota helpers: Argon weekly pool matching, linear depletion forecast, and multi-language pace status', () => {
  const nowMs = Date.parse('2026-11-18T06:00:00.000Z');
  const groups = [
    {
      id: 'gemini',
      name: 'Gemini',
      windows: {
        '5h': { available: true, id: 'gemini-5h', remaining: 0.72, resetAt: new Date(nowMs + 2.5 * 3600 * 1000).toISOString() },
        weekly: { available: true, id: 'gemini-weekly', remaining: 0.84, resetAt: new Date(nowMs + 4 * 86400 * 1000).toISOString() },
      },
    },
    {
      id: 'gemini-argon-wtu',
      name: 'Gemini (Argon)',
      windows: {
        '5h': { available: false },
        weekly: { available: true, id: 'gemini-argon-wtu-weekly', remaining: 0.2, resetAt: new Date(nowMs + 5 * 86400 * 1000).toISOString() },
      },
    },
    {
      id: 'claude',
      name: 'Claude / GPT',
      windows: {
        '5h': { available: true, id: 'claude-5h', remaining: 0.9, resetAt: new Date(nowMs + 4 * 3600 * 1000).toISOString() },
        weekly: { available: true, id: 'claude-weekly', remaining: 0.92, resetAt: new Date(nowMs + 6 * 86400 * 1000).toISOString() },
      },
    },
  ];

  assert.equal(usageCore.chooseQuotaGroup(groups, 'Gemini 4 Argon (High)').id, 'gemini-argon-wtu');
  assert.equal(usageCore.chooseQuotaGroup(groups, 'Gemini 4 Carbon (High)').id, 'gemini');
  assert.equal(usageCore.chooseQuotaGroup(groups, 'Claude Sonnet 4.6').id, 'claude');
  assert.equal(usageCore.chooseQuotaGroup(groups, 'Gemini 4 Carbon', 'claude').id, 'claude');

  // Gemini 5h: 2.5h elapsed, 28% used -> projected another 28% drop -> endRemaining ~ 0.44, status 'ok'
  const fcOk = usageCore.quotaForecast(groups[0].windows['5h'], '5h', nowMs);
  assert.equal(fcOk.status, 'ok');
  assert.equal(fcOk.willExhaust, false);
  assert.ok(Math.abs(fcOk.endRemaining - 0.44) < 0.01);
  assert.ok(Math.abs(fcOk.forecastDrop - 0.28) < 0.01);

  // Argon weekly: 2 days elapsed out of 7, 80% already burned (remaining 0.20) -> will exhaust well before 5 days reset!
  const fcExhaust = usageCore.quotaForecast(groups[1].windows.weekly, 'weekly', nowMs);
  assert.equal(fcExhaust.status, 'exhaust');
  assert.equal(fcExhaust.willExhaust, true);
  assert.equal(fcExhaust.endRemaining, 0);
  assert.ok(Math.abs(fcExhaust.forecastDrop - 0.2) < 0.01);

  const paceZh = usageCore.groupQuotaPace(groups[1], 'zh-CN', nowMs);
  assert.equal(paceZh.status, 'exhaust');
  assert.equal(paceZh.label, '提前耗尽');
  assert.match(paceZh.detail, /预计 .*后耗尽/);

  const paceEn = usageCore.groupQuotaPace(groups[0], 'en', nowMs);
  assert.equal(paceEn.status, 'ok');
  assert.equal(paceEn.label, 'On track');
});

test('v0.9.1 telemetry sidecar isolation & selectServerByCdpLineage multi-instance matching', async () => {
  const { platformPaths } = await import('../vendor/pulse-dashboard/compat/platform.mjs');
  const { selectServerByCdpLineage, extractHubPort } = await import('../vendor/pulse-dashboard/sidecars/panel/discovery.mjs');

  const defaultPaths = platformPaths();
  assert.ok(
    defaultPaths.data.includes('obsidian-prism'),
    `Default telemetry data dir must be isolated under obsidian-prism, got ${defaultPaths.data}`
  );
  assert.equal(
    defaultPaths.data.includes('antigravity-pulse'),
    false,
    'Must never collide with external antigravity-pulse data lock directory'
  );

  // Simulate two Antigravity Electron instances (PID 1000 on CDP 9222 -> child language_server 1050; PID 2000 on CDP 9223 -> child helper 2010 -> language_server 2050)
  const allRows = [
    { ProcessId: 1000, ParentProcessId: 100, Name: 'Antigravity.exe', CommandLine: 'Antigravity.exe --remote-debugging-port=9222' },
    { ProcessId: 1050, ParentProcessId: 1000, Name: 'language_server.exe', CommandLine: 'language_server.exe --standalone --hub-port 51111' },
    { ProcessId: 2000, ParentProcessId: 100, Name: 'Antigravity.exe', CommandLine: 'Antigravity.exe --remote-debugging-port=9223' },
    { ProcessId: 2010, ParentProcessId: 2000, Name: 'Antigravity.exe', CommandLine: 'Antigravity.exe --type=utility' },
    { ProcessId: 2050, ParentProcessId: 2010, Name: 'language_server.exe', CommandLine: 'language_server.exe --standalone --hub-port=52222' },
  ];
  const candidates = [allRows[1], allRows[4]];
  const portOwners = new Map([
    [9222, new Set([1000])],
    [9223, new Set([2000])],
  ]);

  const matched9223 = selectServerByCdpLineage(candidates, allRows, portOwners, 9223);
  assert.equal(matched9223.length, 1);
  assert.equal(matched9223[0].ProcessId, 2050);
  assert.equal(extractHubPort(matched9223[0].CommandLine), 52222);

  const matched9222 = selectServerByCdpLineage(candidates, allRows, portOwners, 9222);
  assert.equal(matched9222.length, 1);
  assert.equal(matched9222[0].ProcessId, 1050);
  assert.equal(extractHubPort(matched9222[0].CommandLine), 51111);
});

test('UX-4 & UX-9 Effort Slider off-mode trigger tint cleanup and 5-language title resolution', async () => {
  const sliderCoexist = (await import('../vendor/effort-slider/slider-coexist.js')).default || (await import('../vendor/effort-slider/slider-coexist.js'));
  const upstreamSlider = (await import('../vendor/effort-slider/upstream-client.js')).default || (await import('../vendor/effort-slider/upstream-client.js'));

  // Minimal DOM mock for slider-coexist off-mode cleanup
  const stylesById = new Map();
  const effortSpan = {
    style: { color: 'rgb(245, 158, 11)', opacity: '1', fontWeight: '600' },
    attrs: new Map([['data-ces-part', 'trigger-effort']]),
    removeAttribute(k) {
      this.attrs.delete(k);
    },
  };
  const enhancedPanel = {
    classes: new Set(['ces-ag-panel-enhanced']),
    classList: {
      remove(c) {
        enhancedPanel.classes.delete(c);
      },
    },
  };
  const mockDoc = {
    documentElement: {
      langAttr: 'en',
      getAttribute(k) {
        return k === 'data-ag-cs-lang' ? this.langAttr : null;
      },
      appendChild(el) {
        if (el.id) stylesById.set(el.id, el);
      },
    },
    head: {
      appendChild(el) {
        if (el.id) stylesById.set(el.id, el);
      },
    },
    body: {},
    createElement(tag) {
      return {
        tagName: tag.toUpperCase(),
        id: '',
        textContent: '',
        remove() {
          if (this.id) stylesById.delete(this.id);
        },
      };
    },
    getElementById(id) {
      return stylesById.get(id) || null;
    },
    querySelectorAll(sel) {
      if (sel.includes('trigger-effort')) return [effortSpan];
      if (sel === '.ces-ag-panel-enhanced') return [enhancedPanel];
      return [];
    },
  };
  const mockWin = { document: mockDoc };
  const ctl = sliderCoexist.createEffortSliderController({ window: mockWin, document: mockDoc });

  ctl.sync({ effortSliderModule: 'off' });
  assert.equal(effortSpan.style.color, '', 'Off mode must strip inline trigger effort color');
  assert.equal(effortSpan.style.fontWeight, '', 'Off mode must strip inline trigger effort fontWeight');
  assert.equal(effortSpan.attrs.has('data-ces-part'), false, 'Off mode must remove data-ces-part="trigger-effort"');
  assert.equal(enhancedPanel.classes.has('ces-ag-panel-enhanced'), false, 'Off mode must strip .ces-ag-panel-enhanced');
  const hideCss = stylesById.get('ag-prism-effort-slider-hide')?.textContent || '';
  assert.ok(hideCss.includes('.ces-ag-section') && hideCss.includes('trigger-effort'), 'Hide CSS must cover .ces-ag-section and trigger-effort');

  // Verify upstream mountCodexEffortSlider localizes aria-label to English / Japanese via data-ag-cs-lang
  const makeNode = (tag) => {
    const attrs = new Map();
    const children = [];
    const styleObj = {
      setProperty(k, v) {
        styleObj[k] = v;
      },
      removeProperty(k) {
        delete styleObj[k];
      },
      getPropertyValue(k) {
        return styleObj[k] || '';
      },
    };
    const clsSet = new Set();
    return {
      tagName: tag.toUpperCase(),
      className: '',
      classList: {
        add: (...cs) => cs.forEach((c) => clsSet.add(c)),
        remove: (...cs) => cs.forEach((c) => clsSet.delete(c)),
        toggle: (c, f) => (f === undefined ? (clsSet.has(c) ? clsSet.delete(c) : clsSet.add(c)) : f ? clsSet.add(c) : clsSet.delete(c)),
        contains: (c) => clsSet.has(c),
      },
      innerHTML: '',
      style: styleObj,
      children,
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      removeAttribute: (k) => attrs.delete(k),
      appendChild: (c) => { children.push(c); return c; },
      removeChild: (c) => {
        const idx = children.indexOf(c);
        if (idx >= 0) children.splice(idx, 1);
      },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, width: 120, top: 0, height: 24 }),
    };
  };
  let curSliderLang = 'en';
  const sliderDoc = {
    documentElement: { getAttribute: (k) => (k === 'data-ag-cs-lang' ? curSliderLang : null) },
    head: makeNode('head'),
    getElementById: () => null,
    createElement: makeNode,
  };
  const hostBox = makeNode('div');
  const mountedEn = upstreamSlider.mountCodexEffortSlider({
    container: hostBox,
    document: sliderDoc,
    window: { document: sliderDoc },
    seat: { getLevels: () => ['low', 'medium', 'high'], getIndex: () => 1, setIndex() {} },
  });
  assert.equal(hostBox.children[0].getAttribute('aria-label'), 'Reasoning Effort');
  mountedEn.unmount();

  curSliderLang = 'ja';
  const hostBoxJa = makeNode('div');
  const mountedJa = upstreamSlider.mountCodexEffortSlider({
    container: hostBoxJa,
    document: sliderDoc,
    window: { document: sliderDoc },
    seat: { getLevels: () => ['low', 'medium', 'high'], getIndex: () => 1, setIndex() {} },
  });
  assert.equal(hostBoxJa.children[0].getAttribute('aria-label'), '推論レベル');
  mountedJa.unmount();
  ctl.destroy();
});

test('#209 Windows zero-PowerShell/zero-WMI discoverProcesses via native tasklist + netstat + loopback probe recovery', async () => {
  const { discoverProcesses, discoverWindowsPorts, parseTasklistCsv } = await import('../vendor/pulse-dashboard/sidecars/panel/discovery.mjs');

  const csvRows = parseTasklistCsv('"language_server_windows_x64.exe","113040","Console","1","120,000 K"\r\n"notepad.exe","999","Console","1","10,000 K"\r\n');
  assert.equal(csvRows.length, 2);
  assert.equal(csvRows[0].ProcessId, 113040);
  assert.equal(csvRows[0].Name, 'language_server_windows_x64.exe');

  // 1. Single instance with cdpPort=3014: runs ONLY native tasklist.exe + netstat.exe (strictly 0 PowerShell / 0 WMI!)
  const singleCalls = [];
  const singleRes = await discoverProcesses({
    platform: 'win32',
    cdpPort: 3014,
    run: async (bin, args) => {
      singleCalls.push({ bin, args });
      if (/tasklist/i.test(bin)) {
        return {
          stdout: '"language_server_windows_x64.exe","113040","Console","1","120,000 K"\r\n',
        };
      }
      if (/netstat/i.test(bin)) {
        return {
          stdout: '  TCP    127.0.0.1:5506         0.0.0.0:0              LISTENING       113040\r\n',
        };
      }
      return { stdout: '' };
    },
  });
  assert.equal(singleRes.length, 1);
  assert.equal(singleRes[0].ProcessId, 113040);
  assert.deepEqual(singleRes[0].Ports, [5506]);
  assert.equal(singleCalls.some((c) => /powershell|pwsh/i.test(c.bin)), false, 'Must NEVER invoke PowerShell');
  assert.ok(singleCalls.some((c) => /tasklist/i.test(c.bin)), 'Must use native tasklist.exe');
  assert.ok(singleCalls.some((c) => /netstat/i.test(c.bin)), 'Must use native netstat.exe');

  // 2. TUN / State-0 fallback: discoverWindowsPorts recovers expected port via bounded loopback probe (0 PowerShell / 0 Get-NetTCPConnection)
  const probedPorts = [];
  const portCalls = [];
  const recovered = await discoverWindowsPorts([2001], {
    expectedPorts: new Map([[2001, [6123]]]),
    run: async (bin, args) => {
      portCalls.push({ bin, args });
      return { stdout: '' };
    },
    probe: async (port) => {
      probedPorts.push(port);
      return port === 6123;
    },
  });
  assert.deepEqual(probedPorts, [6123]);
  assert.deepEqual(recovered.get(2001), [6123]);
  assert.equal(portCalls.some((c) => /powershell|pwsh/i.test(c.bin)), false, 'discoverWindowsPorts must NEVER invoke PowerShell');
});

test('PR #19: isMainEntry handles Windows Junction / symlinked CLI entrypoints in main.mjs & conversation-archive.mjs', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { pathToFileURL, fileURLToPath } = await import('node:url');
  const { execFileSync } = await import('node:child_process');
  const { isMainEntry: mainIsEntry } = await import('../sidecars/daemon/main.mjs');
  const { isMainEntry: archiveIsEntry } = await import('../sidecars/daemon/conversation-archive.mjs');

  const daemonDir = path.resolve(fileURLToPath(new URL('../sidecars/daemon', import.meta.url)));
  const mainFile = path.join(daemonDir, 'main.mjs');
  const archiveFile = path.join(daemonDir, 'conversation-archive.mjs');
  const mainUrl = pathToFileURL(mainFile).href;
  const archiveUrl = pathToFileURL(archiveFile).href;

  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-pr19-'));
  const linkDir = path.join(tmpBase, 'daemon-link');
  try {
    fs.symlinkSync(daemonDir, linkDir, process.platform === 'win32' ? 'junction' : 'dir');
    const linkedMain = path.join(linkDir, 'main.mjs');
    const linkedArchive = path.join(linkDir, 'conversation-archive.mjs');

    assert.equal(mainIsEntry(linkedMain, mainFile), true, 'main.mjs isMainEntry must return true for junction/symlinked argv[1]');
    assert.equal(mainIsEntry(linkedMain, mainUrl), true, 'main.mjs isMainEntry must accept file:// moduleUrl');
    assert.equal(archiveIsEntry(linkedArchive, archiveUrl), true, 'conversation-archive.mjs isMainEntry must return true for junction/symlinked argv[1]');

    if (process.platform === 'win32') {
      const flippedDrive = linkedMain.replace(/^([A-Za-z]):/, (_, d) => `${d === d.toUpperCase() ? d.toLowerCase() : d.toUpperCase()}:`);
      assert.equal(mainIsEntry(flippedDrive, mainFile), true, 'Win32 drive-letter casing difference must still match');
      assert.equal(archiveIsEntry(linkedArchive.toUpperCase(), archiveUrl), true, 'Win32 case-insensitive junction path must match');
    }

    // Negative cases
    assert.equal(mainIsEntry('', mainFile), false);
    assert.equal(mainIsEntry(path.join(linkDir, 'non-existent.mjs'), mainFile), false);
    assert.equal(mainIsEntry(linkedArchive, mainFile), false, 'Different script must not match');
    assert.equal(archiveIsEntry(linkedMain, archiveUrl), false, 'Different script must not match');

    // End-to-end CLI execution through junction/symlink directory (isolated HOME/USERPROFILE)
    const cliOut = execFileSync(process.execPath, [linkedArchive, '--list-batches', '--json'], {
      encoding: 'utf8',
      timeout: 8000,
      env: { ...process.env, USERPROFILE: tmpBase, HOME: tmpBase },
    });
    assert.deepEqual(JSON.parse(cliOut), [], 'CLI invoked via junction/symlink must enter CLI main branch and output JSON batches');

    // Security redline preserved in src/daemon/fs-atomic.mjs
    const fsAtomicSrc = fs.readFileSync(path.resolve(daemonDir, '..', '..', 'src', 'daemon', 'fs-atomic.mjs'), 'utf8');
    assert.ok(fsAtomicSrc.includes('assertNotSymlinkSync'), 'assertNotSymlinkSync security boundary must remain intact in src/daemon/fs-atomic.mjs');
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('PR #22: usage rollup disk cache uses ~/.gemini/config, enforces non-symlink/4MB/1200/0o600, supports v1 compat & cold-restart 0-RPC hit', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { PrismDaemon, resolveUsageCachePath } = await import('../sidecars/daemon/main.mjs');

  const repoRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const prevEnv = process.env.PRISM_USAGE_CACHE_PATH;
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-pr22-'));
  const tmpCfg = path.join(tmpBase, 'cfg');
  fs.mkdirSync(tmpCfg, { recursive: true });

  const coldId = '11111111-1111-4111-8111-111111111101';
  const legacyId = '11111111-1111-4111-8111-111111111102';
  const symRecId = '11111111-1111-4111-8111-111111111103';

  try {
    // 1. Default path points to ~/.gemini/config/obsidian-prism-usage-rollup-cache.json, overridable via env / param
    delete process.env.PRISM_USAGE_CACHE_PATH;
    const defaultPath = resolveUsageCachePath().replace(/\\/g, '/');
    assert.ok(defaultPath.endsWith('/.gemini/config/obsidian-prism-usage-rollup-cache.json'), `Unexpected default cache path: ${defaultPath}`);

    const envPath = path.join(tmpCfg, 'env-cache.json');
    process.env.PRISM_USAGE_CACHE_PATH = envPath;
    assert.equal(resolveUsageCachePath(), path.resolve(envPath));

    const explicitPath = path.join(tmpCfg, 'explicit-cache.json');
    assert.equal(resolveUsageCachePath(explicitPath), path.resolve(explicitPath));

    // 2. Daemon #1 populates rollup cache & flushes atomically with 0o600, never polluting rootDir
    const dSec = 1763400100;
    const fakeTraj = {
      trajectory: {
        steps: [{ metadata: { createdAt: { seconds: String(dSec), nanos: 0 } } }],
        generatorMetadata: [{
          stepIndices: [0],
          metadata: {
            value: {
              modelDisplayName: 'Gemini 4 Carbon',
              usage: { inputTokens: '5000', cacheReadTokens: '15000', outputTokens: '2000' },
            },
          },
        }],
      },
    };
    const fakeSummaries = {
      [coldId]: {
        stepCount: 4,
        lastModifiedTime: { seconds: String(dSec) },
        createdTime: { seconds: String(dSec - 60) },
        workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c:/proj/prism' }],
      },
    };

    const daemon1 = new PrismDaemon({ rootDir: repoRoot, usageCachePath: explicitPath, silent: true });
    daemon1._discoverLocalAppConversations = () => [];
    let rpcTrajCalls1 = 0;
    daemon1._lazyLsClient = {
      server: { port: 0, mode: 'renderer-proxy' },
      call: async (method) => {
        if (method === 'GetAllCascadeTrajectories') return { trajectorySummaries: fakeSummaries };
        return {};
      },
      trajectory: async () => { rpcTrajCalls1 += 1; return fakeTraj; },
    };

    const batch1 = await daemon1.fetchUsageRollupBatch(
      [{ id: coldId, stepCount: 4, lastModifiedSec: dSec, createdSec: dSec - 60 }],
      { action: 'fetch-batch' }
    );
    assert.equal(batch1.ok, true);
    assert.equal(rpcTrajCalls1, 1);
    assert.equal(batch1.records[0].mode, 'full');
    assert.equal(batch1.records[0].record.calls, 1);
    daemon1._flushUsageDiskCache();

    // Must NOT pollute repo rootDir
    assert.equal(fs.existsSync(path.join(repoRoot, '.usage-rollup-cache.json')), false, 'Must never write cache inside rootDir');
    assert.equal(fs.existsSync(explicitPath), true, 'Cache file must be persisted to configured usageCachePath');
    const st = fs.lstatSync(explicitPath);
    assert.equal(st.isSymbolicLink(), false);
    if (process.platform !== 'win32') {
      assert.equal(st.mode & 0o777, 0o600, 'POSIX cache file mode must be 0o600');
    }
    const cacheSrc = fs.readFileSync(new URL('../src/daemon/telemetry-cache.mjs', import.meta.url), 'utf8');
    assert.match(cacheSrc, /writeFileAtomicSync\(cacheFile,\s*serialized,\s*\{\s*mode:\s*0o600\s*\}\)/, 'Must write cache via writeFileAtomicSync with mode 0o600');

    // 3. Cold restart: Daemon #2 serves list-summaries & fetch-batch with 0 trajectory RPCs
    const daemon2 = new PrismDaemon({ rootDir: repoRoot, usageCachePath: explicitPath, silent: true });
    daemon2._discoverLocalAppConversations = () => [];
    let rpcTrajCalls2 = 0;
    daemon2._lazyLsClient = {
      server: { port: 0, mode: 'renderer-proxy' },
      call: async (method) => {
        if (method === 'GetAllCascadeTrajectories') return { trajectorySummaries: fakeSummaries };
        rpcTrajCalls2 += 1;
        throw new Error(`Unexpected RPC on cache hit: ${method}`);
      },
      trajectory: async () => { rpcTrajCalls2 += 1; throw new Error('Should not be called on cache hit'); },
    };
    const list2 = await daemon2.fetchUsageRollupBatch(null, { action: 'list-summaries' });
    assert.equal(list2.ok, true);
    assert.equal(list2.records.length, 1);
    assert.equal(list2.records[0].id, coldId);
    const batch2 = await daemon2.fetchUsageRollupBatch(
      [{ id: coldId, stepCount: 4, lastModifiedSec: dSec }],
      { action: 'fetch-batch' }
    );
    assert.equal(batch2.ok, true);
    assert.equal(batch2.records[0].mode, 'full');
    assert.equal(rpcTrajCalls2, 0, 'Cold-restarted daemon must hit disk cache with 0 trajectory RPCs');

    // 4. v1 flat format backward compatibility into local scope
    const v1Path = path.join(tmpCfg, 'v1-compat.json');
    fs.writeFileSync(v1Path, JSON.stringify({
      [legacyId]: {
        stepCount: 3,
        lastModifiedSec: dSec,
        record: {
          cascadeId: legacyId,
          stepCount: 3,
          lastModifiedSec: dSec,
          gmCount: 1,
          calls: 1,
          days: { '2026-11-18': { calls: 1, input: 1000, output: 500, cacheRead: 0, cacheWrite: 0, total: 1500, hours: new Array(24).fill(0), models: {} } },
        },
      },
    }), 'utf8');
    const daemonV1 = new PrismDaemon({ rootDir: repoRoot, usageCachePath: v1Path, silent: true });
    daemonV1._discoverLocalAppConversations = () => [];
    daemonV1._lazyLsClient = {
      server: { port: 12347, mode: 'http' },
      call: async (method) => {
        if (method === 'GetAllCascadeTrajectories') {
          return { trajectorySummaries: { [legacyId]: { stepCount: 3, lastModifiedTime: { seconds: String(dSec) } } } };
        }
        return {};
      },
    };
    const v1Res = await daemonV1.fetchUsageRollupBatch(null, { action: 'list-summaries' });
    assert.equal(v1Res.records.length, 1);
    assert.equal(v1Res.records[0].id, legacyId);

    // 5. > 4 MB file rejected cleanly
    const bigPath = path.join(tmpCfg, 'oversize.json');
    fs.writeFileSync(bigPath, ' '.repeat(4 * 1024 * 1024 + 128), 'utf8');
    const daemonBig = new PrismDaemon({ rootDir: repoRoot, usageCachePath: bigPath, silent: true });
    assert.equal(daemonBig._loadUsageDiskCache().size, 0, 'Oversize (>4MB) cache file must be ignored');

    // 6. > 1200 records per scope trimmed to newest 1200 on flush
    const capPath = path.join(tmpCfg, 'cap-1200.json');
    const daemonCap = new PrismDaemon({ rootDir: repoRoot, usageCachePath: capPath, silent: true });
    const makeUuid = (i) => `22222222-2222-4222-8222-${String(i).padStart(12, '0')}`;
    for (let i = 0; i < 1250; i++) {
      const id = makeUuid(i);
      daemonCap._putUsageDiskCache(id, 2, 1700000000 + i, {
        cascadeId: id,
        stepCount: 2,
        lastModifiedSec: 1700000000 + i,
        calls: 1,
        days: { '2026-11-18': { calls: 1, total: 100 } },
      }, 'local');
    }
    daemonCap._flushUsageDiskCache();
    const savedCap = JSON.parse(fs.readFileSync(capPath, 'utf8'));
    const savedKeys = Object.keys(savedCap.scopes.local);
    assert.equal(savedKeys.length, 1200, 'Per-scope cache must trim to at most 1200 records');
    assert.ok(savedCap.scopes.local[makeUuid(1249)], 'Newest record must be retained');
    assert.equal(savedCap.scopes.local[makeUuid(0)], undefined, 'Oldest records must be evicted');

    // 7. Symlink target refused on both read and write (victim untouched)
    const victimDir = path.join(tmpBase, 'victim-dir');
    fs.mkdirSync(victimDir, { recursive: true });
    const victimFile = path.join(victimDir, 'victim.txt');
    fs.writeFileSync(victimFile, 'DO_NOT_OVERWRITE', 'utf8');
    let symCachePath = path.join(tmpCfg, 'symlink-cache.json');
    let symlinkCreated = false;
    try {
      fs.symlinkSync(victimFile, symCachePath, 'file');
      symlinkCreated = true;
    } catch {
      // Windows without Developer Mode: test directory junction parent defense instead
      const juncDir = path.join(tmpBase, 'junc-cfg');
      fs.symlinkSync(victimDir, juncDir, 'junction');
      symCachePath = path.join(juncDir, 'victim.txt');
    }
    const daemonSym = new PrismDaemon({ rootDir: repoRoot, usageCachePath: symCachePath, silent: true });
    assert.equal(daemonSym._loadUsageDiskCache().size, 0, 'Symlinked/junction cache path must be refused on load');
    daemonSym._putUsageDiskCache(symRecId, 1, dSec, { cascadeId: symRecId, stepCount: 1, lastModifiedSec: dSec, calls: 1, days: { '2026-11-18': { total: 500, calls: 1 } } }, 'local');
    daemonSym._flushUsageDiskCache();
    assert.equal(fs.readFileSync(victimFile, 'utf8'), 'DO_NOT_OVERWRITE', `Symlink/junction write must be refused (fileSymlink=${symlinkCreated})`);
  } finally {
    if (prevEnv === undefined) delete process.env.PRISM_USAGE_CACHE_PATH;
    else process.env.PRISM_USAGE_CACHE_PATH = prevEnv;
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('Todo 3: Daemon isolates Local vs Remote-SSH targeted RPC, summary cache buckets, local disk scan & v2 partitioned disk cache', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const {
    PrismDaemon,
    normalizeUsageScopeKey,
    extractScopeKeyFromUri,
    extractScopeKeyFromTitle,
    resolveUsageScopeKey,
  } = await import('../sidecars/daemon/main.mjs');

  const repoRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

  // 1. Pure scopeKey normalization & security checks
  assert.equal(normalizeUsageScopeKey('local'), 'local');
  assert.equal(extractScopeKeyFromUri('vscode-remote://ssh-remote+prod-gpu/home/dev/repo'), 'ssh:prod-gpu');
  const hexAuth = Buffer.from(JSON.stringify({ hostName: 'gpu-box.internal' }), 'utf8').toString('hex');
  assert.equal(extractScopeKeyFromUri(`vscode-remote://ssh-remote+${hexAuth}/srv/app`), 'ssh:gpu-box.internal');
  assert.equal(extractScopeKeyFromUri('vscode-file://vscode-app/workbench.html?remoteAuthority=ssh-remote%2Bml-node-1'), 'ssh:ml-node-1');
  assert.equal(extractScopeKeyFromTitle('ml-repo [SSH: prod-gpu] — Antigravity'), 'ssh:prod-gpu');
  assert.equal(extractScopeKeyFromTitle('proj [WSL: Ubuntu-22.04] — Antigravity'), 'remote:wsl-ubuntu-22.04');
  assert.equal(normalizeUsageScopeKey('ssh:__proto__'), '');
  assert.equal(normalizeUsageScopeKey('remote:constructor'), '');
  assert.equal(resolveUsageScopeKey({ entry: { title: 'plain-repo — Antigravity', url: 'vscode-file://vscode-app/workbench.html' } }), 'local');

  // 2. Dual + Hidden-SSH multi-window daemon routing & isolation
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-todo3-'));
  const cacheFile = path.join(tmpBase, 'usage-cache.json');

  const localCid = '33333333-3333-4333-8333-333333333301';
  const sshCid = '33333333-3333-4333-8333-333333333302';
  const sshNewCid = '33333333-3333-4333-8333-333333333303';
  const hiddenSshCid = '33333333-3333-4333-8333-333333333304';
  const diskLocalCid = '33333333-3333-4333-8333-333333333399';
  const dSec = 1763400200;

  // Raw renderer-proxy trajectory shape normalized by normalizeRendererTrajectory()
  const makeRawRendererTraj = (model, totalInput, output) => ({
    trajectory: {
      steps: [{ type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: { seconds: String(dSec), nanos: 0 } } }],
      generatorMetadata: [{
        stepIndices: [0],
        chatModel: {
          model,
          usage: { inputTokens: String(totalInput), outputTokens: String(output) },
        },
      }],
    },
  });

  const makeMockEntry = (pageId, title, url, rpcHandler) => {
    const responses = [];
    const wsUrl = `ws://127.0.0.1:9222/devtools/page/${pageId}`;
    const mainFrameId = `frame-${pageId}`;
    return {
      pageId,
      wsUrl,
      title,
      url,
      mainFrameId,
      contextFrames: new Map([[1, { frameId: mainFrameId, isDefault: true, type: 'default' }]]),
      detectedScopeKey: '',
      responses,
      session: {
        closed: false,
        evaluate: async (expr) => {
          const text = String(expr || '');
          const pMatch = text.match(/\}\)\((\{[\s\S]*\})\)\s*$/);
          if (pMatch) {
            const rpcParams = JSON.parse(pMatch[1]);
            return await rpcHandler(rpcParams.method, rpcParams);
          }
          return null;
        },
        send: async (method, params) => {
          if (method !== 'Runtime.evaluate') return {};
          const expr = String(params?.expression || '');
          const resolveMatch = expr.match(/__agPrismUsageResolve\((\d+),\s*(\{[\s\S]*\})\)/);
          if (resolveMatch) {
            responses.push({ id: Number(resolveMatch[1]), payload: JSON.parse(resolveMatch[2]) });
            return { result: { value: true } };
          }
          return { result: { value: null } };
        },
      },
    };
  };

  try {
    const localRpcLog = [];
    const sshRpcLog = [];
    const hiddenSshRpcLog = [];
    let sshBroken = false;

    const localEntry = makeMockEntry(
      'page-local-1',
      'obsidian-prism — Antigravity',
      'vscode-file://vscode-app/workbench.html',
      async (method, body) => {
        localRpcLog.push({ method, cascadeId: body.cascadeId || '' });
        if (method === 'GetAllCascadeTrajectories') {
          return {
            ok: true,
            data: {
              trajectorySummaries: {
                [localCid]: {
                  stepCount: 5,
                  lastModifiedTime: { seconds: String(dSec) },
                  workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c:/proj/obsidian-prism' }],
                },
              },
            },
          };
        }
        if (body.cascadeId === localCid) {
          return { ok: true, data: makeRawRendererTraj('Gemini 4 Carbon', 40000, 10000) };
        }
        return { ok: false, error: 'local-unknown-cascade' };
      }
    );

    const sshEntry = makeMockEntry(
      'page-ssh-1',
      'ml-repo [SSH: prod-gpu] — Antigravity',
      'vscode-file://vscode-app/workbench.html?remoteAuthority=ssh-remote%2Bprod-gpu',
      async (method, body) => {
        sshRpcLog.push({ method, cascadeId: body.cascadeId || '' });
        if (sshBroken) return { ok: false, error: 'ssh-ls-unreachable' };
        if (method === 'GetAllCascadeTrajectories') {
          return {
            ok: true,
            data: {
              scopeHint: 'ssh:prod-gpu',
              trajectorySummaries: {
                [sshCid]: {
                  stepCount: 8,
                  lastModifiedTime: { seconds: String(dSec) },
                  workspaces: [{ workspaceFolderAbsoluteUri: 'vscode-remote://ssh-remote+prod-gpu/home/dev/ml-repo' }],
                },
              },
            },
          };
        }
        if (body.cascadeId === sshCid) {
          return { ok: true, data: makeRawRendererTraj('Claude Opus 4.6', 100000, 20000) };
        }
        return { ok: false, error: 'ssh-unknown-cascade' };
      }
    );

    const hiddenSshEntry = makeMockEntry(
      'page-ssh-hidden',
      'Antigravity',
      'vscode-file://vscode-app/workbench.html',
      async (method) => {
        hiddenSshRpcLog.push({ method });
        if (method === 'GetAllCascadeTrajectories') {
          return {
            ok: true,
            data: {
              trajectorySummaries: {
                [hiddenSshCid]: {
                  stepCount: 3,
                  lastModifiedTime: { seconds: String(dSec) },
                  workspaces: [{ workspaceFolderAbsoluteUri: 'vscode-remote://ssh-remote+hidden-box/srv/app' }],
                },
              },
            },
          };
        }
        return { ok: false, error: 'not-found' };
      }
    );

    const makeRendererProxyDaemon = () => {
      const d = new PrismDaemon({ rootDir: repoRoot, usageCachePath: cacheFile, silent: true });
      d.sessions.set(localEntry.wsUrl, localEntry);
      d.sessions.set(sshEntry.wsUrl, sshEntry);
      d.sessions.set(hiddenSshEntry.wsUrl, hiddenSshEntry);
      // Simulate v2.34+ renderer-proxy LS client (routes via AsyncLocalStorage -> _invokeRendererLsRpc)
      d._lazyLsClient = {
        server: { port: 0, csrf: '', pid: 0, mode: 'renderer-proxy' },
        call: (method, body = {}) => d._invokeRendererLsRpc(method, body),
        trajectory: (cascadeId) => d._invokeRendererLsRpc('GetCascadeTrajectory', { cascadeId }),
      };
      return d;
    };

    const daemon = makeRendererProxyDaemon();

    let localDiskScanCalls = 0;
    daemon._discoverLocalAppConversations = async () => {
      localDiskScanCalls += 1;
      return { conversations: [{ id: diskLocalCid, mtimeMs: dSec * 1000 }] };
    };

    const callUsageBinding = async (d, entry, reqId, payload) => {
      const beforeLen = entry.responses.length;
      await d.handleBindingCall(entry, {
        name: '__agPrismUsageCall',
        payload: JSON.stringify({ id: reqId, ...payload }),
        executionContextId: 1,
      });
      assert.equal(entry.responses.length, beforeLen + 1, 'Binding call must resolve response to caller entry');
      return entry.responses[entry.responses.length - 1].payload;
    };

    // A. Local window list-summaries & fetch-batch
    const localList = await callUsageBinding(daemon, localEntry, 1, { action: 'list-summaries' });
    assert.equal(localList.ok, true);
    assert.equal(localList.scopeKey, 'local');
    assert.ok(localList.summaries.some((s) => s.id === localCid));
    assert.ok(localList.summaries.some((s) => s.id === diskLocalCid), 'Local scope may include local disk conversations');
    assert.equal(localDiskScanCalls, 1);
    assert.equal(sshRpcLog.length, 0, 'Local request must never hit SSH window');

    const localBatch = await callUsageBinding(daemon, localEntry, 2, {
      action: 'fetch-batch',
      items: [{ id: localCid, stepCount: 5, lastModifiedSec: dSec }],
    });
    assert.equal(localBatch.ok, true);
    assert.equal(localBatch.scopeKey, 'local');
    assert.equal(localBatch.records[0].mode, 'full');
    assert.equal(localBatch.records[0].record.days[usageCore.homeDayKey(new Date(dSec * 1000))].total, 50000);
    assert.equal(sshRpcLog.length, 0, 'Local fetch-batch must never route to SSH window');

    // B. Immediate SSH window request within 15s TTL: must NOT read local _backendSummariesCache, must NOT scan local disk, must route ONLY to sshEntry!
    const localRpcBeforeSsh = localRpcLog.length;
    const sshList = await callUsageBinding(daemon, sshEntry, 3, { action: 'list-summaries' });
    assert.equal(sshList.ok, true);
    assert.equal(sshList.scopeKey, 'ssh:prod-gpu');
    assert.deepEqual(sshList.summaries.map((s) => s.id), [sshCid], 'SSH summaries must contain ONLY remote SSH conversations (no local cache or disk bleed)');
    assert.equal(localDiskScanCalls, 1, 'SSH scope must make 0 calls to _discoverLocalAppConversations()');
    assert.equal(localRpcLog.length, localRpcBeforeSsh, 'SSH list-summaries must make 0 RPCs to local window');

    const sshBatch = await callUsageBinding(daemon, sshEntry, 4, {
      action: 'fetch-batch',
      items: [{ id: sshCid, stepCount: 8, lastModifiedSec: dSec }],
    });
    assert.equal(sshBatch.ok, true);
    assert.equal(sshBatch.scopeKey, 'ssh:prod-gpu');
    assert.equal(sshBatch.records[0].mode, 'full');
    const sshDay = sshBatch.records[0].record.days[usageCore.homeDayKey(new Date(dSec * 1000))];
    assert.equal(sshDay.total, 120000, 'SSH trajectory must yield real remote tokens (never 0 from cross-routed local window)');
    assert.ok(sshDay.models['Claude Opus 4.6'], 'SSH favorite model must reflect remote SSH model');
    assert.equal(localRpcLog.length, localRpcBeforeSsh, 'SSH fetch-batch must make 0 RPCs to local window');

    // C. When SSH window RPC fails, daemon must return mode:'error' and NEVER fall back to localEntry!
    sshBroken = true;
    const sshFailBatch = await callUsageBinding(daemon, sshEntry, 5, {
      action: 'fetch-batch',
      items: [{ id: sshNewCid, stepCount: 3, lastModifiedSec: dSec + 10 }],
    });
    assert.equal(sshFailBatch.ok, true);
    assert.equal(sshFailBatch.records[0].mode, 'error', 'Failed SSH RPC must fail closed with mode:"error"');
    assert.equal(localRpcLog.length, localRpcBeforeSsh, 'Failed SSH RPC must NEVER fall back to local window');
    sshBroken = false;

    // D. Title-less hidden SSH window dynamically upgrades scope from returned workspace URIs BEFORE local disk scan
    const hiddenList = await callUsageBinding(daemon, hiddenSshEntry, 6, { action: 'list-summaries' });
    assert.equal(hiddenList.ok, true);
    assert.equal(hiddenList.scopeKey, 'ssh:hidden-box');
    assert.deepEqual(hiddenList.summaries.map((s) => s.id), [hiddenSshCid]);
    assert.equal(localDiskScanCalls, 1, 'Dynamically upgraded hidden SSH window must still make 0 local disk scan calls');

    // E. v2 Partitioned Disk Cache survives restart without local/SSH cross-overwriting
    daemon._flushUsageDiskCache();
    const persisted = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    assert.equal(persisted.version, 2);
    assert.ok(persisted.scopes.local[localCid], 'v2 cache must isolate local records under scopes.local');
    assert.equal(persisted.scopes.local[sshCid], undefined, 'SSH record must never leak into scopes.local');
    assert.ok(persisted.scopes['ssh:prod-gpu'][sshCid], 'v2 cache must isolate SSH records under scopes["ssh:prod-gpu"]');
    assert.equal(persisted.scopes['ssh:prod-gpu'][localCid], undefined, 'Local record must never leak into SSH scope');
    assert.equal(persisted.scopes['ssh:prod-gpu'][sshNewCid], undefined, 'Failed SSH fetch must not pollute cache with 0-token stub');

    const daemonRestart = makeRendererProxyDaemon();
    daemonRestart._discoverLocalAppConversations = () => [];
    const coldSshList = await callUsageBinding(daemonRestart, sshEntry, 7, { action: 'list-summaries' });
    assert.equal(coldSshList.records.length, 1);
    assert.equal(coldSshList.records[0].id, sshCid);
    const coldLocalList = await callUsageBinding(daemonRestart, localEntry, 8, { action: 'list-summaries' });
    assert.equal(coldLocalList.records.length, 1);
    assert.equal(coldLocalList.records[0].id, localCid);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('Redteam #192 [P0-1 & P2-4]: unverified SSH window bypasses local HTTP LS, AntigravityClient isolates concurrent scopes, MetricsStore pins local, and >4MB cache evicts oldest scope', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { AsyncLocalStorage } = await import('node:async_hooks');
  const { fileURLToPath } = await import('node:url');
  const { PrismDaemon } = await import('../sidecars/daemon/main.mjs');
  const { AntigravityClient } = await import('../vendor/pulse-dashboard/sidecars/panel/client.mjs');

  const repoRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-rt192-'));
  const cacheFile = path.join(tmpBase, 'usage-cache.json');
  const localCid = '44444444-4444-4444-8444-444444444401';
  const sshCid = '44444444-4444-4444-8444-444444444402';
  const sharedCid = '44444444-4444-4444-8444-444444444499';
  const dSec = 1763400500;

  const makeEntry = (pageId, title, url, rpcHandler) => {
    const responses = [];
    return {
      pageId,
      wsUrl: `ws://127.0.0.1:9222/devtools/page/${pageId}`,
      title,
      url,
      mainFrameId: `f-${pageId}`,
      contextFrames: new Map([[1, { frameId: `f-${pageId}`, isDefault: true, type: 'default' }]]),
      detectedScopeKey: '',
      _usageScopeVerified: false,
      responses,
      session: {
        closed: false,
        evaluate: async (expr) => {
          const m = String(expr || '').match(/\}\)\((\{[\s\S]*\})\)\s*$/);
          if (!m) return null;
          const p = JSON.parse(m[1]);
          return await rpcHandler(p.method, p);
        },
        send: async (method, params) => {
          if (method === 'Runtime.evaluate') {
            const rm = String(params?.expression || '').match(/__agPrismUsageResolve\((\d+),\s*(\{[\s\S]*\})\)/);
            if (rm) responses.push({ id: Number(rm[1]), payload: JSON.parse(rm[2]) });
          }
          return { result: { value: true } };
        },
      },
    };
  };

  try {
    // 1) Title-less unverified Remote-SSH window while local HTTP LS is active must NEVER hit ensureLsClient() or localEntry!
    let localHttpLsCalls = 0;
    let localEntryRpcCalls = 0;
    let hiddenSshRpcCalls = 0;
    let localDiskScanCalls = 0;
    let hiddenShouldFail = false;

    const localEntry = makeEntry(
      'page-local',
      'obsidian-prism — Antigravity',
      'vscode-file://vscode-app/workbench.html',
      async (method) => {
        localEntryRpcCalls += 1;
        if (method === 'GetAllCascadeTrajectories') {
          return {
            ok: true,
            data: {
              trajectorySummaries: {
                [localCid]: {
                  stepCount: 4,
                  lastModifiedTime: { seconds: String(dSec) },
                  workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c:/proj/local-app' }],
                },
              },
            },
          };
        }
        return { ok: false, error: 'local-only' };
      }
    );

    const hiddenSshEntry = makeEntry(
      'page-ssh-first',
      'Antigravity',
      'vscode-file://vscode-app/workbench.html',
      async (method) => {
        hiddenSshRpcCalls += 1;
        if (hiddenShouldFail) return { ok: false, error: 'renderer_ls_unavailable' };
        if (method === 'GetAllCascadeTrajectories') {
          return {
            ok: true,
            data: {
              scopeHint: 'ssh:gpu-node-9',
              trajectorySummaries: {
                [sshCid]: {
                  stepCount: 9,
                  lastModifiedTime: { seconds: String(dSec) },
                  workspaces: [{ workspaceFolderAbsoluteUri: 'vscode-remote://ssh-remote+gpu-node-9/srv/ml' }],
                },
              },
            },
          };
        }
        return { ok: false, error: 'not-found' };
      }
    );

    const daemon = new PrismDaemon({ rootDir: repoRoot, usageCachePath: cacheFile, silent: true });
    daemon.sessions.set(localEntry.wsUrl, localEntry);
    daemon.sessions.set(hiddenSshEntry.wsUrl, hiddenSshEntry);
    daemon._discoverLocalAppConversations = async () => {
      localDiskScanCalls += 1;
      return { conversations: [{ id: '44444444-4444-4444-8444-444444444488', mtimeMs: dSec * 1000 }] };
    };
    daemon._lazyLsClient = {
      server: { port: 51234, csrf: 'local-csrf', mode: 'http' },
      call: async () => {
        localHttpLsCalls += 1;
        return {
          trajectorySummaries: {
            [localCid]: {
              stepCount: 4,
              lastModifiedTime: { seconds: String(dSec) },
              workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c:/proj/local-app' }],
            },
          },
        };
      },
    };

    // 1a) Even when unverified SSH renderer temporarily fails, must fail closed and NEVER fall back to localEntry or local HTTP LS
    hiddenShouldFail = true;
    await daemon.handleBindingCall(hiddenSshEntry, {
      name: '__agPrismUsageCall',
      payload: JSON.stringify({ id: 101, action: 'list-summaries' }),
      executionContextId: 1,
    });
    assert.equal(localHttpLsCalls, 0, 'Unverified window must NEVER bypass renderer to hit local HTTP LS');
    assert.equal(localEntryRpcCalls, 0, 'Unverified SSH probe failure must NEVER fall back to localEntry');
    assert.equal(localDiskScanCalls, 0, 'Unverified failed probe must NEVER scan local disk');
    assert.equal(hiddenSshEntry._usageScopeVerified, false);

    // 1b) Once SSH renderer responds, scope calibrates to ssh:gpu-node-9 with 0 local LS or local disk touches
    hiddenShouldFail = false;
    await daemon.handleBindingCall(hiddenSshEntry, {
      name: '__agPrismUsageCall',
      payload: JSON.stringify({ id: 102, action: 'list-summaries' }),
      executionContextId: 1,
    });
    const calibrated = hiddenSshEntry.responses[hiddenSshEntry.responses.length - 1].payload;
    assert.equal(calibrated.ok, true);
    assert.equal(calibrated.scopeKey, 'ssh:gpu-node-9');
    assert.deepEqual(calibrated.summaries.map((s) => s.id), [sshCid]);
    assert.equal(localHttpLsCalls, 0, 'First calibrated SSH packet must make 0 calls to local HTTP ensureLsClient()');
    assert.equal(localEntryRpcCalls, 0, 'First calibrated SSH packet must make 0 RPCs to localEntry');
    assert.equal(localDiskScanCalls, 0, 'Calibrated SSH scope must make 0 local disk scan calls');
    assert.equal(hiddenSshEntry.detectedScopeKey, 'ssh:gpu-node-9');
    assert.equal(hiddenSshEntry._usageScopeVerified, true);
    assert.ok(hiddenSshRpcCalls >= 2);

    // 2) AntigravityClient isolates concurrent multi-scope discover() & _proxyTrajInFlight/_proxyTrajCache
    const scopeAls = new AsyncLocalStorage();
    let procScans = 0;
    const probeScopes = [];
    const trajScopes = [];
    const sharedClient = new AntigravityClient({
      processes: async () => {
        procScans += 1;
        return [];
      },
      scopeResolver: () => scopeAls.getStore() || 'local',
      rendererRpc: async (method, body) => {
        const cur = scopeAls.getStore() || 'local';
        await new Promise((r) => setTimeout(r, 15));
        if (method === 'Probe') {
          probeScopes.push(cur);
          return { available: true };
        }
        if (method === 'GetCascadeTrajectory') {
          trajScopes.push({ scope: cur, id: body.cascadeId });
          return { status: 'IDLE', numTotalSteps: 1, trajectory: { cascadeId: body.cascadeId, steps: [], generatorMetadata: [], _tag: cur } };
        }
        return {};
      },
    });
    try {
      const [trajA, trajB] = await Promise.all([
        scopeAls.run('ssh:host-a', () => sharedClient.trajectory(sharedCid)),
        scopeAls.run('ssh:host-b', () => sharedClient.trajectory(sharedCid)),
      ]);
      assert.equal(procScans, 0, 'Scoped remote discover() must never scan local processes');
      assert.deepEqual(probeScopes.slice().sort(), ['ssh:host-a', 'ssh:host-b'], 'Concurrent discover() must not coalesce across different scopes');
      assert.equal(trajScopes.length, 2, 'Concurrent _proxyTrajInFlight must not coalesce same cascadeId across different scopes');
      assert.equal(trajA.trajectory._tag, 'ssh:host-a');
      assert.equal(trajB.trajectory._tag, 'ssh:host-b');
      // Cached hit must also stay isolated per scope
      const cachedA = await scopeAls.run('ssh:host-a', () => sharedClient.trajectory(sharedCid));
      const cachedB = await scopeAls.run('ssh:host-b', () => sharedClient.trajectory(sharedCid));
      assert.equal(cachedA.trajectory._tag, 'ssh:host-a');
      assert.equal(cachedB.trajectory._tag, 'ssh:host-b');
      assert.equal(trajScopes.length, 2, 'Per-scope proxy cache hits must not cross-serve');
    } finally {
      sharedClient.dispose();
    }

    // 3) ensureMetricsCollector rendererRpc pins { scopeKey: 'local' } so SSH-only session is never scraped into local telemetryDataDir
    const sshOnlyDaemon = new PrismDaemon({ rootDir: repoRoot, usageCachePath: cacheFile, silent: true });
    let explicitSshScrapes = 0;
    const onlySshEntry = makeEntry(
      'page-only-ssh',
      'ml [SSH: remote-only] — Antigravity',
      'vscode-file://vscode-app/workbench.html?remoteAuthority=ssh-remote%2Bremote-only',
      async () => {
        explicitSshScrapes += 1;
        return { ok: true, data: { available: true } };
      }
    );
    const hiddenOnlySshEntry = makeEntry(
      'page-only-hidden-ssh',
      'Antigravity',
      'vscode-file://vscode-app/workbench.html',
      async (method) => {
        if (method === 'GetAllCascadeTrajectories') {
          return {
            ok: true,
            data: {
              trajectorySummaries: {
                [sshCid]: {
                  stepCount: 3,
                  lastModifiedTime: { seconds: String(dSec) },
                  workspaces: [{ workspaceFolderAbsoluteUri: 'vscode-remote://ssh-remote+stealth/srv/app' }],
                },
              },
            },
          };
        }
        return { ok: false, error: 'unavail' };
      }
    );
    sshOnlyDaemon.sessions.set(onlySshEntry.wsUrl, onlySshEntry);
    await sshOnlyDaemon.ensureMetricsCollector();
    try {
      await assert.rejects(
        () => sshOnlyDaemon._lazyStore.client.rendererRpc('Probe', {}),
        /等待 Antigravity 主窗口连接/,
        'MetricsStore local-pinned rendererRpc must reject when only SSH window is open'
      );
      assert.equal(explicitSshScrapes, 0, 'MetricsStore must make 0 RPCs to SSH window');

      // Even if a title-less hidden SSH window is the only session, local-pinned GetAllCascadeTrajectories must reject remote summaries
      sshOnlyDaemon.sessions.set(hiddenOnlySshEntry.wsUrl, hiddenOnlySshEntry);
      await assert.rejects(
        () => sshOnlyDaemon._lazyStore.client.rendererRpc('GetAllCascadeTrajectories', {}),
        /renderer_scope_mismatch/,
        'Local-pinned MetricsStore must reject remote summaries from an unlabelled SSH window'
      );
      assert.equal(hiddenOnlySshEntry.detectedScopeKey, 'ssh:stealth');
    } finally {
      sshOnlyDaemon._lazyStore?.dispose?.();
    }

    // 4) [P2-4] _flushUsageDiskCache >4MB deadlock guard evicts oldest scope's single oversized record instead of dropping flush
    const bigCacheFile = path.join(tmpBase, 'big-4mb-cache.json');
    const daemonBig = new PrismDaemon({ rootDir: repoRoot, usageCachePath: bigCacheFile, silent: true });
    const hugeStr = 'x'.repeat(4 * 1024 * 1024 + 4096);
    daemonBig._putUsageDiskCache(
      sshCid,
      5,
      1700000100,
      { cascadeId: sshCid, stepCount: 5, lastModifiedSec: 1700000100, calls: 1, days: { '2026-11-18': { calls: 1, total: 100, blob: hugeStr } } },
      'ssh:old-oversized'
    );
    daemonBig._putUsageDiskCache(
      localCid,
      6,
      1700000900,
      { cascadeId: localCid, stepCount: 6, lastModifiedSec: 1700000900, calls: 2, days: { '2026-11-18': { calls: 2, total: 5000 } } },
      'local'
    );
    daemonBig._flushUsageDiskCache();
    assert.equal(fs.existsSync(bigCacheFile), true, '>4MB single-entry scope must evict oldest scope instead of aborting flush');
    const rawSaved = fs.readFileSync(bigCacheFile, 'utf8');
    assert.ok(Buffer.byteLength(rawSaved, 'utf8') <= 4 * 1024 * 1024, 'Flushed cache must stay strictly <= 4MB');
    const parsedSaved = JSON.parse(rawSaved);
    assert.equal(parsedSaved.scopes['ssh:old-oversized'], undefined, 'Oldest oversized scope entry must be evicted');
    assert.ok(parsedSaved.scopes.local[localCid], 'Newer normal local record must survive flush intact');
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('v1.0.7-beta.2 regression: renderer-rpc-adapter handles Protobuf BigInt timestamps in Redux summaries and falls back to Redux store when getAllCascadeTrajectories is absent', async () => {
  const vm = await import('node:vm');
  const { buildRendererRpcExpression, normalizeRendererSummaries } = await import(
    '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs'
  );
  const cid = '22779ae5-6a08-4dcb-b118-09731c05030a';
  const secNum = 1763400900;
  const secBig = BigInt(secNum);
  const reduxSums = {
    [cid]: {
      summary: '',
      stepCount: 6n,
      lastModifiedTime: { seconds: secBig, nanos: 0 },
      createdTime: { seconds: secBig, nanos: 0 },
      workspaces: [{ workspaceFolderAbsoluteUri: 'file:///d:/proj/vibe-coding' }],
      trajectoryMetadata: {
        workspaces: [{ workspaceFolderAbsoluteUri: 'file:///d:/proj/vibe-coding' }],
        nestingDepth: 0n,
      },
    },
  };
  // Also verify renderer-rpc-adapter GetAllCascadeTrajectories uses Redux Fiber store when getAllCascadeTrajectories is absent
  const lsWithoutGetAll = {
    getUserStatus: async () => ({}),
    getCascadeTrajectory: async () => ({}),
    searchConversations: async () => ({
      results: [{ cascadeId: cid, title: 'Backfilled Title', workspaceName: 'vibe-coding', lastModifiedTime: { seconds: secBig, nanos: 0 } }],
    }),
  };
  const anchorEl = {
    '__reactFiber$1': {
      memoizedProps: { store: { getState: () => ({ trajectorySummaries: { summaries: reduxSums } }) } },
      return: null,
    },
  };
  const rootEl = {
    '__reactContainer$1': {
      memoizedProps: { value: lsWithoutGetAll },
      child: null,
      sibling: null,
    },
  };
  const sandbox = vm.createContext({
    document: {
      getElementById: (id) => (id === 'root' ? rootEl : null),
      querySelectorAll: () => [anchorEl],
      body: rootEl,
    },
    WeakRef: globalThis.WeakRef,
    Promise,
  });
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const expr = buildRendererRpcExpression('GetAllCascadeTrajectories', {});
  const rpcRes = await vm.runInContext(expr, sandbox);
  assert.equal(rpcRes.ok, true);
  const norm = normalizeRendererSummaries(rpcRes.data);
  assert.equal(norm.trajectorySummaries[cid].summary, 'Backfilled Title');
  assert.equal(norm.trajectorySummaries[cid].stepCount, 6);
  assert.equal(norm.trajectorySummaries[cid].workspaces[0].workspaceFolderAbsoluteUri, 'file:///d:/proj/vibe-coding');
});

test('PR #33 hardening: renderer-rpc-adapter O(1) 1024 cap truncation, recency ordering, WeakRef store reuse & BigInt-free JSON output', async () => {
  const vm = await import('node:vm');
  const { buildRendererRpcExpression, normalizeRendererSummaries, protoTimestampToIso } = await import(
    '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs'
  );
  const mkGuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const baseSec = 1763400000;
  const reduxSums = {};
  for (let i = 0; i < 1020; i += 1) {
    reduxSums[mkGuid(i)] = {
      summary: i === 0 ? '' : `Redux #${i}`,
      stepCount: BigInt(i + 1),
      status: 2n,
      lastModifiedTime: { seconds: BigInt(baseSec + i), nanos: 0n },
      createdTime: { seconds: BigInt(baseSec), nanos: 0n },
    };
  }
  const searchResults = [
    // Backfill empty title on existing Redux entry
    { cascadeId: mkGuid(0), title: 'Backfilled Redux #0', workspaceName: 'ws-a', lastModifiedTime: { seconds: BigInt(baseSec), nanos: 0n } },
    // 10 older extra entries (should be truncated past cap 1024)
    ...Array.from({ length: 10 }, (_, idx) => ({
      cascadeId: mkGuid(2000 + idx),
      title: `Old Search #${idx}`,
      workspaceName: 'ws-old',
      lastModifiedTime: { seconds: BigInt(baseSec - 500 + idx), nanos: 0n },
    })),
    // 4 newest extra entries (must win the 4 remaining slots up to 1024)
    ...Array.from({ length: 4 }, (_, idx) => ({
      cascadeId: mkGuid(3000 + idx),
      title: `Fresh Search #${idx}`,
      workspaceName: 'ws-fresh',
      lastModifiedTime: { seconds: BigInt(baseSec + 5000 + idx), nanos: 0n },
    })),
    // Duplicate of a fresh entry must NOT consume an extra slot
    { cascadeId: mkGuid(3000), title: 'Dup Ignored', workspaceName: 'ws-fresh', lastModifiedTime: { seconds: BigInt(baseSec + 5000), nanos: 0n } },
  ];

  const lsMock = {
    getUserStatus: async () => ({}),
    getCascadeTrajectory: async () => ({}),
    searchConversations: async () => ({ results: searchResults }),
  };
  const reduxStore = { getState: () => ({ trajectorySummaries: { summaries: reduxSums } }) };
  const anchorEl = {
    '__reactFiber$9': {
      dependencies: { firstContext: { memoizedValue: { store: reduxStore }, next: null } },
      return: null,
    },
  };
  const rootEl = {
    '__reactContainer$9': {
      memoizedProps: { value: lsMock },
      child: null,
      sibling: null,
    },
  };
  let queryCalls = 0;
  let anchorsNow = [anchorEl];
  const sandbox = vm.createContext({
    document: {
      getElementById: (id) => (id === 'root' ? rootEl : null),
      querySelectorAll: () => { queryCalls += 1; return anchorsNow; },
      body: rootEl,
    },
    WeakRef: globalThis.WeakRef,
    Promise,
  });
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const expr = buildRendererRpcExpression('GetAllCascadeTrajectories', {});
  const res1 = await vm.runInContext(expr, sandbox);
  assert.equal(res1.ok, true);
  assert.doesNotThrow(() => JSON.stringify(res1), 'RPC payload must contain zero raw BigInt values');
  const map1 = res1.data.trajectorySummaries;
  assert.equal(Object.keys(map1).length, 1024, 'Merged Redux + searchConversations map must cap strictly at 1024 via O(1) counter');
  assert.equal(map1[mkGuid(0)].summary, 'Backfilled Redux #0', 'Empty Redux summary must be backfilled from searchConversations');
  assert.equal(map1[mkGuid(0)].stepCount, 1);
  assert.equal(map1[mkGuid(0)].status, 2);
  for (let idx = 0; idx < 4; idx += 1) {
    assert.ok(map1[mkGuid(3000 + idx)], `Newest search entry #${idx} must be kept within 1024 cap`);
  }
  assert.equal(map1[mkGuid(2000)], undefined, 'Older search entry beyond 1024 cap must be evicted');
  assert.equal(Object.keys(sandbox).includes('__agPrismStoreRef'), false, '__agPrismStoreRef must be non-enumerable');

  // Second invocation must reuse WeakRef cached store even if DOM query returns no anchors
  anchorsNow = [];
  const res2 = await vm.runInContext(expr, sandbox);
  assert.equal(res2.ok, true);
  assert.equal(queryCalls, 1, 'Second invocation must hit WeakRef store cache without re-scanning DOM');
  assert.equal(Object.keys(res2.data.trajectorySummaries).length, 1024);

  // Verify protoTimestampToIso handles direct BigInt timestamps and normalizeRendererSummaries preserves BigInt stepCount
  assert.equal(protoTimestampToIso(BigInt(baseSec)), new Date(baseSec * 1000).toISOString());
  const norm = normalizeRendererSummaries({
    trajectorySummaries: {
      [mkGuid(7)]: { summary: 'BigInt Step', stepCount: 42n, lastModifiedTime: BigInt(baseSec) },
    },
  });
  assert.equal(norm.trajectorySummaries[mkGuid(7)].stepCount, 42);
  assert.equal(norm.trajectorySummaries[mkGuid(7)].lastModifiedTime, new Date(baseSec * 1000).toISOString());
});

test('PR #33 hardening: usage-core BigInt safety across analyzeTrajectoryForUsage, mergeUsageRecordDelta, aggregateUsageRollup, quotaForecast & formatters', () => {
  const stepSec = 1763400900;
  const stepDate = new Date(stepSec * 1000);
  const expectedDay = usageCore.homeDayKey(BigInt(stepSec * 1000));
  const expectedHour = stepDate.getHours();

  const rec = usageCore.analyzeTrajectoryForUsage(
    {
      numTotalSteps: 8n,
      numTotalGeneratorMetadata: 1n,
      trajectory: {
        cascadeId: 'cid-big-1',
        steps: [{ metadata: { createdAt: { seconds: BigInt(stepSec), nanos: 500000000n } } }],
        generatorMetadata: [
          {
            stepIndices: [0n],
            chatModel: {
              modelDisplayName: 'Gemini 4 Carbon',
              usage: {
                inputTokens: 1200n,
                outputTokens: 300n,
                cacheReadTokens: 500n,
                cacheWriteTokens: 100n,
              },
            },
          },
        ],
      },
    },
    {
      stepCount: 8n,
      createdTime: BigInt(stepSec - 60),
      lastModifiedTime: { seconds: BigInt(stepSec + 30), nanos: 0n },
      trajectoryMetadata: { nestingDepth: 1n },
    },
    'cid-big-1'
  );
  assert.doesNotThrow(() => JSON.stringify(rec), 'analyzeTrajectoryForUsage result must be JSON-serializable without BigInt');
  assert.equal(rec.stepCount, 8);
  assert.equal(rec.gmCount, 1);
  assert.equal(rec.lastModifiedSec, stepSec + 30);
  assert.equal(rec.subagent, true);
  assert.equal(rec.calls, 1);
  assert.equal(rec.days[expectedDay].total, 2100);
  assert.equal(rec.days[expectedDay].hours[expectedHour], 1, 'BigInt stepIndices [0n] must resolve stepTime Map entry');

  // mergeUsageRecordDelta with BigInt fields inside BOTH baseRec (models + hours) and deltaRec
  const baseHours = new Array(24).fill(0n);
  baseHours[expectedHour] = 1n;
  const deltaHours = new Array(24).fill(0n);
  deltaHours[expectedHour] = 2n;
  const merged = usageCore.mergeUsageRecordDelta(
    {
      cascadeId: 'cid-big-1',
      stepCount: 4n,
      lastModifiedSec: BigInt(stepSec),
      gmCount: 1n,
      calls: 1n,
      days: {
        [expectedDay]: {
          calls: 1n,
          input: 100n,
          output: 50n,
          cacheRead: 25n,
          cacheWrite: 0n,
          total: 175n,
          hours: baseHours,
          models: { 'Gemini 4 Carbon': { input: 100n, output: 50n, cacheRead: 25n, cacheWrite: 0n, total: 175n, calls: 1n } },
        },
      },
    },
    {
      calls: 2n,
      days: {
        [expectedDay]: {
          calls: 2n,
          input: 200n,
          output: 100n,
          cacheRead: 75n,
          cacheWrite: 25n,
          total: 400n,
          hours: deltaHours,
          models: { 'Gemini 4 Carbon': { input: 200n, output: 100n, cacheRead: 75n, cacheWrite: 25n, total: 400n, calls: 2n } },
        },
      },
    },
    { stepCount: 9n, lastModifiedSec: BigInt(stepSec + 90), gmCount: 3n }
  );
  assert.doesNotThrow(() => JSON.stringify(merged), 'mergeUsageRecordDelta must coerce BigInt fields to plain numbers');
  assert.equal(merged.calls, 3);
  assert.equal(merged.stepCount, 9);
  assert.equal(merged.gmCount, 3);
  assert.equal(merged.days[expectedDay].total, 575);
  assert.equal(merged.days[expectedDay].hours[expectedHour], 3);
  assert.equal(merged.days[expectedDay].models['Gemini 4 Carbon'].total, 575);

  // aggregateUsageRollup with raw BigInt record
  const rollup = usageCore.aggregateUsageRollup([merged], 'all', 0.07, 'zh-CN', stepDate);
  assert.doesNotThrow(() => JSON.stringify(rollup));
  assert.equal(rollup.tokens, 575);
  assert.equal(rollup.calls, 3);

  // quotaForecast, shortEta, durSec, tsSec, fmtResetTime, axisMax with BigInt & Protobuf Timestamp
  const nowMs = stepSec * 1000;
  const fcProto = usageCore.quotaForecast({ remaining: 0.6, resetTime: { seconds: BigInt(stepSec + 7200), nanos: 0n } }, '5h', BigInt(nowMs));
  assert.ok(fcProto && fcProto.resetInMs === 7200 * 1000, 'quotaForecast must support Protobuf BigInt Timestamp resetTime');
  const fcBig = usageCore.quotaForecast({ remaining: 1n, resetAt: BigInt(stepSec + 3600) }, '5h', nowMs);
  assert.ok(fcBig && fcBig.remaining === 1 && fcBig.resetInMs === 3600 * 1000, 'quotaForecast must support direct BigInt resetAt and remaining');
  assert.equal(usageCore.shortEta(3600000n, 'en'), '1h 0m');
  assert.equal(usageCore.durSec({ seconds: 3n, nanos: 500000000n }), 3.5);
  assert.equal(usageCore.tsSec(BigInt(stepSec)), stepSec);
  assert.equal(usageCore.fmtResetTime({ seconds: BigInt(stepSec + 3600), nanos: 0n }, 'en', BigInt(stepSec)), '1h 0m');
  assert.equal(usageCore.axisMax(12500n), 20000);
});

test('Redteam #256 P1 #6: renderer-rpc-adapter merges before 1024 cap, supports bigint/number ts/tsSec, skips unrelated Redux stores & blocks prototype pollution', async () => {
  const vm = await import('node:vm');
  const {
    buildRendererRpcExpression,
    normalizeRendererSummaries,
    normalizeRendererTrajectory,
    protoTimestampToIso,
  } = await import('../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs');

  const mkGuid = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const baseSec = 1763500000;

  // 1) Redux already has 1030 (>1024) older sessions + prototype-pollution decoy keys
  const reduxSums = Object.create(null);
  for (let i = 0; i < 1030; i += 1) {
    reduxSums[mkGuid(i)] = {
      summary: i === 1029 ? '' : `Redux Session #${i}`,
      stepCount: BigInt(i + 1),
      status: 1n,
      lastModifiedTime: i % 4 === 0
        ? BigInt(baseSec + i) // raw bigint seconds
        : i % 4 === 1
          ? BigInt((baseSec + i) * 1000) // raw bigint ms
          : i % 4 === 2
            ? baseSec + i // raw number seconds
            : (baseSec + i) * 1000, // raw number ms
      createdTime: BigInt(baseSec - 100),
      workspaces: [{ workspaceFolderAbsoluteUri: 'file:///d:/proj/main' }],
      trajectoryMetadata: { parentConversationId: '', rootConversationId: '', nestingDepth: 0n },
    };
  }
  reduxSums['__proto__'] = { summary: 'evil-proto', lastModifiedTime: BigInt(baseSec + 999999) };
  reduxSums['constructor'] = { summary: 'evil-ctor', lastModifiedTime: BigInt(baseSec + 999999) };
  reduxSums['not-a-guid'] = { summary: 'evil-invalid', lastModifiedTime: BigInt(baseSec + 999999) };

  const activeNew1 = mkGuid(9001);
  const activeNew2 = mkGuid(9002);
  const activeNew3 = mkGuid(9003);
  const searchResults = [
    // New active sessions missing from Redux, with newer bigint / number / proto timestamps
    { cascadeId: activeNew1.toUpperCase(), title: 'Brand New Active #1', workspaceName: 'ws-live', lastModifiedTime: BigInt(baseSec + 50000) },
    { cascadeId: activeNew2, title: 'Brand New Active #2', workspaceName: 'ws-live', lastModifiedTime: (baseSec + 50001) * 1000 },
    { cascadeId: activeNew3, title: 'Brand New Active #3', workspaceName: 'ws-live', lastModifiedTime: { seconds: BigInt(baseSec + 50002), nanos: 500000000n } },
    // Backfill empty title on latest Redux entry without losing its stepCount/workspaces
    { cascadeId: mkGuid(1029), title: 'Backfilled Latest Redux', workspaceName: 'ws-ignored', lastModifiedTime: BigInt(baseSec + 1029) },
    // Malicious / non-GUID keys in search results
    { cascadeId: '__proto__', title: 'polluted', lastModifiedTime: BigInt(baseSec + 999999) },
    { cascadeId: 'prototype', title: 'polluted', lastModifiedTime: BigInt(baseSec + 999999) },
    { cascadeId: '../escape', title: 'invalid', lastModifiedTime: BigInt(baseSec + 999999) },
  ];

  // Unrelated Redux stores appear FIRST in DOM/Fiber before the real summaries store
  const unrelatedStore1 = { getState: () => ({ ui: { theme: 'dark' } }) };
  const unrelatedStore2 = { getState: () => ({ notifications: [] }) };
  const realStore = { getState: () => ({ trajectorySummaries: { summaries: reduxSums } }) };

  const anchorWithUnrelated = {
    '__reactFiber$u': {
      memoizedProps: { store: unrelatedStore1 },
      dependencies: { firstContext: { memoizedValue: { store: unrelatedStore2 }, next: null } },
      return: null,
    },
  };
  const anchorWithReal = {
    '__reactFiber$r': {
      memoizedProps: { store: unrelatedStore1 },
      return: {
        memoizedProps: {},
        dependencies: {
          firstContext: {
            memoizedValue: { store: unrelatedStore2 },
            next: { memoizedValue: { store: realStore }, next: null },
          },
        },
        return: null,
      },
    },
  };

  const lsMock = {
    getUserStatus: async () => ({}),
    getCascadeTrajectory: async () => ({
      status: 1,
      numTotalSteps: 1,
      numTotalGeneratorMetadata: 1,
      trajectory: {
        cascadeId: activeNew1,
        steps: [{ type: 14, step: { case: 'userInput', value: {} }, metadata: { createdAt: BigInt(baseSec + 50000) } }],
        generatorMetadata: [
          {
            stepIndices: [0],
            chatModel: {
              model: 1427,
              timeToFirstToken: 1.25,
              streamingDuration: 4,
              usage: { inputTokens: '100', outputTokens: '200', apiProvider: 24, responseId: 'dur-check' },
              chatStartMetadata: { createdAt: BigInt((baseSec + 50000) * 1000) },
            },
          },
        ],
      },
    }),
    searchConversations: async () => ({ results: searchResults }),
  };

  const rootEl = {
    '__reactContainer$sec': {
      memoizedProps: { value: lsMock },
      child: null,
      sibling: null,
    },
  };

  let queryCalls = 0;
  let currentAnchors = [anchorWithUnrelated, anchorWithReal];
  const sandbox = vm.createContext({
    document: {
      getElementById: (id) => (id === 'root' ? rootEl : null),
      querySelectorAll: () => {
        queryCalls += 1;
        return currentAnchors;
      },
      body: rootEl,
    },
    WeakRef: globalThis.WeakRef,
    Promise,
  });
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const expr = buildRendererRpcExpression('GetAllCascadeTrajectories', {});
  const res = await vm.runInContext(expr, sandbox);
  assert.equal(res.ok, true);
  assert.doesNotThrow(() => JSON.stringify(res), 'Merged summaries payload must contain zero raw BigInt values');

  const map = res.data.trajectorySummaries;
  // 4) Prototype pollution guard: null-prototype map & strict GUID keys only
  assert.equal(Object.getPrototypeOf(map), null, 'trajectorySummaries map must use Object.create(null)');
  assert.equal(Object.prototype.polluted, undefined, 'Object.prototype must never be polluted');
  assert.equal(Object.prototype.hasOwnProperty.call(map, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(map, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(map, 'prototype'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(map, 'not-a-guid'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(map, '../escape'), false);

  // 1) Merge-then-truncate 1024 cap: all 3 brand-new active sessions must beat oldest Redux records
  const keys = Object.keys(map);
  assert.equal(keys.length, 1024, 'Merged map must truncate strictly to 1024 after merging');
  assert.equal(map[activeNew1]?.summary, 'Brand New Active #1', 'Newest search session #1 must not be dropped when Redux has >=1024 records');
  assert.equal(map[activeNew2]?.summary, 'Brand New Active #2', 'Newest search session #2 must not be dropped when Redux has >=1024 records');
  assert.equal(map[activeNew3]?.summary, 'Brand New Active #3', 'Newest search session #3 must not be dropped when Redux has >=1024 records');
  assert.equal(map[mkGuid(0)], undefined, 'Oldest Redux sessions beyond top 1024 must be evicted');
  assert.equal(map[mkGuid(8)], undefined, 'Oldest Redux sessions beyond top 1024 (1033-1024=9 evicted) must be evicted');
  assert.ok(map[mkGuid(9)], '1024th newest session must be retained');
  assert.equal(map[mkGuid(1029)].summary, 'Backfilled Latest Redux', 'Title backfill must merge into existing Redux entry');
  assert.equal(map[mkGuid(1029)].stepCount, 1030, 'Existing Redux stepCount must be preserved after merge');
  assert.equal(map[mkGuid(1029)].workspaces[0].workspaceFolderAbsoluteUri, 'file:///d:/proj/main', 'Existing Redux workspaces must be preserved');

  // 2) Inline ts() / tsSec() match protoTimestampToIso for raw bigint & number timestamps (sec and ms)
  assert.equal(map[activeNew1].lastModifiedTime, protoTimestampToIso(BigInt(baseSec + 50000)));
  assert.equal(map[activeNew2].lastModifiedTime, protoTimestampToIso((baseSec + 50001) * 1000));
  assert.equal(map[mkGuid(1028)].lastModifiedTime, protoTimestampToIso(BigInt(baseSec + 1028)));
  assert.equal(map[mkGuid(1026)].lastModifiedTime, protoTimestampToIso(baseSec + 1026));
  const normSums = normalizeRendererSummaries(res.data);
  assert.equal(normSums.trajectorySummaries[activeNew1].lastModifiedTime, new Date((baseSec + 50000) * 1000).toISOString());
  assert.equal(normSums.trajectorySummaries[activeNew2].lastModifiedTime, new Date((baseSec + 50001) * 1000).toISOString());

  // 3) Unrelated Redux store was NOT cached; realStore WAS cached so second call does 0 DOM scans
  assert.equal(queryCalls, 1);
  currentAnchors = [];
  const resCached = await vm.runInContext(expr, sandbox);
  assert.equal(resCached.ok, true);
  assert.equal(queryCalls, 1, 'Real Redux store must be cached while unrelated stores are ignored');
  assert.equal(Object.keys(resCached.data.trajectorySummaries).length, 1024);

  // Verify dur() preserves numeric durations without converting them to 1970 ISO timestamps
  const trajExpr = buildRendererRpcExpression('GetCascadeTrajectory', { cascadeId: activeNew1 });
  const trajRes = await vm.runInContext(trajExpr, sandbox);
  assert.equal(trajRes.ok, true);
  assert.equal(trajRes.data.trajectory.generatorMetadata[0].chatModel.timeToFirstToken, 1.25);
  assert.equal(trajRes.data.trajectory.generatorMetadata[0].chatModel.streamingDuration, 4);
  const normTraj = normalizeRendererTrajectory(trajRes.data, activeNew1);
  assert.equal(normTraj.trajectory.generatorMetadata[0].chatModel.timeToFirstToken, 1.25);
  assert.equal(normTraj.trajectory.generatorMetadata[0].chatModel.streamingDuration, 4);
  assert.equal(normTraj.trajectory.steps[0].metadata.createdAt, new Date((baseSec + 50000) * 1000).toISOString());
});

test('Deleted conversations preserve historical token usage across daemon list-summaries', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { PrismDaemon } = await import('../sidecars/daemon/main.mjs');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-deleted-usage-'));
  const cachePath = path.join(tmpDir, 'usage-rollup-cache.json');
  const repoRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

  const liveId = 'aaaaaaaa-1111-4111-8111-111111111111';
  const deletedId = 'bbbbbbbb-2222-4222-8222-222222222222';
  const emptyDeletedId = 'cccccccc-3333-4333-8333-333333333333';
  const sshDeletedId = 'dddddddd-4444-4444-8444-444444444444';
  const nowSec = 1763500000;

  const makeDayRec = (id, total, calls, stepCount) => ({
    cascadeId: id,
    stepCount,
    lastModifiedSec: nowSec,
    gmCount: calls,
    calls,
    workspace: 'busy-bohr',
    days: {
      '2026-11-24': {
        calls,
        input: Math.floor(total * 0.6),
        output: Math.floor(total * 0.4),
        cacheRead: 0,
        cacheWrite: 0,
        total,
        hours: new Array(24).fill(0),
        models: total > 0 ? { 'Gemini 4 Neon': { input: Math.floor(total * 0.6), output: Math.floor(total * 0.4), cacheRead: 0, cacheWrite: 0, total, calls } } : {},
      },
    },
  });

  try {
    // 1) Backend daemon: diskCache contains liveId, deletedId (real usage), emptyDeletedId (0 tokens), and sshDeletedId (different scope)
    const daemon = new PrismDaemon({ rootDir: repoRoot, usageCachePath: cachePath, silent: true });
    daemon._discoverLocalAppConversations = () => [];
    daemon._putUsageDiskCache(liveId, 4, nowSec, makeDayRec(liveId, 10000, 2, 4), 'local');
    daemon._putUsageDiskCache(deletedId, 6, nowSec - 60, makeDayRec(deletedId, 42000, 5, 6), 'local');
    daemon._putUsageDiskCache(emptyDeletedId, 1, nowSec - 120, makeDayRec(emptyDeletedId, 0, 0, 1), 'local');
    daemon._putUsageDiskCache(sshDeletedId, 5, nowSec - 30, makeDayRec(sshDeletedId, 99000, 3, 5), 'ssh:prod-box');
    daemon._flushUsageDiskCache();

    // Cold daemon where only liveId remains in GetAllCascadeTrajectories (deletedId was deleted by user)
    const daemon2 = new PrismDaemon({ rootDir: repoRoot, usageCachePath: cachePath, silent: true });
    daemon2._discoverLocalAppConversations = () => [];
    daemon2._lazyLsClient = {
      server: { port: 12349, mode: 'http' },
      call: async (method) => {
        if (method === 'GetAllCascadeTrajectories') {
          return { trajectorySummaries: { [liveId]: { stepCount: 4, lastModifiedTime: { seconds: String(nowSec) } } } };
        }
        return {};
      },
    };
    const listRes = await daemon2.fetchUsageRollupBatch(null, { action: 'list-summaries' });
    assert.equal(listRes.ok, true);
    const byId = new Map(listRes.records.map((r) => [r.id, r]));
    assert.equal(byId.has(liveId), true, 'Live conversation must be returned');
    assert.equal(byId.has(deletedId), true, 'Deleted conversation with real token usage must still be returned from disk cache');
    assert.equal(byId.get(deletedId).archived, true, 'Deleted historical record must be flagged archived: true');
    assert.equal(byId.has(emptyDeletedId), false, 'Deleted 0-token record must not be re-emitted');
    assert.equal(byId.has(sshDeletedId), false, 'Other scope (ssh:prod-box) archived records must never leak into local scope');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Self-referential rootConversationId on main conversations is never misclassified as subagent and auto-heals poisoned caches', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { PrismDaemon } = await import('../sidecars/daemon/main.mjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-prism-self-root-'));
  const cacheFile = path.join(tmpDir, 'usage-cache.json');
  const nowSec = Math.floor(Date.now() / 1000);
  const dKey = usageCore.homeDayKey(new Date(nowSec * 1000));
  const mainId = '37df370c-2a64-4ad4-a9d6-9fd7429ea757';
  const subId = 'd17837e3-f5b2-4220-9d1b-5bf39df8979d';

  // 1) usage-core: rootConversationId === cascadeId must NOT yield self parentId or subagent=true
  const mainSummary = {
    cascadeId: mainId,
    stepCount: 20,
    lastModifiedTime: { seconds: nowSec },
    rootConversationId: mainId,
    trajectoryMetadata: { parentConversationId: '', rootConversationId: mainId, nestingDepth: 0 },
  };
  assert.equal(usageCore.isSubagentSummary(mainSummary, mainId), false);
  const analyzedMain = usageCore.analyzeTrajectoryForUsage(
    {
      numTotalSteps: 20,
      trajectory: {
        cascadeId: mainId,
        steps: [{ metadata: { createdAt: new Date(nowSec * 1000).toISOString() } }],
        generatorMetadata: [{ chatModel: { model: 'Gemini 4 Neon', usage: { inputTokens: 1000, outputTokens: 200 } } }],
      },
    },
    mainSummary,
    mainId
  );
  assert.equal(analyzedMain.subagent, false, 'Main conversation with rootConversationId===self must stay subagent=false');
  assert.equal(analyzedMain.parentId, '', 'Main conversation with rootConversationId===self must have empty parentId');

  // Real subagent (parentConversationId !== self) must remain subagent=true
  const subSummary = {
    cascadeId: subId,
    stepCount: 8,
    lastModifiedTime: { seconds: nowSec },
    parentConversationId: mainId,
    rootConversationId: mainId,
    trajectoryMetadata: { parentConversationId: mainId, rootConversationId: mainId, nestingDepth: 1 },
  };
  assert.equal(usageCore.isSubagentSummary(subSummary, subId), true);

  // 2) aggregateUsageRollup auto-heals legacy poisoned { cascadeId: X, parentId: X, subagent: true } records
  const poisonedMainRec = {
    cascadeId: mainId,
    stepCount: 20,
    lastModifiedSec: nowSec,
    gmCount: 5,
    subagent: true,
    workspace: 'PCL',
    parentId: mainId,
    calls: 5,
    days: { [dKey]: { calls: 5, input: 1000, output: 200, cacheRead: 0, cacheWrite: 0, total: 1200, hours: new Array(24).fill(0), models: { 'Gemini 4': { input: 1000, output: 200, cacheRead: 0, cacheWrite: 0, total: 1200, calls: 5 } } } },
  };
  const realSubRec = {
    cascadeId: subId,
    stepCount: 8,
    lastModifiedSec: nowSec,
    gmCount: 2,
    subagent: true,
    workspace: 'PCL',
    parentId: mainId,
    calls: 2,
    days: { [dKey]: { calls: 2, input: 300, output: 100, cacheRead: 0, cacheWrite: 0, total: 400, hours: new Array(24).fill(0), models: { 'Gemini 4': { input: 300, output: 100, cacheRead: 0, cacheWrite: 0, total: 400, calls: 2 } } } },
  };
  const agg = usageCore.aggregateUsageRollup([poisonedMainRec, realSubRec], 'all', 0.1, true, new Date(nowSec * 1000));
  assert.equal(agg.sessions, 1, 'Self-parent poisoned main record must be counted as a main session');
  assert.equal(agg.subagentSessions, 1, 'Real subagent must still be counted as a subagent session');
  assert.equal(agg.mainTokens, 1200, 'Poisoned main tokens must count under mainTokens, not subagentTokens');
  assert.equal(agg.subagentTokens, 400);

  // 3) Daemon disk cache auto-heals poisoned self-parent record on load & strips self rootId in summaries
  fs.writeFileSync(
    cacheFile,
    JSON.stringify({
      version: 2,
      scopes: {
        local: {
          [mainId]: { stepCount: 20, lastModifiedSec: nowSec, record: poisonedMainRec },
          [subId]: { stepCount: 8, lastModifiedSec: nowSec, record: realSubRec },
        },
      },
    }),
    'utf8'
  );
  const repoRoot = path.resolve(require('node:url').fileURLToPath(import.meta.url), '..', '..');
  const daemon = new PrismDaemon({ rootDir: repoRoot, usageCachePath: cacheFile, silent: true });
  daemon._discoverLocalAppConversations = () => [];
  daemon._lazyLsClient = {
    server: { port: 12349, mode: 'http' },
    call: async (method) => {
      if (method === 'GetAllCascadeTrajectories') {
        return {
          trajectorySummaries: {
            [mainId]: { stepCount: 20, lastModifiedTime: { seconds: String(nowSec) }, trajectoryMetadata: { parentConversationId: '', rootConversationId: mainId, nestingDepth: 0 } },
            [subId]: { stepCount: 8, lastModifiedTime: { seconds: String(nowSec) }, trajectoryMetadata: { parentConversationId: mainId, rootConversationId: mainId, nestingDepth: 1 } },
          },
        };
      }
      return {};
    },
  };
  const listRes = await daemon.fetchUsageRollupBatch([], { action: 'list-summaries', scopeKey: 'local' });
  const mainSumOut = listRes.summaries.find((s) => s.id === mainId);
  const mainRecOut = listRes.records.find((r) => r.id === mainId)?.record;
  const subRecOut = listRes.records.find((r) => r.id === subId)?.record;
  assert.equal(mainSumOut?.subagent, false, 'Daemon summary for main conv must have subagent=false');
  assert.equal(mainSumOut?.rootId, undefined, 'Daemon summary must strip self-referential rootId');
  assert.equal(mainRecOut?.subagent, false, 'Daemon disk cache must auto-heal poisoned main record subagent->false');
  assert.equal(mainRecOut?.parentId, '', 'Daemon disk cache must auto-heal poisoned self parentId->empty');
  assert.equal(subRecOut?.subagent, true, 'Real subagent record must stay subagent=true');
  daemon._flushUsageDiskCache();

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Boundary: legacy poisoned { cascadeId: X, subagent: true, parentId: "", rootId: X } is fully healed across usage-core, daemon, and archive catalog', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { PrismDaemon } = await import('../sidecars/daemon/main.mjs');
  const arch = await import('../sidecars/daemon/conversation-archive.mjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-prism-self-root-empty-parent-'));
  const cacheFile = path.join(tmpDir, 'usage-cache.json');
  const archiveDir = path.join(tmpDir, 'archive');
  const nowSec = Math.floor(Date.now() / 1000);
  const dKey = usageCore.homeDayKey(new Date(nowSec * 1000));
  const mainId = '4a5b6c7d-1234-4abc-8def-112233445566';
  const mainIdUpper = mainId.toUpperCase();
  const archivedMainId = '7d6c5b4a-4321-4cba-9fed-665544332211';

  const makeRootPoisonRec = (id, rootVal, tok) => ({
    cascadeId: id,
    stepCount: 12,
    lastModifiedSec: nowSec,
    gmCount: 3,
    subagent: true,
    workspace: 'prism-lab',
    parentId: '',
    rootId: rootVal,
    calls: 3,
    days: {
      [dKey]: {
        calls: 3,
        input: Math.floor(tok * 0.7),
        output: Math.ceil(tok * 0.3),
        cacheRead: 0,
        cacheWrite: 0,
        total: tok,
        hours: new Array(24).fill(0),
        models: { 'Gemini 4 Carbon': { input: Math.floor(tok * 0.7), output: Math.ceil(tok * 0.3), cacheRead: 0, cacheWrite: 0, total: tok, calls: 3 } },
      },
    },
  });

  const poisonedRec = makeRootPoisonRec(mainId, mainIdUpper, 2000);
  const poisonedArchivedRec = makeRootPoisonRec(archivedMainId, archivedMainId, 1500);

  // 1) usage-core: isSubagentSummary / mergeUsageRecordDelta / aggregateUsageRollup all heal empty-parent self-rootId (case-insensitive)
  assert.equal(usageCore.isSubagentSummary({ cascadeId: mainId, subagent: true, parentId: '', rootId: mainIdUpper }), false);
  const merged = usageCore.mergeUsageRecordDelta(
    poisonedRec,
    { calls: 1, days: { [dKey]: { calls: 1, input: 400, output: 100, cacheRead: 0, cacheWrite: 0, total: 500, hours: new Array(24).fill(0), models: {} } } },
    { cascadeId: mainId, stepCount: 14, lastModifiedSec: nowSec + 5 }
  );
  assert.equal(merged.subagent, false, 'mergeUsageRecordDelta must heal poisoned baseRec with empty parentId and self rootId');
  assert.equal(merged.parentId, '');
  const agg = usageCore.aggregateUsageRollup([poisonedRec], 'all', 0.1, true, new Date(nowSec * 1000));
  assert.equal(agg.sessions, 1, 'aggregateUsageRollup must count empty-parent self-rootId record as main session');
  assert.equal(agg.subagentSessions, 0);
  assert.equal(agg.mainTokens, 2000);
  assert.equal(agg.subagentTokens, 0);

  // 2) Daemon: strips self-referential rootId from summaries, heals both live & archived disk records, and sanitizes fetch-batch hits
  fs.writeFileSync(
    cacheFile,
    JSON.stringify({
      version: 2,
      scopes: {
        local: {
          [mainId]: { stepCount: 12, lastModifiedSec: nowSec, record: poisonedRec },
          [archivedMainId]: { stepCount: 12, lastModifiedSec: nowSec - 60, record: poisonedArchivedRec },
        },
      },
    }),
    'utf8'
  );
  const repoRoot = path.resolve(require('node:url').fileURLToPath(import.meta.url), '..', '..');
  const daemon = new PrismDaemon({ rootDir: repoRoot, usageCachePath: cacheFile, silent: true });
  daemon._discoverLocalAppConversations = () => [];
  daemon._lazyLsClient = {
    server: { port: 12350, mode: 'http' },
    call: async (method) => {
      if (method === 'GetAllCascadeTrajectories') {
        return {
          trajectorySummaries: {
            [mainId]: {
              stepCount: 12,
              lastModifiedTime: { seconds: String(nowSec) },
              subagent: true,
              parentId: '',
              rootId: mainIdUpper,
              trajectoryMetadata: { parentConversationId: '', rootConversationId: mainIdUpper, nestingDepth: 0 },
            },
          },
        };
      }
      return {};
    },
  };
  const listRes = await daemon.fetchUsageRollupBatch([], { action: 'list-summaries', scopeKey: 'local' });
  const liveSum = listRes.summaries.find((s) => s.id === mainId);
  const liveRec = listRes.records.find((r) => r.id === mainId)?.record;
  const archItem = listRes.records.find((r) => r.id === archivedMainId);
  assert.equal(liveSum?.subagent, false, 'Daemon summary must ignore self-rootId poisoned subagent flag');
  assert.equal(liveSum?.rootId, undefined, 'Daemon summary must strip self-referential rootId (case-insensitive)');
  assert.equal(liveRec?.subagent, false, 'Daemon disk cache must heal live empty-parent self-rootId record');
  assert.equal(liveRec?.rootId, undefined, 'Daemon disk cache must remove self-referential rootId from live record');
  assert.equal(archItem?.archived, true, 'Archived deleted record must remain flagged archived: true');
  assert.equal(archItem?.record?.subagent, false, 'Daemon disk cache must also heal archived empty-parent self-rootId record');
  assert.equal(archItem?.record?.rootId, undefined, 'Daemon disk cache must strip self rootId from archived record');

  const batchRes = await daemon.fetchUsageRollupBatch(
    [{ id: mainId, stepCount: 12, lastModifiedSec: nowSec, subagent: true, parentId: '', rootId: mainIdUpper }],
    { action: 'fetch-batch', scopeKey: 'local' }
  );
  assert.equal(batchRes.records[0]?.subagent, false, 'fetch-batch must not re-poison disk cache hit when item sends self rootId');
  assert.equal(batchRes.records[0]?.record?.subagent, false);
  assert.equal(batchRes.records[0]?.record?.rootId, undefined);
  daemon._flushUsageDiskCache();

  // 3) conversation-archive: saveCatalogIndex must not persist self-referential parentId/rootId into .last-catalog-index.json
  arch.saveCatalogIndex(archiveDir, {
    [mainId]: { summary: 'Main With Self Refs', parentId: mainIdUpper, rootConversationId: mainIdUpper, subagent: true },
  });
  const catalogJson = arch.loadCatalogIndex(archiveDir);
  assert.equal(catalogJson.entries[mainId]?.subagent, false, 'Catalog index must classify self-ref entry as main');
  assert.equal(catalogJson.entries[mainId]?.parentId, undefined, 'Catalog index must not write self-referential parentId');
  assert.equal(catalogJson.entries[mainId]?.rootId, undefined, 'Catalog index must not write self-referential rootId');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
