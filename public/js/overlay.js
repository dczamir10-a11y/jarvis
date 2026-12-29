/*
 * J.A.R.V.I.S. animation layer.
 * Draws only light effects on a transparent layer above the untouched interface photo:
 *   - slow rotating arcs over the photo's rings
 *   - a breathing core glow (screen blend)
 *   - drifting star particles in the sky area
 *   - short data flickers while Jarvis thinks
 *   - a waveform driven by the real output audio while Jarvis speaks
 * All positions come from config.js. Respects prefers-reduced-motion.
 */
(() => {
  'use strict';

  const C = window.JARVIS_CONFIG;
  const FX = C.fx;
  const NS = 'http://www.w3.org/2000/svg';

  const stage = document.getElementById('stage');
  const fx = document.getElementById('fx');
  const ctx = fx.getContext('2d');
  const ringsSvg = document.getElementById('rings');
  const glowEl = document.getElementById('core-glow');
  const waveEl = document.getElementById('waveform');
  const wctx = waveEl.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const state = {
    name: 'boot',
    input: 0,
    out: 0,
    analyser: null,
    outData: null,
    fallbackSpeak: false,
    t: 0,
    last: 0,
    w: 0,
    h: 0,
    dpr: 1,
    arcs: [],
    particles: [],
    flickers: [],
    running: false
  };

  // ---------- Geometry helpers (all from config.js) ----------
  function pctToPxHeight(d) {
    return (d * C.image.width) / C.image.height;
  }

  function placeCircle(el, spec) {
    el.style.left = spec.cx + '%';
    el.style.top = spec.cy + '%';
    el.style.width = spec.d + '%';
    el.style.height = pctToPxHeight(spec.d) + '%';
  }

  function placeRect(el, spec) {
    if (spec.left !== undefined) el.style.left = spec.left + '%';
    if (spec.top !== undefined) el.style.top = spec.top + '%';
    if (spec.right !== undefined) el.style.right = spec.right + '%';
    if (spec.bottom !== undefined) el.style.bottom = spec.bottom + '%';
    if (spec.width !== undefined) el.style.width = spec.width + '%';
    if (spec.height !== undefined) el.style.height = spec.height + '%';
  }

  // ---------- Build the SVG arcs ----------
  const RS = FX.rings;
  placeCircle(ringsSvg, RS);

  function svgCircle(attrs) {
    const c = document.createElementNS(NS, 'circle');
    for (const key of Object.keys(attrs)) c.setAttribute(key, attrs[key]);
    return c;
  }

  FX.arcs.forEach((a, i) => {
    const rvb = (a.r * 1000) / RS.d;
    const g = document.createElementNS(NS, 'g');
    g.appendChild(svgCircle({
      cx: 500, cy: 500, r: rvb.toFixed(2),
      stroke: a.color, 'stroke-width': a.width,
      'stroke-dasharray': a.dash, 'stroke-dashoffset': a.offset || 0,
      opacity: a.opacity, class: 'arc'
    }));
    ringsSvg.appendChild(g);
    state.arcs.push({ g, angle: (i * 37) % 360, a });
  });

  // Debug-only outlines for the circular areas.
  FX.arcs.forEach((a) => {
    ringsSvg.appendChild(svgCircle({ cx: 500, cy: 500, r: ((a.r * 1000) / RS.d).toFixed(2), class: 'dbg' }));
  });
  ringsSvg.appendChild(svgCircle({ cx: 500, cy: 500, r: (((FX.glow.d / 2) * 1000) / RS.d).toFixed(2), class: 'dbg dbg-glow' }));

  // ---------- Place the other layers ----------
  placeCircle(glowEl, FX.glow);
  placeRect(waveEl, FX.waveform);
  waveEl.width = 560;
  waveEl.height = 180;

  // ---------- Particles ----------
  function seedParticles() {
    state.particles = [];
    const count = FX.particles;
    for (let i = 0; i < count; i++) {
      state.particles.push({
        x: Math.random(),
        y: Math.random() * 0.68,
        r: 0.6 + Math.random() * 1.4,
        vx: (Math.random() - 0.5) * 0.008,
        vy: -(0.004 + Math.random() * 0.012),
        tw: Math.random() * Math.PI * 2,
        sp: 0.5 + Math.random() * 0.9
      });
    }
  }

  // ---------- Glow gradients ----------
  const GLOW = {
    cyan: 'radial-gradient(circle, rgba(150, 232, 255, 0.90) 0%, rgba(70, 175, 255, 0.50) 30%, rgba(30, 110, 220, 0.16) 54%, rgba(30, 110, 220, 0) 72%)',
    amber: 'radial-gradient(circle, rgba(255, 200, 110, 0.95) 0%, rgba(255, 150, 50, 0.55) 30%, rgba(255, 120, 30, 0.16) 54%, rgba(255, 120, 30, 0) 72%)'
  };

  // ---------- Resize ----------
  function resize() {
    const rect = stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    fx.width = Math.round(w * dpr);
    fx.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---------- Waveform ----------
  function wavePath(pts, mid) {
    wctx.beginPath();
    wctx.moveTo(0, mid);
    for (let i = 0; i < pts.length; i++) {
      const x = (i / (pts.length - 1)) * waveEl.width;
      wctx.lineTo(x, pts[i]);
    }
    wctx.lineTo(waveEl.width, mid);
  }

  function drawWave(t) {
    const w = waveEl.width;
    const h = waveEl.height;
    const mid = h / 2;
    wctx.clearRect(0, 0, w, h);

    // Faint baseline on the photo's heartbeat line.
    wctx.shadowBlur = 0;
    wctx.strokeStyle = 'rgba(120, 220, 255, 0.18)';
    wctx.lineWidth = 1.6;
    wctx.beginPath();
    wctx.moveTo(0, mid);
    wctx.lineTo(w, mid);
    wctx.stroke();

    const N = 150;
    const pts = new Array(N);
    const amp = Math.max(0.04, Math.min(1, state.out * 1.35)) * (h * 0.34);

    if (state.analyser && state.outData && !state.fallbackSpeak) {
      const d = state.outData;
      const n = d.length;
      for (let i = 0; i < N; i++) {
        const idx = Math.floor((i / (N - 1)) * (n - 1));
        const v = (d[idx] - 128) / 128;
        const edge = Math.sin((i / (N - 1)) * Math.PI);
        pts[i] = mid - v * amp * 2.3 * edge;
      }
    } else {
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        const edge = Math.sin(u * Math.PI);
        const s = Math.sin(u * 26 + t * 14) * 0.55 + Math.sin(u * 61 - t * 23) * 0.3 + Math.sin(u * 9 + t * 7) * 0.35;
        pts[i] = mid - s * amp * 1.25 * edge * (0.75 + 0.25 * Math.sin(t * 9 + u * 5));
      }
    }

    wctx.lineJoin = 'round';
    wctx.lineCap = 'round';
    wctx.shadowColor = 'rgba(80, 195, 255, 0.6)';
    wctx.shadowBlur = 12;
    wctx.strokeStyle = 'rgba(120, 225, 255, 0.32)';
    wctx.lineWidth = 6;
    wavePath(pts, mid);
    wctx.stroke();

    wctx.shadowBlur = 6;
    wctx.strokeStyle = 'rgba(220, 248, 255, 0.95)';
    wctx.lineWidth = 2.1;
    wavePath(pts, mid);
    wctx.stroke();
    wctx.shadowBlur = 0;
  }

  // ---------- Main loop ----------
  function frame(ts) {
    if (!state.running) return;
    const dt = Math.min(0.05, state.last ? (ts - state.last) / 1000 : 0.016);
    state.last = ts;
    state.t += dt;
    const t = state.t;
    const S = FX.states[state.name] || FX.states.idle;
    const rm = reduceMotion.matches;

    // 1. Rotating arcs. Global speed depends on the state.
    const spin = rm ? S.ring * 0.03 : S.ring * 2.4;
    for (const arc of state.arcs) {
      arc.angle += arc.a.dir * arc.a.speed * spin * dt;
      arc.g.setAttribute('transform', 'rotate(' + arc.angle.toFixed(2) + ' 500 500)');
    }

    // 2. Real output level (speaking) from the AnalyserNode, or an honest fallback pulse.
    let target = 0;
    if (state.name === 'speaking') {
      if (state.analyser && !state.fallbackSpeak) {
        const n = state.analyser.fftSize;
        if (!state.outData || state.outData.length !== n) state.outData = new Uint8Array(n);
        state.analyser.getByteTimeDomainData(state.outData);
        let sum = 0;
        for (let i = 0; i < n; i++) {
          const v = (state.outData[i] - 128) / 128;
          sum += v * v;
        }
        target = Math.min(1, Math.sqrt(sum / n) * 3.2);
      } else if (state.fallbackSpeak) {
        // Browser speechSynthesis cannot be analysed. Use a gentle pulse and say so in the README.
        target = rm ? 0.4 : Math.max(0.05, 0.38 + 0.22 * Math.sin(t * 11.3) + 0.14 * Math.sin(t * 23.7 + 1.3) + 0.08 * Math.sin(t * 37.1));
      }
    }
    state.out += (target - state.out) * Math.min(1, dt * 14);
    const out = state.out;

    // 3. Core glow.
    let g = S.glow;
    if (state.name === 'listening') {
      g += state.input * 0.58 + (rm ? 0 : 0.02 * Math.sin(t * 5));
    } else if (state.name === 'speaking') {
      g += out * 0.5;
    } else if (state.name === 'thinking') {
      g += rm ? 0.04 : 0.05 * Math.sin(t * 7.3) + 0.03 * Math.sin(t * 17.1);
    } else if (state.name === 'idle') {
      g += rm ? 0.02 : 0.07 * Math.sin(t * 0.9) + 0.02 * Math.sin(t * 2.3);
    } else if (state.name === 'error') {
      g += rm ? 0.2 : 0.28 * (0.5 + 0.5 * Math.sin(t * 22));
    }
    if (rm) {
      if (state.name === 'listening') g = S.glow + state.input * 0.5;
      else if (state.name === 'speaking') g = S.glow + out * 0.4;
    }
    glowEl.style.opacity = Math.max(0, Math.min(1, g)).toFixed(3);
    glowEl.style.background = GLOW[S.tint] || GLOW.cyan;
    let sc = 1;
    if (state.name === 'listening') sc += state.input * 0.07 + (rm ? 0 : 0.008 * Math.sin(t * 5));
    else if (state.name === 'speaking') sc += out * 0.06;
    else if (state.name === 'error') sc += rm ? 0.02 : 0.04 * Math.sin(t * 22);
    else if (!rm) sc += 0.012 * Math.sin(t * 1.1);
    glowEl.style.transform = 'translate(-50%, -50%) scale(' + sc.toFixed(3) + ')';

    // 4. Transparent canvas: particles + thinking flickers.
    const w = state.w;
    const h = state.h;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    const drift = state.name === 'thinking' && !rm ? 2.2 : 1;
    for (const p of state.particles) {
      if (!rm) {
        p.x += p.vx * dt * drift;
        p.y += p.vy * dt * drift;
        if (p.y < 0.01) { p.y = 0.66 + Math.random() * 0.03; p.x = Math.random(); }
        if (p.x < -0.01) p.x = 1.01;
        if (p.x > 1.01) p.x = -0.01;
      }
      const a = 0.22 + 0.34 * (0.5 + 0.5 * Math.sin(t * p.sp + p.tw));
      const r = Math.max(0.6, p.r * (w / 1600));
      ctx.fillStyle = 'rgba(140, 220, 255, ' + (a * 0.45).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.name === 'thinking' && !rm && Math.random() < dt * 8) {
      state.flickers.push({
        x: 0.3 + Math.random() * 0.4,
        y: 0.2 + Math.random() * 0.5,
        len: 0.02 + Math.random() * 0.06,
        life: 0.22,
        max: 0.22,
        hue: Math.random() < 0.35 ? '180, 245, 255' : '90, 200, 255'
      });
    }
    for (let i = state.flickers.length - 1; i >= 0; i--) {
      const f = state.flickers[i];
      f.life -= dt;
      if (f.life <= 0) { state.flickers.splice(i, 1); continue; }
      const a = (f.life / f.max) * 0.32;
      ctx.fillStyle = 'rgba(' + f.hue + ', ' + a.toFixed(3) + ')';
      ctx.fillRect((f.x - f.len / 2) * w, f.y * h, f.len * w, Math.max(1, h * 0.0022));
    }
    ctx.globalCompositeOperation = 'source-over';

    // 5. Waveform while speaking.
    if (state.name === 'speaking') {
      waveEl.style.opacity = '0.95';
      drawWave(t);
    } else {
      waveEl.style.opacity = '0';
    }

    requestAnimationFrame(frame);
  }

  function start() {
    resize();
    seedParticles();
    if (window.ResizeObserver) {
      new ResizeObserver(resize).observe(stage);
    } else {
      window.addEventListener('resize', resize);
    }
    if (!state.running) {
      state.running = true;
      requestAnimationFrame(frame);
    }
  }

  window.JarvisOverlay = {
    start,
    resize,
    setState(name) {
      state.name = FX.states[name] ? name : 'idle';
    },
    setInputLevel(v) {
      state.input = Math.max(0, Math.min(1, Number(v) || 0));
    },
    attachOutput(analyser) {
      state.analyser = analyser || null;
      state.outData = null;
    },
    setFallbackSpeaking(on) {
      state.fallbackSpeak = Boolean(on);
      if (!on) state.outData = null;
    }
  };
})();
