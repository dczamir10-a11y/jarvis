/*
 * J.A.R.V.I.S. voice lock (browser side).
 *
 * Voice lock checks WHO is speaking before Jarvis acts on a spoken request.
 *  - You set a PIN and record your voice a few times (Settings panel).
 *  - For each spoken request Jarvis makes a small number list from the sound
 *    (24 sound-shape values + pitch and tone values = 32 numbers). No recording
 *    is kept or sent anywhere; only this number list goes to the server.
 *  - The server compares the list with your saved lists. If it is not your
 *    voice, Jarvis asks for the PIN on screen before it does anything.
 *
 * This is a light check, not strong security: it is built from the sound
 * itself, without any paid service. A person who knows the PIN can always
 * continue. Raise VOICE_MATCH_SCORE in .env to ask for the PIN more often.
 */
(function () {
  'use strict';

  const HEAD = { 'ngrok-skip-browser-warning': '1' };
  const API = '/api/voicelock';
  const DEVICE_KEY = 'jarvis.voice.device.v1';
  const FEATURE_COUNT = 32;
  const BANDS = 24;
  const FFT_SIZE = 1024;
  const HOP = 512;
  const MAX_HZ = 8000;
  const RECORD_MS = 3600;
  const PHRASES = [
    'Jarvis, this is my voice.',
    'Set a timer for five minutes.',
    'Open the workshop, please.'
  ];

  // ---------------------------------------------------------------------------
  // Device id (kept in this browser)
  // ---------------------------------------------------------------------------
  function deviceId() {
    let id = '';
    try { id = localStorage.getItem(DEVICE_KEY) || ''; } catch { id = ''; }
    if (/^[a-z0-9]{8,24}$/i.test(id)) return id;
    const bytes = new Uint8Array(8);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(DEVICE_KEY, id); } catch { /* private mode */ }
    return id;
  }

  // ---------------------------------------------------------------------------
  // Sound features (32 numbers). Must match VOICE_FEATURE_COUNT in server.js.
  // ---------------------------------------------------------------------------
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len;
      const wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const a = i + k, b = a + len / 2;
          const vr = re[b] * cr - im[b] * ci;
          const vi = re[b] * ci + im[b] * cr;
          const ur = re[a], ui = im[a];
          re[a] = ur + vr; im[a] = ui + vi;
          re[b] = ur - vr; im[b] = ui - vi;
          const nr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
  }

  const hzToMel = (f) => 2595 * Math.log10(1 + f / 700);
  const melToHz = (m) => 700 * (Math.pow(10, m / 2595) - 1);

  function makeBands(sr) {
    const maxHz = Math.min(MAX_HZ, sr / 2 - 100);
    const m0 = hzToMel(80), m1 = hzToMel(maxHz);
    const edges = [];
    for (let i = 0; i < BANDS + 2; i++) edges.push(melToHz(m0 + (m1 - m0) * i / (BANDS + 1)));
    const binHz = sr / FFT_SIZE;
    const bands = [];
    for (let b = 0; b < BANDS; b++) {
      const lo = edges[b], mid = edges[b + 1], hi = edges[b + 2];
      const w = new Float32Array(FFT_SIZE / 2 + 1);
      for (let k = Math.ceil(lo / binHz); k <= Math.floor(hi / binHz); k++) {
        const f = k * binHz;
        w[k] = f <= mid ? (f - lo) / Math.max(1, mid - lo) : (hi - f) / Math.max(1, hi - mid);
      }
      bands.push(w);
    }
    return bands;
  }

  const clampF = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const round5 = (x) => Math.round(x * 100000) / 100000;

  // samples: Float32Array (mono), sampleRate: Hz. Returns 32 numbers or null
  // when there is not enough speech in the sound.
  function extract(samples, sampleRate) {
    if (!samples || !sampleRate) return null;
    const sr = sampleRate;
    const n = samples.length;
    if (n < Math.floor(sr * 0.35)) return null;

    const win = new Float32Array(FFT_SIZE);
    for (let i = 0; i < FFT_SIZE; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (FFT_SIZE - 1));
    const bands = makeBands(sr);
    const half = FFT_SIZE / 2;
    const binHz = sr / FFT_SIZE;
    const re = new Float64Array(FFT_SIZE);
    const im = new Float64Array(FFT_SIZE);
    const wf = new Float32Array(FFT_SIZE);
    const power = new Float64Array(half + 1);
    const lagMin = Math.max(2, Math.floor(sr / 400));
    const lagMax = Math.min(Math.floor(sr / 65), Math.floor(FFT_SIZE / 3));

    const frames = [];
    let maxE = 0;
    for (let start = 0; start + FFT_SIZE <= n; start += HOP) {
      let e = 0;
      for (let i = 0; i < FFT_SIZE; i++) {
        const v = samples[start + i] * win[i];
        wf[i] = v; re[i] = v; im[i] = 0;
        e += v * v;
      }
      if (e < 1e-9) continue;

      // Pitch: autocorrelation of the same frame.
      let r0 = 0;
      for (let i = 0; i < FFT_SIZE; i++) r0 += wf[i] * wf[i];
      let strength = 0, f0 = 0;
      if (r0 > 0) {
        let best = 0, bestLag = 0;
        for (let lag = lagMin; lag <= lagMax; lag++) {
          let s = 0;
          for (let i = 0; i + lag < FFT_SIZE; i++) s += wf[i] * wf[i + lag];
          if (s > best) { best = s; bestLag = lag; }
        }
        strength = best / r0;
        if (bestLag > 0 && strength > 0.35) f0 = sr / bestLag;
      }

      fft(re, im);
      let total = 0, centNum = 0, logSum = 0, high = 0;
      for (let k = 1; k <= half; k++) {
        const p = re[k] * re[k] + im[k] * im[k];
        power[k] = p;
        const f = k * binHz;
        total += p; centNum += f * p;
        logSum += Math.log(p + 1e-12);
        if (f > 3500) high += p;
      }
      if (!(total > 0)) continue;

      // 85% roll-off frequency.
      let acc = 0, rolloff = 0;
      for (let k = 1; k <= half; k++) {
        acc += power[k];
        if (acc >= 0.85 * total) { rolloff = k * binHz; break; }
      }
      const centroid = centNum / total;
      const flatness = Math.exp(logSum / half) / (total / half);
      const bandLog = new Array(BANDS);
      for (let b = 0; b < BANDS; b++) {
        const w = bands[b];
        let s = 0;
        for (let k = 1; k <= half; k++) if (w[k]) s += power[k] * w[k];
        bandLog[b] = Math.log(s + 1e-12);
      }
      frames.push({ e, bandLog, centroid, rolloff, flatness, highRatio: high / total, f0, strength });
      if (e > maxE) maxE = e;
    }

    // Only the loud parts (the speech) count.
    const voiced = frames.filter((fr) => fr.e >= maxE * 0.04);
    if (voiced.length < 6) return null;

    // 0..23: sound shape (which bands are strong, like the shape of your voice).
    const meanBands = new Array(BANDS).fill(0);
    for (const fr of voiced) for (let b = 0; b < BANDS; b++) meanBands[b] += fr.bandLog[b] / voiced.length;
    const bandMean = meanBands.reduce((a, b) => a + b, 0) / BANDS;
    const bandVar = meanBands.reduce((a, b) => a + (b - bandMean) * (b - bandMean), 0) / BANDS;
    const bandStd = Math.sqrt(bandVar);
    if (!(bandStd > 1e-6)) return null;
    const out = meanBands.map((v) => round5(clampF((v - bandMean) / bandStd, -4, 4)));

    // 24..31: pitch and tone.
    const pitches = [];
    for (const fr of voiced) if (fr.f0 > 60 && fr.f0 < 420 && fr.strength > 0.4) pitches.push(12 * Math.log2(fr.f0 / 110));
    const pitchMean = pitches.length ? pitches.reduce((a, b) => a + b, 0) / pitches.length : 0;
    const pitchStd = pitches.length > 1 ? Math.sqrt(pitches.reduce((a, b) => a + (b - pitchMean) * (b - pitchMean), 0) / pitches.length) : 0;
    const avg = (pick) => voiced.reduce((a, fr) => a + pick(fr), 0) / voiced.length;
    const centroid = avg((fr) => fr.centroid);
    const rolloff = avg((fr) => fr.rolloff);
    const flatness = avg((fr) => fr.flatness);
    const highRatio = avg((fr) => fr.highRatio);
    const strength = avg((fr) => fr.strength);
    const voicedFraction = voiced.length / Math.max(1, frames.length);

    out.push(
      round5(clampF((pitchMean - 7) / 9, -4, 4)),
      round5(clampF((pitchStd - 1.5) / 2, -4, 4)),
      round5(clampF((Math.log2(Math.max(60, centroid) / 900) - 0.3) / 0.8, -4, 4)),
      round5(clampF((Math.log2(Math.max(100, rolloff) / 2200) - 0.2) / 0.9, -4, 4)),
      round5(clampF((flatness - 0.15) / 0.15, -4, 4)),
      round5(clampF((highRatio - 0.12) / 0.1, -4, 4)),
      round5(clampF((voicedFraction - 0.55) / 0.25, -4, 4)),
      round5(clampF((strength - 0.6) / 0.2, -4, 4))
    );
    if (out.length !== FEATURE_COUNT || out.some((v) => !Number.isFinite(v))) return null;
    return out;
  }

  // ---------------------------------------------------------------------------
  // Server calls
  // ---------------------------------------------------------------------------
  async function post(path, body) {
    const res = await fetch(API + path, {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, HEAD),
      body: JSON.stringify(body || {})
    });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (!res.ok) {
      const e = data && data.error;
      const err = new Error((e && e.message) || 'The request did not work.');
      err.status = res.status;
      err.code = e && e.code;
      err.retryAfter = data && data.retryAfter;
      throw err;
    }
    return data;
  }

  async function getState() {
    const res = await fetch(API + '?device=' + encodeURIComponent(deviceId()), { cache: 'no-store', headers: HEAD });
    if (!res.ok) throw new Error('Cannot read the voice lock state.');
    state = await res.json();
    return state;
  }

  // Called by app.js for each spoken request. feature = 32 numbers, or null
  // (no sound to check, for example with the browser's backup speech recognition).
  async function check(feature) {
    if (!feature || feature.length !== FEATURE_COUNT) {
      const st = await getState();
      return { on: Boolean(st && st.on), match: false, known: false, score: 0 };
    }
    return post('/check', { deviceId: deviceId(), feature });
  }

  // ---------------------------------------------------------------------------
  // PIN dialog (shown when the voice is not recognised)
  // ---------------------------------------------------------------------------
  let pinDialog = null;
  let pinResolve = null;
  let pinBusy = false;

  function buildPinDialog() {
    if (pinDialog) return pinDialog;
    const d = document.createElement('div');
    d.id = 'pin-dialog';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-labelledby', 'pin-title');
    d.innerHTML =
      '<h2 id="pin-title">Voice lock</h2>' +
      '<p class="dialog-label" id="pin-lead">Enter my PIN to continue.</p>' +
      '<label class="row" for="pin-input"><span>PIN</span>' +
      '<input id="pin-input" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" placeholder="4 to 8 digits">' +
      '</label>' +
      '<p class="vl-error" id="pin-error" role="alert"></p>' +
      '<div class="dialog-actions">' +
      '<button id="pin-cancel" class="btn-ghost" type="button">Cancel</button>' +
      '<button id="pin-ok" class="btn-primary" type="button">Unlock</button>' +
      '</div>';
    document.body.appendChild(d);
    d.querySelector('#pin-cancel').addEventListener('click', () => closePin({ ok: false, reason: 'cancel' }));
    d.querySelector('#pin-ok').addEventListener('click', submitPin);
    d.querySelector('#pin-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submitPin(); }
      else if (e.key === 'Escape') { e.preventDefault(); closePin({ ok: false, reason: 'cancel' }); }
    });
    pinDialog = d;
    return d;
  }

  async function submitPin() {
    if (pinBusy || !pinDialog) return;
    const input = pinDialog.querySelector('#pin-input');
    const errEl = pinDialog.querySelector('#pin-error');
    const pin = input.value.trim();
    if (!/^\d{4,8}$/.test(pin)) { errEl.textContent = 'Type your 4 to 8 digit PIN, numbers only.'; input.focus(); return; }
    pinBusy = true;
    errEl.textContent = '';
    try {
      const res = await fetch(API + '/pin/verify', {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, HEAD),
        body: JSON.stringify({ pin })
      });
      if (res.ok) { pinBusy = false; input.value = ''; closePin({ ok: true }); return; }
      const data = await res.json().catch(() => null);
      const e = data && data.error;
      if (res.status === 429) {
        errEl.textContent = (e && e.message) || 'Too many wrong tries. Wait a minute and try again.';
      } else {
        errEl.textContent = 'That PIN is not correct. Try again.';
        input.value = '';
        input.focus();
      }
    } catch {
      errEl.textContent = 'I cannot reach Jarvis. Check the connection and try again.';
    }
    pinBusy = false;
  }

  function closePin(result) {
    if (!pinDialog) return;
    pinDialog.classList.remove('show');
    pinDialog.setAttribute('aria-hidden', 'true');
    const resolve = pinResolve;
    pinResolve = null;
    if (resolve) resolve(result || { ok: false, reason: 'cancel' });
  }

  function askPin(opts) {
    const o = opts || {};
    const d = buildPinDialog();
    d.querySelector('#pin-lead').textContent = o.lead || 'Enter my PIN to continue.';
    d.querySelector('#pin-error').textContent = '';
    const input = d.querySelector('#pin-input');
    input.value = '';
    d.classList.add('show');
    d.setAttribute('aria-hidden', 'false');
    setTimeout(() => { try { input.focus(); } catch { /* ignore */ } }, 40);
    return new Promise((resolve) => { pinResolve = resolve; });
  }

  // ---------------------------------------------------------------------------
  // Recording a voice sample (for enrollment in the Settings panel)
  // ---------------------------------------------------------------------------
  async function recordPhrase(seconds) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !AC) return { ok: false, error: 'unsupported' };
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (err) {
      return { ok: false, error: (err && err.name) || 'mic' };
    }
    let ctx;
    try {
      ctx = new AC();
      if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* ignore */ } }
      const src = ctx.createMediaStreamSource(stream);
      const zero = ctx.createGain();
      zero.gain.value = 0;
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      const parts = [];
      let len = 0;
      proc.onaudioprocess = (ev) => {
        const ch = ev.inputBuffer.getChannelData(0);
        parts.push(new Float32Array(ch));
        len += ch.length;
      };
      src.connect(proc);
      proc.connect(zero);
      zero.connect(ctx.destination);
      await new Promise((r) => setTimeout(r, Math.round(seconds * 1000)));
      try { src.disconnect(); proc.disconnect(); zero.disconnect(); } catch { /* ignore */ }
      const all = new Float32Array(len);
      let o = 0;
      for (const p of parts) { all.set(p, o); o += p.length; }
      const feature = extract(all, ctx.sampleRate);
      return feature ? { ok: true, feature } : { ok: false, error: 'nospeech' };
    } catch {
      return { ok: false, error: 'audio' };
    } finally {
      try { stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
      try { if (ctx && ctx.close) ctx.close(); } catch { /* ignore */ }
    }
  }

  // ---------------------------------------------------------------------------
  // Settings panel block
  // ---------------------------------------------------------------------------
  let state = { on: false, pinSet: false, deviceEnrolled: false, devices: 0, templates: 0 };
  let recording = false;

  function $(id) { return document.getElementById(id); }
  function msg(text) { const el = $('vl-msg'); if (el) el.textContent = text || ''; }

  function refreshUI() {
    const st = $('vl-state');
    if (!st) return;
    if (state.on) st.textContent = 'On';
    else if (state.pinSet) st.textContent = 'PIN set. Record your voice to turn it on.';
    else st.textContent = 'Off';
    st.classList.toggle('on', Boolean(state.on));
    const save = $('vl-save-pin');
    if (save) save.textContent = state.pinSet ? 'Change PIN' : 'Set PIN';
    const offBtn = $('vl-off');
    if (offBtn) offBtn.hidden = !state.pinSet;
    const rec = $('vl-record');
    if (rec) rec.textContent = state.deviceEnrolled ? 'Record my voice again (3 phrases)' : 'Record my voice (3 phrases)';
  }

  async function refresh() {
    try { state = await getState(); refreshUI(); } catch { msg('Cannot read the voice lock state. Check that Jarvis is running.'); }
  }

  async function savePinFromUI() {
    const newPin = ($('vl-pin') && $('vl-pin').value.trim()) || '';
    const curPin = ($('vl-cur') && $('vl-cur').value.trim()) || '';
    if (!/^\d{4,8}$/.test(newPin)) { msg('The PIN must be 4 to 8 digits, with numbers only.'); return; }
    if (state.pinSet && !curPin) { msg('Type your current PIN in the second box first.'); return; }
    try {
      state = await post('/pin', { pin: newPin, currentPin: curPin, deviceId: deviceId() });
      if ($('vl-pin')) $('vl-pin').value = '';
      if ($('vl-cur')) $('vl-cur').value = '';
      refreshUI();
      msg(state.pinSet && !state.on ? 'PIN saved. Now press “Record my voice” to turn voice lock on.' : 'PIN saved.');
    } catch (err) {
      msg(err && err.message ? err.message : 'I could not save the PIN.');
    }
  }

  function recordError(err) {
    if (err === 'NotAllowedError' || err === 'PermissionDeniedError' || err === 'SecurityError') return 'Microphone access was denied. Allow the microphone in your browser and try again.';
    if (err === 'NotFoundError' || err === 'DevicesNotFoundError') return 'I cannot find a microphone. Connect one and try again.';
    if (err === 'unsupported') return 'This browser cannot record sound. Use Chrome, Edge or Safari.';
    if (err === 'nospeech') return 'I did not hear enough speech. Move closer to the microphone and try again.';
    return 'The recording did not work. Try again.';
  }

  async function recordFromUI() {
    if (recording) return;
    const curPin = ($('vl-cur') && $('vl-cur').value.trim()) || '';
    if (!state.pinSet) { msg('Set a PIN first (4 to 8 digits), then record your voice.'); return; }
    if (!curPin) { msg('Type your current PIN in the second box, then press Record.'); return; }
    recording = true;
    const btn = $('vl-record');
    if (btn) btn.disabled = true;
    try {
      const features = [];
      for (let i = 0; i < PHRASES.length; i++) {
        msg(`Recording ${i + 1} of ${PHRASES.length}. Say: “${PHRASES[i]}”`);
        const r = await recordPhrase(RECORD_MS / 1000);
        if (!r.ok) { msg(recordError(r.error)); return; }
        features.push(r.feature);
      }
      msg('Saving your voice…');
      state = await post('/enroll', { deviceId: deviceId(), pin: curPin, features, replace: true });
      if ($('vl-cur')) $('vl-cur').value = '';
      refreshUI();
      msg('Your voice is saved on this device. Voice lock is on.');
    } catch (err) {
      msg(err && err.message ? err.message : 'I could not save your voice.');
    } finally {
      recording = false;
      if (btn) btn.disabled = false;
    }
  }

  async function offFromUI() {
    if (recording) return;
    const curPin = ($('vl-cur') && $('vl-cur').value.trim()) || ($('vl-pin') && $('vl-pin').value.trim()) || '';
    if (state.pinSet && !curPin) { msg('Type your current PIN first, then press Turn off.'); return; }
    try {
      state = await post('/off', { pin: curPin });
      if ($('vl-pin')) $('vl-pin').value = '';
      if ($('vl-cur')) $('vl-cur').value = '';
      refreshUI();
      msg('Voice lock is off. The PIN and the saved voice samples are removed.');
    } catch (err) {
      msg(err && err.message ? err.message : 'I could not turn voice lock off.');
    }
  }

  function setupUI() {
    const save = $('vl-save-pin');
    const rec = $('vl-record');
    const offBtn = $('vl-off');
    if (!save || !rec || !offBtn) return;
    save.addEventListener('click', savePinFromUI);
    rec.addEventListener('click', recordFromUI);
    offBtn.addEventListener('click', offFromUI);
    refresh();
  }

  window.VoiceLock = {
    deviceId,
    extract,
    check,
    askPin,
    refresh,
    setupUI
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupUI);
  else setupUI();
})();
