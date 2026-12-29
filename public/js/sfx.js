/*
 * J.A.R.V.I.S. interface sounds (browser side).
 *
 * Short, quiet chimes and ticks made with the Web Audio API: no sound files
 * and no network. They give the screen a film-like feel: a power-up when the
 * interface boots, a soft blip when Jarvis wakes, a chime when an answer is
 * ready, a tick when a button is pressed and a low alarm on an error.
 *
 * Sound starts only after the first tap or key press (browser rule), and only
 * when the sound setting is on. Volume follows the Volume slider and Mute.
 */
(function () {
  'use strict';

  let ctx = null;
  let master = null;
  let enabled = true;
  let volume = 0.9;

  function pickCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
      master = null;
    }
    return ctx;
  }

  function apply() {
    if (!ctx || !master) return;
    const g = enabled ? Math.max(0, Math.min(1, volume)) * 0.24 : 0;
    try { master.gain.setTargetAtTime(g, ctx.currentTime, 0.02); } catch { master.gain.value = g; }
  }

  // Call from the first tap or key press so the browser lets the page make sound.
  function unlock() {
    const c = pickCtx();
    if (!c) return;
    if (c.state === 'suspended') { try { c.resume().catch(() => {}); } catch { /* ignore */ } }
    apply();
  }

  function setEnabled(on) { enabled = Boolean(on); apply(); }
  function setVolume(v) { volume = Number(v); if (!Number.isFinite(volume)) volume = 0; apply(); }
  function ready() { return Boolean(ctx && master && ctx.state === 'running' && enabled && volume > 0); }

  // One short tone with a quick fade in and out.
  function tone(freq, at, dur, opts) {
    const o = opts || {};
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (o.to) { try { osc.frequency.exponentialRampToValueAtTime(o.to, at + dur); } catch { /* ignore */ } }
    const peak = o.gain == null ? 0.4 : o.gain;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + (o.attack || 0.012));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  const t0 = () => ctx.currentTime + 0.01;

  // A warm rising power-up and a two-note chime (used at boot).
  function powerUp() {
    if (!ready()) return;
    const t = t0();
    tone(70, t, 0.9, { type: 'sawtooth', gain: 0.1, to: 440, attack: 0.45 });
    tone(220, t + 0.5, 0.5, { type: 'sine', gain: 0.18, to: 440, attack: 0.04 });
    tone(880, t + 0.95, 0.8, { type: 'sine', gain: 0.22, attack: 0.01 });
    tone(1318.5, t + 1.08, 1.0, { type: 'sine', gain: 0.13, attack: 0.02 });
  }

  // Wake chime: a bright glassy three-note rise (G5 - D6 - G6).
  function wake() {
    if (!ready()) return;
    const t = t0();
    tone(784, t, 0.12, { gain: 0.42, attack: 0.004 });
    tone(1568, t, 0.1, { type: 'triangle', gain: 0.1, attack: 0.004 });
    tone(1174.7, t + 0.085, 0.18, { gain: 0.38, attack: 0.006 });
    tone(2349.3, t + 0.085, 0.12, { type: 'triangle', gain: 0.09, attack: 0.006 });
    tone(1568, t + 0.17, 0.42, { gain: 0.34, attack: 0.008 });
    tone(3136, t + 0.17, 0.3, { type: 'triangle', gain: 0.08, attack: 0.01 });
  }

  // Soft double tick while a reply is being prepared.
  function thinking() {
    if (!ready()) return;
    const t = t0();
    tone(520, t, 0.06, { type: 'triangle', gain: 0.1, attack: 0.006 });
    tone(660, t + 0.14, 0.06, { type: 'triangle', gain: 0.08, attack: 0.006 });
  }

  // Film-style answer chime: a crisp bell dyad (E6 - A6) with a soft warm base.
  function reply() {
    if (!ready()) return;
    const t = t0();
    tone(1318.5, t, 0.16, { gain: 0.34, attack: 0.004 });
    tone(659.3, t, 0.2, { type: 'triangle', gain: 0.12, attack: 0.006 });
    tone(1760, t + 0.1, 0.55, { gain: 0.36, attack: 0.008 });
    tone(3520, t + 0.1, 0.35, { type: 'triangle', gain: 0.09, attack: 0.012 });
    tone(2637, t + 0.2, 0.45, { gain: 0.12, attack: 0.02 });
  }

  // Tiny tick for a button press.
  function click() {
    if (!ready()) return;
    tone(1250, t0(), 0.03, { gain: 0.07, attack: 0.003 });
  }

  // Low three-pulse attention tone.
  function alert() {
    if (!ready()) return;
    const t = t0();
    [0, 0.2, 0.4].forEach((d) => tone(620, t + d, 0.15, { type: 'square', gain: 0.1, to: 440, attack: 0.008 }));
  }

  window.Sfx = { unlock, setEnabled, setVolume, powerUp, wake, thinking, reply, click, alert };
})();
