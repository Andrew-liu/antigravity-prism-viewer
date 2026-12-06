// Antigravity Prism Viewer — Christmas Santa, Countdown Sign & Snowfall Overlay (Channel 18)
// Adapted from Rehat98/Antigravity-Christmas (MIT License, Copyright (c) 2026 Rehat98).
// Zero innerHTML, zero :has(), 100% ASCII CSS, strict 0fps sleep when hidden/motion-off/off.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    try { root.__agPrismChristmas?.destroy?.(); } catch {}
    const api = factory(root);
    root.__agPrismChristmas = api;
    if (typeof window !== 'undefined') window.__agPrismChristmas = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const STYLE_ID = 'ag-prism-christmas-css';
  const ROOT_CLASS = 'ag-santa-root';
  const SNOW_CLASS = 'ag-santa-snow-canvas';
  const OWNED_ATTR = 'data-ag-owned';
  const TYPING_DEBOUNCE_MS = 900;
  const CELEBRATE_DURATION_MS = 1400;

  const CHRISTMAS_CSS = [
    '.ag-santa-snow-canvas{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:28!important;pointer-events:none!important;opacity:.9;transition:opacity .35s ease}',
    '.ag-santa-root{position:absolute!important;left:10px;bottom:calc(100% - 2px);z-index:8;pointer-events:none!important;user-select:none!important;transform-origin:bottom left;transform:scale(var(--ag-santa-scale,.84));transition:opacity .22s ease,transform .22s ease;filter:drop-shadow(0 6px 12px rgba(0,0,0,.38))}',
    'html[data-ag-cs-theme="light"] .ag-santa-root{filter:drop-shadow(0 4px 10px rgba(15,23,42,.2))}',
    '.ag-santa-root[data-visible="false"]{opacity:0!important}',
    '.ag-santa-stage{position:relative;display:flex;align-items:flex-end;gap:4px;padding:0 6px;pointer-events:none}',
    '.ag-santa-rim-glow{position:absolute;left:4px;right:4px;bottom:-3px;height:9px;border-radius:999px;background:radial-gradient(ellipse at center,rgba(255,198,92,.42) 0%,rgba(255,198,92,.14) 55%,transparent 100%);pointer-events:none;transition:opacity .25s ease,transform .25s ease}',
    '.ag-santa-root[data-state="celebrate"] .ag-santa-rim-glow{opacity:1;transform:scaleX(1.14)}',
    '.ag-santa-snowdrift{position:absolute;left:0;right:0;bottom:-2px;height:10px;width:100%;pointer-events:none}',
    '.ag-santa-root[data-countdown="off"] .ag-santa-sign-wrap{display:none!important}',
    '.ag-santa-root[data-countdown="off"] .ag-santa-stage{gap:0;padding:0 4px}',
    '.ag-santa-sign-wrap{position:relative;width:146px;height:70px;flex-shrink:0;transform-origin:50% 95%;animation:ag-sign-sway 4.4s ease-in-out infinite;pointer-events:none}',
    '.ag-santa-figure{width:72px;height:76px;flex-shrink:0;transform-origin:50% 94%;animation:ag-santa-bob 2.8s ease-in-out infinite;pointer-events:auto;cursor:pointer}',
    '.ag-santa-head{transform-origin:48px 34px;transition:transform .22s cubic-bezier(.22,1,.36,1)}',
    '.ag-santa-pom{transform-origin:64px 14px;animation:ag-santa-pom-sway 2.8s ease-in-out infinite}',
    '.ag-santa-eyes{transform-origin:48px 33px;animation:ag-santa-blink 4.6s ease-in-out infinite}',
    '.ag-santa-arm-wave{transform-origin:64px 52px;animation:ag-santa-wave 5.2s ease-in-out infinite}',
    '.ag-santa-bell{opacity:0;transform-origin:70px 44px;transition:opacity .18s ease}',
    '.ag-santa-sparkles{opacity:0;transform-origin:50% 50%}',
    '.ag-santa-root[data-state="typing"] .ag-santa-figure{animation:ag-santa-typing-bob .45s ease-in-out infinite}',
    '.ag-santa-root[data-state="typing"] .ag-santa-head{transform:translate(2px,4px) rotate(10deg)}',
    '.ag-santa-root[data-state="celebrate"] .ag-santa-figure{animation:ag-santa-hop .65s cubic-bezier(.22,1,.36,1) 2}',
    '.ag-santa-root[data-state="celebrate"] .ag-santa-bell{opacity:1;animation:ag-bell-ring .22s ease-in-out infinite alternate}',
    '.ag-santa-root[data-state="celebrate"] .ag-santa-sparkles{opacity:1;animation:ag-sparkle-pop .9s ease-out infinite}',
    '.ag-santa-root[data-wave-burst="true"] .ag-santa-arm-wave{animation:ag-santa-wave-fast .42s ease-in-out 4}',
    '.ag-santa-fairy-bulb{animation:ag-fairy-twinkle 2.2s ease-in-out infinite}',
    '.ag-santa-fairy-bulb:nth-child(2n){animation-delay:.7s}',
    '.ag-santa-fairy-bulb:nth-child(3n){animation-delay:1.3s}',
    '[data-testid="agent-input-box"][data-ag-cs-menu-open="1"] .ag-santa-root,html[data-ag-cs-model-menu="1"] .ag-santa-root,html[data-ag-pp-open="1"] .ag-santa-root,html[data-ag-cs-takeover-open="1"] .ag-santa-root{opacity:.28!important;pointer-events:none!important}',
    '[data-testid="agent-input-box"][data-ag-cs-menu-open="1"] .ag-santa-figure,html[data-ag-cs-model-menu="1"] .ag-santa-figure,html[data-ag-pp-open="1"] .ag-santa-figure,html[data-ag-cs-takeover-open="1"] .ag-santa-figure{pointer-events:none!important}',
    'html[data-ag-cs-motion="off"] .ag-santa-snow-canvas{display:none!important}',
    'html[data-ag-cs-motion="off"] .ag-santa-figure,html[data-ag-cs-motion="off"] .ag-santa-pom,html[data-ag-cs-motion="off"] .ag-santa-eyes,html[data-ag-cs-motion="off"] .ag-santa-arm-wave,html[data-ag-cs-motion="off"] .ag-santa-sign-wrap,html[data-ag-cs-motion="off"] .ag-santa-fairy-bulb{animation:none!important}',
    'html[data-ag-cs-style]:is([data-ag-cs-win-blur="1"],[data-ag-pp-open="1"]):is([data-ag-cs-perf-mode="performance"],[data-ag-cs-perf-mode="eco"]) .ag-santa-root *{animation-play-state:paused!important}',
    '@keyframes ag-santa-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.5px)}}',
    '@keyframes ag-santa-typing-bob{0%,100%{transform:translateY(1px) rotate(2deg)}50%{transform:translateY(-1.5px) rotate(-1deg)}}',
    '@keyframes ag-santa-hop{0%,100%{transform:translateY(0) scale(1,1)}20%{transform:translateY(2px) scale(1.06,.94)}55%{transform:translateY(-16px) scale(.97,1.05)}82%{transform:translateY(1px) scale(1.03,.97)}}',
    '@keyframes ag-santa-pom-sway{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(8deg)}}',
    '@keyframes ag-santa-blink{0%,44%,48%,100%{transform:scaleY(1)}46%{transform:scaleY(.08)}}',
    '@keyframes ag-santa-wave{0%,70%,100%{transform:rotate(0deg)}76%{transform:rotate(-28deg)}82%{transform:rotate(10deg)}88%{transform:rotate(-24deg)}94%{transform:rotate(6deg)}}',
    '@keyframes ag-santa-wave-fast{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(-34deg)}}',
    '@keyframes ag-bell-ring{0%{transform:rotate(-18deg)}100%{transform:rotate(22deg)}}',
    '@keyframes ag-sparkle-pop{0%{transform:scale(.7);opacity:0}35%{transform:scale(1.12);opacity:1}100%{transform:scale(1.35) translateY(-10px);opacity:0}}',
    '@keyframes ag-sign-sway{0%,100%{transform:rotate(-.8deg)}50%{transform:rotate(.9deg)}}',
    '@keyframes ag-fairy-twinkle{0%,100%{opacity:.55}50%{opacity:1}}',
    '@media (prefers-reduced-motion:reduce){:root:not([data-ag-cs-ignore-rm="1"]) .ag-santa-snow-canvas{display:none!important}:root:not([data-ag-cs-ignore-rm="1"]) .ag-santa-figure,:root:not([data-ag-cs-ignore-rm="1"]) .ag-santa-pom,:root:not([data-ag-cs-ignore-rm="1"]) .ag-santa-eyes,:root:not([data-ag-cs-ignore-rm="1"]) .ag-santa-arm-wave,:root:not([data-ag-cs-ignore-rm="1"]) .ag-santa-sign-wrap,:root:not([data-ag-cs-ignore-rm="1"]) .ag-santa-fairy-bulb{animation:none!important}}',
  ].join('\n');

  function normalizeLang(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') {
      const nav = typeof navigator !== 'undefined' ? String(navigator.language || '').toLowerCase().replace(/_/g, '-') : '';
      if (nav.startsWith('zh-tw') || nav.startsWith('zh-hk') || nav.startsWith('zh-mo') || nav.includes('hant')) return 'zh-TW';
      if (nav.startsWith('zh')) return 'zh-CN';
      return 'en';
    }
    if (s === 'zh-tw' || s === 'zh-hk' || s === 'zh-mo' || s.includes('hant')) return 'zh-TW';
    if (s.startsWith('zh') || s.startsWith('yue')) return 'zh-CN';
    return 'en';
  }

  function getChristmasCountdown(now, lang) {
    const d = now instanceof Date ? now : new Date();
    const year = d.getFullYear();
    const todayUtc = Date.UTC(year, d.getMonth(), d.getDate());
    let targetYear = year;
    let christmasUtc = Date.UTC(targetYear, 11, 25);
    if (todayUtc > christmasUtc) {
      targetYear = year + 1;
      christmasUtc = Date.UTC(targetYear, 11, 25);
    }
    const days = Math.round((christmasUtc - todayUtc) / 86400000);
    const loc = normalizeLang(lang);
    if (days === 0) {
      const labelText = loc === 'zh-CN' ? '\u5723\u8bde\u5feb\u4e50!' : loc === 'zh-TW' ? '\u8056\u8a95\u5feb\u6a02!' : 'MERRY CHRISTMAS!';
      return { days: 0, numberText: '\u2605', labelText, isChristmas: true };
    }
    let labelText;
    if (loc === 'zh-CN') labelText = days === 1 ? '\u660e\u5929\u5c31\u662f\u5723\u8bde\u8282' : '\u5929\u540e\u5723\u8bde\u8282';
    else if (loc === 'zh-TW') labelText = days === 1 ? '\u660e\u5929\u5c31\u662f\u8056\u8a95\u7bc0' : '\u5929\u5f8c\u8056\u8a95\u7bc0';
    else labelText = days === 1 ? 'DAY TO CHRISTMAS' : 'DAYS TO CHRISTMAS';
    return { days, numberText: String(days), labelText, isChristmas: false };
  }

  function createEl(doc, tag, attrs, children) {
    const node = doc.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) node.setAttribute(k, String(attrs[k]));
    }
    if (children) {
      for (let i = 0; i < children.length; i++) {
        if (children[i]) node.appendChild(children[i]);
      }
    }
    return node;
  }

  function createSvgEl(doc, tag, attrs, children, text) {
    const node = doc.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) node.setAttribute(k, String(attrs[k]));
    }
    if (typeof text === 'string') node.textContent = text;
    if (children) {
      for (let i = 0; i < children.length; i++) {
        if (children[i]) node.appendChild(children[i]);
      }
    }
    return node;
  }

  function buildSantaRoofDom(doc, countdown, onSantaClick) {
    const rimGlow = createEl(doc, 'div', { class: 'ag-santa-rim-glow' });
    const snowdrift = createSvgEl(
      doc,
      'svg',
      { class: 'ag-santa-snowdrift', viewBox: '0 0 244 12', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      [
        createSvgEl(doc, 'path', {
          d: 'M2,11 Q18,2 42,6 Q68,1 98,6 Q128,1 162,6 Q196,2 222,7 Q236,5 242,11 Z',
          fill: '#eaf6ff',
          'fill-opacity': '0.92',
        }),
      ]
    );

    const numberEl = createSvgEl(
      doc,
      'text',
      {
        'data-santa-number': '',
        x: '78',
        y: '34',
        'text-anchor': 'middle',
        fill: '#ffe699',
        'font-family': 'system-ui, -apple-system, sans-serif',
        'font-size': '21',
        'font-weight': '800',
      },
      null,
      countdown.numberText
    );
    const labelEl = createSvgEl(
      doc,
      'text',
      {
        'data-santa-label': '',
        x: '78',
        y: '47',
        'text-anchor': 'middle',
        fill: '#f7d9b4',
        'font-family': 'system-ui, -apple-system, sans-serif',
        'font-size': '8.6',
        'font-weight': '700',
        'letter-spacing': '0.8',
      },
      null,
      countdown.labelText
    );

    const signSvg = createSvgEl(
      doc,
      'svg',
      { viewBox: '0 0 156 76', width: '146', height: '70', 'aria-hidden': 'true' },
      [
        createSvgEl(doc, 'rect', { x: '73', y: '54', width: '10', height: '22', rx: '3', fill: '#fff8ee' }),
        createSvgEl(doc, 'path', { d: 'M73 59 L83 55 M73 66 L83 62 M73 73 L83 69', stroke: '#d62839', 'stroke-width': '3' }),
        createSvgEl(doc, 'rect', { x: '6', y: '7', width: '144', height: '50', rx: '10', fill: '#4f2915', stroke: '#8c4e27', 'stroke-width': '2.5' }),
        createSvgEl(doc, 'rect', { x: '10', y: '11', width: '136', height: '42', rx: '7', fill: '#3a1d0e' }),
        createSvgEl(doc, 'path', { d: 'M12 10 Q32 2 56 8 Q82 2 108 8 Q132 2 145 10 Q138 14 126 11 Q96 15 68 11 Q36 15 12 10 Z', fill: '#eef8ff' }),
        createSvgEl(doc, 'circle', { class: 'ag-santa-fairy-bulb', cx: '20', cy: '12', r: '2.7', fill: '#ffd970' }),
        createSvgEl(doc, 'circle', { class: 'ag-santa-fairy-bulb', cx: '48', cy: '10', r: '2.7', fill: '#ff7d7d' }),
        createSvgEl(doc, 'circle', { class: 'ag-santa-fairy-bulb', cx: '78', cy: '10', r: '2.7', fill: '#7cf5b7' }),
        createSvgEl(doc, 'circle', { class: 'ag-santa-fairy-bulb', cx: '108', cy: '10', r: '2.7', fill: '#ffd970' }),
        createSvgEl(doc, 'circle', { class: 'ag-santa-fairy-bulb', cx: '136', cy: '12', r: '2.7', fill: '#8bd6ff' }),
        numberEl,
        labelEl,
      ]
    );
    const signWrap = createEl(doc, 'div', { class: 'ag-santa-sign-wrap', 'data-santa-slot': 'countdown' }, [signSvg]);

    const sparklesGroup = createSvgEl(doc, 'g', { class: 'ag-santa-sparkles' }, [
      createSvgEl(doc, 'circle', { cx: '14', cy: '22', r: '2.6', fill: '#ffd970' }),
      createSvgEl(doc, 'circle', { cx: '84', cy: '18', r: '3', fill: '#fff0a8' }),
      createSvgEl(doc, 'path', { d: 'M80 34 L82 29 L84 34 L89 36 L84 38 L82 43 L80 38 L75 36 Z', fill: '#ffd15c' }),
      createSvgEl(doc, 'path', { d: 'M16 42 L17.5 38 L19 42 L23 43.5 L19 45 L17.5 49 L16 45 L12 43.5 Z', fill: '#9be3ff' }),
    ]);
    const bellGroup = createSvgEl(doc, 'g', { class: 'ag-santa-bell' }, [
      createSvgEl(doc, 'path', { d: 'M75 30 Q82 22 88 30 L85 38 L76 38 Z', fill: '#f7c948', stroke: '#b87d14', 'stroke-width': '1.4' }),
      createSvgEl(doc, 'circle', { cx: '81', cy: '39', r: '2.2', fill: '#b87d14' }),
    ]);
    const armWaveGroup = createSvgEl(doc, 'g', { class: 'ag-santa-arm-wave' }, [
      createSvgEl(doc, 'path', { d: 'M66 56 Q78 48 77 37', fill: 'none', stroke: '#d62839', 'stroke-width': '9', 'stroke-linecap': 'round' }),
      createSvgEl(doc, 'circle', { cx: '77', cy: '36', r: '5.2', fill: '#fff8ee' }),
      bellGroup,
    ]);
    const eyesGroup = createSvgEl(doc, 'g', { class: 'ag-santa-eyes' }, [
      createSvgEl(doc, 'circle', { cx: '42.5', cy: '32', r: '2.2', fill: '#181c24' }),
      createSvgEl(doc, 'circle', { cx: '53.5', cy: '32', r: '2.2', fill: '#181c24' }),
      createSvgEl(doc, 'circle', { cx: '43.2', cy: '31.2', r: '0.75', fill: '#ffffff' }),
      createSvgEl(doc, 'circle', { cx: '54.2', cy: '31.2', r: '0.75', fill: '#ffffff' }),
    ]);
    const pomGroup = createSvgEl(doc, 'g', { class: 'ag-santa-pom' }, [
      createSvgEl(doc, 'circle', { cx: '66', cy: '14', r: '5', fill: '#fff8ee' }),
    ]);
    const headGroup = createSvgEl(doc, 'g', { class: 'ag-santa-head' }, [
      createSvgEl(doc, 'circle', { cx: '48', cy: '34', r: '15', fill: '#ffd8be' }),
      createSvgEl(doc, 'path', { d: 'M31 37 Q30 58 48 61 Q66 58 65 37 Q57 44 48 43 Q39 44 31 37 Z', fill: '#fffdf9' }),
      createSvgEl(doc, 'circle', { cx: '38', cy: '37', r: '3.1', fill: '#ff9494', 'fill-opacity': '0.65' }),
      createSvgEl(doc, 'circle', { cx: '58', cy: '37', r: '3.1', fill: '#ff9494', 'fill-opacity': '0.65' }),
      createSvgEl(doc, 'ellipse', { cx: '48', cy: '36.5', rx: '3.4', ry: '2.4', fill: '#f08c7d' }),
      createSvgEl(doc, 'path', { d: 'M40 41 Q44 45 48 41 Q52 45 56 41', fill: '#fffdf9', stroke: '#e5ddd2', 'stroke-width': '1' }),
      eyesGroup,
      createSvgEl(doc, 'path', { d: 'M32 25 Q42 5 64 13 Q57 20 63 26 Z', fill: '#d62839' }),
      createSvgEl(doc, 'rect', { x: '30', y: '21.5', width: '36', height: '6.8', rx: '3.4', fill: '#fff8ee' }),
      pomGroup,
    ]);
    const santaSvg = createSvgEl(
      doc,
      'svg',
      { class: 'ag-santa-figure', 'data-santa-slot': 'santa', viewBox: '0 0 96 100', role: 'button', 'aria-label': 'Santa Claus' },
      [
        sparklesGroup,
        createSvgEl(doc, 'ellipse', { cx: '38', cy: '91', rx: '9', ry: '5', fill: '#1e222a' }),
        createSvgEl(doc, 'ellipse', { cx: '58', cy: '91', rx: '9', ry: '5', fill: '#1e222a' }),
        createSvgEl(doc, 'path', { d: 'M26 52 Q24 85 48 86 Q72 85 70 52 Z', fill: '#d62839' }),
        createSvgEl(doc, 'rect', { x: '26', y: '79', width: '44', height: '8', rx: '4', fill: '#fff8ee' }),
        createSvgEl(doc, 'rect', { x: '44', y: '52', width: '8', height: '32', rx: '3', fill: '#fff8ee' }),
        createSvgEl(doc, 'rect', { x: '25', y: '67', width: '46', height: '7', rx: '3', fill: '#1f232b' }),
        createSvgEl(doc, 'rect', { x: '41', y: '65.5', width: '14', height: '10', rx: '2.5', fill: 'none', stroke: '#f7c948', 'stroke-width': '2.6' }),
        createSvgEl(doc, 'path', { d: 'M28 56 Q16 62 20 71', fill: 'none', stroke: '#d62839', 'stroke-width': '9', 'stroke-linecap': 'round' }),
        createSvgEl(doc, 'circle', { cx: '19', cy: '71', r: '5', fill: '#fff8ee' }),
        armWaveGroup,
        headGroup,
      ]
    );
    if (typeof onSantaClick === 'function') {
      santaSvg.addEventListener?.('click', (ev) => {
        ev?.stopPropagation?.();
        onSantaClick();
      });
    }

    // Order strictly: Countdown Sign on far left (#1), Santa Claus second from left (#2)
    return createEl(doc, 'div', { class: 'ag-santa-stage' }, [rimGlow, snowdrift, signWrap, santaSvg]);
  }

  function createChristmasController(bootCfg) {
    const D = typeof document !== 'undefined' ? document : null;
    const W = typeof window !== 'undefined' ? window : G;
    let destroyed = false;
    let cfg = Object.assign({ christmasModule: 'on', christmasCountdown: 'on', language: 'auto', motionLevel: 'ultra', performanceMode: 'balanced' }, bootCfg || {});
    let snowCanvas = null;
    let snowCtx = null;
    let flakes = [];
    let snowRaf = 0;
    let lastFrameMs = 0;
    let resizeTm = null;
    let typingTm = null;
    let celebrateTm = null;
    let waveTimer = null;
    let mountTimer = null;
    let midnightTimer = null;
    let currentMood = 'idle';
    let lastScaleKey = '';

    const getMode = () => {
      const m = cfg.christmasModule;
      if (m === 'off' || m === false) return 'off';
      return m === 'no-snow' ? 'no-snow' : 'on';
    };

    const isCountdownOn = () => cfg.christmasCountdown !== 'off' && cfg.christmasCountdown !== false;

    const isMotionOff = () => {
      const h = D?.documentElement;
      if (cfg.motionLevel === 'off' || h?.getAttribute?.('data-ag-cs-motion') === 'off') return true;
      const ignoreRm = Boolean(cfg.ignoreReducedMotion) || h?.getAttribute?.('data-ag-cs-ignore-rm') === '1';
      if (!ignoreRm && typeof W?.matchMedia === 'function') {
        try { if (W.matchMedia('(prefers-reduced-motion: reduce)').matches) return true; } catch {}
      }
      return false;
    };

    const isPerfMode = () => {
      const p = cfg.performanceMode || D?.documentElement?.getAttribute?.('data-ag-cs-perf-mode') || 'balanced';
      return p === 'performance' || p === 'eco';
    };

    const isLightTheme = () => D?.documentElement?.getAttribute?.('data-ag-cs-theme') === 'light';

    const shouldSnowSleep = () => {
      if (destroyed || getMode() !== 'on' || isMotionOff()) return true;
      if (D?.hidden || D?.visibilityState === 'hidden') return true;
      if (isPerfMode() && D?.documentElement?.getAttribute?.('data-ag-cs-win-blur') === '1') return true;
      return false;
    };

    const ensureStyle = () => {
      if (!D || !D.head) return;
      let st = D.getElementById?.(STYLE_ID);
      if (!st) {
        st = D.createElement('style');
        st.id = STYLE_ID;
        st.setAttribute(OWNED_ATTR, '1');
        st.textContent = CHRISTMAS_CSS;
        D.head.appendChild(st);
      } else if (st.textContent !== CHRISTMAS_CSS) {
        st.textContent = CHRISTMAS_CSS;
      }
    };

    const getRoots = () => (D?.querySelectorAll ? Array.from(D.querySelectorAll('.' + ROOT_CLASS)) : []);

    const setMoodAll = (mood) => {
      currentMood = mood;
      for (const r of getRoots()) r.setAttribute('data-state', mood);
    };

    const triggerTyping = () => {
      if (destroyed || celebrateTm) return;
      setMoodAll('typing');
      if (typingTm) clearTimeout(typingTm);
      typingTm = setTimeout(() => {
        typingTm = null;
        if (!destroyed && !celebrateTm) setMoodAll('idle');
      }, TYPING_DEBOUNCE_MS);
    };

    const triggerCelebrate = () => {
      if (destroyed) return;
      if (typingTm) { clearTimeout(typingTm); typingTm = null; }
      if (celebrateTm) clearTimeout(celebrateTm);
      setMoodAll('celebrate');
      celebrateTm = setTimeout(() => {
        celebrateTm = null;
        if (!destroyed) setMoodAll('idle');
      }, CELEBRATE_DURATION_MS);
    };

    const updateCountdownAll = () => {
      const cd = getChristmasCountdown(new Date(), cfg.language || D?.documentElement?.getAttribute?.('data-ag-cs-lang') || 'auto');
      for (const r of getRoots()) {
        const n = r.querySelector?.('[data-santa-number]');
        const l = r.querySelector?.('[data-santa-label]');
        if (n && n.textContent !== cd.numberText) n.textContent = cd.numberText;
        if (l && l.textContent !== cd.labelText) l.textContent = cd.labelText;
      }
    };

    const findComposerCards = () => {
      if (!D?.querySelectorAll) return [];
      const cards = Array.from(D.querySelectorAll('[data-testid="agent-input-box"] .surface-composer-card'));
      if (cards.length) return cards;
      return Array.from(D.querySelectorAll('.surface-composer-card'));
    };

    const syncComposerMounts = () => {
      if (destroyed || !D) return;
      const mode = getMode();
      if (mode === 'off') {
        for (const r of getRoots()) r.remove?.();
        return;
      }
      const cards = findComposerCards();
      const activeSet = new Set(cards);
      for (const r of getRoots()) {
        if (!r.parentElement || !activeSet.has(r.parentElement)) r.remove?.();
      }
      const cd = getChristmasCountdown(new Date(), cfg.language || D.documentElement?.getAttribute?.('data-ag-cs-lang') || 'auto');
      const cdState = isCountdownOn() ? 'on' : 'off';
      for (const card of cards) {
        let rootEl = card.querySelector?.(':scope > .' + ROOT_CLASS) || card.querySelector?.('.' + ROOT_CLASS);
        if (!rootEl) {
          rootEl = createEl(D, 'div', {
            class: ROOT_CLASS,
            'data-state': currentMood,
            'data-countdown': cdState,
            'data-visible': 'true',
            'data-ag-no-i18n': '',
            'data-ag-i18n-skip': '1',
            [OWNED_ATTR]: '1',
          }, [buildSantaRoofDom(D, cd, triggerCelebrate)]);
          card.appendChild(rootEl);
        } else if (rootEl.getAttribute('data-countdown') !== cdState) {
          rootEl.setAttribute('data-countdown', cdState);
        }
        const rect = typeof card.getBoundingClientRect === 'function' ? card.getBoundingClientRect() : null;
        if (rect && rect.width > 0) {
          const scale = rect.width < 380 ? '0.62' : rect.width < 520 ? '0.74' : '0.84';
          const vis = rect.width < 260 ? 'false' : 'true';
          const sk = `${scale}:${vis}`;
          if (rootEl.getAttribute('data-ag-santa-sk') !== sk) {
            rootEl.setAttribute('data-ag-santa-sk', sk);
            rootEl.style?.setProperty?.('--ag-santa-scale', scale);
            rootEl.setAttribute('data-visible', vis);
          }
        }
      }
      lastScaleKey = String(cards.length);
    };

    const stopSnowLoop = () => {
      if (snowRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(snowRaf);
      }
      snowRaf = 0;
      lastFrameMs = 0;
    };

    const removeSnowCanvas = () => {
      stopSnowLoop();
      if (snowCanvas && snowCanvas.parentNode) snowCanvas.parentNode.removeChild(snowCanvas);
      snowCanvas = null;
      snowCtx = null;
      flakes = [];
    };

    const seedFlakes = (w, h, count) => {
      const next = [];
      for (let i = 0; i < count; i++) {
        const depth = i % 3;
        next.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: depth === 0 ? 1.2 : depth === 1 ? 2.1 : 3.1,
          speed: depth === 0 ? 0.35 : depth === 1 ? 0.65 : 1.05,
          sway: Math.random() * Math.PI * 2,
          alpha: depth === 0 ? 0.32 : depth === 1 ? 0.56 : 0.78,
        });
      }
      flakes = next;
    };

    const resizeSnowCanvas = () => {
      if (!snowCanvas || !snowCtx) return;
      const dpr = isPerfMode() ? 1 : Math.min(1.5, Number(W?.devicePixelRatio) || 1);
      const vw = Math.max(320, Number(W?.innerWidth) || 1280);
      const vh = Math.max(240, Number(W?.innerHeight) || 800);
      snowCanvas.width = Math.round(vw * dpr);
      snowCanvas.height = Math.round(vh * dpr);
      snowCtx.setTransform?.(dpr, 0, 0, dpr, 0, 0);
      const targetCount = isPerfMode() ? 36 : 72;
      if (flakes.length !== targetCount) seedFlakes(vw, vh, targetCount);
    };

    const snowStep = (now) => {
      snowRaf = 0;
      if (shouldSnowSleep() || !snowCanvas || !snowCtx) {
        if (snowCtx && snowCanvas) {
          try { snowCtx.clearRect(0, 0, snowCanvas.width, snowCanvas.height); } catch {}
        }
        return;
      }
      const minGap = isPerfMode() ? 16 : 0;
      if (minGap > 0 && lastFrameMs > 0 && now - lastFrameMs < minGap) {
        snowRaf = requestAnimationFrame(snowStep);
        return;
      }
      const dtScale = lastFrameMs > 0 ? Math.min(2.5, Math.max(0.4, (now - lastFrameMs) / 16.667)) : 1;
      lastFrameMs = now;
      const vw = Math.max(320, Number(W?.innerWidth) || 1280);
      const vh = Math.max(240, Number(W?.innerHeight) || 800);
      snowCtx.clearRect(0, 0, vw, vh);
      const rgb = isLightTheme() ? '130, 178, 235' : '228, 244, 255';
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speed * dtScale;
        f.sway += 0.014 * dtScale;
        f.x += Math.sin(f.sway) * 0.35 * dtScale;
        if (f.y > vh + 6) { f.y = -6; f.x = Math.random() * vw; }
        if (f.x > vw + 6) f.x = -6;
        if (f.x < -6) f.x = vw + 6;
        snowCtx.beginPath();
        snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        snowCtx.fillStyle = `rgba(${rgb}, ${f.alpha})`;
        snowCtx.fill();
      }
      snowRaf = requestAnimationFrame(snowStep);
    };

    const syncSnow = () => {
      if (destroyed || getMode() !== 'on' || !D?.body) {
        removeSnowCanvas();
        return;
      }
      if (!snowCanvas || !snowCanvas.isConnected) {
        const cv = D.createElement('canvas');
        cv.className = SNOW_CLASS;
        cv.setAttribute('aria-hidden', 'true');
        cv.setAttribute(OWNED_ATTR, '1');
        D.body.appendChild(cv);
        snowCanvas = cv;
        snowCtx = typeof cv.getContext === 'function' ? cv.getContext('2d') : null;
        resizeSnowCanvas();
      }
      if (shouldSnowSleep()) {
        stopSnowLoop();
        if (snowCtx && snowCanvas) {
          try { snowCtx.clearRect(0, 0, snowCanvas.width, snowCanvas.height); } catch {}
        }
        return;
      }
      if (!snowRaf && typeof requestAnimationFrame === 'function') {
        lastFrameMs = 0;
        snowRaf = requestAnimationFrame(snowStep);
      }
    };

    const onKeyDown = (ev) => {
      if (destroyed || !ev?.key) return;
      const t = ev.target;
      if (!t || typeof t.closest !== 'function') return;
      if (t.closest('.monaco-editor, .part.editor')) return;
      if (!t.closest('[data-testid="agent-input-box"]')) return;
      if (ev.key === 'Enter') {
        if (ev.shiftKey) triggerTyping();
        else triggerCelebrate();
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key.length === 1 || ev.key === 'Backspace' || ev.key === 'Delete') triggerTyping();
    };

    const onClick = (ev) => {
      if (destroyed || !ev?.target || typeof ev.target.closest !== 'function') return;
      if (ev.target.closest('[data-testid="send-button"]')) triggerCelebrate();
    };

    const onResize = () => {
      if (destroyed) return;
      if (resizeTm) clearTimeout(resizeTm);
      resizeTm = setTimeout(() => {
        resizeTm = null;
        if (destroyed) return;
        resizeSnowCanvas();
        syncComposerMounts();
      }, 120);
    };

    const onVisibility = () => {
      if (destroyed) return;
      syncSnow();
    };

    const onFocusBlur = () => {
      if (destroyed) return;
      syncSnow();
    };

    const sync = (nextCfg) => {
      if (destroyed) return;
      if (nextCfg && typeof nextCfg === 'object') cfg = Object.assign({}, cfg, nextCfg);
      if (getMode() === 'off') {
        removeSnowCanvas();
        for (const r of getRoots()) r.remove?.();
        return;
      }
      ensureStyle();
      syncComposerMounts();
      updateCountdownAll();
      syncSnow();
    };

    const destroy = () => {
      if (destroyed) return;
      destroyed = true;
      removeSnowCanvas();
      if (resizeTm) { clearTimeout(resizeTm); resizeTm = null; }
      if (typingTm) { clearTimeout(typingTm); typingTm = null; }
      if (celebrateTm) { clearTimeout(celebrateTm); celebrateTm = null; }
      if (waveTimer) { clearInterval(waveTimer); waveTimer = null; }
      if (mountTimer) { clearInterval(mountTimer); mountTimer = null; }
      if (midnightTimer) { clearInterval(midnightTimer); midnightTimer = null; }
      try { W?.removeEventListener?.('keydown', onKeyDown, true); } catch {}
      try { W?.removeEventListener?.('click', onClick, true); } catch {}
      try { W?.removeEventListener?.('resize', onResize); } catch {}
      try { W?.removeEventListener?.('focus', onFocusBlur); } catch {}
      try { W?.removeEventListener?.('blur', onFocusBlur); } catch {}
      try { D?.removeEventListener?.('visibilitychange', onVisibility); } catch {}
      for (const r of getRoots()) r.remove?.();
      try { D?.getElementById?.(STYLE_ID)?.remove?.(); } catch {}
    };

    if (D) {
      W?.addEventListener?.('keydown', onKeyDown, true);
      W?.addEventListener?.('click', onClick, true);
      W?.addEventListener?.('resize', onResize);
      W?.addEventListener?.('focus', onFocusBlur);
      W?.addEventListener?.('blur', onFocusBlur);
      D.addEventListener?.('visibilitychange', onVisibility);
      waveTimer = setInterval(() => {
        if (destroyed || isMotionOff() || D.hidden || currentMood !== 'idle') return;
        for (const r of getRoots()) r.setAttribute('data-wave-burst', 'true');
        setTimeout(() => {
          if (destroyed) return;
          for (const r of getRoots()) r.removeAttribute('data-wave-burst');
        }, 1700);
      }, 8000);
      mountTimer = setInterval(() => {
        if (!destroyed && !D.hidden) syncComposerMounts();
      }, 1200);
      midnightTimer = setInterval(() => {
        if (!destroyed) updateCountdownAll();
      }, 60000);
      sync(cfg);
    }

    return {
      sync,
      destroy,
      celebrate: triggerCelebrate,
      isDestroyed: () => destroyed,
      getDebugState: () => ({
        destroyed,
        mode: getMode(),
        countdown: isCountdownOn() ? 'on' : 'off',
        mood: currentMood,
        snowRunning: Boolean(snowRaf),
        flakeCount: flakes.length,
        rootCount: getRoots().length,
        lastScaleKey,
      }),
    };
  }

  return {
    STYLE_ID,
    ROOT_CLASS,
    SNOW_CLASS,
    CHRISTMAS_CSS,
    getChristmasCountdown,
    buildSantaRoofDom,
    createChristmasController,
  };
});
