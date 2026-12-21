// Antigravity Prism Viewer — Thinking Composer Orbital Border Beam
// Ported from WhiteBr1ck/agy-powertools (MIT) ComposerWorkingBeam WebGL shader + SVG fallback.
// Zero innerHTML, preserveDrawingBuffer:false, strict 0fps sleep when idle or hidden.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    try { root.__agPrismComposerBeam?.destroy?.(); } catch {}
    const api = factory(root);
    root.__agPrismComposerBeam = api;
    if (typeof window !== 'undefined') window.__agPrismComposerBeam = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const STYLE_ID = 'ag-prism-composer-beam-css';
  const BEAM_ATTR = 'data-ag-prism-composer-beam';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const PAD = 6;

  const BEAM_CSS = [
    '.ag-cs-beam-canvas{position:absolute!important;inset:-6px!important;width:calc(100% + 12px)!important;height:calc(100% + 12px)!important;pointer-events:none!important;display:block!important;z-index:6!important;border-radius:inherit}',
    '.ag-cs-beam-fb{position:absolute!important;inset:-5px!important;width:calc(100% + 10px)!important;height:calc(100% + 10px)!important;pointer-events:none!important;overflow:visible!important;z-index:6!important;opacity:0;transition:opacity 320ms ease}',
    '.ag-cs-beam-fb[data-active="1"]{opacity:1}',
    '@keyframes ag-cs-beam-dash{from{stroke-dashoffset:0}to{stroke-dashoffset:-100}}',
    '.ag-cs-beam-fb-arc{animation:ag-cs-beam-dash 2.8s linear infinite}',
    'html[data-ag-cs-motion="off"] .ag-cs-beam-canvas,html[data-ag-cs-motion="off"] .ag-cs-beam-fb,html[data-ag-cs-ambient="0"] .ag-cs-beam-canvas,html[data-ag-cs-ambient="0"] .ag-cs-beam-fb,html[data-ag-cs-composer="off"] .ag-cs-beam-canvas,html[data-ag-cs-composer="off"] .ag-cs-beam-fb{display:none!important}',
  ].join('\n');

  const PALETTE_GEMINI = [
    [0.26, 0.52, 0.96, 1],
    [0.61, 0.45, 0.80, 1],
    [0.92, 0.26, 0.21, 1],
    [0.98, 0.55, 0.20, 1],
    [0.98, 0.74, 0.02, 1],
    [0.20, 0.66, 0.33, 1],
  ];
  const PALETTE_MONO = [
    [0.58, 0.64, 0.72, 0.45],
    [0.82, 0.86, 0.92, 1],
    [0.96, 0.98, 1.00, 1],
    [0.58, 0.64, 0.72, 0.45],
  ];
  const packPalette = (cols) => {
    const flat = new Float32Array(32);
    for (let i = 0; i < cols.length; i++) {
      flat[i * 4] = cols[i][0];
      flat[i * 4 + 1] = cols[i][1];
      flat[i * 4 + 2] = cols[i][2];
      flat[i * 4 + 3] = cols[i][3];
    }
    return flat;
  };
  const PALETTE_GEMINI_FLAT = packPalette(PALETTE_GEMINI);
  const PALETTE_MONO_FLAT = packPalette(PALETTE_MONO);
  const BEAM_FRAME_GAP_MS = 15.5;

  const VERT_SRC = 'attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}';
  const FRAG_SRC = [
    'precision highp float;',
    'const float PI=3.14159265359;',
    'uniform vec2 u_res;uniform float u_dpr;uniform vec2 u_size;uniform float u_pad;uniform float u_radius;',
    'uniform float u_phase;uniform float u_arc;uniform float u_glow;uniform float u_intensity;uniform float u_fade;uniform float u_dark;',
    'uniform vec4 u_colors[8];uniform int u_count;',
    'float sdRoundedBox(vec2 p,vec2 hs,float r){vec2 q=abs(p)-(hs-r);return length(max(q,vec2(0.0)))+min(max(q.x,q.y),0.0)-r;}',
    'vec4 samplePalette(float t){float ft=clamp(t,0.0,1.0)*float(u_count-1);int idx=int(floor(ft));float fr=fract(ft);vec4 c0=u_colors[0],c1=u_colors[0];for(int i=0;i<8;i++){if(i==idx)c0=u_colors[i];if(i==idx+1)c1=u_colors[i];}if(idx>=u_count-1)c1=c0;return mix(c0,c1,fr);}',
    'float perimeterParam(vec2 p,vec2 hs,float r){vec2 ih=max(hs-r,vec2(0.0));float q=PI*r*0.5;float L=4.0*ih.x+4.0*ih.y+4.0*q;float baseBL=ih.y+q+2.0*ih.x;float baseL=baseBL+q;float baseTL=baseL+2.0*ih.y;float baseTR=baseTL+q+2.0*ih.x;vec2 ap=abs(p);float s;if(ap.x>ih.x&&ap.y>ih.y){vec2 v=ap-ih;float ang=atan(v.y,v.x);if(p.x>=0.0&&p.y>=0.0)s=ih.y+r*ang;else if(p.x<0.0&&p.y>=0.0)s=baseBL+r*(PI*0.5-ang);else if(p.x<0.0)s=baseTL+r*ang;else s=baseTR+r*(PI*0.5-ang);}else if((hs.x-ap.x)<(hs.y-ap.y)){if(p.x>=0.0)s=p.y>=0.0?p.y:L+p.y;else s=baseL+(ih.y-p.y);}else{if(p.y>=0.0)s=ih.y+q+(ih.x-p.x);else s=baseTL+q+(p.x+ih.x);}return fract(s/max(L,0.001));}',
    'vec2 boundaryPoint(float s,vec2 hs,float r){vec2 ih=max(hs-r,vec2(0.0));float q=PI*r*0.5;float L=4.0*ih.x+4.0*ih.y+4.0*q;float rr=max(r,0.001);s=s-L*floor(s/max(L,0.001));float l=ih.y;if(s<l)return vec2(hs.x,s);s-=l;l=q;if(s<l){float a=s/rr;return vec2(ih.x,ih.y)+r*vec2(cos(a),sin(a));}s-=l;l=2.0*ih.x;if(s<l)return vec2(ih.x-s,hs.y);s-=l;l=q;if(s<l){float a=PI*0.5+s/rr;return vec2(-ih.x,ih.y)+r*vec2(cos(a),sin(a));}s-=l;l=2.0*ih.y;if(s<l)return vec2(-hs.x,ih.y-s);s-=l;l=q;if(s<l){float a=PI+s/rr;return vec2(-ih.x,-ih.y)+r*vec2(cos(a),sin(a));}s-=l;l=2.0*ih.x;if(s<l)return vec2(-ih.x+s,-hs.y);s-=l;l=q;if(s<l){float a=PI*1.5+s/rr;return vec2(ih.x,-ih.y)+r*vec2(cos(a),sin(a));}return vec2(hs.x,-ih.y+s);}',
    'vec4 orbitGlowBlobs(vec2 p,float distIn,vec2 hs,float r,float sigmaBase){vec2 ih=max(hs-r,vec2(0.0));float q=PI*r*0.5;float L=4.0*ih.x+4.0*ih.y+4.0*q;float delta=u_arc*L/36.0;float sigma=max(sigmaBase,0.72*delta);if(distIn>3.0*sigma)return vec4(0.0);float inv2s2=0.5/(sigma*sigma);float norm=delta/(sigma*2.50663);float start=1.0-u_arc;vec4 acc=vec4(0.0);for(int k=0;k<36;k++){float t=(float(k)+0.5)/36.0;float sp=fract(start+t*u_arc+u_phase);vec2 pt=boundaryPoint(sp*L,hs,r);vec2 dv=p-pt;float g=exp(-dot(dv,dv)*inv2s2);if(g<0.003)continue;float bell=pow(sin(PI*t),1.6);vec4 c4=samplePalette(t);float v=g*norm*bell*clamp(c4.a,0.0,1.0);acc+=vec4(c4.rgb*v,v);}return acc;}',
    'void main(){if(u_fade<=0.001){gl_FragColor=vec4(0.0);return;}vec2 pos=vec2(gl_FragCoord.x,u_res.y-gl_FragCoord.y)/u_dpr;vec2 hs=u_size*0.5;float r=min(u_radius,min(hs.x,hs.y));vec2 p=pos-(vec2(u_pad)+hs);float sd=sdRoundedBox(p,hs,r);if(sd>u_pad){gl_FragColor=vec4(0.0);return;}float distIn=max(0.0,-sd);float outsideMask=1.0-smoothstep(0.0,4.4,max(0.0,sd));float insideMask=smoothstep(2.4,-0.4,sd);vec4 acc=vec4(0.0);float aParam=perimeterParam(p,hs,r);float tt=(fract(aParam-u_phase)-(1.0-u_arc))/u_arc;if(tt>=0.0){float profile=pow(sin(PI*clamp(tt,0.0,1.0)),1.2);float crisp=mix(1.12,1.0,u_dark)*(1.0-smoothstep(0.45,2.05,abs(sd)))*smoothstep(2.1,-0.2,sd);float halo=mix(0.46,0.62,u_dark)*exp(-distIn/max(u_glow*0.14,0.7))*outsideMask;vec4 c4=samplePalette(tt);float w=(crisp+halo)*profile*clamp(c4.a,0.0,1.0);acc+=vec4(c4.rgb*w,w);}acc+=mix(0.32,0.54,u_dark)*max(insideMask,0.24*outsideMask)*orbitGlowBlobs(p,distIn,hs,r,max(u_glow,0.001)*0.72);if(acc.a<=0.0001){gl_FragColor=vec4(0.0);return;}float alpha=clamp(acc.a*u_intensity*u_fade,0.0,1.0);gl_FragColor=vec4((acc.rgb/acc.a)*alpha,alpha);}',
  ].join('\n');

  function initGl(canvas) {
    const opts = { alpha: true, antialias: false, premultipliedAlpha: true, depth: false, stencil: false, preserveDrawingBuffer: false };
    const gl = canvas.getContext?.('webgl', opts) || canvas.getContext?.('experimental-webgl', opts);
    if (!gl) return null;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) { if (vs) gl.deleteShader(vs); if (fs) gl.deleteShader(fs); return null; }
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl.deleteProgram(prog); return null; }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const locA = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(locA);
    gl.vertexAttribPointer(locA, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(prog);
    const u = (n) => gl.getUniformLocation(prog, n);
    return {
      gl, prog, buf,
      loc: {
        res: u('u_res'), dpr: u('u_dpr'), size: u('u_size'), pad: u('u_pad'), radius: u('u_radius'),
        phase: u('u_phase'), arc: u('u_arc'), glow: u('u_glow'), intensity: u('u_intensity'),
        fade: u('u_fade'), dark: u('u_dark'), colors: u('u_colors[0]'), count: u('u_count'),
      },
    };
  }

  function createComposerBeam(opts = {}) {
    const W = opts.win || (typeof window !== 'undefined' ? window : G);
    const D = opts.doc || W?.document;
    let destroyed = false;
    let cardEl = null;
    let nodeEl = null;
    let glState = null;
    let glFailed = false;
    let ro = null;
    let attrMo = null;
    let domMo = null;
    let rafId = 0;
    let phase = 0.62;
    let fade = 0;
    let lastTs = 0;
    let box = { w: 0, h: 0, r: 10 };

    const ensureStyle = () => {
      if (!D?.head || D.getElementById?.(STYLE_ID)) return;
      const st = D.createElement('style');
      st.id = STYLE_ID;
      st.textContent = BEAM_CSS;
      D.head.appendChild(st);
    };

    const isAllowed = () => {
      const de = D?.documentElement;
      if (!de || D.hidden) return false;
      if (de.getAttribute('data-ag-cs-motion') === 'off') return false;
      if (de.getAttribute('data-ag-cs-ambient') === '0') return false;
      if (de.getAttribute('data-ag-cs-composer') === 'off') return false;
      return true;
    };

    const isThinkingActive = () => {
      if (!isAllowed()) return false;
      const de = D?.documentElement;
      if (de?.getAttribute('data-ag-cs-stream-active') === '1') return true;
      if (cardEl?.querySelector?.('[data-testid="input-cancel-button"],[data-testid="stop-button"]')) return true;
      return false;
    };

    const disposeGl = () => {
      if (!glState) return;
      try {
        glState.gl.deleteBuffer(glState.buf);
        glState.gl.deleteProgram(glState.prog);
        glState.gl.getExtension?.('WEBGL_lose_context')?.loseContext?.();
      } catch {}
      glState = null;
    };

    const buildFallbackSvg = () => {
      const svg = D.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'ag-cs-beam-fb');
      svg.setAttribute(BEAM_ATTR, '1');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('fill', 'none');
      const defs = D.createElementNS(SVG_NS, 'defs');
      const grad = D.createElementNS(SVG_NS, 'linearGradient');
      grad.setAttribute('id', 'ag-cs-beam-fb-g');
      grad.setAttribute('x1', '0%'); grad.setAttribute('y1', '0%');
      grad.setAttribute('x2', '100%'); grad.setAttribute('y2', '100%');
      for (const [off, col] of [['0%', '#4285F4'], ['40%', '#9B72CB'], ['72%', '#EA4335'], ['100%', '#FBBC04']]) {
        const st = D.createElementNS(SVG_NS, 'stop');
        st.setAttribute('offset', off);
        st.setAttribute('stop-color', col);
        grad.appendChild(st);
      }
      defs.appendChild(grad);
      svg.appendChild(defs);
      const path = D.createElementNS(SVG_NS, 'path');
      path.setAttribute('class', 'ag-cs-beam-fb-arc');
      path.setAttribute('pathLength', '100');
      path.setAttribute('stroke', 'url(#ag-cs-beam-fb-g)');
      path.setAttribute('stroke-width', '2');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-dasharray', '32 68');
      svg.appendChild(path);
      return svg;
    };

    const updateFallbackGeom = () => {
      if (!glFailed || !nodeEl || box.w < 20 || box.h < 20) return;
      const p = 5;
      const r = Math.max(4, Math.min(box.r, (box.w - 1) / 2, (box.h - 1) / 2));
      const l = p + 0.5, t = p + 0.5, ri = p + box.w - 0.5, b = p + box.h - 0.5;
      const d = `M ${l + r} ${t} H ${ri - r} A ${r} ${r} 0 0 1 ${ri} ${t + r} V ${b - r} A ${r} ${r} 0 0 1 ${ri - r} ${b} H ${l + r} A ${r} ${r} 0 0 1 ${l} ${b - r} V ${t + r} A ${r} ${r} 0 0 1 ${l + r} ${t} Z`;
      nodeEl.setAttribute('viewBox', `0 0 ${(box.w + p * 2).toFixed(1)} ${(box.h + p * 2).toFixed(1)}`);
      nodeEl.querySelector?.('path')?.setAttribute?.('d', d);
      nodeEl.setAttribute('data-active', isThinkingActive() ? '1' : '0');
    };

    const measureCard = () => {
      if (!cardEl || !cardEl.isConnected) return;
      const rect = cardEl.getBoundingClientRect?.();
      if (!rect || rect.width < 20 || rect.height < 20) return;
      const r = parseFloat(W?.getComputedStyle?.(cardEl)?.borderRadius || '10') || 10;
      box = { w: rect.width, h: rect.height, r };
      if (glFailed) updateFallbackGeom();
    };

    const ensureMounted = () => {
      if (destroyed || !D) return false;
      ensureStyle();
      const target = D.querySelector?.('.surface-composer-card');
      if (!target) return false;
      if (cardEl !== target || !nodeEl || !nodeEl.isConnected) {
        disposeGl();
        try { nodeEl?.remove?.(); } catch {}
        try { ro?.disconnect?.(); } catch {}
        cardEl = target;
        if (!glFailed) {
          const cv = D.createElement('canvas');
          cv.className = 'ag-cs-beam-canvas';
          cv.setAttribute(BEAM_ATTR, '1');
          cv.setAttribute('aria-hidden', 'true');
          cv.addEventListener('webglcontextlost', (ev) => {
            ev?.preventDefault?.();
            disposeGl();
            glFailed = true;
            try { cv.remove(); } catch {}
            nodeEl = buildFallbackSvg();
            cardEl?.appendChild?.(nodeEl);
            updateFallbackGeom();
          });
          nodeEl = cv;
        } else {
          nodeEl = buildFallbackSvg();
        }
        cardEl.appendChild(nodeEl);
        measureCard();
        if (typeof W?.ResizeObserver === 'function') {
          try {
            ro = new W.ResizeObserver(() => { measureCard(); wake(); });
            ro.observe(cardEl);
          } catch {}
        }
      }
      return true;
    };

    let lastDrawMs = 0;
    const isReducedMotion = () => {
      const de = D?.documentElement;
      if (de?.getAttribute?.('data-ag-cs-ignore-rm') === '1') return false;
      try { return Boolean(W?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch { return false; }
    };
    const drawFrame = (now) => {
      rafId = 0;
      if (destroyed || D?.hidden || !cardEl?.isConnected) { lastTs = 0; lastDrawMs = 0; return; }
      const active = isThinkingActive();
      if (glFailed) {
        updateFallbackGeom();
        return;
      }
      if (!active && fade <= 0.001) { lastTs = 0; lastDrawMs = 0; return; }
      if (lastDrawMs > 0 && now - lastDrawMs < BEAM_FRAME_GAP_MS) {
        if (typeof W?.requestAnimationFrame === 'function') rafId = W.requestAnimationFrame(drawFrame);
        return;
      }
      lastDrawMs = now;
      if (box.w < 20 || box.h < 20) { measureCard(); if (box.w < 20 || box.h < 20) return; }
      if (!glState) {
        glState = initGl(nodeEl);
        if (!glState) {
          glFailed = true;
          try { nodeEl?.remove?.(); } catch {}
          nodeEl = buildFallbackSvg();
          cardEl.appendChild(nodeEl);
          updateFallbackGeom();
          return;
        }
      }
      const dt = lastTs ? Math.min(0.05, Math.max(0, (now - lastTs) / 1000)) : 0.016;
      lastTs = now;
      fade = active ? Math.min(1, fade + dt / 0.48) : Math.max(0, fade - dt / 0.55);
      const reduced = isReducedMotion();
      if (!reduced) phase = (phase + dt / 2.8) % 1;

      const { gl, loc } = glState;
      const de = D.documentElement;
      const perfMode = de?.getAttribute('data-ag-cs-perf-mode') || 'balanced';
      const maxDpr = perfMode === 'performance' || perfMode === 'eco' ? 1 : 1.5;
      const dpr = Math.min(maxDpr, Math.max(1, Number(W?.devicePixelRatio) || 1));
      const pxW = Math.max(1, Math.round((box.w + PAD * 2) * dpr));
      const pxH = Math.max(1, Math.round((box.h + PAD * 2) * dpr));
      if (nodeEl.width !== pxW || nodeEl.height !== pxH) {
        nodeEl.width = pxW;
        nodeEl.height = pxH;
        gl.viewport(0, 0, pxW, pxH);
      }
      if (fade <= 0.001) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        lastTs = 0;
        lastDrawMs = 0;
        return;
      }
      const isDark = de?.getAttribute('data-ag-cs-theme') !== 'light';
      const isMono = de?.getAttribute('data-ag-cs-accent') === 'mono';
      const flat = isMono ? PALETTE_MONO_FLAT : PALETTE_GEMINI_FLAT;
      const colCount = isMono ? PALETTE_MONO.length : PALETTE_GEMINI.length;
      const easedFade = fade * fade * (3 - 2 * fade);
      gl.useProgram(glState.prog);
      gl.uniform2f(loc.res, pxW, pxH);
      gl.uniform1f(loc.dpr, dpr);
      gl.uniform2f(loc.size, box.w, box.h);
      gl.uniform1f(loc.pad, PAD);
      gl.uniform1f(loc.radius, Math.max(4, Math.min(box.r, box.w / 2, box.h / 2)));
      gl.uniform1f(loc.phase, phase);
      gl.uniform1f(loc.arc, 0.34);
      gl.uniform1f(loc.glow, isDark ? 12.5 : 9.2);
      gl.uniform1f(loc.intensity, isDark ? 0.96 : 0.90);
      gl.uniform1f(loc.fade, easedFade);
      gl.uniform1f(loc.dark, isDark ? 1.0 : 0.0);
      gl.uniform4fv(loc.colors, flat);
      gl.uniform1i(loc.count, colCount);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const keepGoing = active ? (!reduced || fade < 1) : fade > 0.001;
      if (keepGoing && typeof W?.requestAnimationFrame === 'function') {
        rafId = W.requestAnimationFrame(drawFrame);
      } else {
        lastTs = 0;
        lastDrawMs = 0;
      }
    };

    const wake = () => {
      if (destroyed) return;
      if (!ensureMounted()) return;
      if (glFailed) { updateFallbackGeom(); return; }
      const active = isThinkingActive();
      if ((active || fade > 0.001) && !rafId && typeof W?.requestAnimationFrame === 'function') {
        lastTs = 0;
        lastDrawMs = 0;
        rafId = W.requestAnimationFrame(drawFrame);
      }
    };

    const onVis = () => {
      if (D?.hidden && rafId) {
        try { W?.cancelAnimationFrame?.(rafId); } catch {}
        rafId = 0;
        lastTs = 0;
        lastDrawMs = 0;
      } else if (!D?.hidden) {
        wake();
      }
    };

    if (typeof W?.MutationObserver === 'function' && D?.documentElement) {
      try {
        attrMo = new W.MutationObserver(() => wake());
        attrMo.observe(D.documentElement, {
          attributes: true,
          attributeFilter: ['data-ag-cs-stream-active', 'data-ag-cs-theme', 'data-ag-cs-accent', 'data-ag-cs-motion', 'data-ag-cs-ambient', 'data-ag-cs-composer'],
        });
      } catch {}
      if (D.body) {
        let domT = null;
        try {
          domMo = new W.MutationObserver(() => {
            if (destroyed || domT !== null) return;
            if (cardEl && cardEl.isConnected && nodeEl && nodeEl.isConnected) return;
            domT = setTimeout(() => { domT = null; wake(); }, 120);
          });
          domMo.observe(D.body, { childList: true, subtree: true });
        } catch {}
      }
    }
    D?.addEventListener?.('visibilitychange', onVis);
    wake();

    return {
      sync: wake,
      isActive: isThinkingActive,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (rafId) { try { W?.cancelAnimationFrame?.(rafId); } catch {} rafId = 0; }
        try { ro?.disconnect?.(); } catch {}
        try { attrMo?.disconnect?.(); } catch {}
        try { domMo?.disconnect?.(); } catch {}
        D?.removeEventListener?.('visibilitychange', onVis);
        disposeGl();
        try { nodeEl?.remove?.(); } catch {}
        try { D?.getElementById?.(STYLE_ID)?.remove?.(); } catch {}
        cardEl = nodeEl = null;
      },
    };
  }

  const inst = typeof document !== 'undefined' && typeof module !== 'object' ? createComposerBeam() : null;
  if (inst) return inst;
  return { STYLE_ID, BEAM_ATTR, createComposerBeam };
});
