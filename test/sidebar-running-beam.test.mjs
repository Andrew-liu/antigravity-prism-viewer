import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { createSettingsMiniDom } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const beamMod = require(path.join(ROOT, 'src', 'runtime', 'sidebar-running-beam.js'));

test('Ch19 sidebarBeam schema, default 0-byte gating, and on-demand compilation', () => {
  assert.equal(cdp.DEFAULT_CONFIG.sidebarRunningEffect, 'sweep');
  assert.equal(cdp.DEFAULT_CONFIG.sidebarRunningPalette, 'gemini');
  for (const fx of ['native', 'prism', 'sweep', 'pulse-inner', 'pulse-outside']) {
    assert.equal(cdp.validateConfigEntry('sidebarRunningEffect', fx), true, `valid effect ${fx}`);
  }
  assert.equal(cdp.validateConfigEntry('sidebarRunningEffect', 'invalid-fx'), false);
  for (const pal of ['gemini', 'aurora', 'colorful', 'neon', 'accent']) {
    assert.equal(cdp.validateConfigEntry('sidebarRunningPalette', pal), true, `valid palette ${pal}`);
  }
  assert.equal(cdp.validateConfigEntry('sidebarRunningPalette', 'bad-pal'), false);

  // 0-byte gate when native or prism
  assert.equal(cdp.shouldEnableSidebarBeam({ sidebarRunningEffect: 'native' }), false);
  assert.equal(cdp.shouldEnableSidebarBeam({ sidebarRunningEffect: 'prism' }), false);
  assert.equal(cdp.buildSidebarBeamChannelExpression({ sidebarRunningEffect: 'native' }, { noDiskCache: true }), '');
  assert.equal(cdp.buildSidebarBeamChannelExpression({ sidebarRunningEffect: 'prism' }, { noDiskCache: true }), '');

  // Compiles under 32 KB budget for all 3 PowerTools modes
  for (const fx of ['sweep', 'pulse-inner', 'pulse-outside']) {
    assert.equal(cdp.shouldEnableSidebarBeam({ sidebarRunningEffect: fx }), true);
    const expr = cdp.buildSidebarBeamChannelExpression(
      { sidebarRunningEffect: fx, sidebarRunningPalette: 'aurora' },
      { noDiskCache: true }
    );
    assert.ok(expr.length > 500, `channel expression built for ${fx}`);
    assert.ok(Buffer.byteLength(expr, 'utf8') <= 32 * 1024, `channel ${fx} within 32KB budget`);
  }

  // Channel registry SSOT presence
  const ch = cdp.findChannel('sidebarBeam');
  assert.ok(ch, 'sidebarBeam registered in CHANNEL_REGISTRY');
  assert.equal(ch.channelNumber, 19);
  assert.equal(Boolean(ch.teardown), true);
});

test('Ch19 sidebarBeam runtime mounts beam layers, detects waiting state, switches modes, and tears down cleanly', () => {
  const { doc: document, win: window } = createSettingsMiniDom();
  const rowRun = document.createElement('div');
  rowRun.setAttribute('data-testid', 'conversation-row-sidebar');
  rowRun.setAttribute('data-ag-cs-row-running', '1');
  const spinner = document.createElement('span');
  spinner.setAttribute('data-testid', 'status-loading-spinner');
  rowRun.appendChild(spinner);

  const rowWait = document.createElement('div');
  rowWait.setAttribute('data-testid', 'conversation-row-sidebar');
  const waitBadge = document.createElement('span');
  waitBadge.setAttribute('data-status', 'waiting');
  rowWait.appendChild(waitBadge);

  const rowIdle = document.createElement('div');
  rowIdle.setAttribute('data-testid', 'conversation-row-sidebar');

  document.body.appendChild(rowRun);
  document.body.appendChild(rowWait);
  document.body.appendChild(rowIdle);

  const ctl = beamMod.createSidebarBeamController(
    { sidebarRunningEffect: 'sweep', sidebarRunningPalette: 'gemini' },
    { win: window, doc: document, autoPoll: false }
  );

  assert.equal(Boolean(document.getElementById(beamMod.STYLE_ID)), true);
  assert.equal(document.documentElement.getAttribute('data-ag-cs-run-fx'), 'sweep');
  assert.equal(document.documentElement.getAttribute('data-ag-cs-run-pal'), 'gemini');
  assert.equal(rowRun.getAttribute('data-ag-sb-running'), '1');
  assert.equal(rowRun.getAttribute('data-ag-sb-state'), 'running');
  assert.ok(rowRun.querySelector('[data-ag-prism-sb-beam="1"]'), 'running row gets beam layer');
  assert.equal(rowWait.getAttribute('data-ag-sb-running'), '1');
  assert.equal(rowWait.getAttribute('data-ag-sb-state'), 'waiting');
  assert.ok(rowWait.querySelector('[data-ag-prism-sb-beam="1"]'), 'waiting row gets amber beam layer');
  assert.equal(rowIdle.getAttribute('data-ag-sb-running'), null);
  assert.equal(rowIdle.querySelector('[data-ag-prism-sb-beam="1"]'), null);

  // Switch to pulse-inner + aurora
  ctl.sync({ sidebarRunningEffect: 'pulse-inner', sidebarRunningPalette: 'aurora' });
  assert.equal(document.documentElement.getAttribute('data-ag-cs-run-fx'), 'pulse-inner');
  assert.equal(document.documentElement.getAttribute('data-ag-cs-run-pal'), 'aurora');
  assert.equal(ctl.getDebugState().activeRows, 2);

  // Switch to pulse-outside
  ctl.sync({ sidebarRunningEffect: 'pulse-outside', sidebarRunningPalette: 'neon' });
  assert.equal(document.documentElement.getAttribute('data-ag-cs-run-fx'), 'pulse-outside');
  assert.equal(document.documentElement.getAttribute('data-ag-cs-run-pal'), 'neon');

  // Switch back to native -> zero DOM/style residue
  ctl.sync({ sidebarRunningEffect: 'native', sidebarRunningPalette: 'gemini' });
  assert.equal(document.getElementById(beamMod.STYLE_ID), null);
  assert.equal(rowRun.getAttribute('data-ag-sb-running'), null);
  assert.equal(rowRun.querySelector('[data-ag-prism-sb-beam="1"]'), null);
  assert.equal(rowWait.getAttribute('data-ag-sb-running'), null);

  ctl.destroy();
  assert.equal(ctl.isDestroyed(), true);
});

test('Ch19 sidebarBeam CSS hygiene: 0 innerHTML, 0 :has(), 100% ASCII CSS', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'sidebar-running-beam.js'), 'utf8');
  assert.equal(/(?:\.\s*(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\()/.test(src), false);
  const css = beamMod.buildCss();
  assert.equal(/:has\s*\(/.test(css), false);
  assert.equal(/[^\x00-\x7F]/.test(css), false, 'beam CSS must be 100% ASCII');
});
