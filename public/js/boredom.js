/*
 * J.A.R.V.I.S. Boredom mode.
 * Hand-tracked glass panes in front of the camera, like the Jarvis interface in the video:
 *   - ask anything out loud (or type): the answer streams onto a glass pane
 *   - pinch a pane to grab it and move it, pull your hand closer to open it into a diagram
 *   - fling a pane away to throw it out
 *   - "Add screen" brings a live screen into the air (getDisplayMedia)
 *   - "Music" turns the view into a metal guitar: draw strings in the air and strum them
 * The camera picture stays on this device: nothing is sent to the server.
 * It also works with a mouse or a finger (no camera needed).
 *
 * API: window.JarvisBoredom = { open, close, isOpen, ask, panes, music, isMusic, strings, simulateHand, audioState }
 */
(function () {
  'use strict';

  const WELCOME = 'Ask anything out loud. The answer lands on a glass pane.\n\nPinch a pane to grab it and move it. Pull your hand closer to open it into a diagram. Fling it away to throw it out.\n\n"Add screen" puts a live screen in the air. "Music" turns the view into a metal guitar: draw strings in the air and strum them.\n\nWith a mouse or a finger: drag a pane to move it, and fling it fast to throw it out.';
  const PINCH_ON = 0.42;
  const TUNING = [
    { name: 'E', freq: 82.41 },
    { name: 'A', freq: 110.0 },
    { name: 'D', freq: 146.83 },
    { name: 'G', freq: 196.0 },
    { name: 'B', freq: 246.94 },
    { name: 'e', freq: 329.63 }
  ];
  const SESSION = 'boredom-' + Date.now().toString(36);

  let root = null, stageEl = null, panesEl = null, fx = null, fxCtx = null, bdVideo = null, bdInput = null, statusEl = null;
  let musicBtn = null, camBtn = null, screenBtn = null, micBtn = null, askForm = null;
  let openFlag = false, raf = 0, lastT = 0;
  let panes = [], paneSeq = 0, zTop = 0;
  let grab = null, drawing = null, pointerLast = null;
  let handState = null, handPos = null, wasPinched = false, handLast = null;
  let strings = [], tuneIdx = 0, musicOn = false;
  let actx = null, audio = null;
  let rec = null, recOn = false;
  let camOn = false;
  let fxDpr = 1, fxW = 1, fxH = 1;

  // A missing or broken number falls back to the low edge instead of spreading NaN.
  function clamp(v, lo, hi) { if (!(v > lo)) return lo; if (v > hi) return hi; return v; }
  function stageSize() { return { w: (root && root.clientWidth) || 1, h: (root && root.clientHeight) || 1 }; }
  function topH() { const t = root && root.querySelector('#bd-top'); return (t && t.offsetHeight) || 96; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function setStatus(text) { if (statusEl && statusEl.textContent !== text) statusEl.textContent = text; }
  function setPressed(btn, on) { if (!btn) return; btn.classList.toggle('on', Boolean(on)); btn.setAttribute('aria-pressed', on ? 'true' : 'false'); }

  // ---------------------------------------------------------------------------
  // DOM
  // ---------------------------------------------------------------------------
  function ensureDom() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'boredom';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Boredom mode');
    root.innerHTML =
      '<div class="bd-stage" id="bd-stage">' +
        '<video id="bd-video" playsinline muted></video>' +
        '<div id="bd-panes" class="bd-panes"></div>' +
        '<canvas id="bd-fx" aria-hidden="true"></canvas>' +
      '</div>' +
      '<header id="bd-top">' +
        '<div class="bd-row"><span class="bd-brand"><i></i>BOREDOM MODE</span></div>' +
        '<div class="bd-row bd-row-btns">' +
          '<button id="bd-music" class="bd-btn" type="button" aria-pressed="false">Music</button>' +
          '<button id="bd-cam" class="bd-btn" type="button">Camera</button>' +
          '<button id="bd-screen" class="bd-btn" type="button">Add screen</button>' +
          '<button id="bd-close" class="bd-btn" type="button">Close</button>' +
        '</div>' +
        '<p id="bd-status" class="bd-status" role="status" aria-live="polite"></p>' +
      '</header>' +
      '<form id="bd-ask" class="bd-ask" autocomplete="off">' +
        '<input id="bd-input" type="text" maxlength="500" placeholder="Ask anything…" aria-label="Ask a question" enterkeyhint="send">' +
        '<button id="bd-mic" class="bd-btn" type="button" aria-pressed="false" aria-label="Speak your question">Speak</button>' +
        '<button id="bd-send" class="bd-btn bd-primary" type="submit">Ask</button>' +
      '</form>' +
      '<p id="bd-music-hint" class="bd-music-hint">Draw a string: pinch and drag, or hold the mouse button and drag. Move across a string to play it.</p>';
    document.body.appendChild(root);

    stageEl = root.querySelector('#bd-stage');
    bdVideo = root.querySelector('#bd-video');
    panesEl = root.querySelector('#bd-panes');
    fx = root.querySelector('#bd-fx');
    statusEl = root.querySelector('#bd-status');
    musicBtn = root.querySelector('#bd-music');
    camBtn = root.querySelector('#bd-cam');
    screenBtn = root.querySelector('#bd-screen');
    micBtn = root.querySelector('#bd-mic');
    askForm = root.querySelector('#bd-ask');
    bdInput = root.querySelector('#bd-input');

    musicBtn.addEventListener('click', function () { setMusic(!musicOn); });
    camBtn.addEventListener('click', function () { startCamera(); });
    screenBtn.addEventListener('click', function () { bringScreen(); });
    root.querySelector('#bd-close').addEventListener('click', function () { closeBoredom(); });
    micBtn.addEventListener('click', function () { toggleMic(); });
    askForm.addEventListener('submit', onAskSubmit);

    stageEl.addEventListener('pointerdown', onStageDown);
    stageEl.addEventListener('pointermove', onStageMove);
    stageEl.addEventListener('pointerup', onStageUp);
    stageEl.addEventListener('pointercancel', onStageUp);
    stageEl.addEventListener('pointerleave', function () { pointerLast = null; });

    // Keys typed inside the mode stay inside the mode; the app behind must not react.
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeBoredom(); }
      e.stopPropagation();
    });
    window.addEventListener('keydown', onWinKey, true);
  }

  function onWinKey(e) {
    if (!openFlag) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeBoredom();
      return;
    }
    if (e.target && root && root.contains(e.target)) return;
    // A key pressed while nothing in the mode has focus: keep the app's shortcuts out of it.
    e.stopPropagation();
  }

  // ---------------------------------------------------------------------------
  // Camera and hand tracking
  // ---------------------------------------------------------------------------
  function startCamera() {
    if (!openFlag) return;
    const track = window.JarvisHandTrack;
    if (!track || typeof track.start !== 'function') {
      setStatus('Hand tracking is not loaded. Use the mouse or your finger.');
      return;
    }
    setStatus('Starting the camera…');
    try {
      track.start({
        video: bdVideo,
        hint: 'Pinch to grab · pull closer to open · fling to throw',
        onState: function (text) {
          if (!openFlag || musicOn) return;
          if (text) setStatus(text);
        },
        onHand: function (hand) {
          if (!openFlag) return;
          setHand(hand);
        }
      }).then(function (res) {
        if (!openFlag) return;
        if (res && res.ok) {
          camOn = true;
          if (root) root.classList.remove('no-cam');
        } else {
          camOn = false;
          if (root) root.classList.add('no-cam');
          const err = (res && res.error) ? String(res.error) : '';
          setStatus((err || 'No camera here.') + ' Use the mouse or your finger.');
        }
      }).catch(function () {
        if (!openFlag) return;
        camOn = false;
        if (root) root.classList.add('no-cam');
        setStatus('No camera here. Use the mouse or your finger.');
      });
    } catch (err) {
      camOn = false;
      if (root) root.classList.add('no-cam');
      setStatus('No camera here. Use the mouse or your finger.');
    }
  }

  // Turn one hand reading (0..1 of the video frame) into screen points.
  function setHand(hand) {
    if (!hand || !hand.found || !root) { handState = null; return; }
    const vw = (bdVideo && bdVideo.videoWidth) || 4;
    const vh = (bdVideo && bdVideo.videoHeight) || 3;
    const sw = root.clientWidth || 1, sh = root.clientHeight || 1;
    const k = Math.max(sw / vw, sh / vh);
    const dw = vw * k, dh = vh * k, ox = (sw - dw) / 2, oy = (sh - dh) / 2;
    const mx = function (q) { return ox + q.x * dw; };
    const my = function (q) { return oy + q.y * dh; };
    const pts = Array.isArray(hand.pts) && hand.pts.length >= 21 ? hand.pts : null;
    const ix = pts ? mx(pts[8]) : mx({ x: hand.x, y: hand.y });
    const iy = pts ? my(pts[8]) : my({ x: hand.x, y: hand.y });
    let px = ix, py = iy;
    if (pts) { px = (mx(pts[4]) + ix) / 2; py = (my(pts[4]) + iy) / 2; }
    handState = {
      x: px, y: py, pinch: typeof hand.pinch === 'number' ? hand.pinch : 1,
      size: typeof hand.size === 'number' ? hand.size : 0,
      t: performance.now(), sim: Boolean(hand.sim)
    };
  }

  function onPinchStart(px, py, hNow) {
    if (musicOn) {
      drawing = { by: 'hand', x1: px, y1: py, x2: px, y2: py };
      return;
    }
    const p = paneAt(px, py);
    if (!p) return;
    startGrab(p, px, py, 'hand', null);
    grab.size0 = hNow.size || 0;
    grab.sizeMax = grab.size0;
  }

  function onPinchMove(px, py, hNow) {
    if (drawing && drawing.by === 'hand') { drawing.x2 = px; drawing.y2 = py; return; }
    if (grab && grab.by === 'hand') {
      moveGrab(px, py);
      if (hNow && hNow.size > grab.sizeMax) grab.sizeMax = hNow.size;
    }
  }

  function onPinchEnd() {
    if (drawing && drawing.by === 'hand') { commitDraw(); return; }
    if (grab && grab.by === 'hand') {
      const res = endGrab();
      if (res && res.pull && res.pane) openDiagram(res.pane);
    }
  }

  // ---------------------------------------------------------------------------
  // Panes
  // ---------------------------------------------------------------------------
  function paneFromEvent(e) { return panes.find(function (p) { return p.el === e.currentTarget; }) || null; }

  function onPaneDown(e) {
    if (e.target && e.target.closest && e.target.closest('button')) return;
    if (typeof e.button === 'number' && e.button !== 0) return;
    const p = paneFromEvent(e);
    if (!p || p.throwing || !root) return;
    e.preventDefault();
    e.stopPropagation();
    const r = root.getBoundingClientRect();
    startGrab(p, e.clientX - r.left, e.clientY - r.top, 'mouse', e.pointerId);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }

  function onPaneMove(e) {
    if (!grab || grab.by !== 'mouse' || grab.pointerId !== e.pointerId || !root) return;
    const r = root.getBoundingClientRect();
    moveGrab(e.clientX - r.left, e.clientY - r.top);
  }

  function onPaneEnd(e) {
    if (!grab || grab.by !== 'mouse' || grab.pointerId !== e.pointerId) return;
    endGrab();
  }

  function addPane(o) {
    const st = stageSize();
    const kind = o.kind || 'answer';
    let w = o.w || (kind === 'welcome' ? 380 : 420);
    w = Math.min(w, Math.max(200, st.w - 20));
    const el = document.createElement('div');
    el.className = 'bd-pane bd-' + kind;
    el.style.width = w + 'px';
    el.innerHTML =
      '<div class="bd-pane-head">' +
        '<span class="bd-pane-title"></span>' +
        '<button class="bd-pane-btn bd-pane-open" type="button" title="Open this pane into a diagram">Diagram</button>' +
        '<button class="bd-pane-x" type="button" aria-label="Close this pane">×</button>' +
      '</div>' +
      '<div class="bd-pane-body"></div>';
    const p = {
      id: ++paneSeq, kind: kind, title: o.title || '', text: o.text || '',
      x: 0, y: 0, tx: 0, ty: 0, w: w, h: 100, hDirty: true, z: ++zTop, el: el,
      diagramOpen: false, throwing: null, alpha: 1, rot: 0, pending: false, stop: null
    };
    el.querySelector('.bd-pane-title').textContent = p.title;
    el.querySelector('.bd-pane-body').textContent = p.text;
    const openBtn = el.querySelector('.bd-pane-open');
    if (kind !== 'answer') openBtn.hidden = true;

    const idx = panes.length;
    const baseX = (st.w - w) / 2 + ((idx % 3) - 1) * Math.min(26, st.w * 0.04);
    const baseY = topH() + 10 + (idx % 4) * 30;
    p.x = p.tx = clamp(baseX, 6, Math.max(6, st.w - w - 6));
    p.y = p.ty = clamp(baseY, 60, Math.max(60, st.h - 200));
    el.style.zIndex = String(p.z);

    el.addEventListener('pointerdown', onPaneDown);
    el.addEventListener('pointermove', onPaneMove);
    el.addEventListener('pointerup', onPaneEnd);
    el.addEventListener('pointercancel', onPaneEnd);
    openBtn.addEventListener('click', function (e) { e.stopPropagation(); openDiagram(p); });
    el.querySelector('.bd-pane-x').addEventListener('click', function (e) { e.stopPropagation(); removePane(p); });

    panesEl.appendChild(el);
    panes.push(p);
    p.h = el.offsetHeight || 100;
    p.hDirty = false;
    transformPane(p, st.w, st.h);
    return p;
  }

  function setPaneText(p, text) {
    p.text = text;
    p.el.querySelector('.bd-pane-body').textContent = text;
    p.hDirty = true;
  }

  function transformPane(p, sw, sh) {
    sw = sw || (root && root.clientWidth) || 1;
    sh = sh || (root && root.clientHeight) || 1;
    if (p.hDirty) { p.h = p.el.offsetHeight || 100; p.hDirty = false; }
    const cx = p.x + p.w / 2, cyy = p.y + (p.h || 100) / 2;
    let ry = -((cx - sw / 2) / (sw / 2)) * 5;
    let rx = ((cyy - sh / 2) / (sh / 2)) * 4;
    if (ry > 7) ry = 7; else if (ry < -7) ry = -7;
    if (rx > 6) rx = 6; else if (rx < -6) rx = -6;
    const held = Boolean(grab && grab.pane === p);
    if (held) { rx *= 0.25; ry *= 0.25; }
    const sc = held ? 1.04 : 1;
    p.el.style.transform = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) rotate(' + (p.rot || 0).toFixed(1) + 'deg) scale(' + sc + ')';
  }

  function paneAt(px, py) {
    let best = null;
    for (let i = 0; i < panes.length; i++) {
      const p = panes[i];
      if (p.throwing) continue;
      if (p.hDirty) { p.h = p.el.offsetHeight || 100; p.hDirty = false; }
      if (px < p.x || px > p.x + p.w || py < p.y || py > p.y + (p.h || 100)) continue;
      if (!best || p.z > best.z) best = p;
    }
    return best;
  }

  function removePane(p) {
    const i = panes.indexOf(p);
    if (i < 0) return;
    panes.splice(i, 1);
    if (grab && grab.pane === p) grab = null;
    if (typeof p.stop === 'function') { try { p.stop(); } catch (err) { /* ignore */ } }
    try { p.el.remove(); } catch (err) { /* ignore */ }
  }

  function startGrab(p, px, py, by, pointerId) {
    if (grab) endGrab();
    grab = {
      pane: p, by: by, pointerId: pointerId == null ? null : pointerId, dx: px - p.x, dy: py - p.y,
      size0: 0, sizeMax: 0, hist: [{ x: px, y: py, t: performance.now() }]
    };
    p.z = ++zTop;
    p.el.style.zIndex = String(p.z);
    p.el.classList.add('grabbed');
  }

  function moveGrab(px, py) {
    if (!grab || !isFinite(px) || !isFinite(py)) return;
    const p = grab.pane, st = stageSize();
    p.tx = clamp(px - grab.dx, -p.w * 0.8, st.w - p.w * 0.2);
    p.ty = clamp(py - grab.dy, Math.max(6, topH() - 4), Math.max(60, st.h - 60));
    const h = grab.hist;
    h.push({ x: px, y: py, t: performance.now() });
    if (h.length > 10) h.shift();
  }

  function endGrab() {
    if (!grab) return null;
    const g = grab;
    grab = null;
    g.pane.el.classList.remove('grabbed');
    const now = performance.now();
    const h = g.hist;
    let vx = 0, vy = 0;
    if (h.length >= 2) {
      let a = h[0];
      for (let i = h.length - 1; i >= 0; i--) { if (now - h[i].t <= 140) a = h[i]; else break; }
      const b = h[h.length - 1];
      const dtm = Math.max(0.008, (b.t - a.t) / 1000);
      if (now - b.t < 100) { vx = (b.x - a.x) / dtm; vy = (b.y - a.y) / dtm; }
    }
    const speed = Math.hypot(vx, vy);
    const st = stageSize();
    const flung = speed > Math.max(900, Math.min(st.w, st.h) * 1.25);
    if (flung) throwPane(g.pane, vx, vy);
    const pull = g.pane.kind === 'answer' && !g.pane.diagramOpen && g.size0 > 0.02 && g.sizeMax > g.size0 * 1.3;
    return { flung: flung, pull: pull && !flung, pane: g.pane };
  }

  function throwPane(p, vx, vy) {
    if (!p || p.throwing) return;
    const lim = 2000;
    p.throwing = { vx: clamp(vx * 0.5, -lim, lim), vy: clamp(vy * 0.5, -lim, lim), rot: (vx >= 0 ? 1 : -1) * 70 };
    p.el.classList.remove('grabbed');
    p.el.classList.add('thrown');
  }

  // ---------------------------------------------------------------------------
  // Deeper diagram (drawn from the answer text)
  // ---------------------------------------------------------------------------
  function cleanText(t) {
    return String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/[*_`#>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function keyPoints(text) {
    const t = cleanText(text);
    if (!t) return ['No details yet'];
    const ok = function (s) { return s.length > 3 && s.split(/\s+/).length >= 3; };
    const cut = function (re) { return t.split(re).map(function (s) { return s.trim(); }).filter(ok); };
    const sents = t.split(/(?<=[.!?])\s+/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 3; });
    let items = sents.length >= 2 ? sents.filter(ok) : [];
    if (items.length < 2 && sents.length >= 2) items = sents;
    if (items.length < 2) {
      let parts = cut(/\s*;\s*|\s+[–—-]\s+|\s*:\s+/);
      if (parts.length < 2) {
        const commas = cut(/\s*,\s*/);
        if (commas.length >= 2) parts = commas;
      }
      if (parts.length >= 2) items = parts;
    }
    if (!items.length) items = [t];
    const out = [];
    for (let i = 0; i < items.length && out.length < 8; i++) {
      const words = items[i].split(/\s+/);
      let label = words.slice(0, 9).join(' ').replace(/[.,;:!?]+$/, '');
      if (words.length > 9) label += '…';
      if (label) out.push(label);
    }
    return out.length ? out : ['No details yet'];
  }

  function wrapLabel(text, maxChars, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!cur) cur = w;
      else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines.length = maxLines;
      lines[maxLines - 1] = lines[maxLines - 1].replace(/\s+\S*$/, '') + '…';
    }
    return lines.length ? lines : [''];
  }

  function buildDiagram(title, text) {
    const W = 600, H = 380, CX = 300, CY = 190;
    const pts = keyPoints(text);
    const n = pts.length;
    const tLines = wrapLabel(title || 'Answer', 22, 2);
    const cw = 200, clh = 17, ch = tLines.length * clh + 22;
    const nw = n > 4 ? 150 : 168;
    const boxes = [];
    let linkSvg = '';
    for (let i = 0; i < n; i++) {
      const ls = wrapLabel(pts[i], 20, 3);
      const bh = ls.length * 15 + 14;
      const a = n === 1 ? 0 : (-Math.PI / 2 + (i * 2 * Math.PI) / n);
      const nx = CX + Math.cos(a) * 200, ny = CY + Math.sin(a) * 132;
      const bx = clamp(nx - nw / 2, 8, W - 8 - nw), by = clamp(ny - bh / 2, 8, H - 8 - bh);
      boxes.push({ ls: ls, bh: bh, bx: bx, by: by });
      linkSvg += '<line x1="' + CX + '" y1="' + CY + '" x2="' + (bx + nw / 2).toFixed(1) + '" y2="' + (by + bh / 2).toFixed(1) + '"/>';
    }
    let svg = '<svg class="bd-diagram" viewBox="0 0 600 380" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Diagram of the answer">';
    svg += '<g stroke="rgba(140,220,255,0.45)" stroke-width="1.6" fill="none">' + linkSvg + '</g>';
    svg += '<rect x="' + (CX - cw / 2) + '" y="' + (CY - ch / 2) + '" width="' + cw + '" height="' + ch + '" rx="14" fill="rgba(40,110,180,0.6)" stroke="#8fe6ff" stroke-width="1.6"/>';
    svg += '<text text-anchor="middle" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="14" font-weight="700" fill="#f2fbff">';
    for (let i = 0; i < tLines.length; i++) {
      svg += '<tspan x="' + CX + '" y="' + (CY - ((tLines.length - 1) * clh) / 2 + i * clh + 5).toFixed(1) + '">' + esc(tLines[i]) + '</tspan>';
    }
    svg += '</text>';
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      svg += '<rect x="' + b.bx.toFixed(1) + '" y="' + b.by.toFixed(1) + '" width="' + nw + '" height="' + b.bh + '" rx="10" fill="rgba(16,52,92,0.82)" stroke="rgba(140,220,255,0.6)" stroke-width="1.3"/>';
      svg += '<text text-anchor="middle" font-family="system-ui,Segoe UI,Roboto,sans-serif" font-size="12.5" fill="#dff3ff">';
      for (let k = 0; k < b.ls.length; k++) {
        svg += '<tspan x="' + (b.bx + nw / 2).toFixed(1) + '" y="' + (b.by + b.bh / 2 - ((b.ls.length - 1) * 15) / 2 + k * 15 + 4.5).toFixed(1) + '">' + esc(b.ls[k]) + '</tspan>';
      }
      svg += '</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function renderDiagram(p) {
    const body = p.el.querySelector('.bd-pane-body');
    body.innerHTML = buildDiagram(p.title, p.text);
    p.hDirty = true;
    p.h = p.el.offsetHeight || 100;
    p.hDirty = false;
    transformPane(p);
  }

  function openDiagram(p) {
    if (!p || p.throwing || p.diagramOpen || !root) return;
    if (p.kind === 'screen' || p.kind === 'welcome') return;
    p.diagramOpen = true;
    const st = stageSize();
    const w = Math.min(Math.max(240, st.w - 16), 600);
    p.w = w;
    p.el.style.width = w + 'px';
    p.el.classList.add('diagram');
    const btn = p.el.querySelector('.bd-pane-open');
    if (btn) btn.hidden = true;
    renderDiagram(p);
    p.tx = clamp(p.x, 6, Math.max(6, st.w - w - 6));
    p.ty = clamp(p.y, topH() + 4, Math.max(topH() + 4, st.h - (p.h || 300) - 70));
    if (!isFinite(p.x)) p.x = p.tx;
    if (!isFinite(p.y)) p.y = p.ty;
    if (grab && grab.pane === p) { grab.dx = 0; grab.dy = 0; }
  }

  // ---------------------------------------------------------------------------
  // Ask: typed or spoken question, streamed answer on a new pane
  // ---------------------------------------------------------------------------
  function setPaneResult(p, text) {
    p.text = text;
    if (p.diagramOpen) renderDiagram(p); else setPaneText(p, text);
  }

  function sendAskText(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!text) return null;
    const title = text.length > 60 ? text.slice(0, 57).trim() + '…' : text;
    const p = addPane({ kind: 'answer', title: title, text: '…', w: 420 });
    p.pending = true;
    p.text = '';
    fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: SESSION, text: text, address: 'sir', now: '', mode: 'normal' })
    }).then(function (res) {
      if (!res.ok || !res.body) {
        let msg = 'I could not get an answer right now, sir.';
        return res.json().then(function (d) {
          if (d && d.error && d.error.message) msg = d.error.message;
          throw new Error(msg);
        }, function () { throw new Error(msg); });
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let full = '';
      function pump() {
        return reader.read().then(function (r) {
          if (panes.indexOf(p) < 0) { try { reader.cancel(); } catch (err) { /* ignore */ } return; }
          if (r.done) {
            const tail = dec.decode();
            if (tail) full += tail;
            p.pending = false;
            setPaneResult(p, full.trim() ? full : 'I have nothing to add to that, sir.');
            return;
          }
          const chunk = dec.decode(r.value, { stream: true });
          if (chunk) {
            full += chunk;
            if (!p.diagramOpen) setPaneText(p, full);
          }
          return pump();
        });
      }
      return pump();
    }).catch(function (err) {
      p.pending = false;
      const msg = (err && err.message) ? err.message : 'I cannot reach my brain right now, sir.';
      setPaneResult(p, msg);
    });
    return p;
  }

  function onAskSubmit(e) {
    e.preventDefault();
    const text = bdInput ? bdInput.value : '';
    if (!text.trim()) { if (bdInput) bdInput.focus(); return; }
    bdInput.value = '';
    sendAskText(text);
    if (openFlag && window.innerWidth <= 640) { try { bdInput.blur(); } catch (err) { /* ignore */ } }
  }

  function stopMicState() {
    if (rec) {
      try { rec.onresult = null; rec.onerror = null; rec.onend = null; rec.abort(); } catch (err) { /* ignore */ }
    }
    rec = null;
    recOn = false;
    setPressed(micBtn, false);
  }

  function toggleMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setStatus('Voice input is not available in this browser. Type your question.'); return; }
    if (recOn) { stopMicState(); setStatus('Voice input stopped.'); return; }
    try {
      rec = new SR();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = function (e) {
        let txt = '';
        for (let i = e.resultIndex; i < e.results.length; i++) txt += e.results[i][0].transcript;
        if (bdInput) bdInput.value = txt;
        const last = e.results[e.results.length - 1];
        if (last && last.isFinal) {
          stopMicState();
          const q = txt.replace(/\s+/g, ' ').trim();
          if (q) { if (bdInput) bdInput.value = ''; sendAskText(q); }
        }
      };
      rec.onerror = function (e) {
        stopMicState();
        const code = e && e.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') setStatus('The microphone is blocked. Allow the mic, then press Speak again.');
        else if (code === 'no-speech') setStatus('I did not hear anything. Press Speak and talk clearly.');
        else setStatus('Voice input stopped. Press Speak to try again.');
      };
      rec.onend = function () { if (recOn) stopMicState(); };
      rec.start();
      recOn = true;
      setPressed(micBtn, true);
      setStatus('Listening…');
    } catch (err) {
      stopMicState();
      setStatus('Voice input could not start. Type your question.');
    }
  }

  // ---------------------------------------------------------------------------
  // Live screen (getDisplayMedia) as a floating pane
  // ---------------------------------------------------------------------------
  function bringScreen() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      setStatus('This browser cannot share a screen. Use a computer with Chrome.');
      return;
    }
    setStatus('Pick the screen or tab to bring in…');
    navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }).then(function (stream) {
      if (!openFlag || !stream) {
        try { stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (err) { /* ignore */ }
        return;
      }
      const st = stageSize();
      const p = addPane({ kind: 'screen', title: 'Live screen', w: Math.min(Math.max(220, st.w - 40), 520) });
      const body = p.el.querySelector('.bd-pane-body');
      const v = document.createElement('video');
      v.className = 'bd-screen-video';
      v.muted = true;
      v.playsInline = true;
      v.setAttribute('playsinline', '');
      v.autoplay = true;
      v.srcObject = stream;
      body.appendChild(v);
      try { v.play(); } catch (err) { /* the first picture still arrives */ }
      p.hDirty = true;
      p.stop = function () { try { stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (err) { /* ignore */ } };
      try {
        stream.getVideoTracks()[0].addEventListener('ended', function () { removePane(p); });
      } catch (err) { /* ignore */ }
      setStatus('Live screen added. Pinch it or drag it to move it.');
    }).catch(function () {
      if (openFlag) setStatus('Screen share was cancelled or blocked.');
    });
  }

  // ---------------------------------------------------------------------------
  // Music mode: strings in the air and a distorted metal guitar
  // ---------------------------------------------------------------------------
  function ensureAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!actx) {
      try {
        actx = new AC();
        const pre = actx.createGain();
        pre.gain.value = 3.0;
        const shaper = actx.createWaveShaper();
        const n = 1024, curve = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const x = (i / (n - 1)) * 2 - 1;
          curve[i] = Math.tanh(x * 10) * 0.9;
        }
        shaper.curve = curve;
        shaper.oversample = '4x';
        const cab = actx.createBiquadFilter();
        cab.type = 'lowpass';
        cab.frequency.value = 3400;
        cab.Q.value = 0.9;
        const hp = actx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 95;
        const comp = actx.createDynamicsCompressor();
        const master = actx.createGain();
        master.gain.value = 0.42;
        pre.connect(shaper);
        shaper.connect(cab);
        cab.connect(hp);
        hp.connect(comp);
        comp.connect(master);
        master.connect(actx.destination);
        // Short noise burst for the pick attack.
        const len = Math.floor(actx.sampleRate * 0.06);
        const noise = actx.createBuffer(1, len, actx.sampleRate);
        const nd = noise.getChannelData(0);
        for (let i = 0; i < len; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / len);
        audio = { pre: pre, master: master, noise: noise };
      } catch (err) {
        actx = null;
        audio = null;
        return false;
      }
    }
    if (actx.state === 'suspended') { try { actx.resume(); } catch (err) { /* ignore */ } }
    return true;
  }

  function playNote(s) {
    if (!ensureAudio() || !actx || !audio) return;
    const t = actx.currentTime;
    const f = s.freq;
    const dur = Math.max(1.2, 2.1 - f / 260);
    const mix = actx.createGain();
    mix.gain.setValueAtTime(0.0001, t);
    mix.gain.exponentialRampToValueAtTime(0.5, t + 0.008);
    mix.gain.exponentialRampToValueAtTime(0.3, t + 0.12);
    mix.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    mix.connect(audio.pre);
    const parts = [[1, 1, 0], [1.4983, 0.55, 6], [2, 0.45, -7], [0.5, 0.3, 0]];
    for (let i = 0; i < parts.length; i++) {
      const osc = actx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f * parts[i][0];
      osc.detune.value = parts[i][2] + (Math.random() * 6 - 3);
      const g = actx.createGain();
      g.gain.value = parts[i][1];
      osc.connect(g);
      g.connect(mix);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }
    if (audio.noise) {
      const src = actx.createBufferSource();
      src.buffer = audio.noise;
      const ng = actx.createGain();
      ng.gain.setValueAtTime(0.35, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      src.connect(ng);
      ng.connect(audio.pre);
      src.start(t);
    }
  }

  function pushString(ax, ay, bx, by) {
    if (strings.length >= 10) strings.shift();
    const tune = TUNING[tuneIdx % TUNING.length];
    tuneIdx++;
    strings.push({ ax: ax, ay: ay, bx: bx, by: by, name: tune.name, freq: tune.freq, i: tuneIdx, vib: 0, phase: 0, last: -1e9 });
  }

  function addDefaultStrings() {
    const st = stageSize();
    const x0 = st.w * 0.28, dx = st.w * 0.11;
    for (let i = 0; i < 5; i++) {
      const x = x0 + i * dx;
      pushString(x, st.h * 0.14, x + (i - 2) * 6, st.h * 0.86);
    }
  }

  function setMusic(on) {
    if (!openFlag) return;
    musicOn = Boolean(on);
    if (root) root.classList.toggle('music-on', musicOn);
    setPressed(musicBtn, musicOn);
    if (musicOn) {
      ensureAudio();
      if (!strings.length) addDefaultStrings();
      if (grab) endGrab();
      if (drawing) drawing = null;
      handLast = null;
      pointerLast = null;
      setStatus('Move your hand or the mouse across the strings. Pinch and drag, or hold and drag, to draw a new string.');
    } else {
      drawing = null;
      pointerLast = null;
      setStatus(camOn ? 'Show your hand to the camera.' : 'Drag a pane to move it. Fling it fast to throw it out.');
    }
  }

  function segCross(p1x, p1y, p2x, p2y, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, ex = p2x - p1x, ey = p2y - p1y;
    const den = ex * dy - ey * dx;
    if (Math.abs(den) < 1e-6) return false;
    const t = ((ax - p1x) * dy - (ay - p1y) * dx) / den;
    const u = ((ax - p1x) * ey - (ay - p1y) * ex) / den;
    return t >= 0 && t <= 1 && u >= -0.01 && u <= 1.01;
  }

  function checkStrum(x1, y1, x2, y2) {
    if (!musicOn || !strings.length) return;
    if (Math.hypot(x2 - x1, y2 - y1) < 1) return;
    const now = performance.now();
    for (let i = 0; i < strings.length; i++) {
      const s = strings[i];
      if (now - s.last < 110) continue;
      if (segCross(x1, y1, x2, y2, s.ax, s.ay, s.bx, s.by)) {
        s.last = now;
        s.vib = 1;
        s.phase = 0;
        playNote(s);
      }
    }
  }

  function commitDraw() {
    const d = drawing;
    drawing = null;
    if (!d) return;
    if (Math.hypot(d.x2 - d.x1, d.y2 - d.y1) < 70) return;
    pushString(d.x1, d.y1, d.x2, d.y2);
    ensureAudio();
    setStatus('String added. Move across a string to play it.');
  }

  function onStageDown(e) {
    if (!musicOn || !root) return;
    if (e.target && e.target.closest && e.target.closest('button, input')) return;
    if (typeof e.button === 'number' && e.button !== 0) return;
    const r = root.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    ensureAudio();
    drawing = { by: 'mouse', x1: x, y1: y, x2: x, y2: y };
    pointerLast = { x: x, y: y };
    try { stageEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }

  function onStageMove(e) {
    if (!musicOn || !root) return;
    const r = root.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (drawing && drawing.by === 'mouse') { drawing.x2 = x; drawing.y2 = y; }
    if (pointerLast) checkStrum(pointerLast.x, pointerLast.y, x, y);
    pointerLast = { x: x, y: y };
  }

  function onStageUp() {
    if (drawing && drawing.by === 'mouse') commitDraw();
    pointerLast = null;
  }

  function drawString(c, s) {
    const dx = s.bx - s.ax, dy = s.by - s.ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const amp = 16 * s.vib * s.vib + 2 * s.vib;
    const segs = 14;
    c.save();
    c.lineCap = 'round';
    c.beginPath();
    for (let k = 0; k <= segs; k++) {
      const u = k / segs;
      const off = amp * Math.sin(Math.PI * u) * Math.sin(s.phase + u * Math.PI * 2);
      const x = s.ax + dx * u + nx * off, y = s.ay + dy * u + ny * off;
      if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.strokeStyle = s.vib > 0.05 ? 'rgba(200,242,255,0.96)' : 'rgba(143,230,255,0.6)';
    c.lineWidth = s.vib > 0.05 ? 2.6 : 1.6;
    c.shadowColor = '#59c8ff';
    c.shadowBlur = s.vib > 0.05 ? 18 : 8;
    c.stroke();
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(185,228,255,0.8)';
    c.font = '600 11px ui-monospace, Menlo, Consolas, monospace';
    c.textAlign = 'center';
    c.fillText(s.name, s.ax + dx * 0.05, s.ay + dy * 0.05 - 9);
    c.restore();
  }

  function drawFx(dt) {
    if (!fx) return;
    if (!fxCtx) fxCtx = fx.getContext('2d');
    const c = fxCtx;
    if (!c) return;
    c.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
    c.clearRect(0, 0, fxW, fxH);
    if (musicOn) {
      for (let i = 0; i < strings.length; i++) {
        const s = strings[i];
        s.phase += dt * 30;
        s.vib *= Math.exp(-dt * 2.4);
        if (s.vib < 0.001) s.vib = 0;
        drawString(c, s);
      }
      if (drawing) {
        c.save();
        c.setLineDash([6, 6]);
        c.strokeStyle = 'rgba(170,230,255,0.8)';
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(drawing.x1, drawing.y1);
        c.lineTo(drawing.x2, drawing.y2);
        c.stroke();
        c.restore();
      }
    }
    if (handPos) {
      const pinch = typeof handPos.pinch === 'number' && handPos.pinch < PINCH_ON;
      c.save();
      c.strokeStyle = pinch ? '#ffd36b' : '#8fe6ff';
      c.fillStyle = pinch ? '#ffe9b0' : '#d9f5ff';
      c.shadowColor = pinch ? '#ffb84a' : '#59c8ff';
      c.shadowBlur = 16;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(handPos.x, handPos.y, pinch ? 10 : 20, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(handPos.x, handPos.y, 3.5, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Frame loop
  // ---------------------------------------------------------------------------
  function frame(ts) {
    if (!openFlag) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.002, (ts - lastT) / 1000));
    lastT = ts;
    const now = performance.now();
    const sw = root.clientWidth || 1, sh = root.clientHeight || 1;

    // Hand -> smooth pointer, pinch state machine, strumming.
    const hNow = handState && (handState.sim || now - handState.t < 650) ? handState : null;
    if (hNow) {
      if (!handPos) handPos = { x: hNow.x, y: hNow.y, pinch: hNow.pinch };
      const k = Math.min(1, dt * 26);
      handPos.x += (hNow.x - handPos.x) * k;
      handPos.y += (hNow.y - handPos.y) * k;
      handPos.pinch = hNow.pinch;
    } else {
      handPos = null;
    }
    const pinched = Boolean(hNow && handPos && typeof hNow.pinch === 'number' && hNow.pinch < PINCH_ON);
    if (pinched && handPos && hNow) {
      if (!wasPinched) onPinchStart(handPos.x, handPos.y, hNow);
      else onPinchMove(handPos.x, handPos.y, hNow);
    } else if (wasPinched) {
      onPinchEnd();
    }
    if (hNow && handPos && musicOn && !pinched) {
      if (handLast) checkStrum(handLast.x, handLast.y, handPos.x, handPos.y);
      handLast = { x: handPos.x, y: handPos.y };
    } else if (!hNow || pinched) {
      handLast = null;
    }
    wasPinched = pinched;

    // Panes: ease to the target, fly away when thrown.
    for (let i = panes.length - 1; i >= 0; i--) {
      const p = panes[i];
      if (p.throwing) {
        p.x += p.throwing.vx * dt;
        p.y += p.throwing.vy * dt;
        p.tx = p.x;
        p.ty = p.y;
        p.rot += p.throwing.rot * dt;
        p.alpha -= dt * 2.6;
        p.el.style.opacity = String(Math.max(0, p.alpha));
        if (p.alpha <= 0 || p.x < -p.w || p.x > sw + 40 || p.y < -(p.h || 100) - 40 || p.y > sh + 40) {
          removePane(p);
          continue;
        }
      } else {
        // Safety net: if a position ever goes bad, snap back to the last good target.
        if (!isFinite(p.tx)) p.tx = p.x;
        if (!isFinite(p.ty)) p.ty = p.y;
        if (!isFinite(p.x)) p.x = p.tx;
        if (!isFinite(p.y)) p.y = p.ty;
        const k = Math.min(1, dt * 20);
        p.x += (p.tx - p.x) * k;
        p.y += (p.ty - p.y) * k;
      }
      transformPane(p, sw, sh);
    }

    drawFx(dt);
  }

  // ---------------------------------------------------------------------------
  // Open / close
  // ---------------------------------------------------------------------------
  function resize() {
    if (!root) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = root.clientWidth || 1, h = root.clientHeight || 1;
    fxW = w; fxH = h; fxDpr = dpr;
    if (fx) {
      fx.width = Math.max(1, Math.round(w * dpr));
      fx.height = Math.max(1, Math.round(h * dpr));
    }
    for (let i = 0; i < panes.length; i++) {
      const p = panes[i];
      p.hDirty = true;
      if (p.throwing) continue;
      // A narrower window: shrink the pane to fit and keep it fully on screen.
      if (p.w > w - 12) {
        p.w = Math.max(180, w - 12);
        p.el.style.width = p.w + 'px';
        p.h = p.el.offsetHeight || p.h;
        p.hDirty = false;
      }
      p.tx = clamp(p.tx, 6, Math.max(6, w - p.w - 6));
      p.ty = clamp(p.ty, Math.max(6, topH() - 4), Math.max(60, h - 60));
    }
  }

  function resetSession() {
    for (let i = panes.length - 1; i >= 0; i--) removePane(panes[i]);
    panes = [];
    paneSeq = 0;
    zTop = 0;
    grab = null;
    drawing = null;
    pointerLast = null;
    handState = null;
    handPos = null;
    handLast = null;
    wasPinched = false;
    strings = [];
    tuneIdx = 0;
    musicOn = false;
    setPressed(musicBtn, false);
    if (root) root.classList.remove('music-on');
    if (bdInput) bdInput.value = '';
    stopMicState();
  }

  function openBoredom() {
    ensureDom();
    if (openFlag) return;
    if (window.JarvisHolo && typeof window.JarvisHolo.isOpen === 'function' && window.JarvisHolo.isOpen()) {
      try { window.JarvisHolo.close(); } catch (err) { /* ignore */ }
    }
    openFlag = true;
    root.hidden = false;
    root.classList.add('no-cam');
    root.classList.remove('music-on');
    camOn = false;
    resetSession();
    resize();
    window.addEventListener('resize', resize);
    addPane({ kind: 'welcome', title: 'Boredom mode', text: WELCOME, w: 380 });
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
    startCamera();
    if (window.innerWidth > 640 && bdInput) { try { bdInput.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
  }

  function closeBoredom() {
    if (!openFlag) {
      if (root) root.hidden = true;
      return;
    }
    openFlag = false;
    cancelAnimationFrame(raf);
    raf = 0;
    window.removeEventListener('resize', resize);
    stopMicState();
    if (window.JarvisHandTrack && typeof window.JarvisHandTrack.stop === 'function') {
      try { if (!window.JarvisHandTrack.isOn || window.JarvisHandTrack.isOn()) window.JarvisHandTrack.stop(); } catch (err) { /* ignore */ }
    }
    for (let i = panes.length - 1; i >= 0; i--) removePane(panes[i]);
    panes = [];
    grab = null;
    drawing = null;
    pointerLast = null;
    handState = null;
    handPos = null;
    handLast = null;
    wasPinched = false;
    strings = [];
    tuneIdx = 0;
    musicOn = false;
    camOn = false;
    if (actx) { try { actx.close(); } catch (err) { /* ignore */ } }
    actx = null;
    audio = null;
    if (bdVideo) {
      try { bdVideo.pause(); bdVideo.srcObject = null; } catch (err) { /* ignore */ }
    }
    if (root) {
      root.classList.remove('music-on');
      root.classList.add('no-cam');
      root.hidden = true;
    }
  }

  // ---------------------------------------------------------------------------
  // Public API (open / close from the home tab and voice; the rest helps tests)
  // ---------------------------------------------------------------------------
  window.JarvisBoredom = {
    open: openBoredom,
    close: closeBoredom,
    isOpen: function () { return openFlag; },
    // Ask a question as if it came from the box (used by tests and the console).
    ask: function (text) {
      if (!openFlag) return null;
      return sendAskText(text);
    },
    panes: function () {
      return panes.map(function (p) {
        return {
          id: p.id, kind: p.kind, title: p.title, x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.w),
          diagram: Boolean(p.diagramOpen), throwing: Boolean(p.throwing), text: String(p.text || '').slice(0, 160)
        };
      });
    },
    music: function (on) {
      if (!openFlag) return false;
      setMusic(typeof on === 'boolean' ? on : !musicOn);
      return musicOn;
    },
    isMusic: function () { return musicOn; },
    strings: function () {
      return strings.map(function (s) {
        return { i: s.i, name: s.name, ax: Math.round(s.ax), ay: Math.round(s.ay), bx: Math.round(s.bx), by: Math.round(s.by), vib: Number(s.vib.toFixed(2)) };
      });
    },
    // Feed a hand reading as if the camera gave it: { x, y, pinch, size, pts } (0..1 space).
    simulateHand: function (hand) {
      if (!openFlag) return false;
      if (!hand) { setHand(null); return true; }
      setHand({ found: true, x: hand.x, y: hand.y, pinch: hand.pinch, size: hand.size, pts: hand.pts, sim: true });
      return true;
    },
    audioState: function () { return actx ? actx.state : 'off'; }
  };
})();
