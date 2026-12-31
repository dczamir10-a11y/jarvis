/*
 * J.A.R.V.I.S. New Year animation.
 *
 * When the clock reaches January 1 (local time), Jarvis fills the screen with
 * fireworks, glowing rings and "HAPPY NEW YEAR" for about 20 seconds. It also
 * plays once if the page is opened later on January 1. It runs once per New
 * Year in a browser tab, and never needs the internet or any outside code.
 *
 * app.js listens for the "jarvis-newyear" event to speak the greeting.
 * Test hook: window.JarvisNewYear.show(year, ms) plays it on demand.
 */
(() => {
  'use strict';

  const SHOW_MS = 20000;
  const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  const el = document.createElement('div');
  el.id = 'newyear';
  el.hidden = true;
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML =
    '<canvas id="newyear-canvas"></canvas>' +
    '<div id="newyear-words">' +
      '<p id="newyear-kicker">J.A.R.V.I.S.</p>' +
      '<h1 id="newyear-title">HAPPY NEW YEAR</h1>' +
      '<p id="newyear-year"></p>' +
      '<p id="newyear-sub">A bright new year to you, sir.</p>' +
    '</div>';
  document.body.appendChild(el);

  const canvas = el.querySelector('#newyear-canvas');
  const ctx = canvas.getContext ? canvas.getContext('2d') : null;
  const yearEl = el.querySelector('#newyear-year');

  let w = 1;
  let h = 1;
  let raf = 0;
  let hideTimer = 0;
  let fadeTimer = 0;
  let showing = false;
  let lastTs = 0;
  let age = 0;
  let nextBurst = 0;
  let parts = [];
  let flashes = [];
  let rings = [];
  let dust = [];
  let nextDust = 0;
  let audio = null;
  let nextBoom = 0;

  function isNewYearsDay(now) {
    const d = new Date(now);
    return d.getMonth() === 0 && d.getDate() === 1;
  }

  function wasShown(year) {
    try { return sessionStorage.getItem('jarvis-newyear-' + year) === '1'; } catch (e) { return false; }
  }

  function markShown(year) {
    try { sessionStorage.setItem('jarvis-newyear-' + year, '1'); } catch (e) { /* private mode */ }
  }

  function size() {
    w = Math.max(1, window.innerWidth || 1);
    h = Math.max(1, window.innerHeight || 1);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function center() {
    return { x: w * 0.5, y: h * 0.44 };
  }

  function makeBurst(x, y, power) {
    const hue = Math.floor(Math.random() * 360);
    const n = 54 + Math.floor(Math.random() * 26);
    const k = power * Math.min(1.25, Math.max(0.6, Math.min(w, h) / 700));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (60 + Math.random() * 190) * k;
      parts.push({
        x, y, px: x, py: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.9 + Math.random() * 1.1, max: 2,
        hue: hue + (Math.random() * 50 - 25),
        size: 1.5 + Math.random() * 1.6
      });
    }
    flashes.push({ x, y, life: 0.24, max: 0.24, hue });
  }

  function makeDust() {
    dust.push({
      x: Math.random() * w, y: -8,
      vx: (Math.random() - 0.5) * 28, vy: 26 + Math.random() * 54,
      life: 2.4 + Math.random() * 2.2, max: 4.6,
      hue: [45, 195, 48][Math.floor(Math.random() * 3)],
      size: 1 + Math.random() * 1.4
    });
  }

  function boom() {
    try {
      // Browsers allow sound only after the user has touched the page once.
      if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      if (!audio) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio = new AC();
      }
      if (audio.state !== 'running') return;
      const t0 = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150 + Math.random() * 60, t0);
      osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.4);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      osc.connect(gain).connect(audio.destination);
      osc.start(t0);
      osc.stop(t0 + 0.6);
    } catch (e) { /* sound is optional */ }
  }

  function drawStill() {
    // Reduced motion: still bursts, no flying sparks, no movement.
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const spots = [[0.2, 0.24], [0.5, 0.16], [0.8, 0.26], [0.34, 0.42], [0.68, 0.44]];
    const hues = [195, 45, 320, 160, 280];
    for (let s = 0; s < spots.length; s++) {
      const cx = w * spots[s][0];
      const cy = h * spots[s][1];
      const hue = hues[s];
      ctx.fillStyle = 'hsla(' + hue + ', 100%, 68%, 0.85)';
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        const r = 35 + (i % 3) * 9;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function frame(ts) {
    if (!showing || !ctx) return;
    const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    age += dt;

    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    // Launch fireworks: fast at first, then a steady rhythm.
    nextBurst -= dt;
    if (nextBurst <= 0) {
      nextBurst = age < 2.5 ? 0.16 + Math.random() * 0.14 : 0.3 + Math.random() * 0.36;
      const count = age < 2.5 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        makeBurst(w * (0.1 + Math.random() * 0.8), h * (0.12 + Math.random() * 0.42), age < 2.5 ? 1.15 : 1);
      }
    }
    nextBoom -= dt;
    if (nextBoom <= 0) {
      nextBoom = 0.45 + Math.random() * 0.5;
      boom();
    }

    // Golden dust drifts down.
    nextDust -= dt;
    if (nextDust <= 0 && age < 15) {
      nextDust = 0.07;
      makeDust();
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const p = dust[i];
      p.life -= dt;
      if (p.life <= 0 || p.y > h + 12) { dust.splice(i, 1); continue; }
      p.x += p.vx * dt + Math.sin(age * 1.4 + p.y * 0.01) * 10 * dt;
      p.y += p.vy * dt;
      const a = Math.max(0, Math.min(1, p.life / p.max));
      ctx.fillStyle = 'hsla(' + p.hue + ', 100%, 72%, ' + (a * 0.8).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Burst cores: a quick bright flash.
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.life -= dt;
      if (f.life <= 0) { flashes.splice(i, 1); continue; }
      const a = Math.max(0, f.life / f.max);
      const r = 26 + 40 * (1 - a);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      g.addColorStop(0, 'hsla(' + Math.round(f.hue) + ', 100%, 86%, ' + (a * 0.9).toFixed(3) + ')');
      g.addColorStop(1, 'hsla(' + Math.round(f.hue) + ', 100%, 60%, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sparks.
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.px = p.x;
      p.py = p.y;
      p.vy += 74 * dt;
      p.vx *= 1 - 0.55 * dt;
      p.vy *= 1 - 0.3 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = Math.max(0, Math.min(1, p.life / p.max));
      ctx.strokeStyle = 'hsla(' + p.hue.toFixed(0) + ', 100%, 72%, ' + (a * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.px + (p.px - p.x) * 0.9, p.py + (p.py - p.y) * 0.9);
      ctx.stroke();
      ctx.fillStyle = 'hsla(' + p.hue.toFixed(0) + ', 100%, 70%, ' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }

    // Rings pulse out from the centre at the start.
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      if (age < r.delay) continue;
      const a = (age - r.delay) / r.dur;
      if (a >= 1) { rings.splice(i, 1); continue; }
      const rad = r.r0 + r.spread * a;
      ctx.strokeStyle = 'hsla(' + r.hue + ', 100%, 74%, ' + ((1 - a) * 0.75).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, 6 * (1 - a));
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'source-over';
    raf = requestAnimationFrame(frame);
  }

  function hide() {
    if (!showing) return;
    showing = false;
    cancelAnimationFrame(raf);
    clearTimeout(hideTimer);
    clearTimeout(fadeTimer);
    el.classList.remove('on');
    fadeTimer = setTimeout(() => {
      el.hidden = true;
      if (ctx) ctx.clearRect(0, 0, w, h);
    }, 1100);
  }

  function show(year, ms) {
    year = Number(year) || new Date().getFullYear();
    const dur = Math.max(1200, Number(ms) || SHOW_MS);
    if (showing) {
      cancelAnimationFrame(raf);
      clearTimeout(hideTimer);
      clearTimeout(fadeTimer);
    }
    showing = true;
    yearEl.textContent = String(year);
    size();
    parts = [];
    flashes = [];
    dust = [];
    age = 0;
    lastTs = 0;
    nextBurst = 0;
    nextDust = 0;
    nextBoom = 0.05;
    const c = center();
    rings = [
      { x: c.x, y: c.y, r0: 30, spread: Math.max(w, h) * 0.55, dur: 1.5, delay: 0, hue: 195 },
      { x: c.x, y: c.y, r0: 20, spread: Math.max(w, h) * 0.45, dur: 1.6, delay: 0.22, hue: 45 },
      { x: c.x, y: c.y, r0: 10, spread: Math.max(w, h) * 0.62, dur: 1.8, delay: 0.45, hue: 320 }
    ];
    // Start with a wide opening burst so the screen lights up at once.
    makeBurst(w * 0.26, h * 0.26, 1.3);
    makeBurst(w * 0.74, h * 0.28, 1.3);
    makeBurst(c.x, h * 0.2, 1.2);

    el.hidden = false;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');

    clearTimeout(hideTimer);
    clearTimeout(fadeTimer);
    if (reduceMotion.matches) drawStill();
    else raf = requestAnimationFrame(frame);
    window.addEventListener('resize', onResize);
    hideTimer = setTimeout(() => {
      el.classList.remove('on');
      fadeTimer = setTimeout(() => {
        showing = false;
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', onResize);
        el.hidden = true;
        if (ctx) ctx.clearRect(0, 0, w, h);
      }, 1000);
    }, dur - 1000);

    window.dispatchEvent(new CustomEvent('jarvis-newyear', { detail: { year } }));
    return year;
  }

  function onResize() {
    if (showing) size();
  }

  // Called by the timer every half second. Plays once on January 1 (local time).
  function check(now) {
    now = Number(now) || Date.now();
    if (!isNewYearsDay(now)) return false;
    const year = new Date(now).getFullYear();
    if (wasShown(year)) return false;
    markShown(year);
    show(year);
    return true;
  }

  const timer = setInterval(() => check(Date.now()), 500);
  check(Date.now());

  window.JarvisNewYear = {
    show,
    hide,
    check,
    next: () => new Date(new Date().getFullYear() + 1, 0, 1, 0, 0, 0, 0).getTime(),
    isShown: wasShown,
    isShowing: () => showing,
    stopTimer: () => clearInterval(timer)
  };
})();
