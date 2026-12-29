/*
 * J.A.R.V.I.S. orb layer (new default screen style).
 *
 * Draws a living ball of blue light on deep space: a sphere of small glowing
 * particles joined by faint threads, with a soft halo and slow star dust.
 * The orb reacts to the same states as the rest of the app (idle, listening,
 * thinking, speaking, error) and to the real microphone and voice levels.
 *
 * It sits behind the normal controls and never blocks clicks. The original
 * photo style is still available in Settings; when that style is on, this
 * canvas is hidden and does no work.
 */
(() => {
  'use strict';

  const canvas = document.getElementById('orb-canvas');
  const stage = document.getElementById('stage');
  const Overlay = window.JarvisOverlay;
  if (!canvas || !stage || !Overlay) return;

  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const SPHERE_COUNT = 860;
  const HALO_COUNT = 230;
  const STAR_COUNT = 130;
  const EDGE_NEIGHBOURS = 2;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));

  const S = {
    name: 'boot',
    input: 0,
    out: 0,
    analyser: null,
    outData: null,
    fallback: false,
    t: 0,
    last: 0,
    boot: 0,
    w: 0,
    h: 0,
    dpr: 1,
    cx: 0,
    cy: 0,
    R: 200,
    running: false,
    yaw: 0,
    points: [],
    edges: [],
    halo: [],
    stars: [],
    proj: []
  };

  const SPEED = { boot: 1.05, idle: 0.085, listening: 0.16, thinking: 0.9, speaking: 0.24, error: 0.06 };

  // ---------------------------------------------------------------------------
  // Build the sphere once
  // ---------------------------------------------------------------------------
  function build() {
    const pts = [];
    for (let i = 0; i < SPHERE_COUNT; i++) {
      const y = 1 - (2 * i + 1) / SPHERE_COUNT;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * GOLDEN + (i % 7) * 0.11;
      // A little radial scatter makes the surface feel like dust, not a solid ball.
      const r = 1 + (Math.random() - 0.5) * 0.085;
      pts.push({
        x: Math.cos(theta) * rad * r,
        y: y * r,
        z: Math.sin(theta) * rad * r,
        size: 0.85 + Math.random() * 1.5,
        bright: 0.45 + Math.random() * 0.55,
        tw: Math.random() * Math.PI * 2,
        twSpeed: 0.5 + Math.random() * 1.4
      });
    }
    S.points = pts;

    // Faint threads between close points make the sphere look woven from light.
    const seen = new Set();
    const edges = [];
    for (let i = 0; i < pts.length; i++) {
      const near = [];
      for (let j = 0; j < pts.length; j++) {
        if (i === j) continue;
        const dx = pts[i].x - pts[j].x;
        const dy = pts[i].y - pts[j].y;
        const dz = pts[i].z - pts[j].z;
        const d = dx * dx + dy * dy + dz * dz;
        if (near.length < EDGE_NEIGHBOURS) {
          near.push({ j, d });
          near.sort((a, b) => a.d - b.d);
        } else if (d < near[near.length - 1].d) {
          near[near.length - 1] = { j, d };
          near.sort((a, b) => a.d - b.d);
        }
      }
      for (const n of near) {
        if (n.d > 0.2) continue;
        const a = Math.min(i, n.j);
        const b = Math.max(i, n.j);
        const key = a + ':' + b;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ a, b, w: 0.5 + Math.random() * 0.5 });
      }
    }
    S.edges = edges;
    S.proj = pts.map(() => ({ x: 0, y: 0, z: 0, s: 1, visible: false }));

    // Halo: loose dust around and behind the sphere.
    const halo = [];
    for (let i = 0; i < HALO_COUNT; i++) {
      const y = 1 - 2 * Math.random();
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = Math.random() * Math.PI * 2;
      halo.push({
        x: Math.cos(theta) * rad,
        y,
        z: Math.sin(theta) * rad,
        r: 1.08 + Math.random() * 0.48,
        size: 0.55 + Math.random() * 1.1,
        alpha: 0.16 + Math.random() * 0.32,
        tw: Math.random() * Math.PI * 2,
        speed: 0.25 + Math.random() * 0.7
      });
    }
    S.halo = halo;

    // Fixed star dust over the whole screen.
    const stars = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      stars.push({
        x: 0.03 + Math.random() * 0.94,
        y: 0.04 + Math.random() * 0.88,
        size: 0.45 + Math.random() * 0.95,
        alpha: 0.10 + Math.random() * 0.36,
        tw: Math.random() * Math.PI * 2,
        speed: 0.25 + Math.random() * 0.9,
        drift: (Math.random() - 0.5) * 0.002
      });
    }
    S.stars = stars;
  }

  // ---------------------------------------------------------------------------
  // Size and placement (same geometry as #core-hit in CSS)
  // ---------------------------------------------------------------------------
  function resize() {
    const rect = stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const rawDpr = Math.min(2, window.devicePixelRatio || 1);
    // Cap the total pixel count so big or high-density screens keep a smooth frame rate.
    const fitDpr = Math.sqrt(1500000 / Math.max(1, w * h));
    const dpr = Math.max(0.8, Math.min(rawDpr, fitDpr));
    S.w = w;
    S.h = h;
    S.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Match the CSS click area and hint position through custom properties.
    const short = h < 700;
    S.cx = w / 2;
    S.cy = h * (short ? 0.40 : 0.43);
    S.R = Math.max(70, Math.min(w * (short ? 0.34 : 0.36), h * (short ? 0.285 : 0.31)));
    stage.style.setProperty('--orb-cy', S.cy + 'px');
    stage.style.setProperty('--orb-r', S.R + 'px');
  }

  function isActive() {
    return stage.classList.contains('theme-orb');
  }

  // ---------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------
  // Stars, dust and dots are grouped into a few brightness buckets. One path draws a whole
  // bucket, so a frame needs about a hundred canvas calls instead of thousands.
  const STAR_BUCKETS = Array.from({ length: 5 }, () => []);
  const HALO_BUCKETS = Array.from({ length: 8 }, () => []);
  const EDGE_BUCKETS = Array.from({ length: 8 }, () => []);
  const POINT_D = 8, POINT_A = 4, POINT_Z = 2, POINT_AMAX = 1.2;
  const POINT_BUCKETS = Array.from({ length: POINT_D * POINT_A * POINT_Z }, () => []);
  const PHALO_BUCKETS = Array.from({ length: POINT_D * POINT_A * POINT_Z }, () => []);
  const haloScratch = { x: 0, y: 0, z: 0, s: 1 };

  function clearBuckets(list) {
    for (let i = 0; i < list.length; i++) list[i].length = 0;
  }

  // Each bucket holds flat (x, y, radius) triples and is filled as one path.
  function fillDots(buckets, styleFor) {
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      if (!b.length) continue;
      const style = styleFor(i);
      if (!style) continue;
      ctx.fillStyle = style;
      ctx.beginPath();
      for (let k = 0; k < b.length; k += 3) {
        ctx.moveTo(b[k] + b[k + 2], b[k + 1]);
        ctx.arc(b[k], b[k + 1], b[k + 2], 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  function drawStars(t, rm) {
    ctx.globalCompositeOperation = 'lighter';
    clearBuckets(STAR_BUCKETS);
    const n = STAR_BUCKETS.length, top = 0.5;
    for (const s of S.stars) {
      const tw = rm ? 0.8 : (0.68 + 0.32 * Math.sin(t * s.speed + s.tw));
      const a = s.alpha * tw;
      const lvl = Math.min(n - 1, (a / top * n) | 0);
      STAR_BUCKETS[lvl].push(s.x * S.w, s.y * S.h, s.size);
    }
    fillDots(STAR_BUCKETS, (i) => 'rgba(150, 200, 255, ' + (((i + 0.5) / n) * top).toFixed(3) + ')');
  }

  function drawGlow(level) {
    const g = ctx.createRadialGradient(S.cx, S.cy, S.R * 0.05, S.cx, S.cy, S.R * 1.72);
    const a = 0.27 + level * 0.2;
    g.addColorStop(0, 'rgba(64, 132, 255, ' + (a * 0.95).toFixed(3) + ')');
    g.addColorStop(0.32, 'rgba(38, 96, 235, ' + (a * 0.62).toFixed(3) + ')');
    g.addColorStop(0.64, 'rgba(18, 54, 170, ' + (a * 0.22).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(6, 20, 80, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(S.cx, S.cy, S.R * 1.72, 0, Math.PI * 2);
    ctx.fill();
  }

  function rotation(t, rm, speed) {
    const yaw = S.yaw;
    const tiltX = -0.28 + (rm ? 0 : 0.075 * Math.sin(t * 0.33));
    const rollZ = 0.12 + (rm ? 0 : 0.09 * Math.sin(t * 0.21 + 1.3));
    return {
      cy: Math.cos(yaw), sy: Math.sin(yaw),
      cx: Math.cos(tiltX), sx: Math.sin(tiltX),
      cz: Math.cos(rollZ), sz: Math.sin(rollZ)
    };
  }

  function project(x, y, z, m, radius, out) {
    // Rotate around Y, then X, then Z.
    const x1 = x * m.cy - z * m.sy;
    const z1 = x * m.sy + z * m.cy;
    const y2 = y * m.cx - z1 * m.sx;
    const z2 = y * m.sx + z1 * m.cx;
    const x3 = x1 * m.cz - y2 * m.sz;
    const y3 = x1 * m.sz + y2 * m.cz;
    const persp = 1 / (1 - z2 * 0.22);
    out.x = S.cx + x3 * radius * persp;
    out.y = S.cy + y3 * radius * persp;
    out.z = z2;
    out.s = persp;
    return out;
  }

  function drawHalo(t, m, rm, radius, level) {
    clearBuckets(HALO_BUCKETS);
    const n = HALO_BUCKETS.length, top = 0.5;
    for (const p of S.halo) {
      const rr = radius * p.r * (1 + 0.025 * Math.sin(t * 0.6 + p.tw));
      const q = project(p.x, p.y, p.z, m, rr, haloScratch);
      const depth = 0.45 + 0.55 * Math.max(0, (q.z + 1) / 2);
      const tw = rm ? 0.8 : (0.7 + 0.3 * Math.sin(t * p.speed + p.tw));
      const a = p.alpha * depth * tw * (0.75 + level * 0.3);
      const lvl = Math.max(0, Math.min(n - 1, (a / top * n) | 0));
      HALO_BUCKETS[lvl].push(q.x, q.y, p.size);
    }
    fillDots(HALO_BUCKETS, (i) => 'rgba(120, 178, 255, ' + (((i + 0.5) / n) * top).toFixed(3) + ')');
  }

  function drawSphere(t, m, rm, radius, bright, energy) {
    const pts = S.points;
    const proj = S.proj;

    // Project every point once and group it into depth, brightness and size buckets.
    clearBuckets(POINT_BUCKETS);
    clearBuckets(PHALO_BUCKETS);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = project(p.x, p.y, p.z, m, radius, proj[i]);
      q.visible = true;
      const depth = Math.max(0, (q.z + 1) / 2); // 0 back .. 1 front
      const tw = rm ? 0.82 : (0.74 + 0.26 * Math.sin(t * p.twSpeed + p.tw));
      const a = (0.10 + depth * depth * 0.86) * p.bright * bright * tw;
      if (a < 0.025) continue;
      const dIdx = Math.min(POINT_D - 1, (depth * POINT_D) | 0);
      const aIdx = Math.min(POINT_A - 1, (a / POINT_AMAX * POINT_A) | 0);
      const size = Math.max(0.55, p.size * (0.72 + depth * 0.52) * (S.R / 280));
      const zIdx = size < 1.2 ? 0 : 1;
      POINT_BUCKETS[(dIdx * POINT_A + aIdx) * POINT_Z + zIdx].push(q.x, q.y, size);
      // Blue halo behind the brighter points.
      if (depth > 0.45) PHALO_BUCKETS[(dIdx * POINT_A + aIdx) * POINT_Z + zIdx].push(q.x, q.y, size * 2.5);
    }

    // 1. Threads first (behind the points). Front threads are cooler and brighter.
    ctx.lineCap = 'round';
    clearBuckets(EDGE_BUCKETS);
    const NE = EDGE_BUCKETS.length;
    for (const e of S.edges) {
      const a = proj[e.a];
      const b = proj[e.b];
      if (!a.visible || !b.visible) continue;
      const midZ = (a.z + b.z) / 2;
      if (midZ < -0.55) continue;
      const depth = Math.max(0.05, (midZ + 1) / 2);
      let lvl = ((depth - 0.05) / 0.95 * NE) | 0;
      if (lvl > NE - 1) lvl = NE - 1;
      EDGE_BUCKETS[lvl].push(a.x, a.y, b.x, b.y);
    }
    for (let i = 0; i < NE; i++) {
      const b = EDGE_BUCKETS[i];
      if (!b.length) continue;
      const depth = 0.05 + ((i + 0.5) / NE) * 0.95;
      const alpha = 0.75 * (0.03 + depth * 0.17) * bright * (0.85 + energy * 0.25);
      if (alpha < 0.012) continue;
      const r = Math.round(70 + depth * 85);
      const g = Math.round(130 + depth * 75);
      ctx.strokeStyle = 'rgba(' + r + ',' + g + ',255,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 0.55 + depth * 0.5;
      ctx.beginPath();
      for (let k = 0; k < b.length; k += 4) {
        ctx.moveTo(b[k], b[k + 1]);
        ctx.lineTo(b[k + 2], b[k + 3]);
      }
      ctx.stroke();
    }

    // 2. Points, far to near is not needed: additive light adds up in any order.
    const stepA = POINT_AMAX / POINT_A;
    fillDots(PHALO_BUCKETS, (i) => {
      const aIdx = ((i / POINT_Z) | 0) % POINT_A;
      return 'rgba(64, 128, 255, ' + Math.min(1, (aIdx + 0.5) * stepA * 0.26).toFixed(3) + ')';
    });
    fillDots(POINT_BUCKETS, (i) => {
      const aIdx = ((i / POINT_Z) | 0) % POINT_A;
      const dIdx = (i / (POINT_Z * POINT_A)) | 0;
      const depth = (dIdx + 0.5) / POINT_D;
      const alpha = Math.min(1, (aIdx + 0.5) * stepA);
      return 'rgba(' + Math.round(118 + depth * 132) + ',' + Math.round(170 + depth * 78) + ',255,' + alpha.toFixed(3) + ')';
    });

    // 3. A soft hot centre so the ball feels lit from within.
    const core = ctx.createRadialGradient(S.cx, S.cy, 0, S.cx, S.cy, radius * 0.42);
    core.addColorStop(0, 'rgba(120, 180, 255, ' + (0.11 * bright + energy * 0.06).toFixed(3) + ')');
    core.addColorStop(0.5, 'rgba(70, 130, 255, ' + (0.05 * bright).toFixed(3) + ')');
    core.addColorStop(1, 'rgba(30, 70, 200, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(S.cx, S.cy, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  function frame(ts) {
    if (!S.running) return;
    const dt = Math.min(0.05, S.last ? (ts - S.last) / 1000 : 0.016);
    S.last = ts;

    if (!isActive()) {
      requestAnimationFrame(frame);
      return;
    }

    const t = (S.t += dt);
    const rm = reduceMotion.matches;
    const name = S.name;

    // Boot: the orb swells out of the dark.
    S.boot = Math.min(1, S.boot + dt * (name === 'thinking' ? 0.9 : 0.62));
    const bootEase = 1 - Math.pow(1 - S.boot, 3);

    // Real voice level while speaking.
    let target = 0;
    if (name === 'speaking') {
      if (S.analyser && S.outData && !S.fallback) {
        const n = S.analyser.fftSize;
        if (S.outData.length !== n) S.outData = new Uint8Array(n);
        S.analyser.getByteTimeDomainData(S.outData);
        let sum = 0;
        for (let i = 0; i < n; i++) {
          const v = (S.outData[i] - 128) / 128;
          sum += v * v;
        }
        target = Math.min(1, Math.sqrt(sum / n) * 3.4);
      } else {
        // Browser voice cannot be measured. Use an honest, gentle pulse.
        target = rm ? 0.4 : Math.max(0.08, 0.4 + 0.2 * Math.sin(t * 10.7) + 0.12 * Math.sin(t * 23.1 + 1.2));
      }
    }
    S.out += (target - S.out) * Math.min(1, dt * 13);
    const out = S.out;

    // Motion and brightness for the current state.
    const speed = SPEED[name] || SPEED.idle;
    S.yaw += dt * speed * (rm ? 0.12 : 1);
    if (S.yaw > Math.PI * 2) S.yaw -= Math.PI * 2;

    let level = 0.2;
    let bright = 0.9;
    let swell = 0;
    let energy = 0;
    if (name === 'boot') {
      level = 0.2 + bootEase * 0.12;
      bright = 0.45 + bootEase * 0.5;
    } else if (name === 'idle') {
      const breathe = rm ? 0.02 : 0.07 * Math.sin(t * 0.8) + 0.025 * Math.sin(t * 2.1);
      level = 0.2 + breathe;
      bright = 0.94 + (rm ? 0 : 0.04 * Math.sin(t * 0.8));
      swell = rm ? 0 : 0.008 * Math.sin(t * 0.8);
    } else if (name === 'listening') {
      const pulse = rm ? 0 : 0.025 * Math.sin(t * 4.6);
      level = 0.24 + S.input * 0.42 + pulse;
      bright = 0.98 + S.input * 0.16;
      swell = 0.03 + S.input * 0.075 + pulse * 0.4;
      energy = S.input;
    } else if (name === 'thinking') {
      const flick = rm ? 0.03 : 0.075 * Math.sin(t * 7.1) + 0.05 * Math.sin(t * 15.7 + 0.6);
      level = 0.28 + Math.max(0, flick);
      bright = 1.02 + (rm ? 0 : 0.06 * Math.sin(t * 9.3));
      swell = 0.015 + (rm ? 0 : 0.012 * Math.sin(t * 6.4));
      energy = 0.7;
    } else if (name === 'speaking') {
      level = 0.28 + out * 0.44;
      bright = 1.0 + out * 0.18;
      swell = 0.018 + out * 0.09;
      energy = out;
    } else if (name === 'error') {
      const pulse = rm ? 0.2 : 0.26 * (0.5 + 0.5 * Math.sin(t * 15));
      level = 0.22 + pulse * 0.4;
      bright = 0.86 + pulse * 0.25;
      swell = pulse * 0.025;
    }

    const m = rotation(t, rm, speed);
    const radius = S.R * (0.62 + bootEase * 0.38) * (1 + swell);

    // Frame render.
    ctx.clearRect(0, 0, S.w, S.h);
    ctx.globalCompositeOperation = 'lighter';

    drawStars(t, rm);
    drawGlow(level * bootEase);
    drawHalo(t, m, rm, radius, level);
    drawSphere(t, m, rm, radius, bright, energy);

    // Vignette darkens the corners via CSS; reset for a clean next frame.
    ctx.globalCompositeOperation = 'source-over';

    requestAnimationFrame(frame);
  }

  function start() {
    resize();
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------------------
  // Start, and listen to the app's existing animation API.
  // ---------------------------------------------------------------------------
  build();
  S.running = true;
  start();

  const base = {
    setState: Overlay.setState,
    setInputLevel: Overlay.setInputLevel,
    attachOutput: Overlay.attachOutput,
    setFallbackSpeaking: Overlay.setFallbackSpeaking,
    resize: Overlay.resize,
    start: Overlay.start
  };

  Overlay.setState = function (name) {
    S.name = SPEED[name] ? name : 'idle';
    return base.setState.call(Overlay, name);
  };
  Overlay.setInputLevel = function (v) {
    S.input = Math.max(0, Math.min(1, Number(v) || 0));
    return base.setInputLevel.call(Overlay, v);
  };
  Overlay.attachOutput = function (analyser) {
    S.analyser = analyser || null;
    S.outData = null;
    return base.attachOutput.call(Overlay, analyser);
  };
  Overlay.setFallbackSpeaking = function (on) {
    S.fallback = Boolean(on);
    if (!on) S.outData = null;
    return base.setFallbackSpeaking.call(Overlay, on);
  };
  Overlay.resize = function () {
    resize();
    return base.resize.call(Overlay);
  };
  Overlay.start = function () {
    resize();
    return base.start.call(Overlay);
  };

  window.addEventListener('resize', resize);
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', () => { /* next frame picks it up */ });
})();
