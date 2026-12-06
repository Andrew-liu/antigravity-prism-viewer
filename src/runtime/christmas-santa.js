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
    '.ag-santa-root{position:absolute!important;left:10px;bottom:100%;z-index:8;pointer-events:none!important;user-select:none!important;transform-origin:bottom left;transform:scale(var(--ag-santa-scale,1));transition:opacity .22s ease,transform .22s ease;filter:drop-shadow(0 4px 10px rgba(0,0,0,.38))}',
    '.ag-santa-root[data-native-snow="1"]{bottom:calc(100% + 1px)}',
    'html[data-ag-cs-theme="light"] .ag-santa-root{filter:drop-shadow(0 3px 8px rgba(15,23,42,.22))}',
    '.ag-santa-root[data-visible="false"]{opacity:0!important}',
    '.ag-santa-stage{position:relative;display:flex;align-items:flex-end;gap:6px;padding:0 4px;pointer-events:none}',
    '.ag-santa-rim-glow{position:absolute;left:4px;right:4px;bottom:-1px;height:6px;border-radius:999px;background:radial-gradient(ellipse at center,rgba(255,198,92,.34) 0%,rgba(255,198,92,.1) 55%,transparent 100%);pointer-events:none;transition:opacity .25s ease,transform .25s ease}',
    '.ag-santa-root[data-native-snow="1"] .ag-santa-rim-glow{opacity:.5}',
    '.ag-santa-root[data-state="celebrate"] .ag-santa-rim-glow{opacity:1;transform:scaleX(1.12)}',
    '.ag-santa-snowdrift{position:absolute;left:0;right:0;bottom:0;height:7px;width:100%;pointer-events:none}',
    '.ag-santa-root[data-native-snow="1"] .ag-santa-snowdrift{display:none!important}',
    '.ag-santa-root[data-countdown="off"] .ag-santa-sign-wrap{display:none!important}',
    '.ag-santa-root[data-countdown="off"] .ag-santa-stage{gap:0;padding:0 2px}',
    '.ag-santa-sign-wrap{position:relative;width:98px;height:46px;flex-shrink:0;transform-origin:50% 96%;animation:ag-sign-sway 4.8s ease-in-out infinite;pointer-events:none}',
    '.ag-santa-figure{width:108px;height:48px;flex-shrink:0;overflow:visible;transform-origin:50% 94%;pointer-events:auto;cursor:pointer;image-rendering:pixelated}',
    '.ag-santa-sleigh{transform-origin:14px 20px;animation:ag-sleigh-run .56s ease-in-out .1s infinite}',
    '.ag-santa-pom{transform-origin:11px 4px;animation:ag-pom-flutter .56s ease-in-out infinite}',
    '.ag-santa-reins{transform-origin:31px 12px;animation:ag-reins-bob .56s ease-in-out .05s infinite}',
    '.ag-santa-deer{transform-origin:41px 17px;animation:ag-deer-gallop .56s ease-in-out infinite}',
    '.ag-deer-leg{will-change:transform}',
    '.ag-deer-leg-bl{transform-origin:33px 16.5px;animation:ag-leg-hind .56s ease-in-out infinite}',
    '.ag-deer-leg-br{transform-origin:35.5px 16.5px;animation:ag-leg-hind .56s ease-in-out -.14s infinite}',
    '.ag-deer-leg-fl{transform-origin:41.5px 16.5px;animation:ag-leg-front .56s ease-in-out infinite}',
    '.ag-deer-leg-fr{transform-origin:44.5px 16.5px;animation:ag-leg-front .56s ease-in-out -.14s infinite}',
    '.ag-santa-nose{animation:ag-rudolph-glow 1.6s ease-in-out infinite}',
    '.ag-sleigh-puff{opacity:0;animation:ag-snow-puff .68s linear infinite}',
    '.ag-sleigh-puff:nth-child(2){animation-delay:-.14s}',
    '.ag-sleigh-puff:nth-child(3){animation-delay:-.28s}',
    '.ag-sleigh-puff:nth-child(4){animation-delay:-.42s}',
    '.ag-sleigh-puff:nth-child(5){animation-delay:-.56s}',
    '.ag-santa-sparkles{opacity:0;transform-origin:27px 10px}',
    '.ag-santa-root[data-state="typing"] .ag-santa-sleigh,.ag-santa-root[data-state="typing"] .ag-santa-pom,.ag-santa-root[data-state="typing"] .ag-santa-reins,.ag-santa-root[data-state="typing"] .ag-santa-deer,.ag-santa-root[data-state="typing"] .ag-deer-leg{animation-duration:.32s}',
    '.ag-santa-root[data-state="typing"] .ag-sleigh-puff{animation-duration:.38s}',
    '.ag-santa-root[data-state="celebrate"] .ag-santa-figure{animation:ag-santa-hop .65s cubic-bezier(.22,1,.36,1) 2}',
    '.ag-santa-root[data-state="celebrate"] .ag-santa-sparkles{opacity:1;animation:ag-sparkle-pop .9s ease-out infinite}',
    '.ag-santa-root[data-wave-burst="true"] .ag-santa-deer{animation:ag-deer-prance .42s ease-in-out 3}',
    '.ag-santa-fairy-bulb{animation:ag-fairy-twinkle 2.2s ease-in-out infinite}',
    '.ag-santa-fairy-bulb:nth-child(2n){animation-delay:.7s}',
    '.ag-santa-fairy-bulb:nth-child(3n){animation-delay:1.3s}',
    '[data-testid="agent-input-box"][data-ag-cs-menu-open="1"] .ag-santa-root,html[data-ag-cs-model-menu="1"] .ag-santa-root,html[data-ag-pp-open="1"] .ag-santa-root,html[data-ag-cs-takeover-open="1"] .ag-santa-root{opacity:.28!important;pointer-events:none!important}',
    '[data-testid="agent-input-box"][data-ag-cs-menu-open="1"] .ag-santa-figure,html[data-ag-cs-model-menu="1"] .ag-santa-figure,html[data-ag-pp-open="1"] .ag-santa-figure,html[data-ag-cs-takeover-open="1"] .ag-santa-figure{pointer-events:none!important}',
    'html[data-ag-cs-motion="off"] .ag-santa-snow-canvas{display:none!important}',
    'html[data-ag-cs-motion="off"] .ag-santa-root *{animation:none!important}',
    'html[data-ag-cs-style]:is([data-ag-cs-win-blur="1"],[data-ag-pp-open="1"]):is([data-ag-cs-perf-mode="performance"],[data-ag-cs-perf-mode="eco"]) .ag-santa-root *{animation-play-state:paused!important}',
    '@keyframes ag-sleigh-run{0%,100%{transform:translateY(0) rotate(-.5deg)}45%{transform:translateY(-1.4px) rotate(.9deg)}75%{transform:translateY(.4px) rotate(-.7deg)}}',
    '@keyframes ag-pom-flutter{0%,100%{transform:rotate(-8deg) translateY(0)}50%{transform:rotate(14deg) translateY(-.8px)}}',
    '@keyframes ag-reins-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.2px)}}',
    '@keyframes ag-deer-gallop{0%,100%{transform:translateY(0) rotate(1.5deg)}42%{transform:translateY(-2.1px) rotate(-3.5deg)}72%{transform:translateY(.4px) rotate(2deg)}}',
    '@keyframes ag-deer-prance{0%,100%{transform:translateY(0) rotate(0deg)}50%{transform:translateY(-3.2px) rotate(-7deg)}}',
    '@keyframes ag-leg-hind{0%,100%{transform:rotate(26deg)}50%{transform:rotate(-22deg)}}',
    '@keyframes ag-leg-front{0%,100%{transform:rotate(-28deg)}50%{transform:rotate(24deg)}}',
    '@keyframes ag-snow-puff{0%{transform:translate(0,0) scale(1);opacity:0}18%{opacity:.88}100%{transform:translate(-9px,-2.6px) scale(.65);opacity:0}}',
    '@keyframes ag-rudolph-glow{0%,100%{opacity:.82}50%{opacity:1}}',
    '@keyframes ag-santa-hop{0%,100%{transform:translateY(0) scale(1,1)}20%{transform:translateY(1.5px) scale(1.04,.96)}55%{transform:translateY(-14px) scale(.98,1.04)}82%{transform:translateY(1px) scale(1.02,.98)}}',
    '@keyframes ag-sparkle-pop{0%{transform:scale(.75);opacity:0}35%{transform:scale(1.1);opacity:1}100%{transform:scale(1.28) translateY(-4px);opacity:0}}',
    '@keyframes ag-sign-sway{0%,100%{transform:rotate(-.6deg)}50%{transform:rotate(.6deg)}}',
    '@keyframes ag-fairy-twinkle{0%,100%{opacity:.55}50%{opacity:1}}',
    '@media (prefers-reduced-motion:reduce){:root:not([data-ag-cs-ignore-rm="1"]) .ag-santa-snow-canvas{display:none!important}:root:not([data-ag-cs-ignore-rm="1"]) .ag-santa-root *{animation:none!important}}',
  ].join('\n');

  const PIXEL_PALETTE = {
    R: '#E0283A',
    r: '#9E1625',
    W: '#FFFFFF',
    w: '#D8E4F2',
    S: '#FFD4B5',
    P: '#FF8C94',
    K: '#181C24',
    G: '#F7C948',
    g: '#C28316',
    E: '#2BA863',
    e: '#1C7A46',
    B: '#B56E3B',
    b: '#7D4520',
    T: '#E5C39E',
    A: '#D9A76A',
    H: '#3B2112',
  };

  // 54x24 crisp pixel-art Reindeer pulling Sleigh with Santa sitting inside (facing right)
  const SLEIGH_GRID = [
    '............................',
    '.............RRR............',
    '...........RRRRRR...........',
    '...........RRRRRR...........',
    '............WWWWWW..........',
    '............SSSSSS..........',
    '............SSSSKS..........',
    '.....GEG....SSPPSS..........',
    '....EEEEE...WWWWWWW.........',
    '....EeGeE..WWWWWWWW.........',
    '....EEEEE..RRWRRWW..W.......',
    '..G.EeGeE..RRRRRWW.RR.......',
    '.GGRRRRRR..RRRRRR..R....G...',
    '.GRRRRRRRRRRRRRRRRRRRRRRG...',
    '..GRRRRRRRGGGGGGGGGGGRRG....',
    '..rRRRRRRRRRRRRRRRRRRRR.....',
    '...rRRRRRRRRRRRRRRRRRR......',
    '....rRRRRRRRRRRRRRRRR.......',
    '.....rrrrrrrrrrrrrrr........',
    '.......g..........g......G..',
    '.......G..........G.....GG..',
    '..GGGGGGGGGGGGGGGGGGGGGGG...',
    '..gggggggggggggggggggggg....',
    '............................',
  ];

  const REINS_PIXELS = [
    [21, 10, 'G'], [22, 11, 'G'], [23, 11, 'G'], [24, 11, 'g'],
    [25, 12, 'G'], [26, 12, 'G'], [27, 12, 'g'], [28, 12, 'G'],
    [29, 12, 'G'], [30, 12, 'g'], [31, 12, 'G'], [32, 12, 'G'],
    [33, 12, 'g'], [34, 12, 'G'], [35, 12, 'G'], [36, 11, 'g'],
    [37, 11, 'G'], [38, 11, 'G'], [39, 11, 'g'], [40, 11, 'G'],
    [41, 11, 'G'],
  ];

  // Reindeer torso/head (legs rendered as articulated animated limb groups below)
  const DEER_GRID = [
    '.......................',
    '.............A...A.....',
    '............A.A.A.A....',
    '.............AA.AA.....',
    '..............A.A......',
    '...........b..BBBB.....',
    '...........bBBBBBBB....',
    '............BBBBKBBB...',
    '............BBBBBBBB...',
    '............BBBBBBTT...',
    '............bBBBB......',
    '...........RRGRR.......',
    '.W.........BBGBB.......',
    'WWBBBBBBBBBBBBBB.......',
    '.BBBBBBBBBBBBBBBB......',
    '.BBBTTTTTTTTBBBBB......',
    '.bBBBTTTTTTBBBBB.......',
    '.......................',
    '.......................',
    '.......................',
    '.......................',
    '.......................',
    '.......................',
    '.......................',
  ];

  function buildPixelRects(doc, grid, offsetX) {
    const rects = [];
    for (let y = 0; y < grid.length; y++) {
      const row = grid[y];
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        const fill = PIXEL_PALETTE[ch];
        if (!fill) { x++; continue; }
        let len = 1;
        while (x + len < row.length && row[x + len] === ch) len++;
        rects.push(createSvgEl(doc, 'rect', { x: String(offsetX + x), y: String(y), width: String(len), height: '1', fill }));
        x += len;
      }
    }
    return rects;
  }

  function getChristmasCountdown(now) {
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
    if (days === 0) {
      return { days: 0, numberText: '\u2605', labelText: 'CHRISTMAS!', isChristmas: true };
    }
    return { days, numberText: String(days), labelText: 'TO CHRISTMAS', isChristmas: false };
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
        x: '49',
        y: '21.5',
        'text-anchor': 'middle',
        fill: '#fff0a6',
        stroke: '#1e0c04',
        'stroke-width': '2.2',
        'paint-order': 'stroke',
        'text-rendering': 'geometricPrecision',
        'font-family': "'Segoe UI', system-ui, -apple-system, sans-serif",
        'font-size': '15.5',
        'font-weight': '900',
      },
      null,
      countdown.numberText
    );
    const labelEl = createSvgEl(
      doc,
      'text',
      {
        'data-santa-label': '',
        x: '49',
        y: '32',
        'text-anchor': 'middle',
        fill: '#ffffff',
        stroke: '#1e0c04',
        'stroke-width': '1.8',
        'paint-order': 'stroke',
        'text-rendering': 'geometricPrecision',
        'font-family': "'Segoe UI', system-ui, -apple-system, sans-serif",
        'font-size': '8.4',
        'font-weight': '800',
        'letter-spacing': '0.4',
      },
      null,
      countdown.labelText
    );

    const signSvg = createSvgEl(
      doc,
      'svg',
      { viewBox: '0 0 98 46', width: '98', height: '46', 'aria-hidden': 'true' },
      [
        createSvgEl(doc, 'rect', { x: '45', y: '36', width: '8', height: '10', rx: '2', fill: '#fff8ee' }),
        createSvgEl(doc, 'path', { d: 'M45 39 L53 36.5 M45 43.5 L53 41', stroke: '#d62839', 'stroke-width': '2.2' }),
        createSvgEl(doc, 'rect', { x: '2', y: '4', width: '94', height: '34', rx: '6', fill: '#522b16', stroke: '#96562b', 'stroke-width': '1.8' }),
        createSvgEl(doc, 'rect', { x: '5', y: '7', width: '88', height: '28', rx: '4', fill: '#2b1409' }),
        createSvgEl(doc, 'path', { d: 'M6 5.5 Q22 1 39 5 Q56 1 73 5 Q86 2 92 5.5 Q86 8.5 76 6.5 Q56 9 36 6.5 Q18 9 6 5.5 Z', fill: '#eef8ff' }),
        createSvgEl(doc, 'circle', { class: 'ag-santa-fairy-bulb', cx: '13', cy: '6.5', r: '1.8', fill: '#ffd970' }),
        createSvgEl(doc, 'circle', { class: 'ag-santa-fairy-bulb', cx: '31', cy: '5.5', r: '1.8', fill: '#ff7d7d' }),
        createSvgEl(doc, 'circle', { class: 'ag-santa-fairy-bulb', cx: '49', cy: '5.5', r: '1.8', fill: '#7cf5b7' }),
        createSvgEl(doc, 'circle', { class: 'ag-santa-fairy-bulb', cx: '67', cy: '5.5', r: '1.8', fill: '#ffd970' }),
        createSvgEl(doc, 'circle', { class: 'ag-santa-fairy-bulb', cx: '85', cy: '6.5', r: '1.8', fill: '#8bd6ff' }),
        numberEl,
        labelEl,
      ]
    );
    const signWrap = createEl(doc, 'div', { class: 'ag-santa-sign-wrap', 'data-santa-slot': 'countdown' }, [signSvg]);

    const sparklesGroup = createSvgEl(doc, 'g', { class: 'ag-santa-sparkles' }, [
      createSvgEl(doc, 'rect', { x: '7', y: '2', width: '2', height: '2', fill: '#ffd970' }),
      createSvgEl(doc, 'rect', { x: '25', y: '3', width: '2', height: '2', fill: '#fff0a8' }),
      createSvgEl(doc, 'rect', { x: '36', y: '1', width: '2', height: '2', fill: '#9be3ff' }),
      createSvgEl(doc, 'rect', { x: '51', y: '3', width: '2', height: '2', fill: '#ffd15c' }),
    ]);
    const trailGroup = createSvgEl(doc, 'g', { class: 'ag-santa-trail' }, [
      createSvgEl(doc, 'rect', { class: 'ag-sleigh-puff', x: '4', y: '21', width: '1', height: '1', fill: '#eef8ff' }),
      createSvgEl(doc, 'rect', { class: 'ag-sleigh-puff', x: '16', y: '21', width: '1', height: '1', fill: '#d6eeff' }),
      createSvgEl(doc, 'rect', { class: 'ag-sleigh-puff', x: '27', y: '20', width: '1', height: '1', fill: '#eef8ff' }),
      createSvgEl(doc, 'rect', { class: 'ag-sleigh-puff', x: '34', y: '21', width: '1', height: '1', fill: '#ffffff' }),
      createSvgEl(doc, 'rect', { class: 'ag-sleigh-puff', x: '43', y: '21', width: '1', height: '1', fill: '#d6eeff' }),
    ]);
    const pomGroup = createSvgEl(doc, 'g', { class: 'ag-santa-pom' }, [
      createSvgEl(doc, 'rect', { x: '10', y: '3', width: '1', height: '1', fill: '#ffffff' }),
      createSvgEl(doc, 'rect', { x: '9', y: '4', width: '2', height: '1', fill: '#ffffff' }),
    ]);
    const sleighGroup = createSvgEl(doc, 'g', { class: 'ag-santa-sleigh' }, [...buildPixelRects(doc, SLEIGH_GRID, 0), pomGroup]);
    const reinsGroup = createSvgEl(
      doc,
      'g',
      { class: 'ag-santa-reins' },
      REINS_PIXELS.map(([px, py, c]) => createSvgEl(doc, 'rect', { x: String(px), y: String(py), width: '1', height: '1', fill: PIXEL_PALETTE[c] }))
    );
    const makeDeerLeg = (cls, x, shade, hoofX) => createSvgEl(doc, 'g', { class: 'ag-deer-leg ' + cls }, [
      createSvgEl(doc, 'rect', { x: String(x), y: '16', width: '2', height: '2', fill: shade }),
      createSvgEl(doc, 'rect', { x: String(x), y: '18', width: '2', height: '2', fill: shade }),
      createSvgEl(doc, 'rect', { x: String(hoofX), y: '20', width: '2', height: '1', fill: '#3B2112' }),
    ]);
    const legBL = makeDeerLeg('ag-deer-leg-bl', 32, '#7D4520', 32);
    const legFL = makeDeerLeg('ag-deer-leg-fl', 41, '#7D4520', 41);
    const legBR = makeDeerLeg('ag-deer-leg-br', 35, '#B56E3B', 35);
    const legFR = makeDeerLeg('ag-deer-leg-fr', 44, '#B56E3B', 44);
    const noseGroup = createSvgEl(doc, 'g', { class: 'ag-santa-nose' }, [
      createSvgEl(doc, 'rect', { x: '51', y: '8', width: '2', height: '2', fill: '#ff2e43' }),
      createSvgEl(doc, 'rect', { x: '52', y: '8', width: '1', height: '1', fill: '#ffb3bc' }),
    ]);
    const deerGroup = createSvgEl(doc, 'g', { class: 'ag-santa-deer' }, [
      legBL,
      legFL,
      ...buildPixelRects(doc, DEER_GRID, 31),
      legBR,
      legFR,
      noseGroup,
    ]);

    const santaSvg = createSvgEl(
      doc,
      'svg',
      {
        class: 'ag-santa-figure',
        'data-santa-slot': 'santa',
        viewBox: '0 0 54 24',
        width: '108',
        height: '48',
        'shape-rendering': 'crispEdges',
        role: 'button',
        'aria-label': 'Pixel Reindeer Sleigh & Santa Claus',
      },
      [sparklesGroup, trailGroup, reinsGroup, sleighGroup, deerGroup]
    );
    if (typeof onSantaClick === 'function') {
      santaSvg.addEventListener?.('click', (ev) => {
        ev?.stopPropagation?.();
        onSantaClick();
      });
    }

    // Order strictly: Countdown Sign on far left (#1), Pixel Reindeer Sleigh + Santa second from left (#2)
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

    const findComposerHosts = () => {
      if (!D?.querySelectorAll) return [];
      const cards = Array.from(D.querySelectorAll('[data-testid="agent-input-box"] .surface-composer-card'));
      const list = cards.length ? cards : Array.from(D.querySelectorAll('.surface-composer-card'));
      // Mount on outer .surface-composer (matching native holiday-snow-overlay) so top workspace/branch bars above .surface-composer-card are never covered
      const hosts = [];
      const seen = new Set();
      for (const c of list) {
        const h = (typeof c.closest === 'function' ? c.closest('.surface-composer') : null) || c;
        if (h && !seen.has(h)) {
          seen.add(h);
          hosts.push(h);
        }
      }
      return hosts;
    };

    const hasActiveNativeSnow = (host) => {
      if (!host || typeof host.querySelector !== 'function') return false;
      const ov = host.querySelector('[data-testid="holiday-snow-overlay"]');
      if (!ov) return false;
      const cv = ov.querySelector?.('canvas');
      if (!cv || !(cv.width > 0 && cv.height > 0)) return false;
      try {
        const st = typeof getComputedStyle === 'function' ? getComputedStyle(ov) : null;
        if (st && (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) <= 0.01)) return false;
      } catch {}
      return true;
    };

    const syncComposerMounts = () => {
      if (destroyed || !D) return;
      const mode = getMode();
      if (mode === 'off') {
        for (const r of getRoots()) r.remove?.();
        return;
      }
      const cards = findComposerHosts();
      const activeSet = new Set(cards);
      for (const r of getRoots()) {
        if (!r.parentElement || !activeSet.has(r.parentElement)) r.remove?.();
      }
      const cd = getChristmasCountdown(new Date(), cfg.language || D.documentElement?.getAttribute?.('data-ag-cs-lang') || 'auto');
      const cdState = isCountdownOn() ? 'on' : 'off';
      for (const card of cards) {
        const nativeSnow = hasActiveNativeSnow(card) ? '1' : '0';
        let rootEl = card.querySelector?.(':scope > .' + ROOT_CLASS) || card.querySelector?.('.' + ROOT_CLASS);
        if (!rootEl) {
          rootEl = createEl(D, 'div', {
            class: ROOT_CLASS,
            'data-state': currentMood,
            'data-countdown': cdState,
            'data-native-snow': nativeSnow,
            'data-visible': 'true',
            'data-ag-no-i18n': '',
            'data-ag-i18n-skip': '1',
            [OWNED_ATTR]: '1',
          }, [buildSantaRoofDom(D, cd, triggerCelebrate)]);
          card.appendChild(rootEl);
        } else {
          if (rootEl.getAttribute('data-countdown') !== cdState) rootEl.setAttribute('data-countdown', cdState);
          if (rootEl.getAttribute('data-native-snow') !== nativeSnow) rootEl.setAttribute('data-native-snow', nativeSnow);
        }
        const rect = typeof card.getBoundingClientRect === 'function' ? card.getBoundingClientRect() : null;
        if (rect && rect.width > 0) {
          const scale = rect.width < 380 ? '0.72' : rect.width < 520 ? '0.86' : '1';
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
