/*
 * J.A.R.V.I.S. self-upgrades.
 *
 * Small visual extras that Jarvis can add to his own screen by voice:
 *   "add Christmas lights", "add snow", "add fireworks", "add rainbow",
 *   "add shooting stars", "add disco lights", "add hearts".
 *
 * Everything is drawn on one transparent canvas over the stage, so it works
 * in both screen styles (orb and photo) and never blocks clicks. The list of
 * upgrades is saved by app.js in the browser; this file only knows the names,
 * the voice aliases and how to draw each one.
 * It uses no outside service and no code from the internet.
 */
(() => {
  'use strict';

  const canvas = document.getElementById('upgrade-canvas');
  const stage = document.getElementById('stage');
  if (!canvas || !stage) return;
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Names and the words speech-to-text may return for each one.
  const UPGRADES = [
    {
      id: 'christmas',
      name: 'Christmas lights',
      aliases: [
        'christmas lights', 'christmas light', 'christmas', 'xmas lights', 'xmas',
        'chrismus lights', 'chrismus light', 'chrismus', 'crismus lights', 'crismus',
        'festive lights', 'fairy lights'
      ]
    },
    {
      id: 'snow',
      name: 'Snow',
      aliases: ['snowfall', 'snow fall', 'snowflakes', 'snowflake', 'snow']
    },
    {
      id: 'fireworks',
      name: 'Fireworks',
      aliases: ['fireworks', 'firework']
    },
    {
      id: 'rainbow',
      name: 'Rainbow glow',
      aliases: ['rainbow glow', 'rainbow aura', 'rainbow lights', 'rainbow ring', 'rainbow']
    },
    {
      id: 'stars',
      name: 'Shooting stars',
      aliases: ['shooting stars', 'shooting star', 'meteor shower', 'meteors', 'meteor']
    },
    {
      id: 'disco',
      name: 'Disco lights',
      aliases: ['disco lights', 'disco light', 'disco', 'party lights', 'party light']
    },
    {
      id: 'hearts',
      name: 'Floating hearts',
      aliases: ['floating hearts', 'floating heart', 'love hearts', 'hearts', 'heart']
    }
  ];

  const COLORS = [
    [255, 76, 76], [255, 206, 84], [86, 232, 144], [100, 178, 255], [255, 122, 224], [255, 240, 196]
  ];

  const state = {
    active: [],
    t: 0,
    last: 0,
    w: 0,
    h: 0,
    dpr: 1,
    running: false,
    snow: [],
    hearts: [],
    shots: [],
    nextStar: 0.4,
    fw: [],
    nextFirework: 0.2
  };

  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------------------------------------------------------------------------
  // Particles
  // ---------------------------------------------------------------------------
  function seed() {
    state.snow = [];
    for (let i = 0; i < 110; i++) {
      state.snow.push({
        x: Math.random(), y: Math.random(), r: rand(1, 3.3),
        vy: rand(0.02, 0.065), vx: rand(-0.014, 0.014), ph: rand(0, Math.PI * 2)
      });
    }
    state.hearts = [];
    for (let i = 0; i < 16; i++) {
      state.hearts.push({
        x: rand(0.06, 0.94), y: Math.random(), vy: rand(0.03, 0.07),
        size: rand(7, 17), ph: rand(0, Math.PI * 2), hue: rand(328, 356)
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Drawing helpers
  // ---------------------------------------------------------------------------
  function orbGeometry() {
    const w = state.w;
    const h = state.h;
    const short = h < 700;
    return {
      cx: w / 2,
      cy: h * (short ? 0.40 : 0.43),
      R: Math.max(70, Math.min(w * (short ? 0.34 : 0.36), h * (short ? 0.285 : 0.31)))
    };
  }

  function heartPath(cx, cy, s) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.34);
    ctx.bezierCurveTo(cx - s * 1.25, cy - s * 0.42, cx - s * 0.56, cy - s * 1.08, cx, cy - s * 0.38);
    ctx.bezierCurveTo(cx + s * 0.56, cy - s * 1.08, cx + s * 1.25, cy - s * 0.42, cx, cy + s * 0.34);
    ctx.closePath();
  }

  // ---------------------------------------------------------------------------
  // Upgrades
  // ---------------------------------------------------------------------------
  function drawChristmas(t, rm) {
    const w = state.w;
    const h = state.h;
    const top = Math.max(8, h * 0.035);
    const sag = Math.max(26, Math.min(72, h * 0.078));
    const swags = w < 640 ? 2 : 4;
    const segW = w / swags;

    // The dark wire that holds the bulbs.
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(8, 14, 26, 0.9)';
    ctx.lineWidth = 2;
    for (let s = 0; s < swags; s++) {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const x = s * segW + u * segW;
        const y = top + sag * Math.sin(Math.PI * u);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Coloured bulbs with a soft glow. Each one twinkles on its own beat.
    const spacing = Math.max(28, Math.min(44, w / 36));
    let idx = 0;
    for (let s = 0; s < swags; s++) {
      const n = Math.max(3, Math.round(segW / spacing));
      for (let i = 1; i < n; i++) {
        const u = i / n;
        const x = s * segW + u * segW;
        const y = top + sag * Math.sin(Math.PI * u) + 7;
        const col = COLORS[idx % COLORS.length];
        const pulse = 0.72 + 0.28 * (rm ? 0.62 : Math.sin(t * 2.1 + idx * 0.85));
        idx++;

        ctx.globalCompositeOperation = 'lighter';
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 24);
        glow.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${(0.6 * pulse).toFixed(3)})`);
        glow.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, 24, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${(0.96 * pulse).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, 4.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.beginPath();
        ctx.arc(x - 1.1, y - 1.3, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawSnow(t, dt, rm) {
    const w = state.w;
    const h = state.h;
    for (const f of state.snow) {
      if (!rm) {
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(t * 0.8 + f.ph) * 0.012) * dt;
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        if (f.x < -0.02) f.x = 1.02; else if (f.x > 1.02) f.x = -0.02;
      }
      const a = Math.max(0.16, 0.58 + 0.32 * Math.sin(t * 1.3 + f.ph));
      ctx.fillStyle = `rgba(228,242,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFireworks(t, dt, rm) {
    const w = state.w;
    const h = state.h;
    ctx.globalCompositeOperation = 'lighter';

    if (rm) {
      // Reduced motion: a few still bursts, no flying sparks.
      for (let k = 0; k < 3; k++) {
        const cx = w * (0.24 + k * 0.26);
        const cy = h * (0.26 + (k % 2) * 0.1);
        const hue = [195, 320, 45][k];
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const r = 38 + (i % 3) * 9;
          ctx.fillStyle = `hsla(${hue}, 100%, 68%, 0.8)`;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      return;
    }

    state.nextFirework -= dt;
    if (state.nextFirework <= 0) {
      state.nextFirework = 1.0 + Math.random() * 1.3;
      const cx = w * rand(0.16, 0.84);
      const cy = h * rand(0.14, 0.46);
      const hue = Math.floor(Math.random() * 360);
      const n = 48 + Math.floor(Math.random() * 22);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = rand(42, 165);
        state.fw.push({
          x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: rand(0.8, 1.6), max: 1.6, hue: hue + rand(-28, 28)
        });
      }
    }

    for (let i = state.fw.length - 1; i >= 0; i--) {
      const p = state.fw[i];
      p.life -= dt;
      if (p.life <= 0) { state.fw.splice(i, 1); continue; }
      p.vy += 68 * dt;
      p.vx *= 1 - 0.6 * dt;
      p.vy *= 1 - 0.35 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = Math.max(0, Math.min(1, p.life / p.max));
      ctx.strokeStyle = `hsla(${p.hue.toFixed(0)}, 100%, 72%, ${(a * 0.55).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
      ctx.stroke();
      ctx.fillStyle = `hsla(${p.hue.toFixed(0)}, 100%, 68%, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.7 + a * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawRainbow(t, rm) {
    const { cx, cy, R } = orbGeometry();
    const radius = R * 1.24 + (rm ? 0 : 6 * Math.sin(t * 0.9));
    const rot = rm ? 0 : t * 0.28;
    const N = 72;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < N; i++) {
      const a0 = rot + (i / N) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2 / N) * 1.12;
      ctx.strokeStyle = `hsla(${((i / N) * 360).toFixed(0)}, 95%, 62%, 0.4)`;
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, a0, a1);
      ctx.stroke();
    }
    // A thin inner ring turns the other way.
    for (let i = 0; i < N; i++) {
      const a0 = -rot * 1.3 + (i / N) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2 / N) * 0.85;
      ctx.strokeStyle = `hsla(${(((N - i) / N) * 360).toFixed(0)}, 95%, 70%, 0.26)`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 20, a0, a1);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawStarsUpgrade(t, dt, rm) {
    const w = state.w;
    const h = state.h;
    ctx.globalCompositeOperation = 'lighter';

    if (rm) {
      const spots = [[0.22, 0.2], [0.64, 0.3], [0.82, 0.14]];
      for (const [fx, fy] of spots) {
        const x = w * fx;
        const y = h * fy;
        const g = ctx.createLinearGradient(x, y, x + 70, y - 42);
        g.addColorStop(0, 'rgba(235,248,255,0.85)');
        g.addColorStop(1, 'rgba(120,190,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 70, y - 42);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      return;
    }

    state.nextStar -= dt;
    if (state.nextStar <= 0) {
      state.nextStar = 1.5 + Math.random() * 2.1;
      state.shots.push({
        x: w * rand(0.3, 0.95), y: h * rand(0.05, 0.28),
        vx: -(220 + Math.random() * 170), vy: 120 + Math.random() * 100,
        life: 0.85, max: 0.85
      });
    }

    for (let i = state.shots.length - 1; i >= 0; i--) {
      const p = state.shots[i];
      p.life -= dt;
      if (p.life <= 0) { state.shots.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = Math.max(0, p.life / p.max);
      const tx = p.x - p.vx * 0.14;
      const ty = p.y - p.vy * 0.14;
      const g = ctx.createLinearGradient(p.x, p.y, tx, ty);
      g.addColorStop(0, `rgba(238,250,255,${a.toFixed(3)})`);
      g.addColorStop(1, 'rgba(120,190,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawDisco(t, rm) {
    const w = state.w;
    const h = state.h;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const hue = (i * 67 + (rm ? 0 : t * 42)) % 360;
      const x = rm ? w * (0.18 + i * 0.16) : w * (0.5 + 0.37 * Math.sin(t * (0.7 + i * 0.13) + i * 1.7));
      const y = rm ? h * (0.28 + (i % 3) * 0.12) : h * (0.46 + 0.3 * Math.sin(t * (0.9 + i * 0.11) + i * 2.3));
      const R = Math.min(w, h) * (0.27 + (rm ? 0 : 0.03 * Math.sin(t * 1.5 + i)));
      const g = ctx.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, `hsla(${hue.toFixed(0)},100%,66%,0.30)`);
      g.addColorStop(0.55, `hsla(${hue.toFixed(0)},100%,60%,0.11)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, R, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawHearts(t, dt, rm) {
    const w = state.w;
    const h = state.h;
    for (const p of state.hearts) {
      if (!rm) {
        p.y -= p.vy * dt;
        if (p.y < -0.07) { p.y = 1.06; p.x = rand(0.06, 0.94); }
      }
      const x = w * (p.x + 0.028 * Math.sin(t * 0.8 + p.ph));
      const y = h * p.y;
      const a = 0.55 + 0.25 * Math.sin(t * 1.2 + p.ph);
      ctx.globalCompositeOperation = 'lighter';
      ctx.shadowColor = `hsla(${p.hue.toFixed(0)},100%,70%,0.85)`;
      ctx.shadowBlur = 14;
      ctx.fillStyle = `hsla(${p.hue.toFixed(0)},95%,68%,${a.toFixed(3)})`;
      heartPath(x, y, p.size);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  const DRAW = {
    christmas: drawChristmas,
    snow: drawSnow,
    fireworks: drawFireworks,
    rainbow: drawRainbow,
    stars: drawStarsUpgrade,
    disco: drawDisco,
    hearts: drawHearts
  };

  // ---------------------------------------------------------------------------
  // Canvas size and main loop
  // ---------------------------------------------------------------------------
  function resize() {
    const rect = stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function frame(ts) {
    if (!state.running) return;
    const dt = Math.min(0.05, state.last ? (ts - state.last) / 1000 : 0.016);
    state.last = ts;
    const rm = reduceMotion.matches;
    if (!rm) state.t += dt;
    const t = state.t;

    ctx.clearRect(0, 0, state.w, state.h);
    for (const id of state.active) {
      const draw = DRAW[id];
      if (draw) draw(t, dt, rm);
    }
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------------------
  // Public API (used by app.js and the voice commands)
  // ---------------------------------------------------------------------------
  function find(id) {
    return UPGRADES.find((u) => u.id === id) || null;
  }

  function cleanIds(ids) {
    const out = [];
    for (const id of Array.isArray(ids) ? ids : []) {
      if (find(id) && !out.includes(id)) out.push(id);
    }
    return out;
  }

  function apply(ids) {
    state.active = cleanIds(ids);
    if (state.active.includes('snow') || state.active.includes('hearts')) {
      if (!state.snow.length) seed();
    }
  }

  seed();
  resize();
  state.running = true;
  requestAnimationFrame(frame);

  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
  else window.addEventListener('resize', resize);

  window.JarvisUpgrades = {
    list: UPGRADES,
    find,
    apply,
    resize,
    active: () => state.active.slice()
  };
})();
