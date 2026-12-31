/*
 * J.A.R.V.I.S. hand control for the hologram viewer.
 * Follows one hand with the free MediaPipe Hand Landmarker, inside the browser.
 * The camera picture stays on the device: nothing is sent to the server.
 * The tracker library and the hand model load from free public sites on first use.
 * Needs the camera (https or localhost) and internet for the first load.
 */
(function () {
  'use strict';

  const VERSION = '1.5.0';
  const BUNDLE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + VERSION + '/vision_bundle.mjs';
  const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + VERSION + '/wasm';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  let stream = null, video = null, landmarker = null;
  let running = false, raf = 0, lastDetect = 0, lastVideoTime = -1, lastState = '';
  let onHand = null, onState = null;
  // When another part of the page owns the camera (camera projection), hand
  // tracking reuses that stream and leaves the camera and video alone on stop.
  let external = false, mirror = true, hintText = 'Move to turn · open fingers to zoom';
  const track = { seen: false, lastX: 0, lastY: 0 };

  function dist(a, b, aspect) {
    const dx = (a.x - b.x) * aspect, dy = a.y - b.y;
    return Math.hypot(dx, dy);
  }

  // Turn 21 hand points into one simple control value:
  //   x: 0..1 across the picture, mirrored so moving the hand right gives a bigger x
  //   y: 0..1 down the picture
  //   pinch: thumb tip to index tip, measured as a part of the palm size
  //   pts: all 21 hand points (wrist, knuckles, finger tips) in the same 0..1 space,
  //        so the arm suit can sit on the real hand and fingers
  //   angle: direction of the hand (wrist to middle knuckle), in radians
  // Open fingers give a big pinch value, pinched fingers a small one.
  function summarize(landmarks, aspect, mirrored) {
    if (!Array.isArray(landmarks) || landmarks.length < 21) return null;
    const palm = landmarks[9];
    const size = dist(landmarks[0], landmarks[9], aspect) || 0.001;
    const pinch = dist(landmarks[4], landmarks[8], aspect) / size;
    const m = mirrored !== false;
    const pts = new Array(21);
    for (let i = 0; i < 21; i++) {
      const p = landmarks[i];
      pts[i] = { x: m ? 1 - p.x : p.x, y: p.y };
    }
    const angle = Math.atan2((pts[9].y - pts[0].y), (pts[9].x - pts[0].x) * aspect);
    return { found: true, x: m ? 1 - palm.x : palm.x, y: palm.y, pinch: pinch, size: size, pts: pts, angle: angle };
  }

  // Apply one hand reading to the viewer state:
  //   move the hand: turn the model left/right and tilt it up/down
  //   open fingers: the model grows; pinch fingers: the model shrinks
  // A small dead zone stops a still hand from making the model drift.
  // The first reading after the hand appears only sets the start point.
  function step(view, hand) {
    if (!hand || !hand.found) { track.seen = false; return false; }
    if (!track.seen) {
      track.seen = true; track.lastX = hand.x; track.lastY = hand.y;
      return false;
    }
    const dx = hand.x - track.lastX, dy = hand.y - track.lastY;
    track.lastX = hand.x; track.lastY = hand.y;
    const dead = 0.005;
    if (Math.abs(dx) > dead) view.yaw += dx * 4.2;
    if (Math.abs(dy) > dead) view.pitch = Math.max(-0.6, Math.min(0.7, view.pitch + dy * 2.6));
    if (typeof hand.pinch === 'number') {
      const target = Math.max(0.6, Math.min(2.2, 0.6 + (hand.pinch - 0.1) * 1.8));
      if (Math.abs(target - view.zoom) > 0.02) view.zoom += (target - view.zoom) * 0.18;
    }
    return true;
  }

  function resetStep() {
    track.seen = false; track.lastX = 0; track.lastY = 0;
  }

  async function loadLandmarker() {
    if (landmarker) return landmarker;
    const mod = await import(BUNDLE);
    const files = await mod.FilesetResolver.forVisionTasks(WASM);
    try {
      landmarker = await mod.HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO', numHands: 1,
        minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5
      });
    } catch (gpuErr) {
      // Some phones and browsers cannot use the graphics card for this. The CPU way still works.
      landmarker = await mod.HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
        runningMode: 'VIDEO', numHands: 1,
        minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5
      });
    }
    return landmarker;
  }

  async function start(opts) {
    stop();
    video = opts && opts.video;
    onHand = opts && opts.onHand;
    onState = opts && opts.onState;
    external = Boolean(opts && opts.stream);
    mirror = !(opts && opts.mirror === false);
    hintText = (opts && opts.hint) || 'Move to turn · open fingers to zoom';
    lastState = '';
    const say = (text) => {
      if (text === lastState) return;
      lastState = text;
      try { if (typeof onState === 'function') onState(text); } catch { /* the viewer may be closed */ }
    };
    if (!video || !onHand) return { ok: false, error: 'Hand control is not ready.' };

    if (external) say('Loading the hand tracker…');
    else say('Starting the camera…');
    try {
      if (external) {
        stream = opts.stream;
      } else {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw Object.assign(new Error('no camera here'), { name: 'NotSupportedError' });
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false
        });
        if (!onHand) { // closed while the camera was opening
          stop();
          return { ok: false, error: '' };
        }
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        // Do not wait forever if the first picture is slow: the loop below starts
        // reading as soon as the video has a frame.
        try { await Promise.race([video.play(), new Promise((r) => setTimeout(r, 1500))]); } catch { /* the first picture still arrives */ }
        say('Loading the hand tracker…');
      }
      if (!onHand) { stop(); return { ok: false, error: '' }; }
      await loadLandmarker();
      if (!onHand) { stop(); return { ok: false, error: '' }; }
    } catch (err) {
      stop();
      const name = err && err.name;
      let msg = 'Hand control could not start. Check the camera and the internet, then try again.';
      if (name === 'NotAllowedError' || name === 'SecurityError') msg = 'Camera permission was denied. Allow the camera and press the button again.';
      else if (name === 'NotFoundError' || name === 'OverconstrainedError') msg = 'No camera was found for hand control.';
      else if (name === 'NotReadableError') msg = 'The camera is busy. Close the camera panel or another app, then try again.';
      else if (name === 'NotSupportedError') msg = 'This browser has no camera here. Hand control needs a camera and https.';
      return { ok: false, error: msg };
    }

    running = true;
    resetStep();
    lastVideoTime = -1;
    lastDetect = 0;
    say('Show your hand to the camera.');

    const loop = () => {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      if (now - lastDetect < 45) return; // about 22 checks a second is smooth and light
      if (!video || video.readyState < 2 || !video.videoWidth) return;
      if (video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;
      lastDetect = now;
      try {
        const res = landmarker.detectForVideo(video, now);
        const lm = res && res.landmarks && res.landmarks[0];
        if (lm) {
          const hand = summarize(lm, video.videoWidth / Math.max(1, video.videoHeight), mirror);
          say(hintText);
          if (hand) onHand(hand);
        } else {
          say('Show your hand to the camera.');
          resetStep();
          onHand(null);
        }
      } catch (err) {
        say('Hand tracking stopped. Press the button to try again.');
        stop();
      }
    };
    raf = requestAnimationFrame(loop);
    return { ok: true };
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    resetStep();
    lastVideoTime = -1;
    if (stream && !external) {
      try { stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    }
    stream = null;
    if (video && !external) {
      try { video.pause(); video.srcObject = null; } catch { /* ignore */ }
    }
    video = null;
    onHand = null;
    onState = null;
    external = false;
    mirror = true;
    hintText = 'Move to turn · open fingers to zoom';
    lastState = '';
  }

  window.JarvisHandTrack = {
    start: start,
    stop: stop,
    isOn: function () { return running; },
    // Pure helpers, used by the automated check.
    summarize: summarize,
    step: step,
    resetStep: resetStep
  };
})();
