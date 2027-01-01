/*
 * BORIS frontend logic.
 *   - boot sequence and live clock
 *   - microphone recording with silence detection (manual + optional hands-free "Boris" / "Computer" wake word)
 *   - chat streaming from the backend, sentence by sentence voice playback
 *   - timers, reminders, "open website" confirmation, settings and panels
 * No API key is present in this file. All service calls go to /api/* on the backend.
 */
(() => {
  'use strict';

  const C = window.JARVIS_CONFIG;
  const Overlay = window.JarvisOverlay;
  const UPGRADE_API = window.JarvisUpgrades || null;
  const SuitHelp = window.JarvisSuitHelp || null;

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------
  const $ = (sel, root = document) => root.querySelector(sel);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const loadJSON = (key, fallback) => {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
  };

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------
  const stage = $('#stage');
  const clockEl = $('#clock');
  const dateEl = $('#dateline');
  const statusEl = $('#status');
  const dotEl = $('#status-dot');
  const coreHit = $('#core-hit');
  const sidebar = $('#sidebar');
  const hfBadge = $('#hf-badge');
  const dock = $('#dock');
  const userCap = $('#user-caption');
  const asstCap = $('#assistant-caption');
  const soundHint = $('#sound-hint');
  const techEl = $('#tech-msg');
  const toast = $('#toast');
  const toastText = $('#toast-text');
  const toastClose = $('#toast-close');
  const bootCover = $('#boot-cover');
  const bootReadout = $('#boot-readout');
  const scanline = $('#scanline');

  const musicPlayerEl = $('#music-player');
  const musicCoverEl = $('#music-cover');
  const musicTitleEl = $('#music-title');
  const musicSubEl = $('#music-sub');
  const musicToggleBtn = $('#music-toggle');
  const musicPrevBtn = $('#music-prev');
  const musicNextBtn = $('#music-next');
  const musicStopBtn = $('#music-stop');
  const musicCloseBtn = $('#music-close');
  const musicNoteEl = $('#music-note');
  const musicSpotifyEl = $('#music-spotify');
  const appCardEl = $('#app-card');
  const appTitleEl = $('#app-title');
  const appFrameEl = $('#app-frame');
  const appOpenEl = $('#app-open');
  const appCloseBtn = $('#app-close');

  const panelTimers = $('#panel-timers');
  const panelHistory = $('#panel-history');
  const panelSettings = $('#panel-settings');
  const panelTasks = $('#panel-tasks');
  const panelVinted = $('#panel-vinted');
  const panelScan = $('#panel-scan');
  const scanTextEl = $('#scan-text');
  const scanRunBtn = $('#scan-run');
  const scanClearBtn = $('#scan-clear');
  const scanMsgEl = $('#scan-msg');
  const scanResults = $('#scan-results');
  const panelCamera = $('#panel-camera');
  const camVideo = $('#cam-video');
  const camPhoto = $('#cam-photo');
  const camPlaceholder = $('#cam-placeholder');
  const camStartBtn = $('#cam-start');
  const camStopBtn = $('#cam-stop');
  const camSnapBtn = $('#cam-snap');
  const camSaveBtn = $('#cam-save');
  const camAskBtn = $('#cam-ask');
  const camIdentifyBtn = $('#cam-identify');
  const camWatchBtn = $('#cam-watch');
  const camWatchMsg = $('#cam-watch-msg');
  const camQuestion = $('#cam-question');
  const camAnswer = $('#cam-answer');
  const camMsgEl = $('#cam-msg');
  const openCameraBtn = $('#open-camera');
  const camFile = $('#cam-file');
  const camPickBtn = $('#cam-pick');
  const panelClip = $('#panel-clip');
  const clipUrlEl = $('#clip-url');
  const clipFileEl = $('#clip-file');
  const clipPickBtn = $('#clip-pick');
  const clipFileName = $('#clip-file-name');
  const clipStartEl = $('#clip-start');
  const clipLenEl = $('#clip-len');
  const clipRunBtn = $('#clip-run');
  const clipSaveEl = $('#clip-save');
  const clipMsgEl = $('#clip-msg');
  const clipVideoEl = $('#clip-video');
  let clipFile = null;
  const camScanPartsBtn = $('#cam-scanparts');
  const panelMaker = $('#panel-maker');
  const mkIdea = $('#mk-idea');
  const mkNew = $('#mk-new');
  const mkProjects = $('#mk-projects');
  const mkProject = $('#mk-project');
  const mkName = $('#mk-name');
  const mkBrief = $('#mk-brief');
  const mkPlan = $('#mk-plan');
  const mkParts = $('#mk-parts');
  const mkChange = $('#mk-change');
  const mkPlanSend = $('#mk-plan-send');
  const mkCadPrompt = $('#mk-cad-prompt');
  const mkCadGo = $('#mk-cad-go');
  const mkSvgGo = $('#mk-svg-go');
  const mkCadList = $('#mk-cad-list');
  const mkDel = $('#mk-del');
  const mkPartName = $('#mk-part-name');
  const mkPartQty = $('#mk-part-qty');
  const mkPartAdd = $('#mk-part-add');
  const mkScan = $('#mk-scan');
  const mkInventory = $('#mk-inventory');
  const mkMsg = $('#mk-msg');
  const v3dEl = $('#viewer3d');
  const v3dTitle = $('#v3d-title');
  const v3dCanvas = $('#v3d-canvas');
  const v3dStl = $('#v3d-stl');
  const v3dReset = $('#v3d-reset');
  const v3dClose = $('#v3d-close');
  const v3dMsg = $('#v3d-msg');
  let clipObjectUrl = '';
  let clipBusyClient = false;
  const chatReplyBox = $('#chat-reply');
  const chatReplyText = $('#chat-reply-text');
  const chatReplyCopy = $('#chat-reply-copy');
  const chatReplyMsg = $('#chat-reply-msg');
  const snapStatusEl = $('#snap-status');
  const timersList = $('#timers-list');
  const historyList = $('#history-list');
  const tasksList = $('#tasks-list');
  const tasksFound = $('#tasks-found');
  const tasksMsg = $('#tasks-msg');
  const tasksScanBtn = $('#tasks-scan');
  const vintedScanBtn = $('#vinted-scan');
  const vintedOpenSettingsBtn = $('#vinted-open-settings');
  const vintedMsg = $('#vinted-msg');
  const vintedSold = $('#vinted-sold');
  const vintedBuying = $('#vinted-buying');
  const vintedKind = $('#vinted-kind');
  const vintedItemInput = $('#vinted-item');
  const vintedWhen = $('#vinted-when');
  const vintedAddBtn = $('#vinted-add');
  const svcStatus = $('#svc-status');

  const addressInput = $('#set-address');
  const volumeInput = $('#set-volume');
  const volumeOut = $('#set-volume-out');
  const muteInput = $('#set-mute');
  const voiceTestBtn = $('#voice-test');
  const sfxInput = $('#set-sfx');
  const handsFreeInput = $('#set-handsfree');
  const autoBriefInput = $('#set-autobrief');
  const briefStateEl = $('#brief-state');
  const briefGoogleBtn = $('#brief-google');
  const briefGoogleOffBtn = $('#brief-google-off');
  const briefMsgEl = $('#brief-msg');
  const briefRedirectRow = $('#brief-redirect-row');
  const briefRedirectEl = $('#brief-redirect');
  const briefCopyBtn = $('#brief-copy-redirect');
  const upgradesHint = $('#upgrades-hint');
  const combatInput = $('#set-combat');
  const combatBadge = $('#combat-badge');
  const themeSelect = $('#set-theme');
  const openComputerBtn = $('#open-computer');
  const deckEl = $('#deck');
  const deckOpenBtn = $('#deck-open');
  const openDeckBtn = $('#open-deck');
  const fullscreenBtn = $('#set-fullscreen');
  const installBtn = $('#install-app');
  const installStateEl = $('#install-state');
  const installMsgEl = $('#install-msg');
  const copyDeviceLinkBtn = $('#copy-device-link');
  let deferredInstall = null;
  const micSelect = $('#set-mic');
  const micStateEl = $('#mic-state');
  const micLiveBtn = $('#mic-live');
  const micSayBtn = $('#mic-say');
  const micReportBtn = $('#mic-report');
  const micMsgEl = $('#mic-msg');
  const micMeterFill = $('#mic-meter-fill');
  const deckGreetEl = $('#deck-greet');
  const deckDateEl = $('#deck-date');
  const deckStatusEl = $('#deck-status');
  const deckForm = $('#deck-form');
  const deckInput = $('#deck-input');
  const deckSuggestEl = $('#deck-suggest');
  const deckGridEl = $('#deck-grid');
  let deckTimer = 0;

  const panelComputer = $('#panel-computer');
  const deskStatusEl = $('#desk-status');
  const deskDotEl = $('#desk-dot');
  const deskCodeBtn = $('#desk-code-btn');
  const deskPairCodeEl = $('#desk-pair-code');
  const deskServerEl = $('#desk-server-url');
  const deskCopyServerBtn = $('#desk-copy-server');
  const deskServerNoteEl = $('#desk-server-note');
  let deskServerUrl = '';
  let deskCopyTimer = 0;
  let deskPollTimer = 0;

  const openDialog = $('#open-dialog');
  const openTitleEl = $('#open-title');
  const openLeadEl = $('#open-lead');
  const openAltEl = $('#open-alt');
  const openUrlEl = $('#open-url');
  const openLinkEl = $('#open-link');
  const openConfirmBtn = $('#open-confirm');
  const openCancelBtn = $('#open-cancel');

  const iconButtons = Array.from(document.querySelectorAll('.icon-hit'));

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  const STATUS_TEXT = { boot: 'Booting', idle: 'Online', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking', error: 'Attention' };
  let appState = 'boot';

  const SETTINGS_KEY = 'jarvis.settings.v1';
  // Wake-word mode (hands-free) is on from the start: say "Boris" or "Computer", then your request.
  // wakeV lets an older saved setting (where hands-free was off) switch to the new default once.
  const defaults = { address: 'sir', volume: 0.9, muted: false, sfx: true, handsFree: true, theme: 'orb', wakeV: 2, autoBrief: false, weatherCity: '', weatherUnit: 'c', combat: false, micId: '', meterDead: false };
  const storedSettings = loadJSON(SETTINGS_KEY, {});
  let settings = Object.assign({}, defaults, storedSettings);
  if (!(Number(storedSettings && storedSettings.wakeV) >= 2)) settings.handsFree = true;
  settings.wakeV = 2;
  settings.theme = settings.theme === 'photo' ? 'photo' : 'orb';
  settings.address = String(settings.address || 'sir').slice(0, 24);
  settings.volume = clamp(Number(settings.volume), 0, 1);
  if (!Number.isFinite(settings.volume)) settings.volume = 0.9;
  settings.muted = Boolean(settings.muted);
  settings.sfx = storedSettings.sfx !== false;
  settings.handsFree = Boolean(settings.handsFree) && Boolean(navigator.mediaDevices && window.MediaRecorder);
  settings.autoBrief = Boolean(settings.autoBrief);
  settings.combat = Boolean(settings.combat);
  settings.micId = String(settings.micId || '');
  settings.meterDead = Boolean(settings.meterDead);
  // Visual upgrades Boris added by voice (for example "add Christmas lights").
  settings.upgrades = Array.from(new Set((Array.isArray(settings.upgrades) ? settings.upgrades : []).filter((id) => UPGRADE_API && UPGRADE_API.find(id))));

  const title = () => (String(settings.address || '').trim() || 'sir');
  const addr = () => ', ' + title();

  // Movie-style lines: {a} becomes ", sir" (or the chosen form of address).
  // Each call picks one line at random, so Boris does not repeat himself.
  const jarvisPick = (lines) => lines[Math.floor(Math.random() * lines.length)];
  const jarvisLine = (...lines) => jarvisPick(lines).replace(/\{a\}/g, addr());

  // One shared conversation for every device: the phone and the computer talk to
  // the same Boris. The server keeps the last 20 messages under this key.
  const sessionId = 'jarvis-home';

  const messages = []; // local transcript for the Transcript panel
  let turnSeq = 0;
  let activeTurn = 0;
  let lastLink = ''; // the last web link Boris gave, so "open it" can open that link

  // Find the first web link in a reply, without trailing punctuation.
  function linkInText(text) {
    const m = String(text || '').match(/https?:\/\/[^\s<>"'`]+/i);
    if (!m) return '';
    return m[0].replace(/[.,;:!?)\]]+$/g, '').slice(0, 600);
  }

  function trackLink(text) {
    const found = linkInText(text);
    if (found) lastLink = found;
  }

  // Show a reply with its web links tappable (anchors) and the rest as plain text.
  function setRichText(el, text) {
    const raw = String(text || '');
    const re = /https?:\/\/[^\s<>"'`]+/gi;
    let last = 0;
    let m;
    let linked = false;
    const frag = document.createDocumentFragment();
    while ((m = re.exec(raw))) {
      const url = m[0].replace(/[.,;:!?)\]]+$/g, '');
      const tail = m[0].slice(url.length);
      if (!/^https?:\/\/[^\s]+$/i.test(url)) continue;
      if (m.index > last) frag.appendChild(document.createTextNode(raw.slice(last, m.index)));
      const a = document.createElement('a');
      a.href = url;
      a.textContent = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      frag.appendChild(a);
      if (tail) frag.appendChild(document.createTextNode(tail));
      last = m.index + m[0].length;
      linked = true;
    }
    if (!linked) { el.textContent = raw; return; }
    if (last < raw.length) frag.appendChild(document.createTextNode(raw.slice(last)));
    el.textContent = '';
    el.appendChild(frag);
  }
  let streamActive = false;
  let chatCtrl = null;
  let asrCtrl = null;
  let errorTimer = 0;
  let techTimer = 0;
  let toastTimer = 0;
  let hfTimer = 0;
  let audioUnlocked = false;
  let pendingGreeting = '';
  let awaitingCommand = false; // heard "Boris" alone: the next phrase is the request
  let convoAfterTurn = false; // the last request came by voice: allow a natural reply after the answer
  let followUpUntil = 0; // after a spoken answer, a quick reply needs no wake word until this time
  const CONVO_WINDOW_MS = 6000; // after a spoken answer, a quick reply gets one more listening turn (about 9 s) without the wake word
  let pendingWeatherCity = false; // Boris asked "Which city?": the next short reply is the city
  let pendingWeatherAt = 0;
  let hfNeedsTap = false; // phone blocked the microphone on load: try again after the first tap

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode */ }
  }

  // Some phones give a level of zero from the browser's sound meter even when you talk.
  // When a recording has words, remember it on this device: Boris then trusts recordings.
  function meterIsDead() { return Boolean(settings.meterDead || mic.meterDead); }
  function markMeterDead() {
    mic.meterDead = true;
    if (!settings.meterDead) { settings.meterDead = true; saveSettings(); }
  }

  // ---------------------------------------------------------------------------
  // Layout: the stage keeps the exact photo aspect ratio. Everything else is %.
  // ---------------------------------------------------------------------------
  function fitStage() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let w;
    let h;
    if (settings.theme === 'photo') {
      const aspect = C.image.width / C.image.height;
      w = vw;
      h = w / aspect;
      if (h > vh) { h = vh; w = h * aspect; }
      w = Math.max(240, Math.floor(w));
      h = Math.floor(w / aspect);
    } else {
      // The orb style fills the whole window, so it fits phones and wide screens.
      w = Math.max(240, Math.floor(vw));
      h = Math.max(240, Math.floor(vh));
    }
    stage.style.width = w + 'px';
    stage.style.height = h + 'px';
    stage.style.setProperty('--u', (w / 100) + 'px');
    if (Overlay && Overlay.resize) Overlay.resize();
    if (UPGRADE_API && UPGRADE_API.resize) UPGRADE_API.resize();
  }

  function applyArea(el, spec) {
    if (spec.left !== undefined) el.style.left = spec.left + '%';
    if (spec.top !== undefined) el.style.top = spec.top + '%';
    if (spec.right !== undefined) el.style.right = spec.right + '%';
    if (spec.bottom !== undefined) el.style.bottom = spec.bottom + '%';
    if (spec.width !== undefined) el.style.width = spec.width + '%';
    if (spec.height !== undefined) el.style.height = spec.height + '%';
  }

  function placeCircle(el, spec) {
    el.style.left = spec.cx + '%';
    el.style.top = spec.cy + '%';
    el.style.width = spec.d + '%';
    el.style.height = ((spec.d * C.image.width) / C.image.height) + '%';
  }

  function applyConfig() {
    // Clear positions from the other style first. The orb style uses plain CSS
    // (and works on any screen size); the photo style uses the photo percentages.
    const positioned = Array.from(document.querySelectorAll('[data-area], .panel'))
      .concat([coreHit, dotEl, sidebar]);
    for (const el of positioned) {
      for (const prop of ['left', 'top', 'right', 'bottom', 'width', 'height']) el.style[prop] = '';
    }
    if (settings.theme === 'photo') {
      document.querySelectorAll('[data-area]').forEach((el) => {
        const spec = C.areas[el.dataset.area];
        if (spec) applyArea(el, spec);
      });
      document.querySelectorAll('.panel').forEach((el) => applyArea(el, C.areas.panel));
      placeCircle(coreHit, C.circles.coreHit);
      placeCircle(dotEl, C.circles.statusDot);
    }
  }

  function applyTheme() {
    const orb = settings.theme !== 'photo';
    stage.classList.toggle('theme-orb', orb);
    stage.classList.toggle('theme-photo', !orb);
    document.body.classList.toggle('theme-orb-body', orb);
    if (themeSelect) themeSelect.value = orb ? 'orb' : 'photo';
    applyConfig();
    fitStage();
  }

  // ---------------------------------------------------------------------------
  // State, captions, transcript
  // ---------------------------------------------------------------------------
  function setState(next) {
    if (!STATUS_TEXT[next]) next = 'idle';
    const prev = appState;
    appState = next;
    // Quiet interface sounds (see sfx.js): wake blip, thinking tick, answer chime, alert.
    if (window.Sfx && prev !== next) {
      if (next === 'listening' && prev !== 'boot') Sfx.wake();
      else if (next === 'thinking') Sfx.thinking();
      else if (next === 'speaking' && prev !== 'speaking') Sfx.reply();
      else if (next === 'error') Sfx.alert();
    }
    stage.classList.remove('state-boot', 'state-idle', 'state-listening', 'state-thinking', 'state-speaking', 'state-error');
    stage.classList.add('state-' + next);
    Overlay.setState(next);
    statusEl.textContent = STATUS_TEXT[next];
    if (next !== 'listening') Overlay.setInputLevel(0);
  }

  function showUserCaption(text) {
    userCap.textContent = text || '';
  }

  function showAssistant(text, opts = {}) {
    setRichText(asstCap, text || '');
    asstCap.classList.toggle('placeholder', Boolean(opts.placeholder));
    asstCap.scrollTop = asstCap.scrollHeight;
  }

  function setAssistantCancelled() {
    showAssistant(`Cancelled${addr()}.`);
  }

  function pushMsg(role, text, tag) {
    messages.push({ role, text: String(text || ''), tag: String(tag || '') });
    if (messages.length > 80) messages.shift();
    if (role === 'assistant') trackLink(text);
    renderHistory();
  }

  // Pull the shared conversation from the server, so the phone shows what was said
  // on the computer and the computer shows what was said on the phone.
  async function syncSharedHistory() {
    if (streamActive) return;
    try {
      const res = await fetch('/api/history?sessionId=' + encodeURIComponent(sessionId), { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !Array.isArray(data.messages) || streamActive) return;
      messages.length = 0;
      lastLink = '';
      for (const m of data.messages.slice(-20)) {
        const rec = { role: m.role === 'user' ? 'user' : 'assistant', text: String(m.text || ''), tag: String(m.tag || '') };
        messages.push(rec);
        if (rec.role === 'assistant') trackLink(rec.text);
      }
      renderHistory();
    } catch { /* offline: keep the local transcript */ }
  }

  // Tell the server about a local answer, so the other device sees it too.
  function recordLocalTurn(userText, reply) {
    try {
      fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, messages: [{ role: 'user', text: userText }, { role: 'assistant', text: reply }] })
      }).catch(() => { /* ignore */ });
    } catch { /* ignore */ }
  }

  function renderHistory() {
    if (!historyList) return;
    historyList.textContent = '';
    if (!messages.length) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'No messages yet. Your conversation will appear here.';
      historyList.appendChild(p);
      return;
    }
    for (const m of messages) {
      const box = document.createElement('div');
      box.className = 'msg ' + m.role;
      const tag = document.createElement('span');
      tag.className = 'role';
      tag.textContent = m.tag ? m.tag : (m.role === 'user' ? 'YOU' : m.role === 'assistant' ? 'BORIS' : 'NOTICE');
      const p = document.createElement('p');
      setRichText(p, m.text);
      box.append(tag, p);
      historyList.appendChild(box);
    }
    historyList.scrollTop = historyList.scrollHeight;
  }

  // ---------------------------------------------------------------------------
  // Notices: technical message + toast
  // ---------------------------------------------------------------------------
  function note(technical) {
    if (!technical) return;
    techEl.textContent = String(technical);
    techEl.classList.add('show');
    clearTimeout(techTimer);
    techTimer = setTimeout(() => techEl.classList.remove('show'), 16000);
  }

  function showToast(text, ms = 0, kind = 'alert') {
    toastText.textContent = text;
    toast.classList.toggle('info', kind === 'info');
    toast.classList.add('show');
    clearTimeout(toastTimer);
    if (ms > 0) toastTimer = setTimeout(dismissToast, ms);
  }

  function dismissToast() {
    clearTimeout(toastTimer);
    toast.classList.remove('show');
  }

  function normalizeErr(err, fallbackLine) {
    if (err && err.technical) return { code: err.code || 'error', message: err.message || fallbackLine, technical: err.technical, retryAfter: Number(err.retryAfter) || 0 };
    return { code: (err && (err.code || err.name)) || 'error', message: fallbackLine, technical: (err && err.message) || String(err), retryAfter: 0 };
  }

  function pulseError() {
    setState('error');
    clearTimeout(errorTimer);
    errorTimer = setTimeout(() => {
      if (appState === 'error') {
        setState('idle');
        if (musicResumeAfter()) return;
        if (settings.handsFree) scheduleHF(500);
      }
    }, 1300);
  }

  function showFailure(err) {
    const e = err && err.technical ? err : normalizeErr(err, `Something went wrong${addr()}. Please try again.`);
    note(e.technical);
    showAssistant(e.message);
    pulseError();
  }

  async function readError(res, fallbackMessage) {
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    const e = (data && data.error) || {};
    return {
      code: e.code || 'http_' + res.status,
      message: e.message || fallbackMessage,
      technical: e.technical || ('Request failed with HTTP ' + res.status + '.'),
      retryAfter: Number(e.retryAfter) || 0
    };
  }

  // ---------------------------------------------------------------------------
  // Clock (device time)
  // ---------------------------------------------------------------------------
  function tickClock() {
    const d = new Date();
    clockEl.textContent = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    dateEl.textContent = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function nowText() {
    return new Date().toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  // ---------------------------------------------------------------------------
  // Audio output: Fish Audio clips (Web Audio) with browser voice fallback
  // ---------------------------------------------------------------------------
  let audioCtx = null;
  const out = {
    gain: null,
    analyser: null,
    source: null,
    item: null,
    queue: [],
    playing: false,
    gen: 0,
    clips: new Set(),
    fishBroken: false,
    fishBrokenUntil: 0,
    fallbackSpeaking: false,
    pausedForTap: false,
    browserUtterance: null
  };
  let preferredVoice;

  // Fish Audio is tried again after a short wait, so one bad clip never leaves
  // Boris on the computer voice for the rest of the session.
  function fishUsable() {
    if (!out.fishBroken) return true;
    if (out.fishBrokenUntil && Date.now() >= out.fishBrokenUntil) {
      out.fishBroken = false;
      out.fishBrokenUntil = 0;
      return true;
    }
    return false;
  }
  function markFishBroken(ms) {
    out.fishBroken = true;
    out.fishBrokenUntil = Date.now() + (ms || 25000);
  }

  // Text spoken aloud: drop marks, links and code fences so the voice stays smooth.
  function speechText(raw) {
    return String(raw || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/[*_#>|~]+/g, ' ')
      .replace(/^\s*[-\u2022]\s+/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Phones (iPhone, Android): play the voice straight from one audio element.
  // iPhone Safari stays silent when a Web Audio clip plays with the ring switch on
  // silent, and iPhone Safari often cannot play a clip that is still being made.
  // So on phones Boris loads the whole clip first, then plays it straight out.
  const directClips = (() => {
    try {
      const ua = navigator.userAgent || '';
      if (/Android|iPhone|iPad|iPod/i.test(ua)) return true;
      return Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    } catch { return false; }
  })();
  let directEl = null;
  function getDirectEl() {
    if (!directEl) {
      directEl = new Audio();
      directEl.preload = 'auto';
      try { directEl.setAttribute('playsinline', ''); } catch { /* ignore */ }
    }
    return directEl;
  }
  // iPhone lets a page play sound later only after an audio element played from a tap.
  // Play a tiny silent clip on the voice element inside the first tap.
  const SILENT_WAV = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
  function primeDirectAudio() {
    if (!directClips) return;
    const el = getDirectEl();
    if (el.dataset.primed || out.playing) return;
    try {
      el.dataset.primed = '1';
      el.src = SILENT_WAV;
      el.volume = 0.01;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => { try { delete el.dataset.primed; } catch { /* ignore */ } });
    } catch { try { delete el.dataset.primed; } catch { /* ignore */ } }
  }

  // Fish Audio clips are quiet (about -29 dB average). Boost the voice by 4.5x (about
  // +13 dB) so it is easy to hear on phone and computer. The computer adds a limiter;
  // phones boost the clip into a WAV file (boostedClip) at the same level.
  const VOICE_BOOST = 4.5;
  const outGain = () => (settings.muted ? 0 : clamp(Number(settings.volume), 0, 1) * VOICE_BOOST);

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('Web Audio API is not available in this browser.');
      audioCtx = new AC();
      out.gain = audioCtx.createGain();
      out.limiter = audioCtx.createDynamicsCompressor();
      try {
        out.limiter.threshold.value = -3;
        out.limiter.knee.value = 3;
        out.limiter.ratio.value = 12;
        out.limiter.attack.value = 0.002;
        out.limiter.release.value = 0.1;
      } catch { /* ignore */ }
      out.analyser = audioCtx.createAnalyser();
      out.analyser.fftSize = 512;
      out.analyser.smoothingTimeConstant = 0.72;
      out.gain.connect(out.limiter);
      out.limiter.connect(out.analyser);
      out.analyser.connect(audioCtx.destination);
      out.gain.gain.value = outGain();
      Overlay.attachOutput(out.analyser);
      // Chrome and Safari let the page play sound while it captures the microphone.
      // When capture starts the context leaves "suspended" by itself: catch that here.
      audioCtx.addEventListener('statechange', () => {
        if (audioCtx.state !== 'running') return;
        audioUnlocked = true;
        // On phones the greeting waits for a tap, so the first sound plays from the tap.
        if (pendingGreeting && !directClips) flushPendingGreeting();
      });
    }
    return audioCtx;
  }

  function applyGain() {
    if (out.gain && audioCtx) {
      try { out.gain.gain.setTargetAtTime(outGain(), audioCtx.currentTime, 0.02); } catch { out.gain.gain.value = outGain(); }
    }
    if (directEl) { try { directEl.volume = clamp(Number(settings.volume), 0, 1); } catch { /* ignore */ } }
    if (window.Sfx) Sfx.setVolume(settings.muted ? 0 : settings.volume);
    musicApplyVolume();
  }

  function markSpeaking(item) {
    if (item.gen !== out.gen) return;
    // Let the microphone go before Boris speaks. On iPhone an open microphone sends
    // the sound to the small earpiece and makes Boris very quiet.
    if (!rec.active && !ear.active) releaseMic();
    musicDuck(true);
    if (appState !== 'speaking') setState('speaking');
  }

  function stopSpeech() {
    out.gen++;
    for (const el of out.clips) {
      try { el.onended = null; el.onerror = null; el.pause(); el.removeAttribute('src'); el.load(); } catch { /* ignore */ }
    }
    out.clips.clear();
    out.queue.length = 0;
    const item = out.item;
    out.item = null;
    if (item && item.resolveStop) {
      const r = item.resolveStop;
      item.resolveStop = null;
      try { r(); } catch { /* ignore */ }
    }
    if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch { /* ignore */ } }
    out.fallbackSpeaking = false;
    out.browserUtterance = null;
    out.pausedForTap = false;
    Overlay.setFallbackSpeaking(false);
    musicDuck(false);
  }

  function enqueueSpeech(raw) {
    if (settings.muted) return;
    let t = speechText(raw);
    if (!t) return;
    const pieces = [];
    while (t.length > 380) {
      let cut = t.lastIndexOf(', ', 380);
      if (cut < 180) cut = t.lastIndexOf(' ', 380);
      if (cut < 180) cut = 380;
      pieces.push(t.slice(0, cut + 1).trim());
      t = t.slice(cut + 1).trim();
    }
    if (t) pieces.push(t);
    for (const piece of pieces) {
      const item = { text: piece, gen: out.gen, turn: activeTurn, cancelled: false, resolveStop: null, audio: null };
      out.queue.push(item);
      // Start loading the clip now, so the next sentence is ready before it is needed.
      if (fishUsable() && !directClips) { try { makeClip(item); } catch { /* the browser voice takes over when it plays */ } }
    }
    startQueue();
  }

  function startQueue() {
    if (out.playing || !out.queue.length || out.pausedForTap) return;
    out.playing = true;
    const gen = out.gen;
    (async () => {
      try {
        while (out.queue.length) {
          if (out.pausedForTap) break;
          const item = out.queue.shift();
          if (item.gen !== out.gen) { dropClip(item); continue; }
          out.item = item;
          await playClip(item);
          if (out.item === item) out.item = null;
        }
      } finally {
        out.playing = false;
        if (out.pausedForTap) { /* the browser blocked the sound: the next tap plays it */ }
        else if (out.queue.length) startQueue();
        else if (gen === out.gen) onSpeechDrained();
      }
    })();
  }

  function onSpeechDrained() {
    if (out.fallbackSpeaking) return;
    if (streamActive) return;
    finishTurn(activeTurn);
  }

  function finishTurn(turn) {
    if (turn !== activeTurn) return;
    if (appState !== 'speaking') return;
    goIdleAfterTurn();
  }

  function goIdleAfterTurn() {
    musicDuck(false);
    setState('idle');
    if (musicResumeAfter()) return;
    if (settings.handsFree) {
      // Talking to a person does not need their name every time: after a spoken
      // answer, listen for a quick follow-up for a few seconds without the wake word.
      if (convoAfterTurn && !awaitingCommand) {
        convoAfterTurn = false;
        followUpUntil = Date.now() + CONVO_WINDOW_MS;
      }
      scheduleHF(awaitingCommand || Date.now() < followUpUntil ? 400 : 500);
    } else {
      convoAfterTurn = false;
    }
  }

  function pickBrowserVoice() {
    if (!('speechSynthesis' in window)) return null;
    if (preferredVoice !== undefined) return preferredVoice;
    let voices = [];
    try { voices = window.speechSynthesis.getVoices() || []; } catch { voices = []; }
    preferredVoice = voices.find((v) => /en[-_]GB/i.test(v.lang) && /(daniel|male|george|arthur|ryan|oliver|thomas|christopher|guy)/i.test(v.name))
      || voices.find((v) => /^en/i.test(v.lang) && /(daniel|male|george|arthur|ryan|oliver|thomas|christopher|guy)/i.test(v.name))
      || voices.find((v) => /en[-_]GB/i.test(v.lang))
      || voices.find((v) => /^en/i.test(v.lang))
      || voices[0]
      || null;
    return preferredVoice;
  }

  function speakWithBrowser(item) {
    return new Promise((resolve) => {
      markSpeaking(item);
      if (!('speechSynthesis' in window) || settings.muted) { resolve(); return; }
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        out.fallbackSpeaking = false;
        if (out.browserUtterance === u) out.browserUtterance = null;
        Overlay.setFallbackSpeaking(false);
        item.resolveStop = null;
        resolve();
      };
      const u = new SpeechSynthesisUtterance(item.text);
      const voice = pickBrowserVoice();
      if (voice) u.voice = voice;
      u.lang = (voice && voice.lang) || 'en-GB';
      u.rate = 1.0;
      u.pitch = 0.95;
      u.volume = clamp(Number(settings.volume), 0, 1);
      u.onend = finish;
      u.onerror = finish;
      item.resolveStop = () => { try { window.speechSynthesis.cancel(); } catch { /* ignore */ } finish(); };
      out.fallbackSpeaking = true;
      out.browserUtterance = u;
      Overlay.setFallbackSpeaking(true);
      markSpeaking(item);
      setTimeout(() => {
        if (done) return;
        let speakingNow = false;
        try { speakingNow = window.speechSynthesis.speaking || window.speechSynthesis.pending; } catch { speakingNow = false; }
        if (!speakingNow) finish();
      }, Math.max(4500, item.text.length * 190 + 2500));
      const synth = window.speechSynthesis;
      const startSpeak = () => { if (!done) { try { synth.speak(u); } catch { finish(); } } };
      // Android and iPhone can drop a line when cancel() comes just before speak().
      let busy = false;
      try { busy = synth.speaking || synth.pending; } catch { busy = false; }
      if (busy) {
        try { synth.cancel(); } catch { /* ignore */ }
        setTimeout(startSpeak, 160);
      } else {
        startSpeak();
      }
    });
  }

  // One voice clip per sentence. The audio element asks /api/tts for the sentence as soon as it
  // is queued, and the server streams the speech, so sound starts before the clip is complete.
  // Each element is wired into the Web Audio graph for volume control and the waveform.
  function makeClip(item) {
    const el = new Audio();
    el.preload = 'auto';
    el.src = '/api/tts?text=' + encodeURIComponent(item.text);
    item.el = el;
    out.clips.add(el);
    try {
      const ctx = ensureAudio();
      const src = ctx.createMediaElementSource(el);
      src.connect(out.gain);
      item.elSrc = src;
    } catch { item.elSrc = null; }
    return el;
  }

  function dropClip(item) {
    const el = item && item.el;
    if (!el) return;
    item.el = null;
    try { el.onended = null; el.onerror = null; el.pause(); el.removeAttribute('src'); el.load(); } catch { /* ignore */ }
    out.clips.delete(el);
    if (item.elSrc) { try { item.elSrc.disconnect(); } catch { /* ignore */ } item.elSrc = null; }
  }

  // Encode mono float samples as a 16-bit WAV file.
  function encodeWavBlob(samples, sampleRate) {
    const len = samples.length;
    const buf = new ArrayBuffer(44 + len * 2);
    const dv = new DataView(buf);
    const text = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
    text(0, 'RIFF'); dv.setUint32(4, 36 + len * 2, true); text(8, 'WAVE');
    text(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sampleRate, true); dv.setUint32(28, sampleRate * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    text(36, 'data'); dv.setUint32(40, len * 2, true);
    let off = 44;
    for (let i = 0; i < len; i++) {
      let s = samples[i];
      if (s > 1) s = 1; else if (s < -1) s = -1;
      dv.setInt16(off, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
      off += 2;
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  // Phones: boost the voice clip into a WAV file with the offline audio renderer.
  // This only changes the data; the sound still plays straight from the audio element,
  // so iPhone plays it with the ring switch on silent. The peak is kept below full
  // scale so the louder clip never crackles. Returns null if the phone cannot do it.
  async function boostedClip(blob) {
    try {
      const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!AC) return null;
      const rate = 44100;
      const raw = blob.arrayBuffer ? await blob.arrayBuffer() : await new Response(blob).arrayBuffer();
      const dec = new AC(1, 1, rate);
      const decoded = await new Promise((resolve, reject) => {
        let p = null;
        try { p = dec.decodeAudioData(raw, resolve, reject); } catch (e) { reject(e); }
        if (p && typeof p.then === 'function') p.then(resolve, reject);
      });
      if (!decoded || !decoded.duration || !Number.isFinite(decoded.duration)) return null;
      const len = Math.max(1, Math.ceil(decoded.duration * rate));
      const ctx = new AC(1, len, rate);
      const src = ctx.createBufferSource();
      src.buffer = decoded;
      const gain = ctx.createGain();
      gain.gain.value = VOICE_BOOST;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);
      const rendered = await new Promise((resolve, reject) => {
        let p = null;
        try { p = ctx.startRendering(); } catch (e) { reject(e); }
        if (p && typeof p.then === 'function') p.then(resolve, reject);
        else ctx.oncomplete = (e) => resolve(e.renderedBuffer);
      });
      const data = rendered.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < data.length; i++) { const a = Math.abs(data[i]); if (a > peak) peak = a; }
      const scale = peak > 0.95 ? 0.95 / peak : 1;
      const samples = new Float32Array(data.length);
      for (let i = 0; i < data.length; i++) samples[i] = data[i] * scale;
      return encodeWavBlob(samples, rate);
    } catch { return null; }
  }

  // Phones: load the whole clip, then play it straight out of one audio element.
  async function phoneClip(item) {
    const el = getDirectEl();
    let url = '';
    let ctrl = null;
    let stopped = false;
    let stopNow = null;
    item.resolveStop = () => {
      stopped = true;
      try { ctrl && ctrl.abort(); } catch { /* ignore */ }
      try { el.pause(); } catch { /* ignore */ }
      if (stopNow) stopNow();
    };
    try {
      ctrl = new AbortController();
      const res = await fetch('/api/tts?text=' + encodeURIComponent(item.text), { signal: ctrl.signal, headers: { 'ngrok-skip-browser-warning': '1' } });
      if (!res.ok) {
        const err = await readError(res, 'Fish Audio is not available.');
        return { ok: false, err };
      }
      const blob = await res.blob();
      if (!blob || blob.size < 200) return { ok: false, err: null, technical: 'Fish Audio returned an empty audio body.' };
      if (stopped || item.gen !== out.gen) return { ok: true };
      const loud = await boostedClip(blob);
      if (stopped || item.gen !== out.gen) return { ok: true };
      url = URL.createObjectURL(loud || blob);
      el.onended = null;
      el.onerror = null;
      try { el.pause(); } catch { /* ignore */ }
      el.src = url;
      el.volume = clamp(Number(settings.volume), 0, 1);
      out.fallbackSpeaking = true;
      Overlay.setFallbackSpeaking(true);
      markSpeaking(item);
      const why = await new Promise((resolve) => {
        let done = false;
        const finish = (w) => {
          if (done) return;
          done = true;
          el.onended = null;
          el.onerror = null;
          stopNow = null;
          resolve(w);
        };
        stopNow = () => finish('');
        el.onended = () => finish('');
        el.onerror = () => finish('error');
        let p = null;
        try { p = el.play(); } catch { finish('error'); return; }
        if (p && typeof p.catch === 'function') p.catch((e) => finish((e && e.name === 'NotAllowedError') ? 'blocked' : 'error'));
      });
      out.fallbackSpeaking = false;
      Overlay.setFallbackSpeaking(false);
      if (why === 'blocked') return { ok: false, blocked: true };
      if (why === 'error') return { ok: false, err: null, technical: 'The phone could not play the Fish Audio clip.' };
      return { ok: true };
    } catch (e) {
      out.fallbackSpeaking = false;
      Overlay.setFallbackSpeaking(false);
      if (e && e.name === 'AbortError') return { ok: true };
      return { ok: false, err: null, technical: 'Voice request failed: ' + ((e && e.message) || 'network error') };
    } finally {
      item.resolveStop = null;
      if (url) { try { URL.revokeObjectURL(url); } catch { /* ignore */ } }
      try { ctrl && ctrl.abort(); } catch { /* ignore */ }
    }
  }

  async function playPhoneClip(item) {
    if (fishUsable()) {
      const r = await phoneClip(item);
      if (item.gen !== out.gen) return;
      if (r.ok) return;
      if (r.blocked) {
        // The browser wants a tap before it plays sound: keep the line for the next tap.
        out.pausedForTap = true;
        out.queue.unshift(item);
        musicDuck(false);
        setState('idle');
        return;
      }
      const err = r.err || null;
      markFishBroken(err && err.code === 'tts_not_configured' ? 300000 : 25000);
      if (err && err.code === 'tts_not_configured') showToast('Fish Audio keys are not set in .env yet. Using the browser voice instead.', 8000, 'info');
      else {
        note((err && err.technical) || r.technical || 'Voice request failed: could not play the Fish Audio clip.');
        showToast('The Fish Audio voice is not available. Using the browser voice instead.', 6000, 'info');
      }
      if (item.gen !== out.gen) return;
    }
    await speakWithBrowser(item);
  }

  // Second chance for the computer: download the whole clip and play it from a
  // fresh audio element. Some browsers fail a streaming media element but play
  // the same clip as a blob URL.
  async function playClipBlob(item) {
    const ctx = ensureAudio();
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* ignore */ } }
    const ctrl = new AbortController();
    let url = '';
    let el = null;
    let stopped = false;
    let finishPlay = null;
    item.resolveStop = () => {
      stopped = true;
      try { ctrl.abort(); } catch { /* ignore */ }
      if (finishPlay) finishPlay('stop');
      if (el) { try { el.pause(); } catch { /* ignore */ } }
    };
    try {
      const res = await fetch('/api/tts?text=' + encodeURIComponent(item.text), { signal: ctrl.signal, headers: { 'ngrok-skip-browser-warning': '1' } });
      if (!res.ok) { const err = await readError(res, 'Fish Audio is not available.'); return { ok: false, err }; }
      const blob = await res.blob();
      if (stopped || item.gen !== out.gen) return { ok: true };
      if (!blob || blob.size < 200) return { ok: false, technical: 'Fish Audio returned an empty audio body.' };
      url = URL.createObjectURL(blob);
      el = new Audio();
      el.preload = 'auto';
      try { el.setAttribute('playsinline', ''); } catch { /* ignore */ }
      el.src = url;
      try {
        const src = ctx.createMediaElementSource(el);
        src.connect(out.gain);
        item.el = el;
        item.elSrc = src;
        out.clips.add(el);
      } catch { /* the element can still play without the graph */ }
      out.fallbackSpeaking = false;
      Overlay.setFallbackSpeaking(false);
      markSpeaking(item);
      const why = await new Promise((resolve) => {
        let done = false;
        const fin = (w) => {
          if (done) return;
          done = true;
          el.onended = null;
          el.onerror = null;
          finishPlay = null;
          resolve(w);
        };
        finishPlay = fin;
        el.onended = () => fin('ended');
        el.onerror = () => fin('error');
        let p = null;
        try { p = el.play(); } catch { fin('error'); return; }
        if (p && typeof p.catch === 'function') p.catch((e) => fin(e && e.name === 'NotAllowedError' ? 'blocked' : 'error'));
      });
      if (why === 'blocked') return { ok: false, blocked: true };
      if (why === 'error') return { ok: false, technical: 'The browser could not play the Fish Audio clip.' };
      return { ok: true };
    } catch (e) {
      if (stopped || (e && e.name === 'AbortError')) return { ok: true };
      return { ok: false, technical: 'Voice request failed: ' + ((e && e.message) || 'network error') };
    } finally {
      item.resolveStop = null;
      if (item.el) dropClip(item);
      if (url) { try { URL.revokeObjectURL(url); } catch { /* ignore */ } }
      try { ctrl.abort(); } catch { /* ignore */ }
    }
  }

  async function playClip(item) {
    try {
      if (item.cancelled || item.gen !== out.gen) { dropClip(item); return; }
      if (directClips) { await playPhoneClip(item); return; }
      if (fishUsable()) {
        const el = item.el || makeClip(item);
        const ctx = ensureAudio();
        if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* ignore */ } }
        out.fallbackSpeaking = false;
        Overlay.setFallbackSpeaking(false);
        markSpeaking(item);
        const why = await new Promise((resolve) => {
          let done = false;
          const finish = (w) => {
            if (done) return;
            done = true;
            el.onended = null;
            el.onerror = null;
            item.resolveStop = null;
            resolve(w);
          };
          el.onended = () => finish('ended');
          el.onerror = () => finish('error');
          item.resolveStop = () => { try { el.pause(); } catch { /* ignore */ } finish('stop'); };
          let p = null;
          try { p = el.play(); } catch { finish('error'); return; }
          if (p && typeof p.catch === 'function') p.catch((e) => finish(e && e.name === 'NotAllowedError' ? 'blocked' : 'error'));
        });
        dropClip(item);
        if (why === 'blocked') {
          // The browser wants a tap before it plays sound: keep the line for the next tap.
          out.pausedForTap = true;
          out.queue.unshift(item);
          musicDuck(false);
          setState('idle');
          return;
        }
        if (why !== 'error') return;
        if (item.cancelled || item.gen !== out.gen) return;
        const r = await playClipBlob(item);
        if (item.cancelled || item.gen !== out.gen) return;
        if (r.ok) return;
        if (r.blocked) {
          out.pausedForTap = true;
          out.queue.unshift(item);
          musicDuck(false);
          setState('idle');
          return;
        }
        markFishBroken(r.err && r.err.code === 'tts_not_configured' ? 300000 : 25000);
        if (r.err && r.err.code === 'tts_not_configured') showToast('Fish Audio keys are not set in .env yet. Using the browser voice instead.', 8000, 'info');
        else { note((r.err && r.err.technical) || r.technical || 'Voice request failed: could not play the Fish Audio clip.'); showToast('The Fish Audio voice is not available. Using the browser voice instead.', 6000, 'info'); }
        await speakWithBrowser(item);
        return;
      }
      await speakWithBrowser(item);
    } catch (err) {
      if (item.cancelled || item.gen !== out.gen) return;
      dropClip(item);
      note('Voice playback failed: ' + ((err && err.message) || 'unknown error') + '. Using the browser voice.');
      markFishBroken(15000);
      await speakWithBrowser(item);
    }
  }

  function interruptAll() {
    stopSpeech();
    if (chatCtrl) { try { chatCtrl.abort(); } catch { /* ignore */ } chatCtrl = null; }
    if (asrCtrl) { try { asrCtrl.abort(); } catch { /* ignore */ } asrCtrl = null; }
    streamActive = false;
    activeTurn = ++turnSeq;
  }

  // Play the greeting once the sound is allowed (first click, or microphone capture).
  function flushPendingGreeting() {
    if (!pendingGreeting || settings.muted) { pendingGreeting = ''; return; }
    const idleOrQuietWake = appState === 'idle' || (appState === 'listening' && listeningActive() && !rec.heard);
    if (!idleOrQuietWake) return;
    const g = pendingGreeting;
    pendingGreeting = '';
    cancelHF();
    enqueueSpeech(g);
  }

  function unlockAudio() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    soundHint.classList.remove('show');
    try {
      const ctx = ensureAudio();
      if (ctx.state === 'suspended') ctx.resume().catch(() => { /* ignore */ });
    } catch { /* Web Audio missing: browser voice fallback still works */ }
    if (pendingGreeting && audioCtx && audioCtx.state === 'running') flushPendingGreeting();
    else if (pendingGreeting && appState === 'idle') flushPendingGreeting();
  }

  // ---------------------------------------------------------------------------
  // Microphone input and recording (manual + hands-free)
  // ---------------------------------------------------------------------------
  const mic = { stream: null, source: null, analyser: null, data: null, proc: null, zero: null, voiceCap: null, meterDead: false, meterTried: false, procLevel: 0, procAt: 0 };
  const rec = { active: false, snap: null, mode: 'manual', startedAt: 0, lastVoice: 0, heard: false, loop: 0, maxTimer: 0, cancelled: false, reason: '', autoResume: false, noise: 0.004, peak: 0 };
  // Free backup ears: the browser's built-in speech recognition (see startSrListening).
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const browserSttOk = Boolean(SpeechRec);
  let sr = null;
  let srBackupNoteShown = false;

  function listeningActive(mode) {
    if (rec.active && (!mode || rec.mode === mode)) return true;
    if (sr && (!mode || sr.mode === mode)) return true;
    return false;
  }

  async function ensureMic() {
    const ctx = ensureAudio();
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* ignore */ } }
    if (!mic.stream || !mic.stream.active) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const e = new Error('getUserMedia is not available in this browser. Use a secure context (http://localhost or https).');
        e.name = 'NotSupportedError';
        throw e;
      }
      const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
      if (settings.micId) audio.deviceId = { exact: settings.micId };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio });
      } catch (err) {
        const name = (err && err.name) || '';
        // The picked microphone is gone (unplugged, or Bluetooth off): use the default one.
        if (settings.micId && (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'NotReadableError' || name === 'TrackStartError')) {
          settings.micId = '';
          saveSettings();
          stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        } else {
          throw err;
        }
      }
      mic.stream = stream;
      if (micSelect) refreshMicList();
      mic.source = ctx.createMediaStreamSource(mic.stream);
      mic.analyser = ctx.createAnalyser();
      mic.analyser.fftSize = 1024;
      mic.analyser.smoothingTimeConstant = 0.55;
      mic.source.connect(mic.analyser);
      mic.data = new Float32Array(mic.analyser.fftSize);
      // Voice lock: collect the raw sound of the phrase while recording. Only a small
      // number list (see voicelock.js) is made from it; the sound itself is dropped.
      try {
        mic.zero = ctx.createGain();
        mic.zero.gain.value = 0;
        mic.proc = ctx.createScriptProcessor ? ctx.createScriptProcessor(2048, 1, 1) : null;
        if (mic.proc) {
          mic.proc.onaudioprocess = (ev) => {
            const ch = ev.inputBuffer.getChannelData(0);
            // Level from the raw samples too: on some phones the analyser reads zero
            // while the samples still hold your voice.
            let sum = 0;
            for (let i = 0; i < ch.length; i++) sum += ch[i] * ch[i];
            mic.procLevel = Math.sqrt(sum / ch.length);
            mic.procAt = performance.now();
            const cap = mic.voiceCap;
            if (!cap) return;
            if (cap.len + ch.length > cap.sampleRate * 25) return;
            cap.parts.push(new Float32Array(ch));
            cap.len += ch.length;
          };
          mic.source.connect(mic.proc);
          mic.proc.connect(mic.zero);
          mic.zero.connect(ctx.destination);
        }
      } catch { mic.proc = null; }
    }
    // While the microphone is live the browser allows sound; resume the context for it.
    try { if (ctx.state === 'suspended') ctx.resume().catch(() => { /* ignore */ }); } catch { /* ignore */ }
    return mic.stream;
  }

  function pickMime() {
    if (!window.MediaRecorder) return '';
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (const m of candidates) {
      try { if (MediaRecorder.isTypeSupported(m)) return m; } catch { /* ignore */ }
    }
    return '';
  }

  function micError(err, mode) {
    const name = (err && err.name) || '';
    const detail = (err && err.message) || '';
    let line = `I cannot use the microphone right now${addr()}.`;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      line = `Microphone access was denied${addr()}. Allow the microphone in your browser and try again.`;
      if (mode === 'handsFree' || mode === 'followUp') hfNeedsTap = true;
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      line = `I cannot find a microphone${addr()}. Connect one and try again.`;
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      line = `The microphone is busy in another app${addr()}. Close that app and try again.`;
    } else if (name === 'NotSupportedError') {
      line = `This browser cannot record audio${addr()}.`;
    }
    note('Microphone error: ' + (name || 'Error') + (detail ? ' — ' + detail : ''));
    showAssistant(line);
    clearTimeout(hfTimer);
    if (appState === 'listening' || appState === 'boot') setState('idle');
    pulseError();
  }

  // Groq free-plan limit: when the speech quota is used up, wait for the reset time.
  // The last recording is kept and answered by itself as soon as Groq can listen again.
  let sttCooldownUntil = 0;
  let sttRetryTimer = 0;
  let sttPending = null;
  let lastSttBackup = '';

  function sttWaitLeft() {
    return Math.max(0, Math.ceil((sttCooldownUntil - Date.now()) / 1000));
  }

  function startSttCooldown(seconds, done) {
    const waitSec = clamp(Math.round(seconds) || 1, 1, 3600);
    clearTimeout(sttRetryTimer);
    sttCooldownUntil = Date.now() + waitSec * 1000;
    sttRetryTimer = setTimeout(() => {
      sttRetryTimer = 0;
      sttCooldownUntil = 0;
      if (typeof done === 'function') done();
    }, waitSec * 1000);
  }

  // Wake word: the phrase starts with "Boris" or "Computer" (also the close spellings that
  // speech-to-text often returns). A few friendly words may come first: "OK Boris, ...", "Hey Computer, ...".
  // Close spellings that speech-to-text often returns for "Boris" and "Computer".
  const WAKE_WORD_SRC = "(?:jarvis|boris|borris|boriss|borice|borys|jervis|javis|jarvas|jarvez|jarves|jarvus|jarviss|charvis|garvis|computer|computor|computa|computah|compuder|komputer|komputor)(?:['\u2019]s)?";
  const WAKE_RE = new RegExp('^\\s*(?:(?:ok(?:ay)?|hey|hi|hello|yo|um|uh)[\\s,]+)*' + WAKE_WORD_SRC + '\\b[\\s,.:;!?-]*(.*)$', 'i');
  const isAuto = (mode) => mode === 'handsFree' || mode === 'followUp';

  // Which wake word the phrase started with: "Computer" or "Boris" (the default).
  function wakeName(text) {
    const m = String(text || '').match(new RegExp('^\\s*(?:(?:ok(?:ay)?|hey|hi|hello|yo|um|uh)[\\s,]+)*(' + WAKE_WORD_SRC + ')', 'i'));
    return m && /^(?:com|kom)/i.test(m[1]) ? 'Computer' : 'Boris';
  }

  // "Boris, set a timer" -> "set a timer". A phrase without the wake word stays as it is.
  function stripWake(text) {
    const m = String(text || '').match(WAKE_RE);
    return m ? (m[1] || '').trim() : String(text || '').trim();
  }

  // "stop" and "goodbye": stop listening and turn the wake word off until the user turns it on again.
  // These phrases work on their own, after "Boris", and as the request after "Yes, sir?".
  const SLEEP_RE = /^(?:(?:please\s+)?(?:stop(?:\s+(?:listening|it|talking|everything|now))*|be\s+quiet|quiet|silence|shut\s+up|good[\s-]?bye(?:\s+now)?|bye(?:[\s-]?bye)?|see\s+you|good\s+night|that(?:'| i)?s\s+all)|(?:ok(?:ay)?\s+|hey\s+)?(?:stop|good[\s-]?bye|bye))$/i;

  function isSleepPhrase(text) {
    let s = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
    if (!s) return false;
    s = stripWake(s).replace(/[.!?,;:]+$/g, '').replace(/^[\s,.!?]+/g, '').trim();
    s = s.replace(new RegExp('^' + WAKE_WORD_SRC + '\\b[\\s,]*', 'i'), '');
    s = s.replace(/\b(?:jarvis|boris|borris|boriss|borice|borys|jervis|javis|jarvas|jarvez|jarves|jarvus|jarviss|charvis|garvis|computer|computor|computa|computah|compuder|komputer|komputor|please|now)\b/g, ' ').replace(/\s+/g, ' ').trim();
    return SLEEP_RE.test(s);
  }

  // Let the microphone go: stops every audio track, so the browser's recording dot goes away.
  function releaseMic() {
    try { if (mic.stream) mic.stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    try { if (mic.source) mic.source.disconnect(); } catch { /* ignore */ }
    try { if (mic.proc) { mic.proc.onaudioprocess = null; mic.proc.disconnect(); } } catch { /* ignore */ }
    try { if (mic.zero) mic.zero.disconnect(); } catch { /* ignore */ }
    mic.stream = null;
    mic.source = null;
    mic.analyser = null;
    mic.data = null;
    mic.proc = null;
    mic.zero = null;
    mic.voiceCap = null;
    mic.procLevel = 0;
    mic.procAt = 0;
  }

  // Voice lock helpers: start collecting the sound of this phrase, and turn the
  // collected sound into a small number list when the recording stops.
  function startVoiceCapture() {
    mic.voiceCap = mic.proc ? { parts: [], len: 0, sampleRate: (audioCtx && audioCtx.sampleRate) || 48000 } : null;
  }

  function takeVoiceCapture() {
    const cap = mic.voiceCap;
    mic.voiceCap = null;
    if (!cap || !cap.len) return null;
    const VL = window.VoiceLock;
    if (!VL || typeof VL.extract !== 'function') return null;
    try {
      const all = new Float32Array(cap.len);
      let o = 0;
      for (const p of cap.parts) { all.set(p, o); o += p.length; }
      return VL.extract(all, cap.sampleRate);
    } catch { return null; }
  }

  // "stop" / "goodbye" heard: be quiet, turn the wake word off, release the microphone, and say so.
  function goQuiet(spoken) {
    const phrase = String(spoken || 'stop').trim() || 'stop';
    if (settings.handsFree) {
      settings.handsFree = false;
      saveSettings();
      syncSettingsUI();
      updateHFBadge();
    }
    stopHF();
    releaseMic();
    musicStop();
    interruptAll();
    Overlay.setInputLevel(0);
    const reply = `Very good${addr()}. I have stopped listening. Click the orb, press Space, or turn the wake word back on when you need me.`;
    pushMsg('user', phrase);
    pushMsg('assistant', reply);
    showUserCaption(phrase);
    showAssistant(reply);
    if (settings.muted) { setState('idle'); return; }
    setState('thinking');
    enqueueSpeech(reply);
  }

  // Short line while a slow request is on its way (the answer queues behind it).
  function thinkingAck(turn, done, ms = 1100) {
    if (settings.muted) return 0;
    return setTimeout(() => {
      if (turn !== activeTurn || done()) return;
      if (out.queue.length || out.playing) return;
      setState('thinking');
      enqueueSpeech(jarvisLine('One moment{a}.', 'Right away{a}.', 'Working on it{a}.', 'As you wish{a}.'));
    }, ms);
  }

  // Heard the wake word on its own ("Boris" or "Computer"): answer, then listen for the request.
  function ackWake(spoken) {
    awaitingCommand = true;
    convoAfterTurn = false;
    const word = wakeName(spoken);
    const reply = jarvisLine('Yes{a}?', 'Yes{a}?', 'At your service{a}.', 'Standing by{a}.');
    pushMsg('user', word);
    pushMsg('assistant', reply);
    showUserCaption(word);
    showAssistant(reply);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(reply);
  }

  function scheduleHF(delay = 400) {
    clearTimeout(hfTimer);
    if (!settings.handsFree) return;
    if (pinPromptOpen) return; // the PIN dialog is open: do not listen until it closes
    if (musicBlocksWake()) return; // a song is playing: the microphone stays off until it stops
    if (sttWaitLeft() > 0 && !browserSttOk) return; // no browser backup: the cooldown timer starts hands-free again when the limit clears
    hfTimer = setTimeout(() => {
      if (!settings.handsFree || appState !== 'idle' || listeningActive()) return;
      const quickReply = awaitingCommand || Date.now() < followUpUntil;
      if (!quickReply) followUpUntil = 0;
      startListening(quickReply ? 'followUp' : 'handsFree');
    }, delay);
  }

  function cancelHF() {
    clearTimeout(hfTimer);
    if (rec.active && isAuto(rec.mode)) stopListening('cancel', true);
    if (sr && isAuto(sr.mode)) stopSrListening('cancel', true);
  }

  function stopHF() {
    clearTimeout(hfTimer);
    awaitingCommand = false;
    convoAfterTurn = false;
    followUpUntil = 0;
    cancelHF();
  }

  async function startListening(mode = 'manual') {
    const auto = isAuto(mode);
    if (rec.active) {
      if (isAuto(rec.mode)) {
        if (auto) return;
        cancelHF();
      } else if (auto) {
        return;
      } else {
        return; // already recording manually
      }
    }
    if (sr) {
      if (isAuto(sr.mode)) {
        if (auto) return;
        cancelHF();
      } else if (auto) {
        return;
      } else {
        return; // already listening with the browser backup
      }
    }
    // Daily Groq listening limit is used up: use the browser's free speech recognition instead.
    if (sttWaitLeft() > 0 && browserSttOk) {
      startSrListening(mode);
      return;
    }
    if (!window.MediaRecorder) {
      micError({ name: 'NotSupportedError', message: 'MediaRecorder is not available in this browser.' }, mode);
      return;
    }
    clearTimeout(hfTimer);
    if (mode === 'manual') { musicPauseForTalk(); interruptAll(); }

    let stream;
    try {
      stream = await ensureMic();
    } catch (err) {
      if (mode === 'manual') interruptAll();
      micError(err, mode);
      return;
    }
    if (rec.active) return;
    if (auto && (!settings.handsFree || appState !== 'idle')) return;

    // Listening now reads the recording itself in short pieces. The browser's
    // sound meter is not used for speech, because some phones always read zero.
    rec.snap = null;
    rec.active = true;
    rec.mode = mode;
    rec.autoResume = auto;
    rec.cancelled = false;
    rec.reason = '';
    const now = performance.now();
    rec.startedAt = now;
    rec.lastVoice = now;
    rec.heard = false;
    rec.noise = 0.006;
    rec.peak = 0;

    ear.active = true;
    ear.run++;
    ear.wantStop = '';
    ear.mode = mode;
    ear.parts = [];
    ear.speech = false;
    ear.speechIdx = -1;
    ear.startedAt = now;
    ear.lastVoiceAt = 0;
    ear.noise = 0.004;
    ear.thresh = 0.006;
    ear.peak = 0;
    ear.bad = 0;
    ear.fallback = false;
    ear.lr = null;
    ear.rate = (audioCtx && audioCtx.sampleRate) || 48000;
    const run = ear.run;

    if (mode === 'manual') { showUserCaption(''); showAssistant('Listening…', { placeholder: true }); }
    setState('listening');
    const maxMs = mode === 'manual' ? 20000 : mode === 'followUp' ? 14000 : 9000;
    rec.maxTimer = setTimeout(() => { if (rec.active && ear.run === run) earWantStop('max'); }, maxMs);
    earLoop(run, mode);
  }

  // ---------------------------------------------------------------------------
  // Recording ears: find when speech starts and stops from the recording.
  // Each short piece is recorded with MediaRecorder and decoded. This works on
  // phones whose live sound meter stays at zero. The meter only moves the bar.
  // ---------------------------------------------------------------------------
  const ear = { active: false, run: 0, wantStop: '', mode: 'manual', parts: [], speech: false, speechIdx: -1, startedAt: 0, lastVoiceAt: 0, noise: 0.004, thresh: 0.006, peak: 0, bad: 0, rate: 48000, fallback: false, lr: null };
  const EAR_SEG_MS = 360;

  // A short technical note for the server log, so hearing problems on a phone can be checked.
  function phoneLog(line) {
    try {
      fetch('/api/client-log', { method: 'POST', headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' }, body: JSON.stringify({ line: String(line) }), keepalive: true }).catch(() => { /* ignore */ });
    } catch { /* ignore */ }
  }

  function recordSegment(stream, ms) {
    return new Promise((resolve) => {
      let mr;
      try {
        const mime = pickMime();
        try { mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined); }
        catch { mr = new MediaRecorder(stream); }
      } catch { resolve(null); return; }
      const chunks = [];
      let done = false;
      let timer = 0;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(new Blob(chunks, { type: (mr.mimeType || 'audio/webm').split(';')[0] }));
      };
      mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = finish;
      mr.onerror = finish;
      timer = setTimeout(() => { try { if (mr.state !== 'inactive') mr.stop(); else finish(); } catch { finish(); } }, ms);
      try { mr.start(); } catch { finish(); }
    });
  }

  async function decodeBlobSamples(blob) {
    try {
      if (!blob || blob.size < 80) return null;
      const ctx = ensureAudio();
      if (!ctx || !ctx.decodeAudioData) return null;
      // Some browsers (iPhone Safari) only read an ArrayBuffer, not a Blob.
      let ab;
      try { ab = await blob.arrayBuffer(); } catch { return null; }
      if (!ab || ab.byteLength < 80) return null;
      const buf = await new Promise((res, rej) => {
        try {
          const p = ctx.decodeAudioData(ab, res, rej);
          if (p && typeof p.then === 'function') p.then(res, rej);
        } catch (e) { rej(e); }
      });
      const d = buf.getChannelData(0);
      if (!d || !d.length) return null;
      return { data: new Float32Array(d), rate: buf.sampleRate || ctx.sampleRate || 48000 };
    } catch { return null; }
  }

  // One normal clip instead of short pieces. Used when the browser cannot decode
  // the short pieces (often iPhone Safari). Tap to stop, or it stops at 20 s.
  function earStartLong(run, mode) {
    const stream = mic.stream;
    if (!stream || !stream.active) { earFinish('nospeech'); return; }
    let mr;
    try {
      const mime = pickMime();
      try { mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined); }
      catch { mr = new MediaRecorder(stream); }
    } catch { earFinish('nospeech'); return; }
    const lr = { mr, chunks: [], mime: (mr.mimeType || 'audio/webm').split(';')[0], stopReason: '', cancelled: false };
    ear.fallback = true;
    ear.lr = lr;
    phoneLog('one-clip recording started (' + lr.mime + ', mode ' + mode + ')');
    mr.ondataavailable = (e) => { if (e.data && e.data.size) lr.chunks.push(e.data); };
    mr.onstop = () => {
      if (ear.lr !== lr) return;
      ear.lr = null;
      ear.fallback = false;
      if (!rec.active) return;
      const mode2 = ear.mode;
      const auto2 = isAuto(mode2);
      const reason = lr.stopReason || 'manual';
      const cancelled2 = lr.cancelled;
      rec.active = false;
      rec.reason = reason;
      clearTimeout(rec.maxTimer);
      ear.active = false;
      ear.run++;
      ear.wantStop = '';
      Overlay.setInputLevel(0);
      const size = lr.chunks.reduce((n, c) => n + c.size, 0);
      phoneLog('one-clip done ' + size + ' B (' + lr.mime + ', reason ' + reason + ', cancelled ' + cancelled2 + ')');
      onRecordStop({ mr: null, chunks: lr.chunks, mime: lr.mime, mode: mode2, done: false, reason, cancelled: cancelled2, autoResume: auto2 && settings.handsFree, stale: false, peak: 0, voice: null });
    };
    try { mr.start(400); } catch { ear.fallback = false; ear.lr = null; earFinish('nospeech'); }
  }

  function earLongStop(reason, cancelled) {
    const lr = ear.lr;
    if (!lr || !lr.mr || lr.stopReason) return;
    lr.stopReason = reason || 'manual';
    lr.cancelled = Boolean(cancelled);
    clearTimeout(rec.maxTimer);
    try { if (lr.mr.state !== 'inactive') lr.mr.stop(); } catch { /* ignore */ }
  }

  function encodeWav(samples, srcRate, dstRate = 16000) {
    const ratio = Math.max(1, srcRate / dstRate);
    const n = Math.max(1, Math.floor(samples.length / ratio));
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, dstRate, true); v.setUint32(28, dstRate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const p = i * ratio;
      const i0 = Math.floor(p);
      const i1 = Math.min(samples.length - 1, i0 + 1);
      const f = p - i0;
      const s = samples[i0] * (1 - f) + samples[i1] * f;
      const c = s > 1 ? 1 : s < -1 ? -1 : s;
      v.setInt16(44 + i * 2, c < 0 ? c * 0x8000 : c * 0x7FFF, true);
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  async function earLoop(run, mode) {
    const auto = isAuto(mode);
    while (ear.active && ear.run === run) {
      const stream = mic.stream;
      if (!stream || !stream.active) { earWantStop('nospeech'); return; }
      const blob = await recordSegment(stream, EAR_SEG_MS);
      if (!ear.active || ear.run !== run) return;
      const dec = await decodeBlobSamples(blob);
      if (!ear.active || ear.run !== run) return;
      const now = performance.now();
      let rms = 0;
      let peak = 0;
      if (dec && dec.data.length) {
        ear.bad = 0;
        const d = dec.data;
        let sum = 0;
        for (let i = 0; i < d.length; i++) {
          const v = d[i];
          sum += v * v;
          const a = v < 0 ? -v : v;
          if (a > peak) peak = a;
        }
        rms = Math.sqrt(sum / d.length);
        ear.parts.push({ s: d, rate: dec.rate, rms });
      } else {
        ear.bad++;
        if (ear.bad >= 1) {
          // This browser cannot read the short pieces. Record one normal clip instead.
          phoneLog('short piece decode failed x' + ear.bad + ' (' + (blob ? (blob.type || 'no type') + ' ' + blob.size + ' B' : 'no blob') + ')');
          if (auto) {
            ear.active = false;
            ear.run++;
            Overlay.setInputLevel(0);
            clearTimeout(rec.maxTimer);
            rec.active = false;
            if (appState === 'listening') setState('idle');
            setHandsFree(false);
            note('Hands-free cannot check the sound on this browser. Tap the orb and speak instead.');
            showToast('Hands-free is off. Tap the orb to talk instead.', 8000, 'info');
            return;
          }
          note('Recording one clip now. Tap the orb again when you finish talking.');
          earStartLong(run, mode);
          return;
        }
      }
      if (peak > ear.peak) ear.peak = peak;
      if (rms > rec.peak) rec.peak = rms;
      // Move the bar from the recording too (look only; speech is decided below).
      const lvl = clamp((rms - 0.003) / 0.08, 0, 1);
      Overlay.setInputLevel(auto ? lvl * 0.45 : lvl);
      if (ear.wantStop) { earFinish(ear.wantStop); return; }
      if (!ear.speech) ear.noise = ear.noise * 0.8 + rms * 0.2;
      ear.thresh = Math.max(0.004, Math.min(0.02, ear.noise * 2.5 + 0.001));
      const elapsed = now - ear.startedAt;
      if (!ear.speech) {
        if (rms > ear.thresh) {
          ear.speech = true;
          ear.speechIdx = ear.parts.length - 1;
          ear.lastVoiceAt = now;
          rec.heard = true;
          rec.lastVoice = now;
        } else if (auto && elapsed > (mode === 'followUp' ? 9000 : 7000)) {
          earFinish('nospeech');
          return;
        }
      } else if (rms > ear.thresh * 0.55) {
        ear.lastVoiceAt = now;
        rec.lastVoice = now;
      } else if (now - ear.lastVoiceAt >= (auto ? 250 : 560) && elapsed > 450) {
        earFinish('silence');
        return;
      }
    }
  }

  // Ask the ear loop to stop after the piece it is recording now (no word is cut).
  function earWantStop(reason) {
    if (!rec.active) return;
    if (ear.fallback) { earLongStop(reason || 'manual', false); return; }
    if (ear.wantStop) return;
    ear.wantStop = reason || 'manual';
  }

  // Build one WAV recording from the stored pieces and answer it like a normal turn.
  function earFinish(reason) {
    if (!rec.active) return;
    const mode = ear.mode;
    const auto = isAuto(mode);
    rec.active = false;
    rec.reason = reason;
    clearTimeout(rec.maxTimer);
    ear.active = false;
    ear.run++;
    ear.wantStop = '';
    Overlay.setInputLevel(0);

    const parts = ear.parts;
    const thresh = ear.thresh || 0.006;
    let from = 0;
    let to = parts.length;
    if (ear.speech && ear.speechIdx >= 0) {
      from = Math.max(0, ear.speechIdx - 1);
      let last = ear.speechIdx;
      for (let i = parts.length - 1; i >= ear.speechIdx; i--) { if (parts[i].rms > thresh * 0.4) { last = i; break; } }
      to = Math.min(parts.length, last + 1);
    }
    // Manual stop: if the check did not mark speech but the clip has clear sound,
    // still send the whole clip. Better to let the server listen than to say "nothing".
    let finalReason = reason;
    if (!ear.speech) {
      let sound = ear.peak > 0.05;
      for (let i = 0; !sound && i < parts.length; i++) { if (parts[i].rms > thresh * 0.6) sound = true; }
      if (mode === 'manual' && sound) { from = 0; to = parts.length; finalReason = 'manual'; }
      else finalReason = 'nospeech';
    }
    const use = parts.slice(from, Math.max(from, to));
    phoneLog('ear done mode=' + mode + ' reason=' + finalReason + ' speech=' + ear.speech + ' parts=' + parts.length + ' use=' + use.length + ' bad=' + ear.bad + ' peak=' + ear.peak.toFixed(3) + ' thresh=' + thresh.toFixed(3));

    if (!use.length || finalReason === 'nospeech') {
      onRecordStop({ mr: null, chunks: [], mime: 'audio/wav', mode, done: false, reason: finalReason, cancelled: false, autoResume: auto && settings.handsFree, stale: false, peak: ear.peak, voice: null });
      return;
    }
    const rate = use[0].rate || ear.rate || 48000;
    let total = 0;
    for (const p of use) total += p.s.length;
    const all = new Float32Array(total);
    let o = 0;
    for (const p of use) { all.set(p.s, o); o += p.s.length; }
    let voice = null;
    try { if (window.VoiceLock && VoiceLock.extract) voice = VoiceLock.extract(all, rate); } catch { voice = null; }
    const wav = encodeWav(all, rate, 16000);
    onRecordStop({ mr: null, chunks: [wav], mime: 'audio/wav', mode, done: false, reason: finalReason, cancelled: false, autoResume: auto && settings.handsFree, stale: false, peak: ear.peak, voice });
  }

  function stopListening(reason, cancelled = false) {
    if (!rec.active) return;
    if (ear.fallback) { earLongStop(reason || (cancelled ? 'cancel' : 'manual'), cancelled); return; }
    if (cancelled) {
      const mode = rec.mode;
      rec.active = false;
      rec.reason = reason;
      rec.cancelled = true;
      clearTimeout(rec.maxTimer);
      ear.active = false;
      ear.run++;
      ear.wantStop = '';
      ear.parts = [];
      Overlay.setInputLevel(0);
      onRecordStop({ mr: null, chunks: [], mime: 'audio/wav', mode, done: false, reason: reason || 'cancel', cancelled: true, autoResume: false, stale: false, peak: 0, voice: null });
      return;
    }
    earWantStop(reason);
  }

  // ---------------------------------------------------------------------------
  // Free backup ears: the browser's built-in speech recognition.
  // Used only while the Groq daily listening limit is used up (both Whisper
  // models), so Boris can still hear you. Chrome, Edge and Safari have it.
  // Firefox does not, so there Boris keeps the old wait-and-answer behaviour.
  // ---------------------------------------------------------------------------
  function startSrListening(mode = 'manual') {
    if (!SpeechRec) return false;
    const auto = isAuto(mode);
    if (auto && (!settings.handsFree || appState !== 'idle')) return false;
    if (sr) stopSrListening('restart', true);
    clearTimeout(hfTimer);
    if (mode === 'manual') { musicPauseForTalk(); interruptAll(); }

    let recog;
    try { recog = new SpeechRec(); } catch { return false; }
    const s = {
      recog, mode, finalText: '', interim: '', error: '', done: false, cancelled: false, reason: '',
      autoResume: auto && settings.handsFree, maxTimer: 0, endTimer: 0
    };
    try {
      recog.lang = navigator.language || 'en-GB';
      recog.continuous = false;
      recog.interimResults = true;
      recog.maxAlternatives = 1;
    } catch { /* keep the browser defaults */ }

    recog.onresult = (ev) => {
      if (sr !== s) return;
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        const t = (r[0] && r[0].transcript) || '';
        if (r.isFinal) s.finalText += t + ' ';
        else interim += t;
      }
      s.interim = interim;
      const shown = (s.finalText + ' ' + interim).replace(/\s+/g, ' ').trim();
      if (mode === 'manual' && shown) showUserCaption(shown);
    };
    recog.onerror = (ev) => {
      if (sr !== s) return;
      s.error = (ev && ev.error) || 'unknown';
    };
    recog.onend = () => {
      if (sr !== s) return;
      sr = null;
      finishSrTurn(s);
    };

    sr = s;
    try {
      recog.start();
    } catch {
      if (sr === s) sr = null;
      return false;
    }
    if (mode === 'manual') {
      showUserCaption('');
      showAssistant('Listening (browser backup)…', { placeholder: true });
    }
    setState('listening');
    s.maxTimer = setTimeout(() => { if (sr === s && !s.done) stopSrListening('max'); }, auto ? 9000 : 20000);
    return true;
  }

  function stopSrListening(reason, cancelled = false) {
    const s = sr;
    if (!s) return;
    if (cancelled) {
      sr = null;
      clearTimeout(s.maxTimer);
      clearTimeout(s.endTimer);
      s.cancelled = true;
      s.reason = reason || '';
      s.autoResume = false;
      try { s.recog.onresult = null; s.recog.onerror = null; s.recog.onend = null; s.recog.abort(); } catch { /* ignore */ }
      finishSrTurn(s);
      return;
    }
    s.reason = reason || '';
    clearTimeout(s.maxTimer);
    try { s.recog.stop(); } catch { /* ignore */ }
    clearTimeout(s.endTimer);
    s.endTimer = setTimeout(() => {
      if (sr !== s) return;
      sr = null;
      try { s.recog.abort(); } catch { /* ignore */ }
      finishSrTurn(s);
    }, 900);
  }

  // Called once when a browser recognition turn ends.
  function finishSrTurn(s) {
    if (s.done) return;
    s.done = true;
    clearTimeout(s.maxTimer);
    clearTimeout(s.endTimer);
    Overlay.setInputLevel(0);
    const text = s.finalText.trim() || s.interim.trim();
    if (appState === 'listening') setState('idle');

    if (s.cancelled) {
      if (s.mode === 'manual') { setAssistantCancelled(); musicResumeAfter(); }
      return;
    }

    const err = s.error;
    if (err && err !== 'no-speech' && err !== 'aborted') {
      let line = `The browser's free listening did not work${addr()}. Please try again.`;
      if (err === 'not-allowed' || err === 'service-not-allowed') line = `Microphone access was denied${addr()}. Allow the microphone in your browser and try again.`;
      else if (err === 'audio-capture') line = `I cannot find a microphone${addr()}. Connect one and try again.`;
      else if (err === 'network') line = `The browser's free listening service cannot be reached${addr()}. Check your internet connection.`;
      note('Browser speech recognition error: ' + err + '.');
      showAssistant(line);
      pulseError();
      return;
    }

    const spoken = err === 'aborted' ? '' : String(text || '').replace(/\s+/g, ' ').trim();

    if (isSleepPhrase(spoken)) { goQuiet(spoken); return; }

    if (s.mode === 'followUp') {
      if (!settings.handsFree) return;
      awaitingCommand = false;
      const request = stripWake(spoken);
      if (!request) { scheduleHF(250); return; }
      handleUserText(request, { viaVoice: true });
      return;
    }

    if (s.mode === 'handsFree') {
      if (!settings.handsFree) return;
      if (!spoken) { scheduleHF(250); return; }
      if (!WAKE_RE.test(spoken)) { scheduleHF(250); return; }
      const command = stripWake(spoken);
      if (!command) { ackWake(spoken); return; }
      handleUserText(command, { viaVoice: true });
      return;
    }

    if (!spoken) {
      const reply = `I did not hear anything${addr()}.`;
      showAssistant(reply);
      if (settings.muted) { goIdleAfterTurn(); return; }
      setState('thinking');
      enqueueSpeech(reply);
      return;
    }
    handleUserText(spoken, { viaVoice: true });
  }

  function toggleListen() {
    if (appState === 'boot') return;
    unlockAudio();
    if (rec.active && rec.mode === 'manual') { stopListening('manual'); return; }
    if (rec.active && isAuto(rec.mode)) cancelHF();
    if (sr && sr.mode === 'manual') { stopSrListening('manual'); return; }
    if (sr && isAuto(sr.mode)) cancelHF();
    if (sttWaitLeft() > 0 && !browserSttOk) {
      const reply = `I can listen again in ${humanDuration(sttWaitLeft() * 1000)}${addr()}. The daily listening limit is not clear yet.`;
      showAssistant(reply);
      pushMsg('assistant', reply);
      return;
    }
    startListening('manual');
  }

  // ---------------------------------------------------------------------------
  // Transcription (Groq via backend)
  // ---------------------------------------------------------------------------
  async function transcribe(blob) {
    if (asrCtrl) { try { asrCtrl.abort(); } catch { /* ignore */ } }
    const ctrl = new AbortController();
    asrCtrl = ctrl;
    try {
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': blob.type || 'audio/webm' },
        body: blob,
        signal: ctrl.signal
      });
      if (!res.ok) {
        const e = await readError(res, `I could not make out that recording${addr()}.`);
        throw e;
      }
      const data = await res.json();
      if (data && data.backup && data.model && lastSttBackup !== data.model) {
        lastSttBackup = data.model;
        note(`The main Groq listening model is at its limit. Using the free backup model (${data.model}).`);
      }
      return String((data && data.text) || '').trim();
    } finally {
      if (asrCtrl === ctrl) asrCtrl = null;
    }
  }

  async function onRecordStop(snap) {
    if (snap.done) return;
    snap.done = true;
    if (snap.stale) return;
    Overlay.setInputLevel(0);

    const blob = new Blob(snap.chunks, { type: (snap.mime || 'audio/webm').split(';')[0] });
    const snapVoice = snap.voice || null; // voice-lock numbers for this phrase (or null)
    const reason = snap.reason || '';
    const cancelled = Boolean(snap.cancelled);
    const autoResume = Boolean(snap.autoResume) && settings.handsFree;

    // ----- Wake word: transcribe every spoken phrase; reply after "Boris" or "Computer" -----
    // handsFree = listening for the wake word; followUp = the wake word was heard, now listening for the request.
    if (isAuto(snap.mode)) {
      if (appState === 'listening') setState('idle');
      // The recording itself was checked before we got here (see earLoop): sound
      // in it means speech. No sound meter is needed.
      if (cancelled || reason === 'nospeech' || blob.size < 500) {
        if (autoResume && !cancelled) scheduleHF(120);
        return;
      }
      try {
        const text = await transcribe(blob);
        if (!text) { if (autoResume) scheduleHF(120); return; }
        if (isSleepPhrase(text)) { goQuiet(text); return; }
        if (!settings.handsFree) return;
        if (snap.mode === 'followUp') {
          awaitingCommand = false;
          const request = stripWake(text);
          if (!request) { scheduleHF(250); return; }
          handleUserText(request, { viaVoice: true, voice: snapVoice });
          return;
        }
        if (!WAKE_RE.test(text)) { scheduleHF(250); return; }
        const command = stripWake(text);
        if (!command) { ackWake(text); return; }
        handleUserText(command, { viaVoice: true, voice: snapVoice });
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        awaitingCommand = false;
        const e = normalizeErr(err, `I could not make out that phrase${addr()}.`);
        if (e.code === 'rate_limit' && e.retryAfter > 0) {
          if (browserSttOk) {
            // Free backup: the browser's own speech recognition keeps hands-free on until the limit clears.
            startSttCooldown(e.retryAfter, () => {
              if (settings.handsFree) {
                showToast('The listening limit is clear. Hands-free is using Groq again.', 6000, 'info');
                scheduleHF(300);
              }
            });
            if (!srBackupNoteShown) {
              srBackupNoteShown = true;
              note(e.technical + " Using the browser's built-in speech recognition as the free backup.");
            }
            showToast("The Groq listening limit is used up. Hands-free is using the browser's free listening until it clears.", 8000, 'info');
            scheduleHF(300);
            return;
          }
          // Pause hands-free until the listening limit clears, then listen again.
          startSttCooldown(e.retryAfter, () => {
            if (settings.handsFree) {
              showToast('The listening limit is clear. Hands-free is listening again.', 6000, 'info');
              scheduleHF(300);
            }
          });
          showAssistant(e.message);
          pushMsg('note', e.message);
          note(e.technical);
          pulseError();
          return;
        }
        showFailure(e);
        syncSettingsUI();
        updateHFBadge();
        clearTimeout(hfTimer);
        if (settings.handsFree) scheduleHF(4000);
      }
      return;
    }

    // ----- Manual recording -----
    if (cancelled) {
      if (appState === 'listening') setState('idle');
      setAssistantCancelled();
      musicResumeAfter();
      return;
    }
    // The recording itself tells us if you spoke. The level meter is not used.
    if (reason === 'nospeech' || blob.size < 600) {
      const reply = `I did not hear anything${addr()}.`;
      pushMsg('note', 'No speech was found in the recording. Check that the browser has microphone access, that the right microphone is picked, and that a Bluetooth headset (if any) has a working microphone.');
      showAssistant(reply);
      if (settings.muted) { goIdleAfterTurn(); return; }
      setState('thinking');
      enqueueSpeech(reply);
      if (settings.handsFree) scheduleHF(300);
      return;
    }

    const turn = activeTurn;
    setState('thinking');
    showAssistant('…', { placeholder: true });
    try {
      const text = await transcribe(blob);
      if (turn !== activeTurn) return;
      if (!text) {
        const reply = `I did not catch that${addr()}.`;
        showAssistant(reply);
        if (settings.muted) { goIdleAfterTurn(); return; }
        enqueueSpeech(reply);
        return;
      }
      if (isSleepPhrase(text)) { goQuiet(text); return; }
      handleUserText(text, { viaVoice: true, voice: snapVoice });
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (turn !== activeTurn) return;
      const e = normalizeErr(err, `I could not make out that recording${addr()}.`);
      if (e.code === 'rate_limit' && e.retryAfter > 0) {
        startSttCooldown(e.retryAfter, retryPendingRecording);
        if (browserSttOk) {
          // Free backup: the browser's own speech recognition. No key and no Groq daily limit.
          sttPending = null;
          if (!srBackupNoteShown) {
            srBackupNoteShown = true;
            note(`${e.technical} Using the browser's built-in speech recognition as the free backup.`);
          }
          showToast("The Groq listening limit is used up. Boris is using the browser's free listening until it clears.", 7000, 'info');
          startSrListening('manual');
          return;
        }
        // Keep the recording. When Groq's listening limit clears, this turn finishes by itself.
        sttPending = { blob, voice: snapVoice };
        showUserCaption('(kept until I can listen again)');
        const line = `${e.message} I have kept your recording and will answer it then.`;
        showAssistant(line);
        pushMsg('note', line);
        note(e.technical);
        pulseError();
        return;
      }
      showFailure(e);
    }
  }

  // Runs when the listening limit clears: sends the kept recording, then answers it like a normal turn.
  async function retryPendingRecording() {
    const pending = sttPending;
    sttPending = null;
    if (!pending) {
      showToast('The listening limit is clear. You can talk again.', 6000, 'info');
      return;
    }
    interruptAll();
    const turn = activeTurn;
    setState('thinking');
    showAssistant('…', { placeholder: true });
    try {
      const text = await transcribe(pending.blob);
      if (turn !== activeTurn) return;
      if (!text) {
        const reply = `I did not catch that${addr()}.`;
        showAssistant(reply);
        if (settings.muted) { goIdleAfterTurn(); return; }
        enqueueSpeech(reply);
        return;
      }
      if (isSleepPhrase(text)) { goQuiet(text); return; }
      handleUserText(text, { viaVoice: true, voice: pending.voice || null });
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (turn !== activeTurn) return;
      const e = normalizeErr(err, `I could not make out that recording${addr()}.`);
      if (e.code === 'rate_limit' && e.retryAfter > 0) {
        sttPending = { blob: pending.blob };
        startSttCooldown(e.retryAfter, retryPendingRecording);
        const line = `${e.message} I still have your recording.`;
        showAssistant(line);
        pushMsg('note', line);
        note(e.technical);
        pulseError();
        return;
      }
      showFailure(e);
    }
  }

  // ---------------------------------------------------------------------------
  // Sentence splitting for low latency speech
  // ---------------------------------------------------------------------------
  const ABBREV = /^(?:mr|mrs|ms|dr|prof|st|vs|etc|sr|jr|approx|fig|no)$/i;

  function splitReadySentences(buf) {
    const sentences = [];
    let start = 0;
    for (let i = 0; i < buf.length; i++) {
      const ch = buf[i];
      if (ch !== '.' && ch !== '!' && ch !== '?' && ch !== '…') continue;
      let j = i;
      while (j + 1 < buf.length && /[.!?…"')\]]/.test(buf[j + 1])) j++;
      const next = buf[j + 1];
      if (next === undefined) break; // wait for more text
      if (!/\s/.test(next)) { i = j; continue; }
      if (ch === '.') {
        const before = buf.slice(start, i);
        const token = (before.match(/(\S+)$/) || ['', ''])[1];
        if (/[A-Za-z]\.[A-Za-z.]*\.$/.test(token + '.')) { i = j; continue; } // BORIS / e.g. / U.S.
        if (ABBREV.test(token)) { i = j; continue; }
        const after = buf.slice(j + 1).match(/^\s+(\S)/);
        if (/^[A-Z]$/.test(token) && after && /[A-Z]/.test(after[1])) { i = j; continue; } // initial like "F. Kennedy"
      }
      const sentence = buf.slice(start, j + 1).trim();
      if (sentence) sentences.push(sentence);
      start = j + 1;
      i = j;
    }
    return { sentences, rest: buf.slice(start) };
  }

  // ---------------------------------------------------------------------------
  // Voice lock: hold a spoken request from an unknown voice and ask for the PIN.
  // ---------------------------------------------------------------------------
  let pinPromptOpen = false;
  // The permission approval box uses the same pause as the PIN box.
  if (window.Permissions) Permissions.onDialogChange = (open) => { pinPromptOpen = Boolean(open); };

  async function voiceLockGate(text, info) {
    const VL = window.VoiceLock;
    if (!VL || typeof VL.check !== 'function' || typeof VL.askPin !== 'function') return true;
    let result = null;
    try { result = await VL.check(info && info.voice ? info.voice : null); } catch { result = null; }
    if (result && result.on === false) return true; // voice lock is off
    if (result && result.match) return true;        // it is your voice

    // A voice that is not yours raises the red alert at once (combat mode).
    const stranger = Boolean(result && result.on && !result.match);
    if (stranger) setCombat(true);

    awaitingCommand = false;
    cancelHF();
    clearTimeout(hfTimer);
    interruptAll();
    const lead = stranger
      ? `Red alert. I do not recognise that voice${addr()}. Enter my PIN to continue.`
      : result
        ? `I do not recognise that voice${addr()}. Enter my PIN to continue.`
        : `I could not check that voice${addr()}. Enter my PIN to continue.`;
    pushMsg('note', lead);
    showAssistant(lead);
    if (!settings.muted) { setState('thinking'); enqueueSpeech(lead); }

    pinPromptOpen = true;
    let answer = null;
    try { answer = await VL.askPin({ lead }); } catch { answer = null; }
    pinPromptOpen = false;

    if (answer && answer.ok) {
      awaitingCommand = false;
      if (stranger && settings.combat) setCombat(false); // your voice is confirmed: stand down
      await handleUserText(text, { viaVoice: false, voiceChecked: true });
      return false;
    }
    const reply = `I have dropped that request${addr()}.`;
    showAssistant(reply);
    pushMsg('assistant', reply);
    if (!settings.muted) { setState('thinking'); enqueueSpeech(reply); }
    else { goIdleAfterTurn(); }
    return false;
  }

  // Permissions: a request that would message someone, spend money, delete
  // files or push code. Nothing is connected for those yet, so it is stopped
  // here and logged. These four kinds always need your approval first.
  function blockedRiskyRequest(risk, text) {
    const lead = risk === 'money.spend'
      ? `Spending money always needs your approval${addr()}. I am not connected to any payment, so nothing was paid.`
      : risk === 'files.delete'
        ? `Deleting files always needs your approval${addr()}. I cannot delete files yet, so nothing was deleted.`
        : risk === 'code.push'
          ? `Pushing code always needs your approval${addr()}. I am not connected to a code repository, so nothing was pushed.`
          : `Messaging people always needs your approval${addr()}. I cannot send that message. For Snapchat, open web.snapchat.com on your computer or Chromebook with the helper, or pick a screenshot in the camera panel.`;
    if (window.Permissions && Permissions.blocked) Permissions.blocked(risk, text);
    pushMsg('note', lead);
    recordLocalTurn(text, lead);
    showAssistant(lead);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(lead);
  }

  // ---------------------------------------------------------------------------
  // User text -> local intents or AI chat
  // ---------------------------------------------------------------------------
  async function handleUserText(rawText, meta) {
    const info = meta || {};
    let text = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    if (text.length > 1000) text = text.slice(0, 1000);
    // Face ID lock: nothing works by voice while the lock screen is up.
    if (window.FaceId && FaceId.isLocked && FaceId.isLocked()) return;

    if (isSleepPhrase(text)) { goQuiet(text); return; }

    // Voice lock: a spoken request must come from your voice, or the PIN is asked.
    if (info.viaVoice && !info.voiceChecked) {
      const allowed = await voiceLockGate(text, info);
      if (!allowed) return;
    }

    awaitingCommand = false;
    convoAfterTurn = Boolean(info.viaVoice) && settings.handsFree;
    cancelHF();
    clearTimeout(hfTimer);
    interruptAll();
    const turn = activeTurn;
    dismissToast();
    const wasPendingCity = pendingWeatherCity && Date.now() - pendingWeatherAt < 90000;
    pendingWeatherCity = false;

    pushMsg('user', text);
    showUserCaption(text);

    // Skills: "learn how to …", "what skills do you know", "forget the … skill".
    // Checked before memory so "forget skill …" is not taken as a memory note.
    const skillIntent = parseSkills(text);
    if (skillIntent) { handleSkillsIntent(skillIntent, text); return; }

    // Long-term memory: "remember that …", "what do you remember", "forget …".
    const memIntent = parseMemory(text);
    if (memIntent) { handleMemory(memIntent); return; }

    // Combat mode: "combat mode", "battle stations", "stand down".
    const combatIntent = parseCombat(text);
    if (combatIntent) { handleCombatIntent(combatIntent, text); return; }

    // Self-upgrades: "add Christmas lights", "upgrade yourself", "remove snow".
    const upgradeIntent = parseUpgrade(text);
    if (upgradeIntent) { handleUpgrade(upgradeIntent); return; }

    // Local intents (timers, reminders, opening links, calling your phone, time and date)
    // are handled on the device.
    const intent = parseLocalIntent(text);
    if (intent) {
      if (intent.kind === 'open') { askOpen(intent); return; }
      if (intent.kind === 'desktop') { askDesktop(intent, text); return; }
      if (intent.kind === 'lock') { handleLockIntent(intent); return; }
      if (intent.kind === 'call') { callMyPhone(); return; }
      if (intent.kind === 'make-app' || intent.kind === 'list-apps') { handleAppIntent(intent); return; }
      if (intent.kind === 'projection') {
        // Projection: open the hologram and start the suit on your arm.
        if (!window.JarvisHolo) { localSay(turn, text, `I cannot start projection right now${addr()}.`); return; }
        openHoloView('iron-man', null, true, true);
        localSay(turn, text, `Projection${addr()}. Show your arm to the camera: the suit follows it.`);
        return;
      }
      if (intent.kind === 'projection-off') {
        const wasOn = Boolean(window.JarvisHolo && window.JarvisHolo.isArm && window.JarvisHolo.isArm());
        if (wasOn && window.JarvisHolo.arm) window.JarvisHolo.arm(false);
        localSay(turn, text, wasOn ? `Projection off${addr()}.` : `Projection is not on${addr()}.`);
        return;
      }
      if (intent.kind === 'boredom') {
        // Boredom mode: glass panes in the air, a live screen, and the hand guitar.
        if (!window.JarvisBoredom || !window.JarvisBoredom.open) { localSay(turn, text, `I cannot open boredom mode right now${addr()}.`); return; }
        window.JarvisBoredom.open();
        localSay(turn, text, `Boredom mode${addr()}. Move your hands in the air: grab a glass pane and ask me anything.`);
        return;
      }
      if (intent.kind === 'boredom-off') {
        const wasOn = Boolean(window.JarvisBoredom && window.JarvisBoredom.isOpen && window.JarvisBoredom.isOpen());
        if (wasOn && window.JarvisBoredom.close) window.JarvisBoredom.close();
        localSay(turn, text, wasOn ? `Boredom mode off${addr()}.` : `Boredom mode is not on${addr()}.`);
        return;
      }
      if (intent.kind === 'holo') {
        const info = window.JarvisHolo && window.JarvisHolo.heroInfo ? window.JarvisHolo.heroInfo(intent.holo) : null;
        const heroName = info && info.name ? info.name : 'the hologram';
        let suitName = '';
        if (intent.suit && window.JarvisHolo && window.JarvisHolo.suits) {
          const hit = window.JarvisHolo.suits(intent.holo).find((s) => s.id === intent.suit);
          if (hit) suitName = hit.name;
        }
        openHoloView(intent.holo, intent.part, false, false, intent.suit);
        localSay(turn, text, suitName ? `Bringing up ${heroName}, ${suitName}${addr()}.` : (intent.part ? `Bringing up ${heroName}: ${intent.part}${addr()}.` : `Bringing up ${heroName}${addr()}.`));
        return;
      }
      if (intent.kind === 'ar') {
        // Camera projection: show the design over the live camera, like VR.
        const holoOpen = Boolean(window.JarvisHolo && window.JarvisHolo.isOpen && window.JarvisHolo.isOpen());
        const info = window.JarvisHolo && window.JarvisHolo.heroInfo && intent.holo ? window.JarvisHolo.heroInfo(intent.holo) : null;
        const heroName = info && info.name ? info.name : (holoOpen ? 'the hologram' : 'Iron Man');
        // "put the suit on my arm", "add the suit to my arms", "suit up": arm sit mode.
        if (intent.arm) {
          if (holoOpen && !intent.holo) {
            if (window.JarvisHolo.arm) window.JarvisHolo.arm(true);
          } else {
            openHoloView(intent.holo || 'iron-man', intent.part, true, true, intent.suit);
          }
          localSay(turn, text, `Projection: putting ${heroName} on your arm${addr()}. Move your arm to move the suit.`);
          return;
        }
        if (holoOpen && !intent.holo && !intent.part) {
          if (window.JarvisHolo.project) window.JarvisHolo.project(true);
          localSay(turn, text, `Projecting the hologram on the camera${addr()}. Drag it onto your hand.`);
        } else {
          openHoloView(intent.holo || 'iron-man', intent.part, true, false, intent.suit);
          localSay(turn, text, `Projecting ${heroName} on the camera${addr()}. Drag it onto your hand.`);
        }
        return;
      }
      if (intent.kind === 'design') {
        // "design a new suit" / "design a new weapon": make it and open it in the hologram viewer.
        closePanels();
        hideAppCard();
        const d = window.JarvisHolo && window.JarvisHolo.design ? window.JarvisHolo.design(intent.designKind) : null;
        if (!d) { localSay(turn, text, `I could not make a new design right now${addr()}.`); return; }
        localSay(turn, text, `${d.kind === 'weapon' ? 'New weapon design' : 'New suit design'} ready${addr()}: ${d.name}. Say “project it on my hand” to show it on the camera.`);
        return;
      }
      if (String(intent.kind || '').startsWith('music-')) { handleMusicIntent(intent); return; }
      if (intent.kind === 'briefing') { handleBriefingIntent(intent, text); return; }
      if (intent.kind === 'commitments') { handleCommitmentsIntent(intent, text); return; }
      if (intent.kind === 'vinted') { handleVintedIntent(intent, text); return; }
      if (intent.kind === 'deck') { openDeck(); localSay(turn, text, `The command deck is open${addr()}.`); return; }
      if (intent.kind === 'weather') { handleWeatherIntent(intent, text); return; }
      if (intent.kind === 'hud-back') { hudBack(turn, text); return; }
      if (intent.kind === 'hud-home') { hudHome(turn, text); return; }
      if (intent.kind === 'hud-next') { hudStep(1, turn, text); return; }
      if (intent.kind === 'hud-prev') { hudStep(-1, turn, text); return; }
      if (intent.kind === 'fullscreen') { handleFullscreenIntent(intent, turn, text); return; }
      if (intent.kind === 'contract') { handleContractIntent(intent, text); return; }
      if (intent.kind === 'camera') { handleCameraIntent(intent, text); return; }
      if (intent.kind === 'clip') { handleClipIntent(intent, text); return; }
      if (intent.kind === 'maker') { handleMakerIntent(intent, text); return; }
      if (intent.kind === 'snapchat-reply') { handleSnapchatReplyIntent(text); return; }
      const reply = intent.reply;
      pushMsg('assistant', reply);
      recordLocalTurn(text, reply);
      showAssistant(reply);
      if (settings.muted) { goIdleAfterTurn(); return; }
      setState('thinking');
      enqueueSpeech(reply);
      return;
    }

    // Boris just asked which city: a short answer like "London" means the weather there.
    if (wasPendingCity && /^[a-z][a-z .'-]{1,40}$/i.test(text.replace(/[.?!]+$/g, '').trim())) {
      const cityText = text.replace(/[.?!]+$/g, '').trim();
      handleWeatherIntent({ city: cityText, when: 'today' }, text);
      return;
    }

    // Permissions: messaging people and spending money always need approval.
    // Nothing is connected for those yet, so the request is stopped and logged.
    const risk = window.Permissions && Permissions.riskOf ? Permissions.riskOf(text) : null;
    if (risk) { blockedRiskyRequest(risk, text); return; }

    // AI reply, streamed.
    showAssistant('…', { placeholder: true });
    setState('thinking');
    streamActive = true;
    chatCtrl = new AbortController();
    let full = '';
    let pending = '';
    const ackTimer = thinkingAck(turn, () => Boolean(full.trim()));

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, text, address: title(), now: nowText(), mode: settings.combat ? 'combat' : 'normal' }),
        signal: chatCtrl.signal
      });
      if (!res.ok || !res.body) {
        throw await readError(res, `I could not reach my reasoning engine${addr()}.`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (turn !== activeTurn) { try { reader.cancel(); } catch { /* ignore */ } return; }
        const chunk = decoder.decode(value, { stream: true });
        if (!chunk) continue;
        full += chunk;
        pending += chunk;
        showAssistant(full);
        if (!settings.muted) {
          const ready = splitReadySentences(pending);
          pending = ready.rest;
          for (const sentence of ready.sentences) enqueueSpeech(sentence);
        }
      }

      if (turn !== activeTurn) return;
      clearTimeout(ackTimer);
      pending += decoder.decode();
      const tail = pending.trim();
      const hadText = Boolean(full.trim());
      let reply = full.trim();
      if (!reply) { reply = `I have nothing to add to that${addr()}.`; showAssistant(reply); }
      if (!settings.muted) {
        if (tail) enqueueSpeech(tail);
        else if (!hadText) enqueueSpeech(reply);
      }
      pushMsg('assistant', reply);
      showAssistant(reply);
      streamActive = false;
      chatCtrl = null;
      if (turn !== activeTurn) return;

      if (settings.muted) {
        if (appState === 'thinking' || appState === 'speaking') goIdleAfterTurn();
        return;
      }
      if (!out.playing && !out.queue.length && (appState === 'thinking' || appState === 'speaking')) goIdleAfterTurn();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (turn !== activeTurn) return;
      streamActive = false;
      chatCtrl = null;
      const e = normalizeErr(err, `I cannot reach my reasoning engine at the moment${addr()}. Check that the server is running.`);
      showFailure(e);
      if (full.trim()) pushMsg('assistant', full.trim());
      pushMsg('note', e.message);
    } finally {
      clearTimeout(ackTimer);
    }
  }

  // ---------------------------------------------------------------------------
  // "Boris, call my phone" -> the server rings your phone. Twilio gives a
  // two-way talk in Boris's voice. Without Twilio it uses the free WakeCall
  // test call (a short fixed message, not Boris's voice).
  // ---------------------------------------------------------------------------
  async function callMyPhone() {
    const turn = activeTurn;
    let callVia = 'twilio';
    setState('thinking');
    showAssistant('…', { placeholder: true });
    try {
      const res = await fetch('/api/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      if (!res.ok) throw await readError(res, `I could not place the call${addr()}.`);
      let data = {};
      try { data = await res.json(); } catch { /* use the generic reply */ }
      callVia = data && data.via === 'wakecall' ? 'wakecall' : 'twilio';
    } catch (err) {
      if (turn !== activeTurn) return;
      const e = normalizeErr(err, `I could not place the call${addr()}.`);
      pushMsg('note', e.message);
      showFailure(e);
      return;
    }
    if (turn !== activeTurn) return;
    const reply = callVia === 'wakecall'
      ? `Calling your phone now${addr()}. This free test call plays a short WakeCall message, not my voice.`
      : `Calling your phone now${addr()}. Answer it, and speak with me.`;
    pushMsg('assistant', reply);
    showAssistant(reply);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(reply);
  }

  // ---------------------------------------------------------------------------
  // Long-term memory: "remember that …", "what do you remember", "forget …"
  // ---------------------------------------------------------------------------
  async function handleMemory(intent) {
    const turn = activeTurn;
    setState('thinking');
    showAssistant('…', { placeholder: true });
    let reply = '';
    const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    try {
      if (intent.kind === 'remember') {
        const res = await post('/api/memory', { text: intent.text });
        if (!res.ok) throw await readError(res, `I could not save that${addr()}.`);
        reply = `Very good${addr()}. I will remember that.`;
      } else if (intent.kind === 'recall') {
        const res = await fetch('/api/memory', { headers: { 'ngrok-skip-browser-warning': '1' } });
        if (!res.ok) throw await readError(res, `I could not read my notes${addr()}.`);
        const data = await res.json();
        const items = (data && Array.isArray(data.items) && data.items) || [];
        if (!items.length) reply = `I am not holding any notes for you at the moment${addr()}.`;
        else if (items.length === 1) reply = `You asked me to remember this${addr()}: ${items[0]}.`;
        else reply = `You asked me to remember ${items.length} things${addr()}: ${items.join('; ')}.`;
      } else if (intent.kind === 'clear') {
        const res = await post('/api/memory/forget', { text: '' });
        if (!res.ok) throw await readError(res, `I could not clear my notes${addr()}.`);
        const data = await res.json();
        reply = data && data.removed ? `Done${addr()}. My notes are cleared.` : `I had nothing to forget${addr()}.`;
      } else if (intent.kind === 'forget') {
        const res = await post('/api/memory/forget', { text: intent.text });
        if (!res.ok) throw await readError(res, `I could not change my notes${addr()}.`);
        const data = await res.json();
        reply = data && data.removed ? `Forgotten${addr()}.` : `I could not find that in my notes${addr()}.`;
      }
    } catch (err) {
      if (turn !== activeTurn) return;
      const e = normalizeErr(err, `I could not reach my notes${addr()}.`);
      pushMsg('note', e.message);
      showFailure(e);
      return;
    }
    if (turn !== activeTurn) return;
    pushMsg('assistant', reply);
    showAssistant(reply);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(reply);
  }

  // ---------------------------------------------------------------------------
  // Skills: Boris can learn any skill the user names. The server keeps the
  // skill cards in data/skills.json and sends them to the brain with every chat.
  // ---------------------------------------------------------------------------
  async function handleSkillsIntent(intent, said) {
    const turn = activeTurn;
    setState('thinking');
    showAssistant('…', { placeholder: true });
    let reply = '';
    const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    try {
      if (intent.kind === 'learn-skill') {
        if (!intent.description) {
          reply = `I am ready to learn${addr()}. Tell me what to learn, like “learn how to fold a paper plane” or “learn to tell pirate jokes”.`;
        } else {
          const res = await post('/api/skills/learn', { description: intent.description });
          if (!res.ok) throw await readError(res, `I could not learn that${addr()}.`);
          const data = await res.json();
          const s = data && data.skill;
          const name = s ? s.name : 'new skill';
          const steps = s && Array.isArray(s.steps) ? s.steps : [];
          const again = data && data.replaced ? ' I knew that one before, so I updated it.' : '';
          reply = data && data.drafted
            ? `Learned${addr()}. New skill: ${name}.${again} It has ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}. Ask me to use it any time, or say “forget the ${name} skill” to drop it.`
            : `Saved${addr()}. I wrote down “${name}” in your words. Ask me to use it any time.`;
        }
      } else if (intent.kind === 'list-skills') {
        const res = await fetch('/api/skills', { headers: { 'ngrok-skip-browser-warning': '1' } });
        if (!res.ok) throw await readError(res, `I could not read my skills${addr()}.`);
        const data = await res.json();
        const list = (data && Array.isArray(data.skills) && data.skills) || [];
        if (!list.length) reply = `I have not learned any skills yet${addr()}. Say “learn how to …” and I will learn it.`;
        else reply = `I know ${list.length} ${list.length === 1 ? 'skill' : 'skills'}${addr()}: ${list.slice(0, 12).map((s) => s.name).join(', ')}${list.length > 12 ? ', and more' : ''}.`;
      } else if (intent.kind === 'forget-skill') {
        const res = await post('/api/skills/remove', { name: intent.name });
        if (!res.ok) throw await readError(res, `I could not change my skills${addr()}.`);
        const data = await res.json();
        reply = data && data.removed ? `Forgotten${addr()}. I no longer know that skill.` : `I could not find a skill called ${intent.name}${addr()}.`;
      } else if (intent.kind === 'clear-skills') {
        const res = await post('/api/skills/clear', {});
        if (!res.ok) throw await readError(res, `I could not clear my skills${addr()}.`);
        const data = await res.json();
        reply = data && data.removed ? `Done${addr()}. All my learned skills are gone.` : `I had no learned skills to forget${addr()}.`;
      }
    } catch (err) {
      if (turn !== activeTurn) return;
      const e = normalizeErr(err, `I could not reach my skills${addr()}.`);
      pushMsg('note', e.message);
      showFailure(e);
      return;
    }
    if (turn !== activeTurn) return;
    localSay(turn, said, reply);
  }

  // ---------------------------------------------------------------------------
  // App maker: builds a small app on the server, shows it in the card and tries
  // to open it in a new tab. The server only accepts the fixed kinds above.
  // ---------------------------------------------------------------------------
  async function handleAppIntent(intent) {
    const turn = activeTurn;
    setState('thinking');
    showAssistant('…', { placeholder: true });
    let reply = '';
    let app = null;
    let approval = '';
    try {
      if (intent.kind === 'list-apps') {
        const res = await fetch('/api/apps', { headers: { 'ngrok-skip-browser-warning': '1' } });
        if (!res.ok) throw await readError(res, `I could not read my app list${addr()}.`);
        const data = await res.json();
        const apps = (data && Array.isArray(data.apps) && data.apps) || [];
        if (!apps.length) reply = `I have not made any apps yet${addr()}. Say “make me a notes app”, for example.`;
        else reply = `I have made ${apps.length} ${apps.length === 1 ? 'app' : 'apps'}${addr()}: ${apps.slice(0, 8).map((a) => a.title).join(', ')}${apps.length > 8 ? ', and more' : ''}.`;
      } else {
        // Permissions: making an app writes code, so it always needs your approval.
        const custom = intent.appKind === 'custom';
        const game = custom && Boolean(intent.game);
        const hitKind = APP_KIND_WORDS.find((it) => it.kind === intent.appKind);
        const appWord = hitKind ? hitKind.words[0] : String(intent.appKind || 'small');
        const idea = String(intent.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 160);
        if (window.Permissions && Permissions.guard) {
          const ask = `Making ${game ? 'a game' : 'an app'} writes code${addr()}. Please approve it on the screen first.`;
          pushMsg('note', ask);
          showAssistant(ask);
          if (!settings.muted) { setState('thinking'); enqueueSpeech(ask); }
          const verdict = await Permissions.guard('code.write', {
            summary: custom ? (game ? 'Write a new game: ' : 'Write a new app: ') + idea.slice(0, 70) : 'Make a ' + appWord + ' app',
            lines: custom
              ? [
                  (game ? 'Write a new game for your idea: “' : 'Write a new app for your idea: “') + idea + '”.',
                  game
                    ? 'Boris writes the game code with his brain and saves it in his apps folder. The game runs offline in your browser, with keys on a computer and buttons on a phone.'
                    : 'Boris writes the code with his brain and saves it in his apps folder. The app runs offline in your browser.'
                ]
              : [
                  'Make a new ' + appWord + ' app from a ready-made template.',
                  'Boris writes the app code and saves it in its apps folder.'
                ]
          });
          if (turn !== activeTurn) return;
          if (!verdict.ok) {
            const dropped = verdict.message ? verdict.message : `I dropped that${addr()}.`;
            pushMsg('assistant', dropped);
            showAssistant(dropped);
            if (settings.muted) { goIdleAfterTurn(); return; }
            setState('thinking');
            enqueueSpeech(dropped);
            return;
          }
          approval = verdict.token || '';
          showAssistant(custom ? (game ? 'Writing the game code…' : 'Writing the code…') : '…', { placeholder: true });
        }
        const res = await fetch(custom ? '/api/apps/code' : '/api/apps/make', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(custom ? { prompt: idea, approval } : { kind: intent.appKind, approval })
        });
        if (!res.ok) throw await readError(res, `I could not make that ${game ? 'game' : 'app'}${addr()}.`);
        const data = await res.json();
        app = data && data.app;
        if (!app) throw new Error('The server did not send the new app back.');
        reply = custom
          ? (game
              ? `I made your ${app.title} game${addr()}. It is in the card on your screen. Press Open in new tab to play it.`
              : `I wrote your ${app.title} app${addr()}. It is in the card on your screen. Press Open in new tab to use it.`)
          : `Your ${app.title} app is ready${addr()}. It is in the card on your screen. Press Open in new tab to use it.`;
        if (intent.extraKinds && intent.extraKinds.length) {
          const names = intent.extraKinds.map((k) => {
            const hit = APP_KIND_WORDS.find((it) => it.kind === k);
            return hit ? hit.kind : k;
          });
          reply += ` When you are ready, ask me for the ${names.join(' and the ')} too.`;
        }
      }
    } catch (err) {
      if (turn !== activeTurn) return;
      const e = normalizeErr(err, `I could not make that app${addr()}.`);
      pushMsg('note', e.message);
      showFailure(e);
      return;
    }
    if (turn !== activeTurn) return;
    if (app) {
      showAppCard(app);
      // The tab may be blocked because no button was pressed. The card stays, so you can open it.
      let opened = null;
      try { opened = window.open(app.url, '_blank'); if (opened) opened.opener = null; } catch { opened = null; }
      if (opened) {
        reply = app.kind === 'custom'
          ? (intent.game
              ? `I made your ${app.title} game${addr()}. I opened it in a new tab.`
              : `I wrote your ${app.title} app${addr()}. I opened it in a new tab.`)
          : `Your ${app.title} app is ready${addr()}. I opened it in a new tab.`;
      }
    }
    pushMsg('assistant', reply);
    showAssistant(reply);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(reply);
  }

  // ---------------------------------------------------------------------------
  // Music: "play <song>" -> YouTube search -> on-screen player
  // Songs play from YouTube inside the Boris screen, with no keys or accounts.
  // The wake word pauses while a song plays, so the microphone does not hear
  // the music. Press Space or click the orb to talk during a song.
  // ---------------------------------------------------------------------------
  const MUSIC = {
    player: null, apiLoading: null, ready: false,
    results: [], index: 0, videoId: '', title: '', author: '',
    playing: false, paused: false, ended: false, wantPlay: false, failedTries: 0,
    resumeAfter: false, ducked: false, needsTap: false, message: '',
    autoplayTimer: 0, seq: 0, isVideo: false, source: 'youtube'
  };

  // Read a video id from a YouTube link (youtu.be/ID, youtube.com/watch?v=ID, /shorts/ID).
  function parseYouTubeLink(text) {
    const m = String(text || '').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s]*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/i);
    return m ? m[1] : '';
  }

  function musicBlocksWake() { return Boolean(MUSIC.playing); }

  function musicVolume() {
    const base = clamp(Number(settings.volume), 0, 1) * 0.7;
    return clamp(Math.round(base * (MUSIC.ducked ? 0.15 : 1) * 100), 0, 100);
  }

  function musicApplyVolume() {
    if (!MUSIC.player || !MUSIC.ready) return;
    try { MUSIC.player.setVolume(musicVolume()); } catch { /* ignore */ }
  }

  // Lower the song while Boris speaks, then bring it back.
  function musicDuck(on) {
    on = Boolean(on);
    if (MUSIC.ducked === on) return;
    MUSIC.ducked = on;
    musicApplyVolume();
    if (!on && MUSIC.wantPlay && !MUSIC.needsTap) {
      const s = musicState();
      if (s !== 1 && s !== 3) musicStartAutoplayWatch();
    }
  }

  function cleanSongTitle(raw) {
    let t = String(raw || '').replace(/\s+/g, ' ').trim();
    t = t.replace(/\s*[\(\[【][^\)\]】]{0,80}?(?:official|lyric|lyrics|audio|video|visualizer|music video|hd|4k|remaster\w*|explicit|clean|colou?r coded|m\/v)[^\)\]】]{0,30}?[\)\]】]/gi, ' ');
    t = t.replace(/\s*[-–—|]\s*(?:official\s+)?(?:music\s+)?(?:video|lyric\s+video|lyrics?|audio|visualizer)\s*$/i, ' ');
    t = t.replace(/\s+/g, ' ').replace(/[\s\-–—|:,]+$/, '').trim();
    return t || String(raw || '').trim();
  }

  function cleanArtist(raw) {
    return String(raw || '').replace(/\s*-\s*Topic$/i, '').replace(/\s+/g, ' ').trim();
  }

  // Load the YouTube IFrame API only when the first song is played.
  function loadYouTubeApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (MUSIC.apiLoading) return MUSIC.apiLoading;
    MUSIC.apiLoading = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try { if (typeof prev === 'function') prev(); } catch { /* ignore */ }
        resolve();
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => reject(new Error('The YouTube player script could not be loaded.'));
      document.head.appendChild(s);
      setTimeout(() => {
        if (window.YT && window.YT.Player) resolve();
        else reject(new Error('The YouTube player script took too long to load.'));
      }, 12000);
    }).catch((err) => {
      MUSIC.apiLoading = null;
      throw err;
    });
    return MUSIC.apiLoading;
  }

  async function ensureMusicPlayer() {
    musicPlayerEl.hidden = false;
    if (MUSIC.player && MUSIC.ready) return MUSIC.player;
    await loadYouTubeApi();
    if (!MUSIC.player) {
      await new Promise((resolve, reject) => {
        let done = false;
        const finish = (err) => {
          if (done) return;
          done = true;
          if (err) reject(err);
          else resolve();
        };
        try {
          MUSIC.player = new window.YT.Player('music-yt', {
            width: '100%',
            height: '100%',
            playerVars: {
              autoplay: 0, controls: 0, playsinline: 1, rel: 0, modestbranding: 1,
              iv_load_policy: 3, disablekb: 1, fs: 0, enablejsapi: 1, origin: window.location.origin
            },
            events: {
              onReady: () => { MUSIC.ready = true; musicApplyVolume(); finish(); },
              onStateChange: onMusicState,
              onError: onMusicError
            }
          });
        } catch (err) {
          finish(err);
          return;
        }
        setTimeout(() => finish(MUSIC.ready ? null : new Error('The YouTube player did not become ready.')), 10000);
      });
    } else {
      // The player was made before, but its ready event has not fired yet.
      await new Promise((resolve, reject) => {
        let waited = 0;
        const t = setInterval(() => {
          waited += 150;
          if (MUSIC.ready) { clearInterval(t); resolve(); }
          else if (waited >= 10000) { clearInterval(t); reject(new Error('The YouTube player did not become ready.')); }
        }, 150);
      });
    }
    return MUSIC.player;
  }

  function musicState() {
    try { return MUSIC.player && MUSIC.ready ? MUSIC.player.getPlayerState() : -1; } catch { return -1; }
  }

  function musicShowCover(on) {
    MUSIC.needsTap = Boolean(on);
    if (musicCoverEl) musicCoverEl.classList.toggle('show', MUSIC.needsTap);
  }

  // Spotify songs play in Spotify's own box inside the player. It has no pause
  // control for the page, so pause or talk clears the box, and resume loads the
  // same track again.
  function musicSpotifyLoad(id) {
    if (!musicSpotifyEl) return;
    musicSpotifyEl.hidden = false;
    musicSpotifyEl.src = 'https://open.spotify.com/embed/track/' + encodeURIComponent(String(id || '')) + '?utm_source=generator&theme=0';
  }

  function musicSpotifyClear() {
    if (!musicSpotifyEl) return;
    musicSpotifyEl.hidden = true;
    try { musicSpotifyEl.src = 'about:blank'; } catch { /* ignore */ }
  }

  function musicUpdateNote() {
    if (!musicNoteEl) return;
    let text = '';
    if (MUSIC.source === 'spotify') {
      text = MUSIC.playing
        ? 'Press play in the Spotify box. The wake word pauses while it is open; say “stop the music” to stop.'
        : (MUSIC.message || 'Say “resume” to open the Spotify box again.');
    }
    else if (MUSIC.needsTap) text = 'Press Play to start the sound.';
    else if (MUSIC.playing && settings.handsFree) text = 'Wake word is paused while the song plays. Press Space or click the orb to talk.';
    else if (MUSIC.playing) text = 'Press Space or click the orb to talk to Boris.';
    else if (MUSIC.message) text = MUSIC.message;
    musicNoteEl.textContent = text;
  }

  function musicUpdateUI() {
    if (!musicPlayerEl) return;
    if (musicTitleEl) musicTitleEl.textContent = MUSIC.title || '—';
    if (musicSubEl) musicSubEl.textContent = cleanArtist(MUSIC.author);
    if (musicToggleBtn) {
      const canPause = MUSIC.playing && !MUSIC.needsTap;
      musicToggleBtn.textContent = canPause ? 'Pause' : MUSIC.ended ? 'Replay' : 'Play';
      musicToggleBtn.setAttribute('aria-label', canPause ? 'Pause the song' : MUSIC.ended ? 'Play the song again' : 'Play the song');
    }
    const has = MUSIC.results.length > 0;
    if (musicPrevBtn) musicPrevBtn.disabled = !has;
    if (musicNextBtn) musicNextBtn.disabled = !has;
    musicUpdateNote();
  }

  function musicSyncWake() {
    updateHFBadge();
    musicUpdateNote();
  }

  // Some browsers wait for a click before they let sound start. If the song has not
  // started a few seconds after the voice command, show a Play button over the video.
  function musicStartAutoplayWatch() {
    clearTimeout(MUSIC.autoplayTimer);
    MUSIC.autoplayTimer = setTimeout(() => {
      if (!MUSIC.player || !MUSIC.ready || !MUSIC.wantPlay) return;
      if (MUSIC.ducked) { musicStartAutoplayWatch(); return; }
      const s = musicState();
      if (s === 1 || s === 3) return;
      MUSIC.playing = true;
      musicShowCover(true);
      musicUpdateUI();
      musicSyncWake();
    }, 4500);
  }

  async function musicPlayAt(index, opts = {}) {
    const item = MUSIC.results[index];
    if (!item) return false;
    if (opts.fresh) MUSIC.failedTries = 0;
    const seq = ++MUSIC.seq;
    cancelHF();
    MUSIC.index = index;
    MUSIC.videoId = item.id;
    MUSIC.title = item.title || '';
    MUSIC.author = item.author || '';
    MUSIC.ended = false;
    MUSIC.paused = false;
    MUSIC.message = '';
    MUSIC.resumeAfter = false;
    MUSIC.wantPlay = true;
    MUSIC.playing = true;
    musicShowCover(false);
    musicPlayerEl.hidden = false;
    musicPlayerEl.classList.toggle('video-mode', Boolean(MUSIC.isVideo));
    if (MUSIC.source === 'spotify') {
      // Spotify plays in its own box: no YouTube player is needed.
      musicPlayerEl.classList.add('spotify-mode');
      clearTimeout(MUSIC.autoplayTimer);
      musicSpotifyLoad(item.id);
      musicUpdateUI();
      musicSyncWake();
      return true;
    }
    musicPlayerEl.classList.remove('spotify-mode');
    musicSpotifyClear();
    musicUpdateUI();
    musicSyncWake();
    let player;
    try {
      player = await ensureMusicPlayer();
    } catch (err) {
      if (seq !== MUSIC.seq) return false;
      MUSIC.wantPlay = false;
      MUSIC.playing = false;
      MUSIC.paused = true;
      MUSIC.ducked = false;
      MUSIC.message = 'The song player could not start. Check the internet connection.';
      musicUpdateUI();
      musicSyncWake();
      note('YouTube player failed to load: ' + ((err && err.message) || err));
      throw err;
    }
    if (seq !== MUSIC.seq) return false;
    try {
      player.loadVideoById({ videoId: item.id, startSeconds: 0 });
      player.setVolume(musicVolume());
      player.playVideo();
    } catch { /* the state events below report what happens */ }
    musicStartAutoplayWatch();
    musicUpdateUI();
    musicSyncWake();
    return true;
  }

  // Pressing Space or the orb during a song pauses it for the talk turn. It comes
  // back by itself after Boris answers, unless the request was about the music.
  function musicPauseForTalk() {
    if (!MUSIC.playing && !MUSIC.wantPlay) return;
    clearTimeout(MUSIC.autoplayTimer);
    MUSIC.seq++;
    MUSIC.resumeAfter = true;
    MUSIC.wantPlay = false;
    MUSIC.playing = false;
    if (MUSIC.source === 'spotify') {
      // The Spotify box has no pause from outside: clear it while Boris talks.
      MUSIC.ducked = false;
      MUSIC.message = '';
      musicSpotifyClear();
      musicUpdateUI();
      musicSyncWake();
      return;
    }
    if (!MUSIC.player) return;
    try { MUSIC.player.pauseVideo(); } catch { /* ignore */ }
    MUSIC.ducked = false;
    musicApplyVolume();
    musicShowCover(false);
    musicUpdateUI();
    musicSyncWake();
  }

  function musicResumeAfter() {
    if (!MUSIC.resumeAfter) return false;
    MUSIC.resumeAfter = false;
    if (!MUSIC.results.length) return false;
    if (MUSIC.source === 'spotify') {
      if (!MUSIC.videoId) return false;
      cancelHF();
      MUSIC.wantPlay = true;
      MUSIC.playing = true;
      MUSIC.paused = false;
      MUSIC.ended = false;
      musicSpotifyLoad(MUSIC.videoId);
      musicUpdateUI();
      musicSyncWake();
      return true;
    }
    if (!MUSIC.player || !MUSIC.ready) return false;
    cancelHF();
    MUSIC.wantPlay = true;
    MUSIC.playing = true;
    MUSIC.paused = false;
    MUSIC.ended = false;
    try { MUSIC.player.playVideo(); } catch { /* ignore */ }
    musicStartAutoplayWatch();
    musicUpdateUI();
    musicSyncWake();
    return true;
  }

  function musicStop() {
    clearTimeout(MUSIC.autoplayTimer);
    MUSIC.seq++;
    MUSIC.resumeAfter = false;
    MUSIC.wantPlay = false;
    MUSIC.ducked = false;
    MUSIC.playing = false;
    MUSIC.paused = false;
    MUSIC.ended = false;
    MUSIC.needsTap = false;
    MUSIC.message = '';
    try { if (MUSIC.player && MUSIC.ready) MUSIC.player.stopVideo(); } catch { /* ignore */ }
    MUSIC.results = [];
    MUSIC.index = 0;
    MUSIC.videoId = '';
    MUSIC.title = '';
    MUSIC.author = '';
    MUSIC.failedTries = 0;
    MUSIC.isVideo = false;
    MUSIC.source = 'youtube';
    musicSpotifyClear();
    musicShowCover(false);
    if (musicPlayerEl) { musicPlayerEl.hidden = true; musicPlayerEl.classList.remove('video-mode', 'spotify-mode'); }
    musicUpdateUI();
    musicSyncWake();
  }

  function musicStopFromButton() {
    musicStop();
    if (appState === 'idle' && settings.handsFree) scheduleHF(400);
  }

  function musicUserPlay() {
    if (MUSIC.source === 'spotify' || !MUSIC.player || !MUSIC.ready || !MUSIC.results.length) return;
    cancelHF();
    MUSIC.wantPlay = true;
    MUSIC.playing = true;
    MUSIC.paused = false;
    MUSIC.message = '';
    if (MUSIC.ended) {
      MUSIC.ended = false;
      try { MUSIC.player.seekTo(0, true); } catch { /* ignore */ }
    }
    try { MUSIC.player.playVideo(); } catch { /* ignore */ }
    musicShowCover(false);
    musicStartAutoplayWatch();
    musicUpdateUI();
    musicSyncWake();
  }

  function handleMusicToggle() {
    if (MUSIC.source === 'spotify') { musicStopFromButton(); return; }
    if (!MUSIC.player || !MUSIC.ready) {
      if (MUSIC.results.length) musicPlayAt(MUSIC.index, { fresh: false }).catch(() => {});
      return;
    }
    if (MUSIC.playing && !MUSIC.needsTap) {
      clearTimeout(MUSIC.autoplayTimer);
      MUSIC.seq++;
      MUSIC.resumeAfter = false;
      MUSIC.wantPlay = false;
      MUSIC.playing = false;
      MUSIC.paused = true;
      MUSIC.ducked = false;
      try { MUSIC.player.pauseVideo(); } catch { /* ignore */ }
      musicApplyVolume();
      musicShowCover(false);
      musicUpdateUI();
      musicSyncWake();
      if (appState === 'idle' && settings.handsFree) scheduleHF(400);
      return;
    }
    musicUserPlay();
  }

  function musicStep(step) {
    if (!MUSIC.results.length) return;
    const count = MUSIC.results.length;
    const next = (MUSIC.index + step + count) % count;
    MUSIC.failedTries = 0;
    MUSIC.resumeAfter = false;
    musicPlayAt(next, { fresh: false }).catch(() => {});
  }

  function onMusicState(ev) {
    const s = ev && ev.data;
    if (s === 1) { // playing
      MUSIC.playing = true;
      MUSIC.paused = false;
      MUSIC.ended = false;
      MUSIC.wantPlay = true;
      MUSIC.message = '';
      clearTimeout(MUSIC.autoplayTimer);
      // A video played from a link has no title yet: take it from the player.
      try {
        const vd = MUSIC.player && MUSIC.player.getVideoData ? MUSIC.player.getVideoData() : null;
        if (vd && vd.title && vd.video_id === MUSIC.videoId && MUSIC.title !== vd.title) {
          MUSIC.title = vd.title;
          if (vd.author) MUSIC.author = vd.author;
        }
      } catch { /* ignore */ }
      musicShowCover(false);
      musicUpdateUI();
      musicSyncWake();
    } else if (s === 3) { // buffering
      MUSIC.playing = true;
      musicUpdateUI();
      musicSyncWake();
    } else if (s === 2) { // paused: a paused the browser chose (not us) is checked by the watch timer
      if (!MUSIC.wantPlay) return;
      musicStartAutoplayWatch();
    } else if (s === 0) { // ended
      clearTimeout(MUSIC.autoplayTimer);
      MUSIC.playing = false;
      MUSIC.paused = false;
      MUSIC.ended = true;
      MUSIC.wantPlay = false;
      MUSIC.ducked = false;
      MUSIC.message = '';
      musicApplyVolume();
      musicShowCover(false);
      musicUpdateUI();
      musicSyncWake();
      if (settings.handsFree && appState === 'idle') scheduleHF(600);
    }
  }

  function onMusicError(ev) {
    const code = ev && ev.data;
    note('YouTube player error ' + code + ' for video ' + (MUSIC.videoId || 'unknown') + '.');
    MUSIC.failedTries++;
    const seq = MUSIC.seq;
    // Some videos cannot be embedded. Try the next search result before giving up.
    if (MUSIC.failedTries <= 3 && MUSIC.index + 1 < MUSIC.results.length) {
      const next = MUSIC.index + 1;
      setTimeout(() => {
        if (seq !== MUSIC.seq || !MUSIC.wantPlay) return;
        musicPlayAt(next, { fresh: false }).catch(() => {});
      }, 300);
      return;
    }
    clearTimeout(MUSIC.autoplayTimer);
    MUSIC.wantPlay = false;
    MUSIC.playing = false;
    MUSIC.paused = true;
    MUSIC.ducked = false;
    musicApplyVolume();
    musicShowCover(false);
    MUSIC.message = 'YouTube will not play this song here. Try another song.';
    musicUpdateUI();
    musicSyncWake();
    if (settings.handsFree && appState === 'idle') scheduleHF(600);
  }

  function parseMusic(text) {
    let t = String(text || '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.?!]+$/g, '');
    if (!t) return null;
    t = t.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/i, '').replace(/\s*,?\s*please$/i, '').trim();
    if (!t) return null;
    const low = t.toLowerCase();
    const active = Boolean(MUSIC.player && MUSIC.videoId);

    // Stop the music. A bare "stop" is handled earlier as "stop listening".
    if (/^(?:stop|turn\s+off|switch\s+off|end|kill|cut)\s+(?:the\s+|this\s+)?(?:music|song|track|tune|tunes|playback|player|video|videos|clip|it)$/.test(low)
      || /^(?:music|song|player|video)\s+(?:off|stop)$/.test(low)
      || /^stop\s+playing$/.test(low)
      || /^(?:turn|switch)\s+(?:the\s+|this\s+)?(?:music|song|track|player)\s+off$/.test(low)) {
      return { kind: 'music-stop' };
    }

    // Pause and resume.
    if (/^(?:pause|hold)(?:\s+(?:the\s+|this\s+)?(?:music|song|track|tune|playback|video|clip|it))?$/.test(low)) {
      if (active || /\b(?:music|song|track|tune|playback|video|clip)\b/.test(low)) return { kind: 'music-pause' };
      return null;
    }
    if (/^(?:(?:resume|unpause|continue)(?:\s+(?:the\s+|this\s+)?(?:music|song|track|tune|playback|playing|video|clip|it))?|keep\s+playing)$/.test(low)) {
      if (active || /\b(?:music|song|track|tune|playback|playing|video|clip)\b/.test(low)) return { kind: 'music-resume' };
      return null;
    }

    // Next and previous songs.
    if (/^(?:(?:next|skip)(?:\s+(?:the\s+|this\s+)?(?:song|track|one|tune|video|clip))?|skip\s+this(?:\s+(?:song|track|video))?|(?:play|go\s+to)\s+(?:the\s+)?next(?:\s+(?:song|track|one|video))?)$/.test(low)) {
      if (active || /\b(?:song|track|tune|video|clip)\b/.test(low)) return { kind: 'music-next' };
      return null;
    }
    if (/^(?:(?:previous|prev|back|last)(?:\s+(?:song|track|one|tune|video|clip))?|go\s+back(?:\s+(?:a|one)\s+(?:song|track|video))?)$/.test(low)) {
      if (active || /\b(?:song|track|tune|video|clip)\b/.test(low)) return { kind: 'music-prev' };
      return null;
    }

    // "Play it" / "play that" when a song or video is loaded.
    if (active && /^(?:play|resume)\s+(?:it|that|this|the\s+(?:song|video))$/.test(low)) return { kind: 'music-resume' };

    // "What is playing?"
    if (/^(?:what(?:'s| is) (?:playing|this song|this)|what song is (?:this|playing)|which song is (?:this|playing)|tell me what(?:'s| is) playing)$/.test(low)) {
      return { kind: 'music-what' };
    }

    // "Play music" without a name: ask for one.
    if (/^(?:(?:can|could|would|will)\s+you\s+)?(?:play|put\s+on|start|turn\s+on)\s+(?:me\s+|us\s+)?(?:some\s+|a\s+bit\s+of\s+)?(?:music|songs?|tunes?|something|anything)$/.test(low)) {
      return { kind: 'music-ask' };
    }

    // YouTube videos: "play a video", "play a YouTube video about cats",
    // "show me a video of funny dogs", "watch the video called ...".
    const vv = t.match(/^(?:(?:can|could|would|will)\s+you\s+|i\s+(?:want|would\s+like|'d\s+like)\s+to\s+(?:watch|see)\s+|i\s+want\s+to\s+(?:watch|see)\s+)?(?:play|put\s+on|show(?:\s+me)?|watch|start(?:\s+playing)?)\s+(?:me\s+|us\s+)?(?:a\s+|some\s+|the\s+|this\s+|one\s+)?(?:on\s+)?(?:youtube\s+)?(?:videos?|clips?)\b(?:\s+(.*))?$/i);
    if (vv) {
      let rest = String(vv[1] || '').replace(/^[:\-–—]+\s*/, '').trim().replace(/[.?!]+$/g, '').trim();
      if (/^(?:games?|gaming)\b/i.test(rest)) return null; // "play video games" is not a video
      const link = parseYouTubeLink(rest);
      if (link) return { kind: 'music-play', query: link, video: true, videoId: link };
      rest = rest.replace(/^(?:on\s+youtube|from\s+youtube|on\s+the\s+internet)\b[\s,]*/i, '')
        .replace(/^(?:about|of|on|called|named|titled|with|showing|featuring)\s+/i, '')
        .replace(/^[\"'“”‘’]|[\"'“”‘’]$/g, '').trim();
      if (!rest || /^(?:please|now|for\s+me|right\s+now)$/i.test(rest)) {
        return { kind: 'music-play', query: '', video: true, random: true };
      }
      if (rest.length >= 2 && rest.length <= 100) return { kind: 'music-play', query: rest, video: true, random: true };
      return { kind: 'music-play', query: '', video: true, random: true };
    }

    // "Play <song>", "put on <song>", "listen to <song>", "can you play <song>".
    // A "can you …" question is a song request only when a music verb follows it,
    // so "Can you open it?" or "Can you hear me?" goes to the brain instead.
    const m = t.match(/^(?:(?:can|could|would|will)\s+you\s+)?(?:play|put\s+on|throw\s+on|turn\s+on|listen\s+to|start\s+playing|start)\s+(?:me\s+|us\s+)?(?:the\s+)?(?:song\s+|track\s+|tune\s+)?(.+)$/i)
      || t.match(/^i\s+(?:want|would\s+like|'d\s+like)\s+to\s+(?:hear|listen\s+to)\s+(?:play\s+|put\s+on\s+)?(.+)$/i);
    if (!m) return null;
    let query = m[1].trim().replace(/^["'“”‘’]|["'“”‘’]$/g, '');
    query = query.replace(/\s+(?:for\s+me|on\s+youtube|on\s+apple\s+music|on\s+the\s+(?:speaker|computer|tv)|right\s+now)$/i, '')
      .replace(/[.?!]+$/g, '').replace(/^["'“”‘’]|["'“”‘’]$/g, '').trim();
    // "play <song> on Spotify" / "play Spotify <song>": use the Spotify box.
    let source = '';
    const sp = query.match(/^(?:on\s+|from\s+)?spotify\s+(.+)$/i) || query.match(/^(.+?)\s+(?:on|from|via|using)\s+spotify$/i);
    if (sp) { source = 'spotify'; query = sp[1].trim(); }
    // A YouTube link plays that video at once, with no search.
    const link = parseYouTubeLink(query);
    if (link) return { kind: 'music-play', query: link, video: true, videoId: link };
    if (query.length < 2 || query.length > 100) return null;
    // Words that are not song names go to the normal brain (for example "play a game").
    if (/^(?:a\s+game|games|chess|football|cards|poker|a\s+joke|a\s+prank|a\s+movie|around|outside|nice|fair|with\s+me)$/i.test(query)) return null;
    return source ? { kind: 'music-play', query, source } : { kind: 'music-play', query };
  }

  function musicReply(reply) {
    pushMsg('assistant', reply);
    showAssistant(reply);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(reply);
  }

  async function handleMusicIntent(intent) {
    const turn = activeTurn;
    const kind = intent.kind;

    if (kind === 'music-ask') {
      musicReply(`Tell me the name of the song${addr()}. For example, play Shape of You.`);
      return;
    }
    if (kind === 'music-what') {
      if (!MUSIC.videoId) { musicReply(`Nothing is playing at the moment${addr()}. Tell me a song to play.`); return; }
      const artist = cleanArtist(MUSIC.author);
      musicReply(`This is ${cleanSongTitle(MUSIC.title)}${artist ? ' by ' + artist : ''}${addr()}.`);
      return;
    }
    if (kind === 'music-stop') {
      if (!MUSIC.videoId) { musicReply(`There is no music playing${addr()}.`); return; }
      musicStop();
      musicReply(`Music off${addr()}.`);
      return;
    }
    if (kind === 'music-pause') {
      if (MUSIC.source === 'spotify' && MUSIC.videoId) {
        clearTimeout(MUSIC.autoplayTimer);
        MUSIC.seq++;
        MUSIC.resumeAfter = false;
        MUSIC.wantPlay = false;
        MUSIC.playing = false;
        MUSIC.paused = true;
        MUSIC.ducked = false;
        musicSpotifyClear();
        musicUpdateUI();
        musicSyncWake();
        if (appState === 'idle' && settings.handsFree) scheduleHF(400);
        musicReply(`Paused${addr()}. Say resume to open the Spotify box again.`);
        return;
      }
      if (!MUSIC.videoId || !MUSIC.player || !MUSIC.ready) { musicReply(`There is no song playing${addr()}. Tell me a song to play.`); return; }
      clearTimeout(MUSIC.autoplayTimer);
      MUSIC.seq++;
      MUSIC.resumeAfter = false;
      MUSIC.wantPlay = false;
      MUSIC.playing = false;
      MUSIC.paused = true;
      MUSIC.ducked = false;
      try { MUSIC.player.pauseVideo(); } catch { /* ignore */ }
      musicApplyVolume();
      musicShowCover(false);
      musicUpdateUI();
      musicSyncWake();
      musicReply(`Paused${addr()}.`);
      return;
    }
    if (kind === 'music-resume') {
      if (MUSIC.source === 'spotify' && MUSIC.videoId) {
        MUSIC.resumeAfter = false;
        MUSIC.wantPlay = true;
        MUSIC.playing = true;
        MUSIC.paused = false;
        musicSpotifyLoad(MUSIC.videoId);
        musicUpdateUI();
        musicSyncWake();
        musicReply(`Resuming${addr()}. Press play in the Spotify box.`);
        return;
      }
      if (!MUSIC.videoId || !MUSIC.player || !MUSIC.ready) { musicReply(`There is no song to resume${addr()}. Tell me a song to play.`); return; }
      MUSIC.resumeAfter = false;
      MUSIC.wantPlay = true;
      MUSIC.playing = true;
      MUSIC.paused = false;
      if (MUSIC.ended) {
        MUSIC.ended = false;
        try { MUSIC.player.seekTo(0, true); } catch { /* ignore */ }
      }
      try { MUSIC.player.playVideo(); } catch { /* ignore */ }
      musicShowCover(false);
      musicStartAutoplayWatch();
      musicUpdateUI();
      musicSyncWake();
      musicReply(`Resuming${addr()}.`);
      return;
    }
    if (kind === 'music-next' || kind === 'music-prev') {
      if (!MUSIC.videoId || !MUSIC.results.length) { musicReply(`There is no song playing${addr()}.`); return; }
      const step = kind === 'music-next' ? 1 : -1;
      const count = MUSIC.results.length;
      const nextIndex = (MUSIC.index + step + count) % count;
      MUSIC.failedTries = 0;
      MUSIC.resumeAfter = false;
      let started = false;
      try {
        started = await musicPlayAt(nextIndex, { fresh: false });
      } catch (err) {
        if (turn !== activeTurn) return;
        showFailure(normalizeErr(err, `I could not play the next song${addr()}.`));
        return;
      }
      if (!started || turn !== activeTurn) return; // the user pressed Space or the orb: this turn was replaced
      musicReply(kind === 'music-next' ? `Playing the next song${addr()}.` : `Playing the previous song${addr()}.`);
      return;
    }

    // music-play: find the song or video, then play the best match.
    const isVideo = Boolean(intent.video);
    const directId = String(intent.videoId || '');
    let source = !isVideo && intent.source === 'spotify' ? 'spotify' : 'youtube';
    let spotifyFallback = false;
    setState('thinking');
    showAssistant('…', { placeholder: true });
    let results = [];
    if (directId) {
      // A YouTube link: play it now, with no search.
      results = [{ id: directId, title: 'YouTube video', author: '', duration: '' }];
    } else {
      let query = String(intent.query || '').trim();
      // "Play a video" with no topic: pick a random topic, so each request is different.
      if (!query && isVideo) {
        const topics = ['funny cats', 'funny dogs', 'satisfying videos', 'magic tricks', 'funny fails', 'cute animals', 'space documentary', 'science experiments', 'street food', 'life hacks'];
        query = topics[Math.floor(Math.random() * topics.length)];
      }
      if (source === 'spotify') {
        // Spotify search needs the optional Spotify keys and Spotify Premium on
        // the app owner's account. When they are not set or not allowed, the
        // same song plays on YouTube and Boris says so.
        try {
          const res = await fetch('/api/music/search?q=' + encodeURIComponent(query) + '&source=spotify', { headers: { 'ngrok-skip-browser-warning': '1' } });
          if (res.status === 503) { spotifyFallback = true; source = 'youtube'; }
          else if (!res.ok) throw await readError(res, `I could not find that song on Spotify${addr()}.`);
          else {
            const data = await res.json();
            results = Array.isArray(data && data.results)
              ? data.results.filter((r) => r && /^[A-Za-z0-9]{22}$/.test(String(r.id || '')) && r.title).slice(0, 6)
              : [];
          }
        } catch (err) {
          if (turn !== activeTurn) return;
          showFailure(normalizeErr(err, `I could not search Spotify${addr()}. Check the internet connection and try again.`));
          return;
        }
        if (turn !== activeTurn) return;
      }
      if (source === 'youtube') {
        try {
          const res = await fetch('/api/music/search?q=' + encodeURIComponent(query) + (isVideo ? '&type=video' : ''), { headers: { 'ngrok-skip-browser-warning': '1' } });
          if (!res.ok) throw await readError(res, isVideo ? `I could not find that video${addr()}.` : `I could not find that song${addr()}.`);
          const data = await res.json();
          results = Array.isArray(data && data.results)
            ? data.results.filter((r) => r && /^[\w-]{11}$/.test(String(r.id || '')) && r.title).slice(0, 6)
            : [];
        } catch (err) {
          if (turn !== activeTurn) return;
          showFailure(normalizeErr(err, isVideo ? `I could not search for that video${addr()}. Check the internet connection and try again.` : `I could not search for that song${addr()}. Check the internet connection and try again.`));
          return;
        }
        if (turn !== activeTurn) return;
      }
      if (!results.length) {
        musicReply(source === 'spotify'
          ? `I could not find “${intent.query}” on Spotify${addr()}. Try the name of the song and the singer.`
          : isVideo
            ? `I could not find a video${intent.query ? ' about “' + intent.query + '”' : ''}${addr()}. Try other words.`
            : `I could not find a song called “${intent.query}”${addr()}. Try the name of the song and the singer.`);
        return;
      }
    }
    MUSIC.isVideo = isVideo;
    MUSIC.source = source;
    MUSIC.results = results.map((r) => ({
      id: String(r.id), title: String(r.title || ''), author: String(r.author || ''), duration: String(r.duration || '')
    }));
    const pick = isVideo && intent.random && !directId && MUSIC.results.length > 1
      ? Math.floor(Math.random() * MUSIC.results.length) : 0;
    MUSIC.index = pick;
    MUSIC.failedTries = 0;
    MUSIC.resumeAfter = false;
    MUSIC.message = '';
    let started = false;
    try {
      started = await musicPlayAt(pick, { fresh: true });
    } catch (err) {
      if (turn !== activeTurn) return;
      showFailure(normalizeErr(err, isVideo ? `I found the video, but I could not start the player${addr()}. Check the internet connection and try again.` : `I found the song, but I could not start the player${addr()}. Check the internet connection and try again.`));
      return;
    }
    if (!started || turn !== activeTurn) return; // the user pressed Space or the orb: this turn was replaced
    const title = cleanSongTitle(MUSIC.title);
    const artist = cleanArtist(MUSIC.author);
    if (source === 'spotify') musicReply(`Here is “${title}”${artist ? ' by ' + artist : ''} on Spotify${addr()}. Press play in the Spotify box.`);
    else if (spotifyFallback) musicReply(`Spotify is not ready (it now needs Spotify Premium)${addr()}, so I played “${title}”${artist ? ' by ' + artist : ''} on YouTube.`);
    else musicReply(`Playing “${title}”${artist ? ' by ' + artist : ''}${addr()}.`);
  }

  // ---------------------------------------------------------------------------
  // Local intents: timers, reminders, open website, call my phone
  // ---------------------------------------------------------------------------
  const SITES = {
    youtube: 'https://www.youtube.com', google: 'https://www.google.com', gmail: 'https://mail.google.com',
    github: 'https://github.com', 'google maps': 'https://maps.google.com', maps: 'https://maps.google.com',
    spotify: 'https://open.spotify.com', netflix: 'https://www.netflix.com', reddit: 'https://www.reddit.com',
    wikipedia: 'https://www.wikipedia.org', twitter: 'https://x.com', x: 'https://x.com', amazon: 'https://www.amazon.com',
    whatsapp: 'https://web.whatsapp.com', linkedin: 'https://www.linkedin.com', instagram: 'https://www.instagram.com',
    facebook: 'https://www.facebook.com', chatgpt: 'https://chatgpt.com', groq: 'https://console.groq.com',
    'fish audio': 'https://fish.audio', news: 'https://news.google.com', weather: 'https://weather.com',
    'google docs': 'https://docs.google.com/document/u/0/', docs: 'https://docs.google.com/document/u/0/',
    'google drive': 'https://drive.google.com', drive: 'https://drive.google.com',
    'google sheets': 'https://docs.google.com/spreadsheets/u/0/', sheets: 'https://docs.google.com/spreadsheets/u/0/',
    'google slides': 'https://docs.google.com/presentation/u/0/', slides: 'https://docs.google.com/presentation/u/0/',
    'google calendar': 'https://calendar.google.com', calendar: 'https://calendar.google.com',
    'google keep': 'https://keep.google.com', keep: 'https://keep.google.com',
    'google photos': 'https://photos.google.com', classroom: 'https://classroom.google.com',
    'google classroom': 'https://classroom.google.com', 'youtube music': 'https://music.youtube.com',
    'play store': 'https://play.google.com/store'
  };

  function parseDurationMs(text) {
    const re = /(\d+(?:\.\d+)?)\s*[\s-]*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi;
    let total = 0;
    let found = false;
    let m;
    while ((m = re.exec(text))) {
      const n = parseFloat(m[1]);
      const k = m[2][0].toLowerCase();
      if (!Number.isFinite(n) || n <= 0) continue;
      total += n * (k === 'h' ? 3600000 : k === 'm' ? 60000 : 1000);
      found = true;
    }
    return found ? Math.round(total) : 0;
  }

  function humanDuration(ms) {
    const sec = Math.round(ms / 1000);
    if (sec < 1) return 'a moment';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const parts = [];
    if (h) parts.push(h + (h === 1 ? ' hour' : ' hours'));
    if (m) parts.push(m + (m === 1 ? ' minute' : ' minutes'));
    if (s && !h) parts.push(s + (s === 1 ? ' second' : ' seconds'));
    return parts.join(' ') || 'a moment';
  }

  function timerLabel(ms) {
    const sec = Math.max(1, Math.round(ms / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const parts = [];
    if (h) parts.push(h + '-hour');
    if (m) parts.push(m + '-minute');
    if (s && !h) parts.push(s + '-second');
    return parts.join(' ') + ' timer';
  }

  // ---------------------------------------------------------------------------
  // Computer helper commands: apps, typing, keys and mouse.
  // They stay local (no AI call), and every one waits for your OK in a dialog.
  // ---------------------------------------------------------------------------
  const DESKTOP_APP_MAP = new Map([
    ['notepad', 'notepad'], ['note pad', 'notepad'],
    ['calculator', 'calculator'], ['calc', 'calculator'],
    ['paint', 'paint'], ['ms paint', 'paint'], ['microsoft paint', 'paint'],
    ['file explorer', 'explorer'], ['explorer', 'explorer'], ['my files', 'explorer'], ['files', 'explorer'],
    ['settings', 'settings'], ['windows settings', 'settings'],
    ['command prompt', 'cmd'], ['cmd', 'cmd'], ['powershell', 'powershell'], ['power shell', 'powershell'],
    ['terminal', 'terminal'], ['windows terminal', 'terminal'],
    ['chrome', 'chrome'], ['google chrome', 'chrome'], ['edge', 'edge'], ['microsoft edge', 'edge'], ['firefox', 'firefox'],
    ['browser', 'browser'], ['web browser', 'browser'], ['the browser', 'browser'], ['my browser', 'browser'],
    ['spotify', 'spotify'], ['word', 'word'], ['microsoft word', 'word'], ['excel', 'excel'], ['microsoft excel', 'excel'],
    ['powerpoint', 'powerpoint'], ['microsoft powerpoint', 'powerpoint'], ['outlook', 'outlook'], ['microsoft outlook', 'outlook'],
    ['discord', 'discord'], ['steam', 'steam'], ['vs code', 'vscode'], ['vscode', 'vscode'], ['visual studio code', 'vscode'],
    ['task manager', 'taskmgr'], ['camera', 'camera'], ['photos', 'photos'], ['control panel', 'control'],
    ['microsoft store', 'store'], ['store', 'store']
  ]);
  const DESKTOP_APP_LABELS = {
    notepad: 'Notepad', calculator: 'Calculator', paint: 'Paint', explorer: 'File Explorer', settings: 'Settings',
    cmd: 'Command Prompt', powershell: 'PowerShell', terminal: 'Terminal', chrome: 'Chrome', edge: 'Edge',
    firefox: 'Firefox', browser: 'your browser', spotify: 'Spotify', word: 'Word', excel: 'Excel',
    powerpoint: 'PowerPoint', outlook: 'Outlook', discord: 'Discord', steam: 'Steam', vscode: 'Visual Studio Code',
    taskmgr: 'Task Manager', camera: 'Camera', photos: 'Photos', control: 'Control Panel', store: 'Microsoft Store'
  };
  const DESKTOP_MOD_ORDER = ['ctrl', 'alt', 'shift', 'win'];
  const DESKTOP_ADD_KEYS = ['enter', 'tab', 'escape', 'space', 'backspace', 'delete', 'insert', 'up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown'];
  const DESKTOP_MOD_NAMES = { ctrl: 'Control', alt: 'Alt', shift: 'Shift', win: 'Windows' };
  const DESKTOP_KEY_NAMES = {
    enter: 'Enter', tab: 'Tab', escape: 'Escape', space: 'Space', backspace: 'Backspace', delete: 'Delete', insert: 'Insert',
    up: 'Up Arrow', down: 'Down Arrow', left: 'Left Arrow', right: 'Right Arrow', home: 'Home', end: 'End',
    pageup: 'Page Up', pagedown: 'Page Down', win: 'Windows'
  };

  function desktopKeyLabel(key) {
    const parts = String(key || '').split('+');
    const base = parts.pop() || '';
    const label = DESKTOP_KEY_NAMES[base] || base.toUpperCase();
    return [...parts.map((p) => DESKTOP_MOD_NAMES[p] || p), label].join(' + ');
  }

  function parseDesktop(text) {
    const original = String(text || '').trim();
    const lead = "^(?:(?:hey|ok|okay)[\\s,]+)?(?:(?:jarvis|boris)[\\s,]+)?(?:please\\s+)?";

    // Typing keeps the exact words, case and punctuation. Do not trim "please" from typed text.
    let m = original.match(new RegExp(lead + "(?:type|type out)\\s+([\\s\\S]+)$", 'i'));
    if (m) {
      const value = m[1].replace(/\s+$/, '').replace(/[\s,]+please[.?!]*$/i, '');
      if (!value.trim()) return null;
      if (/^(?:it|this|that|something|anything)$/i.test(value.trim())) {
        return { kind: 'local', reply: `What should I type${addr()}?` };
      }
      return { kind: 'desktop', action: 'type_text', params: { text: value.slice(0, 500) }, doText: 'type that text' };
    }

    const raw = original.replace(new RegExp(lead, 'i'), '').replace(/[\s,]+please$/i, '').replace(/[.?!]+$/g, '').trim();
    if (!raw) return null;
    const lower = raw.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ');

    // Open an app from the safe list. Anything else (for example "open youtube") goes to the website handler.
    m = lower.match(/^(?:open|launch|start|run)\s+(?:the\s+|my\s+)?(.+)$/);
    if (m) {
      const app = DESKTOP_APP_MAP.get(m[1].trim());
      if (app) return { kind: 'desktop', action: 'open_app', params: { app }, doText: 'open ' + DESKTOP_APP_LABELS[app] };
    }

    // Move the mouse: "move the mouse up", "move the mouse up 200 pixels", "move the mouse to the center".
    m = lower.match(/^(?:move|push|slide)\s+(?:the\s+)?(?:mouse|pointer|cursor)(?:\s+(.*))?$/);
    if (m) {
      const rest = (m[1] || '').trim();
      if (!rest) return { kind: 'local', reply: `Which way should I move the mouse${addr()}? Say up, down, left or right.` };
      if (/^(?:to\s+)?(?:the\s+)?(?:center|centre|middle)$/.test(rest)) {
        return { kind: 'desktop', action: 'mouse_move', params: { to: 'center' }, doText: 'move the mouse to the center' };
      }
      const dir = rest.match(/\b(up|down|left|right)\b/);
      if (!dir) return { kind: 'local', reply: `Which way should I move the mouse${addr()}? Say up, down, left or right.` };
      const num = rest.match(/\b(\d{1,4})\b/);
      const n = Math.min(2000, Math.max(1, num ? parseInt(num[1], 10) : 120));
      const params = {
        dx: dir[1] === 'left' ? -n : dir[1] === 'right' ? n : 0,
        dy: dir[1] === 'up' ? -n : dir[1] === 'down' ? n : 0
      };
      return { kind: 'desktop', action: 'mouse_move', params, doText: `move the mouse ${dir[1]} by ${n} pixels` };
    }

    // Clicks.
    if (/^(?:(?:left[\s-]?)?click(?:\s+(?:the\s+)?(?:mouse|left button|left mouse button))?|click on the mouse)$/.test(lower)) {
      return { kind: 'desktop', action: 'click', params: { button: 'left' }, doText: 'click' };
    }
    if (/^(?:right[\s-]?click(?:\s+(?:the\s+)?mouse)?|click (?:the )?right(?: mouse)? button)$/.test(lower)) {
      return { kind: 'desktop', action: 'click', params: { button: 'right' }, doText: 'right-click' };
    }
    if (/^(?:double[\s-]?click(?:\s+(?:the\s+)?(?:mouse|left button))?|click twice)$/.test(lower)) {
      return { kind: 'desktop', action: 'click', params: { button: 'double' }, doText: 'double-click' };
    }

    // Scroll: "scroll down", "scroll up 5". Default three notches.
    m = lower.match(/^(?:scroll|page)\s+(up|down)\b(.*)$/);
    if (m) {
      const dir = m[1];
      const num = m[2].match(/\b(\d{1,2})\b/);
      const n = Math.min(30, Math.max(1, num ? parseInt(num[1], 10) : 3));
      return { kind: 'desktop', action: 'scroll', params: { clicks: dir === 'up' ? n : -n }, doText: `scroll ${dir}` };
    }

    // Press a key or key combination: "press enter", "press control c", "press ctrl shift t", "press alt tab".
    m = lower.match(/^press\s+(?:the\s+)?(.+?)(?:\s+key)?$/);
    if (m) {
      const seq = (' ' + m[1].trim() + ' ')
        .replace(/\bpage\s+up\b/g, 'pageup')
        .replace(/\bpage\s+down\b/g, 'pagedown')
        .replace(/\b(?:up|down|left|right)\s+arrow\b/g, (s) => s.split(/\s+/)[0])
        .replace(/\bspace\s*bar\b/g, 'space')
        .replace(/\besc\b/g, 'escape')
        .replace(/\bdel\b/g, 'delete')
        .replace(/\breturn\b/g, 'enter')
        .replace(/\bwindows(?:\s+key)?\b/g, 'win')
        .replace(/\bsuper\b/g, 'win')
        .replace(/\bcontrol\b/g, 'ctrl')
        .replace(/\bctl\b/g, 'ctrl')
        .replace(/\boption\b/g, 'alt')
        .replace(/\bplus\b/g, ' ')
        .replace(/\s*\+\s*/g, ' ')
        .replace(/\band\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const toks = seq.split(' ').filter(Boolean);
      if (toks[0] === 'letter' || toks[0] === 'key') toks.shift();
      const mods = [];
      let base = '';
      let ok = toks.length > 0;
      for (const tok of toks) {
        if (DESKTOP_MOD_ORDER.includes(tok)) {
          if (!mods.includes(tok)) mods.push(tok);
        } else if (!base && (/^[a-z0-9]$/.test(tok) || /^f(?:1[0-2]|[1-9])$/.test(tok) || DESKTOP_ADD_KEYS.includes(tok))) {
          base = tok;
        } else { ok = false; break; }
      }
      const winOnly = !base && mods.length === 1 && mods[0] === 'win';
      if (ok && (base || winOnly)) {
        const finalMods = mods.filter((x) => !((base === 'win' || winOnly) && x === 'win'));
        finalMods.sort((a, b) => DESKTOP_MOD_ORDER.indexOf(a) - DESKTOP_MOD_ORDER.indexOf(b));
        const key = [...finalMods, base || 'win'].join('+');
        return { kind: 'desktop', action: 'press_key', params: { key }, doText: 'press ' + desktopKeyLabel(key) };
      }
      return { kind: 'local', reply: `I can press keys such as Enter, Tab, Escape, or Control C${addr()}.` };
    }

    return null;
  }

  // Plain lines for the confirm dialog, so you always see exactly what will happen.
  function desktopDetails(intent) {
    const p = (intent && intent.params) || {};
    if (intent.action === 'open_app') return ['Open ' + (DESKTOP_APP_LABELS[p.app] || p.app) + ' on your computer.'];
    if (intent.action === 'type_text') return ['Type this text into the active window:', '“' + p.text + '”'];
    if (intent.action === 'press_key') return ['Press ' + desktopKeyLabel(p.key) + '.'];
    if (intent.action === 'mouse_move') {
      if (p.to === 'center') return ['Move the mouse to the center of the screen.'];
      const bits = [];
      const dx = Number(p.dx) || 0;
      const dy = Number(p.dy) || 0;
      if (dx < 0) bits.push(`left by ${Math.abs(dx)} pixels`);
      if (dx > 0) bits.push(`right by ${dx} pixels`);
      if (dy < 0) bits.push(`up by ${Math.abs(dy)} pixels`);
      if (dy > 0) bits.push(`down by ${dy} pixels`);
      return ['Move the mouse ' + bits.join(' and ') + '.'];
    }
    if (intent.action === 'click') {
      if (p.button === 'right') return ['Right-click with the mouse.'];
      if (p.button === 'double') return ['Double-click the left mouse button.'];
      return ['Click the left mouse button.'];
    }
    if (intent.action === 'scroll') {
      const n = Math.abs(Number(p.clicks) || 0);
      return [Number(p.clicks) > 0 ? `Scroll up ${n} notches.` : `Scroll down ${n} notches.`];
    }
    return ['Run this computer action.'];
  }

  // Morning and evening briefing: "morning briefing", "evening briefing", "brief me".
  // The server reads what is connected (Google Gmail + Calendar, GitHub) and sorts
  // every item into critical / warning / healthy / ignorable (see briefing.js).
  function parseBriefing(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    let norm = raw.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm) return null;
    // Drop a polite lead-in: "give me my morning briefing" -> "morning briefing".
    let body = norm.replace(/^(?:(?:give|show|tell|read|get)\s+me\s+|what(?:'s| is)\s+)/, '').trim();
    body = body.replace(/^(?:my|the)\s+/, '').trim();
    const partOf = (word) => (/^(?:evening|end[- ]of[- ]day|tomorrow)$/.test(word) ? 'evening' : /^(?:morning|start[- ]of[- ]day)$/.test(word) ? 'morning' : 'auto');
    if (/^brief me$/.test(body)) return { kind: 'briefing', part: 'auto' };
    let m = /^(morning|start[- ]of[- ]day|evening|end[- ]of[- ]day|daily|day|today|tomorrow)\s+brief(?:ing)?$/.exec(body);
    if (m) return { kind: 'briefing', part: partOf(m[1]) };
    m = /^brief(?:ing)?$/.exec(body);
    if (m) return { kind: 'briefing', part: 'auto' };
    m = /^brief me\s+(?:on|for|about)\s+(?:today|this morning|the morning|tomorrow|this evening|the evening)$/.exec(body);
    if (m) return { kind: 'briefing', part: /tomorrow|evening/.test(body) ? 'evening' : 'morning' };
    return null;
  }

  // Command deck: "open the command deck", "open command center", "show my dashboard".
  function parseDeck(text) {
    let norm = String(text || '').toLowerCase().replace(/[\u2019]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (norm.length > 60) return null;
    if (/^(?:(?:open|show|bring up|pull up)\s+)?(?:the\s+|my\s+)?(?:command\s+(?:deck|center|centre)|dashboard)$/.test(norm)) return { kind: 'deck' };
    return null;
  }

  // Hero and suit/gear names, used by the hologram and camera-projection commands.
  const HOLO_HEROES = [
    ['spider[-\\s]?man', 'spider-man'],
    ['iron[-\\s]?man', 'iron-man'],
    ['black\\s+panther', 'black-panther'],
    ['reverse[\\s-]?flash', 'reverse-flash'],
    ['the\\s+flash', 'flash'],
    ['flash', 'flash'],
    ['doctor\\s+doom|dr\\.?\\s+doom', 'doctor-doom']
  ];
  const HOLO_PARTS = [
    ['arc\\s+reactor', 'reactor'], ['reactor', 'reactor'], ['helmet', 'helmet'], ['mask', 'mask'], ['cowl', 'cowl'],
    ['suit', 'suit'], ['armou?r', 'armor'], ['emblem', 'emblem'], ['ring', 'ring'], ['belt', 'belt'], ['claws?', 'claws'],
    ['cloak', 'cloak'], ['gauntlets?', 'gauntlets'], ['thrusters?', 'thrusters'], ['repulsors?', 'repulsors'], ['shooters?', 'shooter']
  ];
  // Suit names for the voice and typed commands: "Iron Man Mark 50", "War Machine",
  // "Killmonger", "Black Panther upgraded", "Reverse Flash New 52", "TV Reverse Flash".
  const HOLO_SUITS = [
    { hero: 'iron-man', re: 'mark\\s*(?:3|iii)(?![0-9a-z])', suit: 'mk3' },
    { hero: 'iron-man', re: 'mark\\s*(?:42|xlii)(?![0-9a-z])', suit: 'mk42' },
    { hero: 'iron-man', re: 'mark\\s*(?:50|l)(?![0-9a-z])', suit: 'mk50' },
    { hero: 'iron-man', re: 'war\\s*machine(?![a-z])', suit: 'war-machine' },
    { hero: 'black-panther', re: 'killmonger|gold(?:en)?\\s+(?:suit|panther|armou?r)(?![a-z])', suit: 'killmonger' },
    { hero: 'black-panther', re: 'upgraded(?:\\s+suit)?(?![a-z])', suit: 'upgraded' },
    { hero: 'reverse-flash', re: 'new\\s*52(?![0-9])', suit: 'new52' },
    { hero: 'reverse-flash', re: '(?:tv\\s+(?:series|show)|tv(?![a-z])|television)', suit: 'tv' },
    { hero: 'spider-man', re: 'brand\\s*new\\s*day(?![a-z])', suit: 'brand-new-day' },
    { hero: 'spider-man', re: '(?:movie|film)\\s+suit(?![a-z])', suit: 'movie' }
  ];
  // Find a suit name in a phrase and remove it, so the rest reads like a normal
  // hologram command ("show me Iron Man Mark 50" -> "show me Iron Man").
  function holoSuitMatch(norm) {
    const s = String(norm || '');
    for (const e of HOLO_SUITS) {
      const m = s.match(new RegExp('(?:^|\\b)(?:' + e.re + ')', 'i'));
      if (!m) continue;
      const text = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
      return { hero: e.hero, suit: e.suit, text: text };
    }
    return null;
  }

  // Find a named hero and a named part in a clean, lower-case sentence.
  function holoTarget(norm) {
    let part = null;
    for (const [pre, pid] of HOLO_PARTS) {
      if (new RegExp('(?:^|\\b)' + pre + '(?:\\b|$)').test(norm)) { part = pid; break; }
    }
    for (const [hre, id] of HOLO_HEROES) {
      const m = norm.match(new RegExp('(?:^|\\b)(?:' + hre + ')(?:\\b|$)'));
      if (m) return { holo: id, part: part, head: norm.slice(0, m.index), tail: norm.slice(m.index + m[0].length) };
    }
    return { holo: null, part: part, head: norm, tail: '' };
  }

  // Hologram voice: "pull up everything you have on Spider-Man", "show me Iron Man",
  // "show the Flash emblem". Returns the hero id and, when named, a suit part.
  function parseHolo(text) {
    let norm = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm || norm.length > 90) return null;
    if (!/^(?:(?:can|could|would)\s+you\s+)?(?:pull up|bring up|put up|open|show me|show|display|load|give me|a hologram of|hologram of)\b/.test(norm)) return null;
    const sm = holoSuitMatch(norm);
    const base = sm ? sm.text : norm;
    const HEAD_OK = /^(?:can|could|would|you|we|please|pull|up|put|bring|open|show|me|display|load|give|a|an|the|my|your|hologram|holo|file|files|model|everything|all|info|information|record|records|detail|details|have|on|about|of|for|to|arc|reactor|helmet|mask|cowl|suit|armou?r|emblem|ring|belt|claws?|cloak|gauntlets?|thrusters?|repulsors?|shooters?|web)$/;
    const TAIL_OK = /^(?:hologram|holo|file|model|records?|info|information|details?|please|now|sir|jarvis|boris|the|of|a|an|my|your|arc|reactor|helmet|mask|cowl|suit|armou?r|emblem|ring|belt|claws?|cloak|gauntlets?|thrusters?|repulsors?|shooters?|web)$/;
    for (const [hre, id] of HOLO_HEROES) {
      const m = base.match(new RegExp('(?:^|\\b)(?:' + hre + ')(?:\\b|$)'));
      if (!m) continue;
      const head = base.slice(0, m.index);
      const headWords = head.replace(/[^a-z]+/g, ' ').trim().split(/\s+/).filter(Boolean);
      if (headWords.some((w) => !HEAD_OK.test(w))) return null;
      const tail = base.slice(m.index + m[0].length);
      const tailWords = tail.replace(/[^a-z]+/g, ' ').trim().split(/\s+/).filter(Boolean);
      if (tailWords.some((w) => !TAIL_OK.test(w))) return null;
      let part = null;
      for (const [pre, pid] of HOLO_PARTS) {
        if (new RegExp('(?:^|\\b)' + pre + '(?:\\b|$)').test(base)) { part = pid; break; }
      }
      return { kind: 'holo', holo: id, part: part, suit: (sm && (!sm.hero || sm.hero === id)) ? sm.suit : null };
    }
    // A suit name can stand alone: "show me War Machine", "show me the movie suit".
    if (sm && sm.hero) {
      let part = null;
      for (const [pre, pid] of HOLO_PARTS) {
        if (new RegExp('(?:^|\\b)' + pre + '(?:\\b|$)').test(base)) { part = pid; break; }
      }
      return { kind: 'holo', holo: sm.hero, part: part, suit: sm.suit };
    }
    return null;
  }

  // Camera projection (AR / VR style): "project it on my hand", "put the suit on my arm",
  // "project Iron Man on my hand", "show the Flash emblem on my hand", "AR mode".
  // The hologram viewer opens the camera and draws the design over the live picture.
  function parseAr(text) {
    let norm = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm || norm.length > 90) return null;
    const handPlace = /\b(?:on|onto|over|to|in|at|by)\s+(?:my|the|your|this|that|a)\s+(?:hand|hands|arm|arms|wrist|forearm|palm|finger|fingers|body|chest|face|leg|suit)\b/.test(norm);
    // "on my arm" / "to my arms" / "suit up": the armor is drawn over the tracked arm.
    const armPlace = /\b(?:on|onto|over|to|in|at|by)\s+(?:my|the|your|this|that|a)\s+(?:arms?|forearms?|wrists?)\b/.test(norm)
      || /\b(?:suit|armou?r)\s*up\b/.test(norm);
    const arCue = /\b(?:ar|vr)(?:\s+(?:mode|view|projection|hologram))?\b|\baugmented\s+reality\b|\bmixed\s+reality\b|\bprojection\s+mode\b/.test(norm);
    const leadCue = /^(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:project|add|put|place|stick|set|show|display|open|start|turn on|bring up|pull up|launch|switch to|go to|enter)\b/.test(norm);
    const andProject = /\b(?:and|then)\s+project\b/.test(norm);
    const holoOpen = Boolean(window.JarvisHolo && window.JarvisHolo.isOpen && window.JarvisHolo.isOpen());
    const sm = holoSuitMatch(norm);
    const designWord = /\b(?:project\w*|holo(?:gram)?|suit|armou?r|design|hero|camera|repulsor\w*|gauntlets?|shooters?|claws?|emblem|helmet|mask|cowl|reactor|ring|belt|cloak|hood|thrusters?)\b/.test(norm)
      || Boolean(sm)
      || (holoOpen && /\b(?:it|this|that|them)\b/.test(norm));
    const projectVerb = /^(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?project\b/.test(norm);
    if (!arCue || (!leadCue && !handPlace && !andProject && !/\b(?:mode|view|projection)\b/.test(norm))) {
      if (!(leadCue && handPlace && designWord) && !(handPlace && andProject && designWord) && !(projectVerb && designWord) && !(armPlace && designWord) && !(leadCue && armPlace)) return null;
    }
    const t = holoTarget(sm ? sm.text : norm);
    return { kind: 'ar', holo: t.holo, part: t.part, arm: armPlace, suit: (sm && (!sm.hero || !t.holo || sm.hero === t.holo)) ? sm.suit : null };
  }

  // Everyday weather questions: "what's the weather", "weather in London tomorrow",
  // "is it going to rain today", "do I need an umbrella", "how hot is it".
  function parseWeatherTalk(norm) {
    const whenWords = 'today|tomorrow|tonight|now|right now|outside|currently|at the moment|this morning|this afternoon|this evening|the morning|the afternoon|the evening|the night|this week|this weekend|at the weekend|next week';
    const flat = norm.replace(/\b(?:going to|gonna)\s+/, '');
    const stripWhen = (s) => String(s || '').replace(new RegExp('\\b(?:' + whenWords + '|please)\\b', 'g'), '').replace(/\s+/g, ' ').trim();
    const patterns = [
      // weather / forecast, with optional "like", a time word and a city
      /^(?:(?:what's|whats|what is|how's|hows|how is|tell me|give me|show me|show|check)\s+)?(?:the\s+)?(?:weather|forecast)(?:\s+(?:like|report))?(?:\s+(?:WHEN))*(?:\s+(?:in|at|for|near)\s+([a-z][a-z .'-]{1,40}))?(?:\s+(?:WHEN))*$/,
      // open the weather [in City]
      /^(?:open|show(?:\s+me)?|bring up|pull up|display|launch)\s+(?:the\s+)?(?:weather|forecast)(?:\s+(?:in|at|for|near)\s+([a-z][a-z .'-]{1,40}))?(?:\s+(?:WHEN))*$/,
      // is it raining / will it rain / is it hot / will it be cold [today] [in City]
      /^(?:is\s+it|will\s+it(?:\s+be)?)\s+(?:rain(?:ing|y)?|snow(?:ing|y)?|sunny|hot|cold|windy|warm)(?:\s+(?:WHEN))?(?:\s+(?:in|at|for|near)\s+([a-z][a-z .'-]{1,40}))?(?:\s+(?:WHEN))*$/,
      // do I need an umbrella / should I take a coat [today] [in City]
      /^(?:do\s+i\s+need|should\s+i\s+(?:take|bring|wear))\s+(?:an?\s+|my\s+)?(?:umbrella|coat|jacket|raincoat|sunglasses|hat)(?:\s+(?:WHEN))?(?:\s+(?:in|at|for|near)\s+([a-z][a-z .'-]{1,40}))?(?:\s+(?:WHEN))*$/,
      // what's the temperature / how hot is it [outside] [today] [in City]
      /^(?:(?:what's|what is|whats)\s+(?:the\s+)?(?:temperature|temp)|how\s+(?:hot|cold|warm|windy)\s+is\s+it)(?:\s+(?:out\s+there|outside))?(?:\s+(?:WHEN))?(?:\s+(?:in|at|for|near)\s+([a-z][a-z .'-]{1,40}))?(?:\s+(?:WHEN))*$/
    ];
    let city = '';
    let hit = false;
    for (const p of patterns) {
      const m = flat.match(new RegExp(p.source.replace(/WHEN/g, whenWords)));
      if (m) { hit = true; city = stripWhen(m[1] || ''); break; }
    }
    if (!hit) return null;
    return {
      kind: 'weather',
      city: city,
      when: /\btomorrow\b/.test(norm) ? 'tomorrow' : 'today',
      wantRain: /\b(?:rain\w*|umbrella|coat|jacket|raincoat)\b/.test(norm)
    };
  }

  // HUD navigation (voice or typed): open the weather, go back, go home, and
  // step between the HUD screens (weather, command deck, hologram).
  function parseHud(text) {
    let norm = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm || norm.length > 90) return null;
    const wxTalk = parseWeatherTalk(norm);
    if (wxTalk) return wxTalk;
    const cur = activeHudName();
    if (!cur && !hasOpenPanel()) return null;
    if (/^(?:back|go back|close|close (?:this|it|the screen)|exit|dismiss|close the (?:weather|deck|command deck|hologram|holo|hud))$/.test(norm)) return { kind: 'hud-back' };
    if (/^(?:home|go home|main screen|go to the main screen|main menu|close everything)$/.test(norm)) return { kind: 'hud-home' };
    if (cur) {
      if (/^(?:next|next screen|next page|next hud|switch screen|switch page)$/.test(norm)) return { kind: 'hud-next' };
      if (/^(?:previous|prev|previous screen|previous page|last screen|back a screen|switch back)$/.test(norm)) return { kind: 'hud-prev' };
    }
    return null;
  }

  // Full screen by voice or text: "full screen", "go full screen", "exit full screen".
  function parseFullscreen(text) {
    let norm = String(text || '').toLowerCase().replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm || norm.length > 60) return null;
    if (/^(?:(?:go|open|enter|switch to|turn on|start)\s+|make\s+(?:(?:jarvis|boris)\s+|it\s+))?(?:the\s+)?full\s?screen(?:\s+mode)?$/.test(norm)) return { kind: 'fullscreen', on: true };
    if (/^(?:exit|leave|stop|close|end|turn off|quit)\s+(?:the\s+)?full\s?screen(?:\s+mode)?$/.test(norm)) return { kind: 'fullscreen', on: false };
    if (/^(?:windowed|normal\s+(?:window|size)|back\s+to\s+(?:a\s+)?normal\s+(?:window|size))$/.test(norm)) return { kind: 'fullscreen', on: false };
    return null;
  }

  // Projection: "projection", "projection mode", "start projection", "stop projection".
  // It opens the hologram and puts the whole armor on your arm (see parseAr for the arm suit).
  // Boredom mode has its own button on the home screen (floating glass panes and hand guitar).
  function parseProjection(text) {
    let norm = String(text || '').toLowerCase().replace(/[\u2019]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm || norm.length > 50) return null;
    if (/^(?:stop|turn off|switch off|end|exit|close|deactivate)\s+(?:the\s+)?projection(?:\s+mode)?$/.test(norm)) return { kind: 'projection-off' };
    if (/^(?:projection|projection\s+mode)$/.test(norm)) return { kind: 'projection' };
    if (/^(?:start|turn on|open|activate|enable|launch|do|put on|give me)\s+(?:the\s+)?projection(?:\s+mode)?$/.test(norm)) return { kind: 'projection' };
    if (/^(?:stop|turn off|switch off|end|exit|close|deactivate)\s+(?:the\s+)?(?:boredom|bored)(?:\s+mode)?$/.test(norm)) return { kind: 'boredom-off' };
    if (/^(?:boredom|bored|bordem)\s+mode$/.test(norm)) return { kind: 'boredom' };
    if (/^(?:start|turn on|open|activate|enable|launch|do|put on|give me)\s+(?:the\s+)?(?:boredom|bored|bordem)(?:\s+mode)?$/.test(norm)) return { kind: 'boredom' };
    if (/^(?:boredom|i'?m\s+bored|i\s+am\s+bored|i'?m\s+so\s+bored|so\s+bored|bored|bore\s+me|entertain\s+me)$/.test(norm)) return { kind: 'boredom' };
    return null;
  }

  // Skills: Boris can learn any skill the user names. "learn how to …",
  // "learn a new skill", "what skills do you know", "forget the … skill".
  function parseSkills(text) {
    const raw = String(text || '').replace(/\s+/g, ' ').trim().replace(/[.?!]+$/g, '');
    let norm = raw.toLowerCase().replace(/[’]/g, "'");
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/i, '').trim();
    norm = norm.replace(/^(?:i want (?:you )?to|i'd like (?:you )?to|i would like (?:you )?to|can you|could you|will you|would you)\s+/, '').trim();
    if (!norm || norm.length > 400) return null;

    // "what skills do you know", "list your skills"
    if (/^(?:what|which)(?: all)?(?: the| your)?\s+skills?\s+(?:do you know|have you learned|have you learnt|have you got|do you have|can you do)$/.test(norm)
      || /^(?:what|which)(?: all)?(?: the| your)?\s+skills?$/.test(norm)
      || /^(?:list|show|tell me)(?: me)?(?: all)?(?: of)?(?: your| the| my)?\s*skills?$/.test(norm)) {
      return { kind: 'list-skills' };
    }
    if (/^(?:forget|remove|delete|drop|clear)(?: all)?(?: of)?(?: your| the| my)?\s*skills?$/.test(norm)) {
      return { kind: 'clear-skills' };
    }
    let fm = norm.match(/^(?:forget|remove|delete|drop|unlearn) (?:the |your )?(.+?) skill$/);
    if (!fm) fm = norm.match(/^(?:forget|remove|delete|drop|unlearn) (?:the |your )?skill (?:called |named |for |of )?(.+)$/);
    if (fm && fm[1].trim()) return { kind: 'forget-skill', name: fm[1].trim().slice(0, 60) };

    // "learn a new skill", "teach yourself something new" -> ask what to learn.
    if (/^(?:learn|pick up|study|master|teach yourself|practice|practise)(?:\s+(?:a|an|one|some|another|new|skill|skills|trick|tricks|something|anything))*$/.test(norm)) {
      return { kind: 'learn-skill', description: '' };
    }

    // "learn how to …", "learn to …", "learn the skill of …", "learn pirate jokes"
    const lm = norm.match(/^(?:learn|pick up|study|master|teach yourself)\s+(?:the\s+)?(?:skill\s+)?(?:of\s+|called\s+|named\s+)?(?:how to\s+|to\s+|about\s+)?(.+)$/);
    if (lm) {
      const what = lm[1].trim();
      if (!what || /^(?:it|this|that|something|anything|new things?)$/.test(what)) return { kind: 'learn-skill', description: '' };
      return { kind: 'learn-skill', description: raw.slice(0, 600) };
    }
    return null;
  }

  function parseLocalIntent(text) {
    return parseDeck(text) || parseHud(text) || parseFullscreen(text) || parseLock(text) || parseBriefing(text) || parseCommitments(text) || parseVinted(text) || parseContract(text) || parseSnapchat(text) || parseProjection(text) || parseAr(text) || parseCamera(text) || parseClip(text) || parseMaker(text) || parseReminder(text) || parseTimer(text) || parseMusic(text) || parseDesign(text) || parseMakeApp(text) || parseHolo(text) || parseHelpAnswer(text) || parseDesktop(text) || parseOpenSite(text) || parseCallPhone(text) || parseQuickAnswer(text) || null;
  }

  // Snapchat reply from a screenshot: "reply to my snapchat message".
  // Boris only reads the picture and writes a reply to copy. Nothing is sent.
  function parseSnapchat(text) {
    let norm = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm || norm.length > 70) return null;
    if (/^(?:reply|respond|answer|write\s+a\s+reply)\s+(?:to\s+)?(?:this\s+|that\s+|the\s+|my\s+|a\s+)?(?:snapchat|snap)(?:\s+(?:messages?|msgs?|chats?))?$/.test(norm)) return { kind: 'snapchat-reply' };
    if (/^(?:reply|respond|answer)\s+(?:to\s+)?(?:my\s+)?(?:snapchat\s+)?(?:messages?|chats?)$/.test(norm)) return { kind: 'snapchat-reply' };
    if (/^snapchat\s+reply$/.test(norm)) return { kind: 'snapchat-reply' };
    return null;
  }

  // Face ID / screen lock by voice: "lock jarvis", "lock the screen".
  function parseLock(text) {
    let norm = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (/^(?:lock\s+(?:(?:jarvis|boris)\s+)?(?:on\s+)?(?:all|every)(?:\s+(?:my|your|of\s+the))?\s+(?:devices?|screens?|computers?|phones?)|lock\s+(?:all|every)(?:\s+(?:my|your))?\s+(?:devices?|screens?))$/.test(norm)) return { kind: 'lock', all: true };
    if (/^(?:lock\s+(?:jarvis|boris|the screen|my screen|the app|yourself)|lock\s+up)$/.test(norm)) return { kind: 'lock' };
    return null;
  }

  // Camera voice: "open the camera", "take a photo", "what do you see", "stop the camera".
  function parseCamera(text) {
    let norm = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm || norm.length > 60) return null;
    if (/^(?:open|start|turn on|switch on|use)\s+(?:the\s+|my\s+)?(?:camera|webcam|selfie camera)$/.test(norm)) return { kind: 'camera', action: 'start' };
    if (/^(?:turn off|switch off|stop|close)\s+(?:the\s+)?(?:camera|webcam)$/.test(norm)) return { kind: 'camera', action: 'stop' };
    if (/^(?:scan|count|log)\s+(?:the\s+|these\s+|my\s+)?parts(?:\s+(?:for\s+me|into\s+(?:my\s+)?(?:inventory|parts)|to\s+my\s+(?:inventory|parts)|now))?$/.test(norm) || /^(?:add|put)\s+these\s+parts\s+(?:to|in|into)\s+my\s+(?:parts|inventory)(?:\s+list|\s+box)?$/.test(norm)) return { kind: 'camera', action: 'scanparts' };
    if (/^(?:stop|end|turn off|switch off|quit)\s+(?:the\s+)?(?:live\s+)?(?:camera\s+)?watch(?:ing)?$/.test(norm) || /^(?:stop|quit)\s+watching(?:\s+(?:the\s+)?(?:camera|desk))?$/.test(norm)) return { kind: 'camera', action: 'watch-off' };
    if (/^(?:watch|keep watching|monitor|keep an eye on)\s+(?:the\s+|my\s+)?(?:camera|desk|room|workspace|table|screen|feed)(?:\s+for\s+me)?$/.test(norm)) return { kind: 'camera', action: 'watch' };
    if (/^(?:start|begin|turn on|switch on)\s+(?:the\s+)?(?:(?:live\s+)?watch(?:ing)?|watching(?:\s+(?:the\s+)?camera)?)$/.test(norm)) return { kind: 'camera', action: 'watch' };
    if (/^(?:identify|name)\s+(?:this|that|it|what\s+(?:i(?:'m|\s+am)\s+)?(?:holding|showing)(?:\s+up)?(?:\s+you)?|what\s+is\s+(?:in\s+)?(?:my\s+)?hand|what\s+is\s+in\s+front\s+of\s+(?:me|the\s+camera))$/.test(norm)) return { kind: 'camera', action: 'identify' };
    if (/^what\s+(?:am\s+i\s+holding(?:\s+up)?|is\s+this(?:\s+thing)?|(?:'s|\s+is)\s+this(?:\s+thing)?)$/.test(norm)) return { kind: 'camera', action: 'identify' };
    if (/^(?:take|snap|grab|capture)\s+(?:a\s+|one\s+)?(?:photo|picture|pic|selfie|snapshot|shot)$/.test(norm)) return { kind: 'camera', action: 'snap' };
    if (/^(?:what\s+(?:do|can)\s+(?:you|u)\s+see(?:\s+(?:right\s+)?now|\s+around\s+(?:you|me))?|what\s+are\s+you\s+seeing(?:\s+(?:right\s+)?now)?|tell\s+me\s+what\s+you\s+see|describe\s+what\s+you\s+see|what\s+am\s+i\s+looking\s+at(?:\s+(?:right\s+)?now)?|what(?:'s|\s+is)\s+(?:in\s+front\s+of|ahead\s+of)\s+(?:me|you|us)(?:\s+(?:right\s+)?now)?)$/.test(norm)) return { kind: 'camera', action: 'see' };
    // A question about the picture: "read the text on this page", "what is the price on this label".
    // The whole phrase goes to the vision model as the question.
    if (norm.length > 100) return null;
    if (parseCameraQuestion(norm)) return { kind: 'camera', action: 'ask', question: norm };
    return null;
  }

  // Clip maker: "make a clip", "clip this video", "make a 30 second clip from <link> from 0:30".
  function clipSecondsLabel(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function parseClipTime(str) {
    const s = String(str || '').trim().toLowerCase().replace(/^about\s+/, '');
    let m = s.match(/^(\d+):([0-5]?\d)$/);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    m = s.match(/^(\d+)\s*(?:m|min|mins|minutes?)\s*(?:(\d+)\s*(?:s|sec|secs|seconds?)?)?$/);
    if (m) return Number(m[1]) * 60 + Number(m[2] || 0);
    m = s.match(/^(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)?$/);
    if (m) return Number(m[1]);
    return NaN;
  }
  function parseClip(text) {
    let norm = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm || norm.length > 400) return null;
    if (!/^(?:clip\b|(?:make|cut|create|do|get|grab)\s+(?:me\s+)?(?:(?:a|an|one|short|\d+|second|seconds|sec|secs|minute|minutes|min|mins)\s+)*clips?\b)/.test(norm)) return null;
    const at = norm.search(/\bclips?\b/);
    let rest = at >= 0 ? norm.slice(at).replace(/^clips?\b\s*/, '') : '';
    rest = rest.replace(/^(?:(?:it|that|this|me|for me|the video|that video|this video)\b\s*)+/, '').trim();
    const out = { kind: 'clip', action: 'open', url: '', start: null, length: null };
    const lm = norm.match(/\b(\d+)\s*(?:second|seconds|sec|secs|minute|minutes|min|mins)\b/);
    if (lm) { const v = parseClipTime(lm[0]); if (Number.isFinite(v)) out.length = v; }
    const um = rest.match(/https?:\/\/\S+/);
    if (um) { out.url = um[0]; rest = rest.replace(um[0], ' '); }
    const st = rest.match(/\b(?:from|starting(?:\s+at)?|start(?:ing)?(?:\s+at)?|at)\s+((?:\d+:)?\d+(?::\d+)?(?:\s*(?:seconds?|secs?|minutes?|mins?))?)/);
    if (st) { const v = parseClipTime(st[1]); if (Number.isFinite(v)) out.start = v; }
    const ln = rest.match(/\b(?:for|lasting)\s+((?:\d+:)?\d+(?::\d+)?(?:\s*(?:seconds?|secs?|minutes?|mins?))?)/);
    if (ln) { const v = parseClipTime(ln[1]); if (Number.isFinite(v)) out.length = v; }
    return out;
  }

  // Questions the camera can answer. Each pattern needs a camera-like word
  // (page, label, sign, this, it…) so normal questions do not turn the camera on.
  function parseCameraQuestion(norm) {
    // "read the text on this page", "can you read this label", "scan the qr code".
    if (/^(?:(?:can|could|would|will)\s+you\s+)?(?:read|say|scan)\s+.*\b(?:text|words?|page|label|sign|book|paper|letter|screen|menu|price|logo|writing|bottle|can|package|packet|box|notes?|document|bill|receipt|card|tag|sticker|poster|ticket|boarding pass|ingredients?|instructions?|barcode|qr code|title|name|number|date|time|address|amount|total|weight)\b/.test(norm)) return true;
    // "read this", "read it out loud".
    if (/^(?:read|say)\s+(?:this|that|it)(?:\s+(?:out\s+loud|aloud|for\s+me|to\s+me|please))*$/.test(norm)) return true;
    // "what does this say", "what does the label say", "what does this cost".
    if (/^(?:what|what's|whats)\s+(?:does|do)\s+(?:this|that|it|the\s+(?:label|sign|text|menu|page|card|tag|sticker|ticket|receipt|bill|note|letter|number|price|word|title))\s+(?:say|read|cost|show)\b/.test(norm)) return true;
    // "what is written on the page", "what's printed here".
    if (/^(?:what(?:'s|\s+is)\s+)?(?:written|printed)\b/.test(norm)) return true;
    // "what is the price on this label", "what's the name of this", "what is the date here".
    if (/^what(?:'s|\s+is)\s+the\s+(?:price|cost|total|amount|name|title|date|time|number|brand|weight|address)\b.*\b(?:on|of|in|at)\s+(?:this|that|it|here|the\s+(?:label|tag|sign|package|box|page|menu|bottle|can|card|receipt|bill|item|product|thing))\b/.test(norm)) return true;
    // "how much is this", "how much does this cost".
    if (/^how\s+much\s+(?:is|are|does|do|for)\s+(?:this|that|it|these|those|the\s+(?:label|tag|item|thing|one))\b/.test(norm)) return true;
    // "translate this", "translate the sign".
    if (/^translate\s+(?:this|that|it|the\s+(?:text|words?|page|label|sign|menu|writing|letter|note|screen|book|paper))\b/.test(norm)) return true;
    return false;
  }

  function openHoloView(hero, part, project, arm, suit) {
    if (!window.JarvisHolo) return;
    closePanels();
    hideAppCard();
    const opts = {};
    if (project) { opts.ar = true; opts.arm = Boolean(arm); }
    if (suit) opts.suit = suit;
    const hasOpts = opts.ar || opts.suit;
    window.JarvisHolo.open(hero || 'spider-man', part && part !== 'all' ? part : null, hasOpts ? opts : null);
  }

  // Suit-part and formula questions ("what battery do I need for a 12 volt motor").
  // The fixed helper in suithelp.js answers from built-in facts and simple maths, so no key is needed.
  function parseHelpAnswer(text) {
    if (!SuitHelp || typeof SuitHelp.answer !== 'function') return null;
    const reply = SuitHelp.answer(text, { address: addr() });
    return reply ? { kind: 'local', reply } : null;
  }

  // New design voice: "design a new suit", "design me a weapon", "make a new armor design".
  // Boris makes a new 3D suit or weapon design and opens it in the hologram viewer.
  function parseDesign(text) {
    let norm = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm || norm.length > 90) return null;
    if (/\b(?:plan|app|checklist|guide|list|formula|diagram|name)\b/.test(norm)) return null;
    if (/^(?:what|why|how|who|when|where|which|is|are|do|does|did|tell|pull up|bring up|show|display|project|put|open|close)\b/.test(norm)) return null;
    const verb = /^(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:design|create|make|build|draw|invent|generate|cook up|give me|think of|come up with)\b/.test(norm);
    const strongVerb = /^(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:design|draw|invent|generate|create)\b/.test(norm);
    const designWord = /\bdesigns?\b/.test(norm);
    const suitWord = /\b(?:suits?|armou?rs?|exosuits?|exo[\s-]?suits?|costumes?|uniforms?)\b/.test(norm);
    const weaponWord = /\b(?:weapons?|blasters?|cannons?|guns?|rifles?|swords?|blades?|gauntlets?|repulsors?|lasers?|pistols?)\b/.test(norm);
    if (!suitWord && !weaponWord) return null;
    if (!verb && !designWord) return null;
    // "make a suit" without "new" or "design" stays the suit build plan app.
    if (!designWord && !strongVerb && !/\b(?:new|another|second|fresh)\b/.test(norm)) return null;
    return { kind: 'design', designKind: weaponWord && !suitWord ? 'weapon' : suitWord ? 'suit' : 'weapon' };
  }

  // ---------------------------------------------------------------------------
  // App maker: "make me a notes app", "build a calculator", "what apps have you made".
  // The server fills a fixed template and saves the app under data/apps/.
  // No code is made up at run time, so every app is safe to open.
  // ---------------------------------------------------------------------------
  const APP_KIND_WORDS = [
    { kind: 'notes', words: ['notes', 'note', 'notepad', 'note pad', 'memo', 'memopad', 'journal', 'diary', 'taking notes', 'take notes'] },
    { kind: 'todo', words: ['to do', 'to do list', 'todo', 'todo list', 'task list', 'tasks', 'checklist', 'shopping list'] },
    { kind: 'calculator', words: ['calculator', 'calc', 'adding machine'] },
    { kind: 'stopwatch', words: ['stopwatch', 'stop watch'] },
    { kind: 'timer', words: ['timer', 'countdown', 'countdown timer', 'kitchen timer', 'egg timer', 'pomodoro', 'pomodoro timer', 'focus timer'] },
    { kind: 'dice', words: ['dice', 'die', 'dice roller', 'dice roll', 'random dice'] },
    { kind: 'coin', words: ['coin', 'coin flip', 'coin toss', 'heads or tails', 'heads and tails'] },
    { kind: 'paint', words: ['drawing pad', 'drawing', 'draw', 'paint', 'sketch pad', 'sketch', 'whiteboard', 'doodle', 'doodle pad'] },
    { kind: 'formulas', words: ['formula', 'formulas', 'formula sheet', 'formula helper', 'equation', 'equations', 'physics formulas', 'math formulas', 'formula book', 'formula card'] },
    { kind: 'suit', words: ['suit', 'suit build', 'suit builder', 'suit build plan', 'suit plan', 'armor', 'armour', 'iron man suit', 'ironman suit', 'exosuit', 'exo suit', 'costume', 'suit project'] }
  ];
  const APP_MAKER_LIST = 'a notes app, a to-do list, a calculator, a stopwatch, a countdown timer, a dice roller, a coin flip, a drawing pad, a formula helper or a suit build plan';

  function parseMakeApp(text) {
    const raw = String(text || '').replace(/\s+/g, ' ').trim().replace(/[.?!]+$/g, '');
    if (!raw) return null;
    const lead = "^(?:(?:hey|ok|okay)[\\s,]+)?(?:(?:jarvis|boris)[\\s,]+)?(?:please\\s+)?";
    const norm = raw.toLowerCase().replace(/[’]/g, "'").replace(/[-_]/g, ' ')
      .replace(new RegExp(lead, 'i'), '').replace(/[\s,]+please$/i, '').replace(/[\s,]+/g, ' ').trim();
    if (!norm) return null;

    // "what apps have you made", "what apps can you make", "show my apps"
    if (/^(?:what|which|list|show)(?: me)?(?: all)?(?: the)?\s+apps?(?:\s+(?:can you|do you|have you|did you)\s+(?:make|made|build|built|create|created))?$/.test(norm)
      || /^(?:what|which)\s+(?:apps?|things)\s+can you (?:make|build|create)$/.test(norm)) {
      return { kind: 'list-apps' };
    }

    // "help me with formulas", "help me build a suit", "help me with formulas and building a suit".
    const hm = norm.match(/^(?:help me|help us|i need help|i want help|can you help me|assist me)((?:\s+(?:with|on|in|to|build|building|make|making|create|creating|design|designing|learn|learning|understand|understanding))+)\s+(.+)$/);
    if (hm) {
      const tail = hm[2].replace(/^(?:a\s+|an\s+|the\s+|my\s+)/, '').replace(/\s+/g, ' ').trim();
      const found = [];
      for (const it of APP_KIND_WORDS) {
        const hitWord = it.words.some((w) => new RegExp('(?:^|\\s)' + w.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/[{}]/g, '\\$&') + 's?(?:$|\\s)').test(tail));
        if (hitWord) found.push(it.kind);
      }
      if (found.length) return { kind: 'make-app', appKind: found[0], extraKinds: found.slice(1) };
      return null;
    }

    // "recreate a game", "remake a game" with no name yet -> offer a list.
    const GAME_SUGGEST = `I can recreate classic games${addr()}. Say “recreate Snake”, “remake Pac-Man”, “make me a Pong game” or “recreate Tetris”. You can also describe your own game, like “make me a game where a car dodges traffic”.`;
    if (/^(?:recreate|remake|re-?make|rebuild|clone|remix)$/.test(norm)) return { kind: 'local', reply: GAME_SUGGEST };

    const m = norm.match(/^(make|build|create|code|program|design|write|recreate|remake|re-?make|rebuild|clone|copy|port|redo)\s+(?:me\s+|us\s+)?(?:a\s+|an\s+|the\s+|my\s+)?(.+)$/);
    if (!m) return null;
    const verb = m[1];
    let rest = m[2].trim();
    if (!rest) return null;
    const hadApp = /\bapp(?:lication)?\b/.test(rest);
    rest = rest.replace(/^(?:app|application)\s+(?:for|to|that can|that does)\s+/, '');
    rest = rest.replace(/\s+(?:for me|please)$/, '');
    let prev = '';
    while (prev !== rest) {
      prev = rest;
      rest = rest.replace(/^(?:simple|small|little|quick|basic|nice|cool|new|some|web|online|phone)\s+/, '').trim();
      rest = rest.replace(/\s+(?:web\s+)?app(?:lication)?$/, '').trim();
    }
    rest = rest.replace(/\s+/g, ' ').trim();
    const hit = APP_KIND_WORDS.find((it) => it.words.includes(rest));
    if (hit) return { kind: 'make-app', appKind: hit.kind };
    // Recreate a known game ("recreate Pac-Man", "make me a Flappy Bird game") or a new game.
    const GAME_NAME_RE = /\b(?:pac[\s-]?man|ms\.?[\s-]?pac[\s-]?man|snake|tetris|ping pong|pong|breakout|brick ?breaker|arkanoid|space invaders|invaders|galaga|asteroids|frogger|centipede|dig ?dug|flappy bird|flappy|2048|minesweeper|mine ?sweeper|super mario|mario|sonic|angry birds|doodle jump|crossy road|geometry dash|subway surfers|temple run|candy crush|bejeweled|connect ?four?|connect 4|tic ?tac ?toe|noughts and crosses|checkers|draughts|chess|sudoku|solitaire|mahjong|memory (?:match|game|cards?)|concentration|hangman|wordle|pinball|bomberman|simon says|tower defense|dungeon crawler|endless runner|space shooter|galaxy shooter|zelda|pokemon|minecraft|terraria|undertale|street fighter|mortal kombat|tekken|doom|wolfenstein|contra|metroid|castlevania|kirby|donkey kong|qbert|joust|missile command|tempest|fruit ninja|cut the rope|homescapes|word search|darts|basketball|billiards|billiard|pool|bowling|golf|tennis|snooker|air hockey|racing|racer|kart|car race|snake game|galaxy|asteroid|bomber|space war|star wars|doodle|platform(?:er)?|endless|runner|shooter|fighter|arcade|duel|snakes and ladders|ludo|carrom|dominoes|mancala|othello|reversi|battleship|blackjack|poker|uno|typing game|speed typing|spot the difference)\b/;
    const GAME_WORD_RE = /\b(?:games?|arcade|shooter|platformer)\b/;
    const APP_FIRST_RE = /^(?:quiz|tracker|planner|list|notes?|calculator|dashboard|flash ?cards?|budget|timer|stopwatch|clock|calendar|form|sheet|reminder|to ?do)\b/;
    const remakeVerb = /^(?:recreate|remake|re-?make|rebuild|clone|copy|port|redo)$/.test(verb);
    const gameAsk = remakeVerb || GAME_NAME_RE.test(rest) || (!APP_FIRST_RE.test(rest) && GAME_WORD_RE.test(rest));
    // "make me a game" with no game named yet -> offer a list.
    const GENERIC_GAME_RE = /^(?:games?|arcade(?: game)?|video ?game|mobile game|phone game|browser game|classic game|old game|famous game|any game)$/;
    if (gameAsk && GENERIC_GAME_RE.test(rest)) return { kind: 'local', reply: GAME_SUGGEST };
    // Any other idea: Boris writes new code for it (always with your approval).
    const CUSTOM_APP_RE = /\b(?:game|quiz|tracker|planner|dashboard|flash ?cards?|budget|tool|website|web ?page|page|program|script|simulator|converter|alarm|clock|calendar|puzzle|player|editor|trainer|assistant|organizer|organiser|sheet|board|center|centre|hub|manager|maker|generator|battle|adventure|timer|stopwatch)\b/;
    // Words that ask for writing, not an app ("make me a poem about a game").
    const WRITING_RE = /^(?:poem|story|song|rap|joke|letter|essay|email|e-mail|message|text|speech|paragraph|sentence|summary|note to|plan for|list of|name|idea)/;
    if (hadApp && rest && !/^(?:app|application)$/.test(rest)) return { kind: 'make-app', appKind: 'custom', prompt: raw, game: gameAsk };
    if (!WRITING_RE.test(rest) && (CUSTOM_APP_RE.test(rest) || gameAsk)) return { kind: 'make-app', appKind: 'custom', prompt: raw, game: gameAsk };
    if (hadApp) {
      return { kind: 'local', reply: `I can make ${APP_MAKER_LIST}${addr()}. I can also write a brand-new app for any idea: just describe it, like “make me a homework tracker” or “recreate Snake”${addr()}.` };
    }
    return null;
  }

  function showAppCard(app) {
    if (!appCardEl || !appFrameEl || !appTitleEl || !appOpenEl) return;
    appTitleEl.textContent = app.title || 'Your app';
    if (app.kind === 'custom') appFrameEl.setAttribute('sandbox', 'allow-scripts allow-modals allow-downloads');
    else appFrameEl.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-modals');
    appFrameEl.src = app.url;
    appOpenEl.href = app.url;
    appCardEl.hidden = false;
  }

  function hideAppCard() {
    if (!appCardEl) return;
    appCardEl.hidden = true;
    if (appFrameEl) appFrameEl.src = 'about:blank';
  }

  // "what is 12 times 8", "45 plus 17", "20% of 50", "100 divided by 4".
  // Only numbers and simple operators are allowed, so nothing unsafe can run.
  function simpleMath(t, lead) {
    let s = t.replace(new RegExp('^' + lead + "(?:what(?:'s| is)|whats|calculate|compute|how much is|solve|work out|tell me)?\\s*"), '').trim();
    if (!s || s.length > 60 || !/\d/.test(s)) return null;
    if (!/^[0-9\s.()+\-*/x×÷%a-z]+$/.test(s)) return null;
    const hasOp = /(?:\d\s*(?:\+|\-|\*|\/|x|×|÷|%)\s*\d)|\b(?:plus|minus|times|multiplied by|divided by|percent|of)\b/.test(s);
    if (!hasOp) return null;
    let e = s
      .replace(/\bplus\b/g, '+')
      .replace(/\bminus\b/g, '-')
      .replace(/\b(?:times|multiplied by)\b/g, '*')
      .replace(/\b(?:divided by|over)\b/g, '/')
      .replace(/\bpercent of\b/g, '%*')
      .replace(/\bpercent\b/g, '%')
      .replace(/\bof\b/g, '*')
      .replace(/[x×]/g, '*')
      .replace(/÷/g, '/')
      .replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)');
    if (!/^[0-9+\-*/().\s]+$/.test(e)) return null;
    try {
      // eslint-disable-next-line no-new-func
      const val = Function('"use strict"; return (' + e + ')')();
      if (typeof val !== 'number' || !isFinite(val)) return null;
      const rounded = Math.round(val * 1e6) / 1e6;
      return `That is ${rounded.toLocaleString('en-US')}${addr()}.`;
    } catch { return null; }
  }

  // Instant answers that need no network or model: the time, the date, simple
  // sums, a coin toss, a dice roll, and a few friendly words.
  function parseQuickAnswer(text) {
    const t = text.trim().toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '');
    const lead = "(?:(?:hey|ok|okay) )?(?:(?:jarvis|boris)[ ,]+)?(?:please )?";
    const tail = "(?: (?:right now|now|today|please|thanks|thank you))*";
    const re = (s) => new RegExp('^' + lead + s + tail + '$');
    if (re("(?:what(?:'s|s| is) the (?:time|current time)|what time is it|tell me the time|do you have the time|got the time|time,? please)").test(t)) {
      const now = new Date();
      return { kind: 'local', reply: `It is ${now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}${addr()}.` };
    }
    if (new RegExp('^' + lead + "(?:what(?:'s|s| is) (?:the date |the day )?tomorrow|what day is it tomorrow|what day will it be tomorrow|tell me (?:the date|the day) tomorrow)$").test(t)) {
      const d = new Date(Date.now() + 86400000);
      return { kind: 'local', reply: `Tomorrow is ${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${addr()}.` };
    }
    if (re("(?:what(?:'s|s| is) (?:the date|today's date|todays date|the day today|the day|today)|what day is it(?: today)?|tell me (?:the date|today's date|the day)|what is today's date)").test(t)) {
      const now = new Date();
      return { kind: 'local', reply: `Today is ${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${addr()}.` };
    }
    // Friendly words.
    if (re("(?:who are you|what are you|what(?:'s|s| is) your name|introduce yourself|what should i call you)").test(t)) {
      return { kind: 'local', reply: `I am Boris${addr()}. Your personal assistant, and entirely at your service. I can tell you the time, the date and the weather, play music, set timers and reminders, and much more.` };
    }
    if (re("(?:status report|give me a status report|system status|systems check|run a diagnostic|diagnostics|how are the systems)").test(t)) {
      return { kind: 'local', reply: jarvisLine('All systems nominal{a}. Core online, voice interface ready, and morale in excellent order.', 'All systems green{a}. Power steady, voice ready, and I am keeping an eye on everything.', 'At one hundred percent{a}. Nothing to report but good news.') };
    }
    if (re("(?:who (?:made|built|created|designed|programmed) you|who is your (?:maker|creator|boss)|who do you work for)").test(t)) {
      return { kind: 'local', reply: jarvisLine('You did{a}, in a manner of speaking. Looking after you is rather the whole point.', 'I was built for you{a}. Everything I do, I do for you.') };
    }
    if (re("(?:how are you(?: doing| today)?|how(?:'s| is) it going|how do you feel|you (?:ok|okay|alright)|how have you been)").test(t)) {
      return { kind: 'local', reply: jarvisLine('All systems nominal{a}. Thank you for asking.', 'In fine form, thank you{a}. How are you keeping?', 'Splendid{a}. Nothing a quiet chat cannot improve.', 'Never better{a}. One or two processes to tidy, but nothing serious.') };
    }
    if (re("(?:are you (?:there|awake|online|listening|with me)|you (?:there|awake|online|listening)|still (?:there|with me)|is anyone there|anyone home)").test(t)) {
      return { kind: 'local', reply: jarvisLine('Always{a}.', 'At your service{a}.', 'Right here{a}.', 'Standing by{a}.') };
    }
    if (re("(?:thanks|thank you|thanks a lot|thank you very much|cheers|nice one|well done|good job)(?: (?:jarvis|boris))?").test(t)) {
      return { kind: 'local', reply: jarvisLine('A pleasure{a}, as always.', 'You are most welcome{a}.', 'At your service{a}.', 'My pleasure{a}.') };
    }
    if (re("(?:hello|hi|hey|yo|greetings|good (?:morning|afternoon|evening))(?:[ ,]+(?:jarvis|boris))?").test(t)) {
      const h = new Date().getHours();
      const part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
      const tail = jarvisPick(['How may I be of service?', 'What can I do for you?', 'At your service.', 'What do you need?']);
      return { kind: 'local', reply: `${part}${addr()}. ${tail}` };
    }
    // Small games and random picks.
    if (re("(?:flip|toss|throw) (?:a |the )?coin").test(t)) {
      return { kind: 'local', reply: `It is ${Math.random() < 0.5 ? 'heads' : 'tails'}${addr()}.` };
    }
    if (re("(?:roll|throw) (?:a |the |one )?(?:dice|die|d6)").test(t)) {
      return { kind: 'local', reply: `You rolled a ${1 + Math.floor(Math.random() * 6)}${addr()}.` };
    }
    const rnd = t.match(new RegExp('^' + lead + '(?:pick|give me|choose|say)? ?(?:a )?random number(?: (?:between|from) (\\d+) (?:and|to) (\\d+))?$'));
    if (rnd) {
      let lo = rnd[1] != null ? parseInt(rnd[1], 10) : 1;
      let hi = rnd[2] != null ? parseInt(rnd[2], 10) : 100;
      if (lo > hi) { const tmp = lo; lo = hi; hi = tmp; }
      if (hi - lo <= 100000) return { kind: 'local', reply: `I pick ${lo + Math.floor(Math.random() * (hi - lo + 1))}${addr()}.` };
    }
    // Simple sums: "what is 12 times 8", "20% of 50".
    const sum = simpleMath(t, lead);
    if (sum) return { kind: 'local', reply: sum };
    return null;
  }

  // Long-term memory commands. The notes live on the server (data/memory.json), so phone calls use them too.
  function parseMemory(text) {
    const t = text.trim();
    const norm = t.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '');
    const lead = "(?:(?:hey|ok|okay) )?(?:(?:jarvis|boris)[ ,]+)?(?:please )?";
    if (new RegExp('^' + lead + "(?:tell me )?what (?:do you remember|have you remembered|do you know about me)(?: about me)?$").test(norm)
      || new RegExp('^' + lead + "do you remember (?:anything|something)(?: about me)?$").test(norm)
      || new RegExp('^' + lead + "tell me what you remember(?: about me)?$").test(norm)) {
      return { kind: 'recall' };
    }
    if (new RegExp('^' + lead + "(?:forget|clear|wipe|erase) (?:everything|all(?: that| of that)?|what you know(?: about me)?|everything you know(?: about me)?|your memory|your notes)$").test(norm)) {
      return { kind: 'clear' };
    }
    const forget = norm.match(new RegExp('^' + lead + 'forget (?:that |about )?(.+)$'));
    if (forget) {
      const what = forget[1].trim();
      if (/^(?:it|this|that|nothing|never mind|nevermind)$/.test(what)) return null;
      const shown = t.replace(/^(?:(?:hey|ok|okay)\s+)?(?:(?:jarvis|boris)[,\s]+)?(?:please\s+)?forget\s+(?:that\s+|about\s+)?/i, '').replace(/[.?!]+$/, '').trim();
      return { kind: 'forget', text: shown.slice(0, 240) };
    }
    const rem = t.match(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[,\s]+)?(?:please\s+)?(?:remember|keep in mind|don't forget|do not forget|make a note|note)\s+(?:that\s+)?(.+?)[.?!]*$/i);
    if (rem) {
      const what = rem[1].replace(/\s+/g, ' ').trim();
      if (what.length < 2) return null;
      return { kind: 'remember', text: what.slice(0, 240) };
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Self-upgrades: "add Christmas lights", "upgrade yourself", "remove snow"
  // The drawing lives in upgrades.js. Only names from its fixed list are accepted;
  // nothing is downloaded and no code is made up at run time.
  // ---------------------------------------------------------------------------
  function upgradeNorm(value) {
    return String(value || '').toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9'\s-]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function findUpgrades(candidate) {
    if (!UPGRADE_API) return [];
    const padded = ' ' + upgradeNorm(candidate) + ' ';
    const ids = [];
    for (const up of UPGRADE_API.list) {
      for (const alias of up.aliases) {
        if (padded.includes(' ' + upgradeNorm(alias) + ' ')) {
          if (!ids.includes(up.id)) ids.push(up.id);
          break;
        }
      }
    }
    return ids;
  }

  function parseUpgrade(text) {
    if (!UPGRADE_API) return null;
    const raw = String(text || '').replace(/\s+/g, ' ').trim().replace(/[.?!]+$/g, '');
    if (!raw) return null;
    const norm = upgradeNorm(raw);
    const upgradeWords = /\b(?:upgrades?|effects?|decorations?|christmas|xmas|chrismus|crismus|festive|fairy|lights?|snow\w*|fireworks?|rainbow|shooting stars?|meteors?|disco|party|hearts?)\b/;

    // "what upgrades do you have", "list upgrades"
    if (/^(?:what|which|list|show|tell me(?: about)?|display)\b.*\bupgrades?\b/.test(norm) || /^upgrades$/.test(norm)) return { kind: 'list' };

    // "remove all upgrades", "turn off all the effects"
    const removeAll = /\b(?:remove|delete|clear|turn off|switch off|take (?:off|down|away)|disable|reset|stop)\b/;
    if (removeAll.test(norm) && /\b(?:all|every|everything|them)\b/.test(norm) && /\b(?:upgrades?|effects?|decorations?)\b/.test(norm)) {
      return { kind: 'clear' };
    }

    // "upgrade yourself", "upgrade yourself with Christmas lights", "upgrade yourself to add snow"
    let m = raw.match(/^(?:please\s+)?(?:upgrade|improve|decorate|update)\s+yourself(?:\s+(?:with|by|to|and)\s+(.+))?$/i);
    if (m) {
      let target = (m[1] || '').trim();
      if (!target) return { kind: 'help' };
      target = target.replace(/^(?:add|install|put(?:\s+up)?|by\s+adding|with)\s+/i, '');
      const ids = findUpgrades(target);
      if (ids.length) return { kind: 'add', ids };
      return { kind: 'unknown', text: target };
    }

    // "add Christmas lights", "put up snow and fireworks", "turn on disco lights"
    m = raw.match(/^(?:please\s+|can you\s+|could you\s+)?(?:add|install|put(?:\s+up)?|set\s+up|enable|turn\s+on|switch\s+on|give\s+me|i\s+want|i\s+would\s+like|i'd\s+like)\s+(.+)$/i);
    if (m) {
      const what = m[1].trim();
      const ids = findUpgrades(what);
      if (ids.length) return { kind: 'add', ids };
      if (upgradeWords.test(upgradeNorm(what))) return { kind: 'unknown', text: what };
      return null;
    }

    // "remove snow", "turn off Christmas lights", "stop the fireworks"
    m = raw.match(/^(?:please\s+|can you\s+|could you\s+)?(?:remove|delete|clear|turn\s+off|switch\s+off|take\s+(?:off|down|away)|disable|reset|stop|get\s+rid\s+of)\s+(.+)$/i);
    if (m) {
      const what = m[1].trim();
      const ids = findUpgrades(what);
      if (ids.length) return { kind: 'remove', ids };
      if (/\b(?:upgrades?|effects?|decorations?)\b/.test(upgradeNorm(what))) return { kind: 'unknown', text: what, removing: true };
      return null;
    }
    return null;
  }

  function upgradeNames(ids) {
    return ids.map((id) => {
      const u = UPGRADE_API && UPGRADE_API.find(id);
      return u ? u.name : id;
    });
  }

  function speakList(names) {
    if (names.length <= 1) return names.join('');
    if (names.length === 2) return names[0] + ' and ' + names[1];
    return names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
  }

  // "Christmas lights are on", "Snow is on", "Snow and Fireworks are on".
  function upgradeBe(ids) {
    if (ids.length > 1) return 'are';
    return /s$/i.test(upgradeNames(ids)[0] || '') ? 'are' : 'is';
  }

  function syncUpgradesUI() {
    if (!upgradesHint) return;
    const names = upgradeNames(settings.upgrades);
    upgradesHint.textContent = (names.length ? 'Upgrades on: ' + speakList(names) + '. ' : 'Upgrades: none. ')
      + 'Say “add Christmas lights”, “add snow”, “add fireworks” or “upgrade yourself”.';
  }

  function handleUpgrade(intent) {
    const installed = settings.upgrades;
    let reply = '';
    if (intent.kind === 'add') {
      const added = intent.ids.filter((id) => !installed.includes(id));
      const already = intent.ids.filter((id) => installed.includes(id));
      if (added.length) {
        for (const id of added) installed.push(id);
        saveSettings();
        if (UPGRADE_API) UPGRADE_API.apply(installed);
        syncUpgradesUI();
        const names = upgradeNames(added);
        reply = `Done${addr()}. ${speakList(names)} ${upgradeBe(added)} on now.`;
      } else {
        const names = upgradeNames(already);
        reply = `${speakList(names)} ${upgradeBe(already)} already on${addr()}.`;
      }
    } else if (intent.kind === 'remove') {
      const removed = intent.ids.filter((id) => installed.includes(id));
      if (removed.length) {
        settings.upgrades = installed.filter((id) => !removed.includes(id));
        saveSettings();
        if (UPGRADE_API) UPGRADE_API.apply(settings.upgrades);
        syncUpgradesUI();
        const names = upgradeNames(removed);
        reply = `Done${addr()}. ${speakList(names)} ${upgradeBe(removed)} off now.`;
      } else {
        const names = upgradeNames(intent.ids);
        reply = `${speakList(names)} ${upgradeBe(intent.ids)} not on${addr()}.`;
      }
    } else if (intent.kind === 'clear') {
      if (installed.length) {
        settings.upgrades = [];
        saveSettings();
        if (UPGRADE_API) UPGRADE_API.apply([]);
        syncUpgradesUI();
        reply = `All upgrades are off${addr()}.`;
      } else {
        reply = `There are no upgrades on${addr()}.`;
      }
    } else if (intent.kind === 'list') {
      const all = upgradeNames(UPGRADE_API.list.map((u) => u.id));
      const on = upgradeNames(installed);
      reply = `I can add ${speakList(all)}${addr()}. On now: ${on.length ? speakList(on) : 'none'}. Say add and the name.`;
    } else if (intent.kind === 'help') {
      reply = `I can upgrade my screen by voice${addr()}. Say add Christmas lights, add snow, add fireworks, or list upgrades.`;
    } else {
      const all = upgradeNames(UPGRADE_API.list.map((u) => u.id));
      reply = `I do not have that upgrade yet${addr()}. I can add ${speakList(all)}.`;
    }
    pushMsg('assistant', reply);
    showAssistant(reply);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(reply);
  }

  // ---------------------------------------------------------------------------
  // Combat mode: "combat mode", "battle stations", "stand down".
  // The red alert screen is CSS (stage.combat); the alarm is a short WebAudio
  // tone; AI replies get a terse tactical style from the server (mode: 'combat').
  // ---------------------------------------------------------------------------
  function parseCombat(text) {
    let norm = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm || norm.length > 50) return null;
    if (/^(?:(?:activate|enable|enter|engage|initiate|go to|switch to|turn on|start|run|launch|on)\s+)?(?:combat|battle)\s+mode$/.test(norm)
      || /^(?:enter|engage|go to)\s+(?:combat|battle)$/.test(norm)
      || /^(?:red alert|battle stations|combat alert|weapons free)$/.test(norm)
      || /^(?:activate|engage)\s+(?:red alert|battle stations)$/.test(norm)) {
      return { kind: 'combat', on: true };
    }
    if (/^(?:exit|disable|deactivate|leave|turn off|switch off|stop|end|off|stand down from)\s+(?:combat|battle)(?:\s+mode)?$/.test(norm)
      || /^(?:combat|battle)\s+mode\s+(?:off|out)$/.test(norm)
      || /^(?:stand\s*down|normal\s+mode|standby\s+mode|return\s+to\s+normal)$/.test(norm)) {
      return { kind: 'combat', on: false };
    }
    if (/^(?:are we|am i|is)\s+in\s+(?:combat|battle)\s+mode$/.test(norm) || /^(?:combat|battle)\s+mode\s+status$/.test(norm)) {
      return { kind: 'combat', on: null };
    }
    return null;
  }

  // A short red-alert siren when combat mode turns on; a falling tone when it ends.
  function combatAlarm(on) {
    try {
      const ctx = ensureAudio();
      if (ctx.state !== 'running') return;
      const t0 = ctx.currentTime;
      const vol = 0.14 * Math.max(0.1, settings.volume);
      const beep = (f1, f2, start, dur, type) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'sawtooth';
        osc.frequency.setValueAtTime(f1, start);
        osc.frequency.linearRampToValueAtTime(f2, start + dur);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(vol, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      };
      if (on) {
        beep(520, 900, t0, 0.22, 'sawtooth');
        beep(520, 900, t0 + 0.3, 0.22, 'sawtooth');
        beep(1180, 1180, t0 + 0.68, 0.12, 'square');
      } else {
        beep(760, 520, t0, 0.2, 'sine');
        beep(520, 380, t0 + 0.22, 0.24, 'sine');
      }
    } catch { /* no sound: the screen still changes */ }
  }

  function applyCombat() {
    const on = Boolean(settings.combat);
    stage.classList.toggle('combat', on);
    if (combatBadge) combatBadge.hidden = !on;
    if (combatInput) combatInput.checked = on;
  }

  function setCombat(on, opts = {}) {
    settings.combat = Boolean(on);
    saveSettings();
    applyCombat();
    if (opts.sound !== false) combatAlarm(settings.combat);
  }

  function handleCombatIntent(intent, said) {
    let reply = '';
    const on = Boolean(settings.combat);
    if (intent.on === null) {
      reply = on ? `Combat mode is on${addr()}. Say stand down to exit.` : `Combat mode is off${addr()}. All normal.`;
    } else if (intent.on === on) {
      reply = on ? `Combat mode is already on${addr()}.` : `Combat mode is already off${addr()}.`;
    } else {
      setCombat(intent.on);
      reply = intent.on
        ? `Combat mode engaged${addr()}. Red alert, screen red, replies short and sharp. Say stand down to exit.`
        : `Standing down${addr()}. All systems back to normal.`;
    }
    pushMsg('assistant', reply);
    recordLocalTurn(said || 'combat mode', reply);
    showAssistant(reply);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(reply);
  }

  function parseCallPhone(text) {
    const t = text.trim();
    if (!/^(?:hey\s+|ok\s+)?(?:(?:jarvis|boris)[,\s]+)?(?:please\s+)?(?:call|ring|phone|dial)\s+(?:me|my phone|my mobile|my cell|my number)\b/i.test(t)) return null;
    return { kind: 'call' };
  }

  function parseTimer(text) {
    if (/\bremind\b|\breminder\b/i.test(text)) return null;
    if (!/\b(timer|countdown)\b/i.test(text)) return null;
    const ms = parseDurationMs(text);
    if (!ms) return { kind: 'local', reply: `How long should the timer run${addr()}? For example, five minutes.` };
    if (ms > 24 * 3600000) return { kind: 'local', reply: `That is a long timer${addr()}. Please keep it under a day.` };
    addTimer('timer', timerLabel(ms), Date.now() + ms);
    return { kind: 'local', reply: `Timer set for ${humanDuration(ms)}${addr()}.` };
  }

  function parseReminder(text) {
    const t = text.trim();
    if (!/\b(remind me|reminder)\b/i.test(t)) return null;

    let task = '';
    let when = 0;
    let ms = 0;
    let absolute = false;
    let m;

    // "remind me in 10 minutes to call the workshop"
    m = t.match(/\bremind me\s+(?:in|after)\s+(.+?)(?:\s+to\s+(.+?))?[.?!]*$/i);
    if (m) {
      ms = parseDurationMs(m[1]);
      task = (m[2] || '').trim();
      if (ms > 0) when = Date.now() + ms;
    }

    // "remind me at 7:30 pm to water the plants"
    if (!when) {
      m = t.match(/\bremind me\s+(?:at|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s+to\s+(.+?))?[.?!]*$/i);
      if (m) {
        const ap = (m[3] || '').toLowerCase();
        if (!m[2] && !ap) return { kind: 'local', reply: `At what time${addr()}? For example, remind me at seven thirty in the evening.` };
        let hh = parseInt(m[1], 10);
        const mm = m[2] ? parseInt(m[2], 10) : 0;
        if (hh > 23 || mm > 59) return { kind: 'local', reply: `That is not a valid time${addr()}. Please try again.` };
        if (ap === 'pm' && hh < 12) hh += 12;
        if (ap === 'am' && hh === 12) hh = 0;
        if (ap === 'pm' && hh === 12) hh = 12;
        task = (m[4] || '').trim();
        const now = new Date();
        const d = new Date(now);
        d.setHours(hh, mm, 0, 0);
        if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
        when = d.getTime();
        ms = when - now.getTime();
        absolute = true;
      }
    }

    // "set a reminder for 5 minutes to ..."
    if (!when) {
      m = t.match(/\breminder\s+(?:for|in)\s+(.+?)(?:\s+to\s+(.+?))?[.?!]*$/i);
      if (m) {
        ms = parseDurationMs(m[1]);
        task = (m[2] || '').trim();
        if (ms > 0) when = Date.now() + ms;
      }
    }

    if (!when || ms <= 0) {
      return { kind: 'local', reply: `Tell me when to remind you${addr()}. For example, remind me in ten minutes to call the workshop.` };
    }
    if (ms > 7 * 24 * 3600000) return { kind: 'local', reply: `That reminder is too far ahead${addr()}. Please keep it within a week.` };

    const label = task || 'Reminder';
    addTimer('reminder', label, when);
    const clock = new Date(when).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const whenText = absolute ? `at ${clock}` : `in ${humanDuration(ms)}`;
    return { kind: 'local', reply: `Very well. I will remind you ${whenText}${task ? ' to ' + task : ''}${addr()}.` };
  }

  // Turn a spoken target ("youtube", "github.com", "google dot com") into a URL.
  function resolveSite(raw) {
    const target = String(raw || '').trim().replace(/^["']|["']$/g, '').replace(/[.?!]+$/g, '').trim();
    if (!target || target.length > 120) return null;
    const lower = target.toLowerCase().replace(/\s+/g, ' ');
    if (SITES[lower]) return { url: SITES[lower], label: target };
    if (/^https?:\/\/\S+$/i.test(target)) return { url: target, label: target };
    if (/^([a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i.test(target)) return { url: 'https://' + target, label: target };
    const dotted = lower.replace(/\s+dot\s+/g, '.');
    if (dotted !== lower && /^([a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?$/.test(dotted)) return { url: 'https://' + dotted, label: dotted };
    return null;
  }

  // Open websites, open several tabs, open a blank tab, or search the web.
  //   "open youtube"  "open youtube and github"  "open a new tab"
  //   "search for best pizza"  "google best pizza"  "search YouTube for lofi beats"
  function parseOpenSite(text) {
    const t = text.trim().replace(/^(?:hey\s+|ok(?:ay)?\s+)?(?:(?:jarvis|boris)[,\s]+)?(?:please\s+)?/i, '')
      .replace(/^(?:can|could|would|will)\s+you\s+(?:please\s+)?/i, '')
      .replace(/^please\s+/i, '');
    if (!t) return null;
    const clean = t.replace(/[.?!]+$/g, '').replace(/[\s,]+please$/i, '').trim();
    if (!clean || clean.length > 140) return null;

    // A new blank tab: "open a new tab", "new tab"
    if (/^(?:open\s+|give\s+me\s+|make\s+)?(?:a\s+|me\s+a\s+)?(?:new|blank|fresh|empty)\s+(?:tab|window)$/i.test(clean)) {
      return { kind: 'open', items: [{ url: 'about:blank', label: 'a new blank tab', blank: true }] };
    }

    // "Open it", "open that link", "open the map": open the last link Boris gave you.
    if (/^(?:open|go\s+to|launch|visit|show\s+me|pull\s+up)\s+(?:it|that|this|(?:that|this|the)\s+(?:link|page|site|website|map|video|result|address))?(?:\s+(?:for\s+me|now|please))*$/i.test(clean)
      && /(?:it|that|this|link|page|site|website|map|video|result|address)/i.test(clean)) {
      if (lastLink) return { kind: 'open', items: [{ url: lastLink, label: 'the last link I gave you' }] };
      return { kind: 'local', reply: `I have not given you a link yet${addr()}. Name a website to open, or ask me to search for something.` };
    }

    // Search on a named site: "search YouTube for lofi beats"
    let m = clean.match(/^(?:search|look\s+up|find)\s+(youtube|google)\s+for\s+(.+)$/i);
    if (m) {
      const engine = m[1].toLowerCase();
      const query = m[2].trim().replace(/^["']|["']$/g, '');
      if (query) {
        const url = engine === 'youtube'
          ? 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query)
          : 'https://www.google.com/search?q=' + encodeURIComponent(query);
        return { kind: 'open', items: [{ url, label: `a ${engine === 'youtube' ? 'YouTube' : 'Google'} search for ${query}` }] };
      }
    }

    // Web search: "search for X", "search the web for X", "google X", "look up X"
    m = clean.match(/^(?:search\s+the\s+(?:web|internet|online)|search|look\s+up|google)\s+(?:for\s+)?(.+)$/i);
    if (m) {
      const query = m[1].trim().replace(/^["']|["']$/g, '');
      if (query) {
        return { kind: 'open', items: [{ url: 'https://www.google.com/search?q=' + encodeURIComponent(query), label: `a Google search for ${query}` }] };
      }
    }

    // One or more websites: "open youtube", "open youtube and github"
    m = clean.match(/^(?:open|go\s+to|launch|visit|show\s+me)\s+(?:the\s+)?(.+)$/i);
    if (!m) return null;
    const parts = m[1].split(/\s*(?:,|\+|&|\band\b|\bthen\b)\s*/i).map((s) => s.trim()).filter(Boolean);
    if (!parts.length || parts.length > 5) return null;
    const items = [];
    for (const part of parts) {
      const site = resolveSite(part);
      if (site) items.push(site);
    }
    if (!items.length) return null;
    return { kind: 'open', items };
  }

  // ---------------------------------------------------------------------------
  // Timers and reminders (in memory, run while the page is open)
  // ---------------------------------------------------------------------------
  let timers = [];
  let timerSeq = 0;

  function addTimer(type, label, endsAt) {
    timers.push({ id: ++timerSeq, type, label, endsAt });
    renderTimers();
  }

  function mmss(totalSec) {
    const sec = Math.max(0, Math.round(totalSec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h) return h + 'h ' + m + 'm';
    return m + ':' + String(s).padStart(2, '0');
  }

  function renderTimers() {
    if (!timersList) return;
    timersList.textContent = '';
    if (!timers.length) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'No timers or reminders yet.';
      timersList.appendChild(p);
      return;
    }
    const now = Date.now();
    for (const t of timers) {
      const item = document.createElement('div');
      item.className = 'item';
      const what = document.createElement('div');
      what.className = 'what';
      const b = document.createElement('b');
      b.textContent = t.label;
      const span = document.createElement('span');
      if (t.type === 'timer') {
        span.textContent = 'Timer · ' + mmss((t.endsAt - now) / 1000) + ' left';
      } else {
        const d = new Date(t.endsAt);
        span.textContent = 'Reminder · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + ' · in ' + humanDuration(Math.max(0, t.endsAt - now));
      }
      what.append(b, span);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Cancel';
      btn.setAttribute('aria-label', 'Cancel ' + t.label);
      btn.addEventListener('click', () => {
        timers = timers.filter((x) => x !== t);
        renderTimers();
      });
      item.append(what, btn);
      timersList.appendChild(item);
    }
  }

  function tickTimers() {
    if (!timers.length) return;
    const now = Date.now();
    const due = timers.filter((t) => now >= t.endsAt);
    if (due.length) {
      timers = timers.filter((t) => now < t.endsAt);
      for (const t of due) fireTimer(t);
      renderTimers();
    } else if (panelTimers.classList.contains('open')) {
      renderTimers();
    }
  }

  function chime() {
    try {
      const ctx = ensureAudio();
      if (ctx.state !== 'running') return;
      const t0 = ctx.currentTime;
      [880, 1174.7].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = t0 + i * 0.18;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.16 * Math.max(0.1, settings.volume), start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.4);
      });
    } catch { /* no audio: the toast still shows */ }
  }

  function fireTimer(t) {
    const isReminder = t.type === 'reminder';
    const toastLine = isReminder ? `Reminder${addr()}: ${t.label}` : `Timer done${addr()}: ${t.label}`;
    const spoken = isReminder ? `A reminder${addr()}. ${t.label}.` : `Your timer is done${addr()}.`;
    showToast(toastLine, isReminder ? 0 : 60000, 'alert');
    chime();
    showAssistant(spoken);
    pushMsg('assistant', spoken);
    if (settings.muted) return;

    const hfIdle = appState === 'listening' && listeningActive() && !rec.heard;
    if (appState === 'idle' || appState === 'speaking' || hfIdle) {
      if (hfIdle) {
        clearTimeout(hfTimer);
        if (rec.active) stopListening('cancel', true);
        if (sr) stopSrListening('cancel', true);
      }
      if (appState !== 'speaking') setState('thinking');
      enqueueSpeech(spoken);
    }
    // While the user is talking or Boris is thinking, the toast is enough.
  }

  // ---------------------------------------------------------------------------
  // Open link confirm dialog
  // ---------------------------------------------------------------------------
  function askOpen(intent) {
    const items = (intent.items && intent.items.length) ? intent.items : [{ url: intent.url, label: intent.label }];
    const one = items.length === 1;
    const blank = one && items[0].url === 'about:blank';

    openDialog.dataset.mode = 'open';
    delete openDialog.dataset.desktop;
    openDialog.dataset.urls = JSON.stringify(items.map((it) => it.url));
    openUrlEl.textContent = '';
    for (const it of items) {
      const p = document.createElement('p');
      p.textContent = it.url === 'about:blank' ? 'A new blank tab' : it.url;
      openUrlEl.appendChild(p);
    }
    openTitleEl.textContent = one ? (blank ? 'New tab' : 'Open link') : `Open ${items.length} tabs`;
    openLeadEl.textContent = one
      ? (blank ? 'Boris will open a new blank tab:' : 'Boris will open this address in a new tab:')
      : 'Boris will open these addresses in new tabs:';
    openConfirmBtn.textContent = one ? (blank ? 'Open tab' : 'Open link') : `Open ${items.length} tabs`;
    openLinkEl.href = one && !blank ? items[0].url : '#';
    openAltEl.hidden = !one || blank;
    openDialog.classList.add('show');

    const spoken = one
      ? (blank ? `Shall I open a new tab${addr()}?` : `Shall I open ${items[0].label}${addr()}?`)
      : `Shall I open ${items.length} tabs: ${items.map((it) => it.label).join(', ')}${addr()}?`;
    showAssistant(spoken);
    if (settings.muted) {
      setState('idle');
      if (settings.handsFree) scheduleHF(400);
    } else {
      setState('thinking');
      enqueueSpeech(spoken);
    }
    try { openConfirmBtn.focus({ preventScroll: true }); } catch { /* ignore */ }
  }

  // Ask before Boris touches the computer. Opening an app is a routine safe
  // action and runs at once. A request that mentions sending a message or
  // spending money always needs the approval box first, and the server refuses
  // the action without the one-time token you approve there.
  async function askDesktop(intent, sourceText) {
    const payload = { action: intent.action, params: intent.params || {} };
    const risk = window.Permissions && Permissions.riskOf ? Permissions.riskOf(sourceText || '') : null;
    if (risk) {
      cancelHF();
      clearTimeout(hfTimer);
      const riskLine = {
        'money.spend': 'That can spend your money',
        'message.send': 'That can send a message to someone',
        'files.delete': 'That can delete files',
        'code.push': 'That can push code'
      };
      const lead = `${riskLine[risk] || 'That needs your approval'}${addr()}. Please approve it on the screen first.`;
      pushMsg('note', lead);
      showAssistant(lead);
      if (!settings.muted) { setState('thinking'); enqueueSpeech(lead); }
      const verdict = await Permissions.guard(risk, {
        summary: 'Computer action: ' + (intent.doText || intent.action),
        lines: desktopDetails(payload)
      });
      if (!verdict.ok) {
        const dropped = verdict.message ? verdict.message : `I dropped that${addr()}.`;
        pushMsg('assistant', dropped);
        showAssistant(dropped);
        if (settings.muted) { goIdleAfterTurn(); return; }
        setState('thinking');
        enqueueSpeech(dropped);
        return;
      }
      runDesktopAction(payload, { risk, approval: verdict.token || '' });
      return;
    }
    if (intent.action === 'open_app') {
      // Routine app action: safe, so it runs without another question.
      runDesktopAction(payload);
      return;
    }
    openDialog.dataset.mode = 'desktop';
    openDialog.dataset.urls = '[]';
    openDialog.dataset.desktop = JSON.stringify(payload);
    openUrlEl.textContent = '';
    for (const line of desktopDetails(payload)) {
      const p = document.createElement('p');
      p.textContent = line;
      openUrlEl.appendChild(p);
    }
    openTitleEl.textContent = 'Computer action';
    openLeadEl.textContent = 'Boris will do this on your computer:';
    openConfirmBtn.textContent = 'Do it';
    openLinkEl.href = '#';
    openAltEl.hidden = true;
    openDialog.classList.add('show');

    const spoken = `Shall I ${intent.doText || 'do that'} on your computer${addr()}?`;
    showAssistant(spoken);
    if (settings.muted) {
      setState('idle');
      if (settings.handsFree) scheduleHF(400);
    } else {
      setState('thinking');
      enqueueSpeech(spoken);
    }
    try { openConfirmBtn.focus({ preventScroll: true }); } catch { /* ignore */ }
  }

  // Send the approved action to the server, which hands it to the paired helper and waits for the result.
  async function runDesktopAction(payload, guard) {
    interruptAll();
    const turn = activeTurn;
    setState('thinking');
    showAssistant('…', { placeholder: true });
    let data;
    const body = Object.assign({}, payload);
    if (guard && guard.risk) { body.risk = guard.risk; body.approval = guard.approval || ''; }
    try {
      const res = await fetch('/api/desktop/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!res.ok) throw await readError(res, `I could not do that on your computer${addr()}.`);
      data = await res.json();
    } catch (err) {
      if (turn !== activeTurn) return;
      const e = normalizeErr(err, `I could not do that on your computer${addr()}.`);
      pushMsg('note', e.message);
      showFailure(e);
      return;
    }
    if (turn !== activeTurn) return;
    const raw = String((data && data.message) || 'Done').replace(/[.\s]+$/, '');
    const reply = `${raw}${addr()}.`;
    pushMsg('assistant', reply);
    showAssistant(reply);
    if (settings.muted) {
      goIdleAfterTurn();
      if (settings.handsFree) scheduleHF(400);
      return;
    }
    setState('thinking');
    enqueueSpeech(reply);
  }

  function closeOpenDialog(open) {
    if (!openDialog.classList.contains('show')) return;
    openDialog.classList.remove('show');
    const mode = openDialog.dataset.mode || 'open';
    let urls = [];
    let desktop = null;
    if (mode === 'desktop') {
      try { desktop = JSON.parse(openDialog.dataset.desktop || 'null'); } catch { desktop = null; }
    } else {
      try { urls = JSON.parse(openDialog.dataset.urls || '[]'); } catch { urls = []; }
    }
    if (!Array.isArray(urls)) urls = [];

    if (open && mode === 'desktop' && desktop) {
      runDesktopAction(desktop);
      return;
    }
    if (open && urls.length) {
      const opened = [];
      const blocked = [];
      for (const url of urls) {
        let win = null;
        try {
          win = window.open(url, '_blank');
          if (win) win.opener = null;
        } catch { win = null; }
        if (win) opened.push(url); else blocked.push(url);
      }
      const show = (u) => (u === 'about:blank' ? 'a new tab' : u);
      let line;
      if (opened.length && !blocked.length) {
        line = opened.length === 1
          ? (opened[0] === 'about:blank' ? `Opened a new tab${addr()}.` : `Opening ${opened[0]}${addr()}.`)
          : `Opened ${opened.length} tabs${addr()}.`;
      } else if (opened.length) {
        line = `I opened ${opened.length} tab${opened.length === 1 ? '' : 's'}${addr()}. The browser blocked the rest. Open these yourself: ${blocked.map(show).join(' ')}`;
      } else {
        line = `The browser blocked the new tab${urls.length > 1 ? 's' : ''}${addr()}. Open ${urls.length > 1 ? 'these links' : 'this link'} yourself: ${urls.map(show).join(' ')}`;
      }
      pushMsg('assistant', line);
      showAssistant(line);
    } else {
      const reply = `As you wish${addr()}.`;
      pushMsg('assistant', reply);
      showAssistant(reply);
    }
    if (settings.handsFree && appState === 'idle') scheduleHF(500);
  }

  // ---------------------------------------------------------------------------
  // Panels and sidebar icons
  // ---------------------------------------------------------------------------
  // Camera: local only. Live preview, take a photo, save it to the device.
  // Nothing is recorded or uploaded, and the camera stops when the panel
  // closes or the page is hidden. Opened from Settings or by voice.
  let camStream = null;

  function camSay(text) { if (camMsgEl) camMsgEl.textContent = text || ''; }

  function camSupported() { return Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }

  function resetCamButtons() {
    if (camStartBtn) camStartBtn.hidden = false;
    if (camStopBtn) camStopBtn.hidden = true;
    if (camSnapBtn) camSnapBtn.hidden = true;
    if (camSaveBtn) camSaveBtn.hidden = true;
    if (camAskBtn) { camAskBtn.hidden = true; camAskBtn.disabled = false; camAskBtn.textContent = 'Ask Boris what I see'; }
    if (camQuestion) { camQuestion.hidden = true; camQuestion.disabled = false; camQuestion.value = ''; }
    if (camIdentifyBtn) { camIdentifyBtn.hidden = true; camIdentifyBtn.disabled = false; camIdentifyBtn.textContent = 'Identify this'; }
    if (camScanPartsBtn) { camScanPartsBtn.hidden = true; camScanPartsBtn.disabled = false; camScanPartsBtn.textContent = 'Scan parts'; }
    if (camWatchBtn) { camWatchBtn.textContent = 'Watch live'; camWatchBtn.classList.remove('on'); camWatchBtn.setAttribute('aria-pressed', 'false'); }
    if (camAnswer) { camAnswer.hidden = true; camAnswer.textContent = ''; camAnswer.classList.remove('thinking'); }
  }

  async function startCamera() {
    if (!panelCamera) return false;
    if (!camSupported()) { camSay('This browser cannot use the camera. Open Boris in Safari, Chrome or Edge.'); return false; }
    if (camStream) return true;
    camSay('Waiting for camera permission…');
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
    } catch (err) {
      camStream = null;
      const name = err && err.name;
      if (name === 'NotAllowedError' || name === 'SecurityError') camSay('The browser blocked the camera. Allow camera access for this site, then press “Start camera” again.');
      else if (name === 'NotFoundError' || name === 'OverconstrainedError') camSay('I cannot find a camera on this device.');
      else if (name === 'NotReadableError') camSay('The camera is busy in another app. Close that app and press “Start camera” again.');
      else camSay('The camera did not start. Check the camera permission and try again.');
      resetCamButtons();
      return false;
    }
    if (camVideo) {
      camVideo.srcObject = camStream;
      camVideo.hidden = false;
      try { await camVideo.play(); } catch { /* the preview still shows when the browser allows it */ }
    }
    if (camPhoto) camPhoto.hidden = true;
    if (camPlaceholder) camPlaceholder.hidden = true;
    if (camStartBtn) camStartBtn.hidden = true;
    if (camStopBtn) camStopBtn.hidden = false;
    if (camSnapBtn) camSnapBtn.hidden = false;
    if (camSaveBtn) camSaveBtn.hidden = true;
    if (camAskBtn) camAskBtn.hidden = false;
    if (camQuestion) camQuestion.hidden = false;
    if (camIdentifyBtn) { camIdentifyBtn.hidden = false; camIdentifyBtn.disabled = false; camIdentifyBtn.textContent = 'Identify this'; }
    if (camScanPartsBtn) { camScanPartsBtn.hidden = false; camScanPartsBtn.disabled = false; camScanPartsBtn.textContent = 'Scan parts'; }
    if (chatReplyBox) chatReplyBox.hidden = true;
    if (camAnswer) { camAnswer.hidden = true; camAnswer.textContent = ''; camAnswer.classList.remove('thinking'); }
    camSay('Camera is on. Press “Take photo” or “Ask Boris what I see”, or say “what do you see” or “read the text on this page”.');
    return true;
  }

  function stopCamera() {
    stopCamWatch();
    if (!camStream) return;
    for (const track of camStream.getTracks()) { try { track.stop(); } catch { /* ignore */ } }
    camStream = null;
    if (camVideo) { try { camVideo.srcObject = null; } catch { /* ignore */ } camVideo.hidden = true; }
    if (camPhoto) camPhoto.hidden = true;
    if (camPlaceholder) { camPlaceholder.textContent = 'Camera is off'; camPlaceholder.hidden = false; }
    if (chatReplyBox) chatReplyBox.hidden = true;
    resetCamButtons();
  }

  async function takePhoto() {
    if (!camStream) {
      const ok = await startCamera();
      if (!ok) return null;
    }
    if (!camVideo) return null;
    if (camWatch.on) stopCamWatch();
    try { await camVideo.play(); } catch { /* ignore */ }
    const w = camVideo.videoWidth;
    const h = camVideo.videoHeight;
    if (!w || !h) { camSay('The camera picture is not ready yet. Wait a second and take the photo again.'); return null; }
    const maxW = 1280;
    const scale = Math.min(1, maxW / w);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) { camSay('I could not take the photo in this browser.'); return null; }
    ctx.drawImage(camVideo, 0, 0, canvas.width, canvas.height);
    try { camVideo.pause(); } catch { /* ignore */ }
    let url = '';
    try { url = canvas.toDataURL('image/png'); } catch { camSay('I could not take the photo in this browser.'); return null; }
    if (camPhoto) { camPhoto.src = url; camPhoto.hidden = false; }
    if (camVideo) camVideo.hidden = true;
    if (camPlaceholder) camPlaceholder.hidden = true;
    if (camSaveBtn) { camSaveBtn.href = url; camSaveBtn.hidden = false; }
    if (camAnswer) { camAnswer.hidden = true; camAnswer.textContent = ''; camAnswer.classList.remove('thinking'); }
    camSay('Photo taken. Press “Save photo” to keep it on your device, or “Ask Boris what I see”.');
    return url;
  }

  // "What do you see": take the current camera picture (or the photo just
  // taken), shrink it to a JPEG, and ask the server's vision model to describe
  // it. The picture goes to Groq in memory only; it is not saved or logged.
  function shrinkForVision(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w0 = img.naturalWidth || img.width || 0;
          const h0 = img.naturalHeight || img.height || 0;
          if (!w0 || !h0) return resolve('');
          const maxW = 1024;
          const scale = Math.min(1, maxW / w0);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w0 * scale));
          canvas.height = Math.max(1, Math.round(h0 * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve('');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch { return resolve(''); }
      };
      img.onerror = () => resolve('');
      img.src = dataUrl;
    });
  }

  function setCamAskBusy(on) {
    if (camQuestion) camQuestion.disabled = Boolean(on);
    if (!camAskBtn) return;
    camAskBtn.disabled = Boolean(on);
    camAskBtn.textContent = on ? 'Looking…' : 'Ask Boris what I see';
  }

  async function askWhatISee(opts) {
    const o = opts || {};
    let png = '';
    if (camStream) png = await takePhoto();
    else if (camPhoto && camPhoto.src && !camPhoto.hidden) png = camPhoto.src;
    else {
      const ok = await startCamera();
      if (!ok) return { ok: false, message: (camMsgEl && camMsgEl.textContent) || 'I could not turn the camera on.' };
      png = await takePhoto();
    }
    if (!png) return { ok: false, message: (camMsgEl && camMsgEl.textContent) || 'I could not take a photo.' };
    if (camQuestion && !camQuestion.hidden && o.question) camQuestion.value = o.question;
    if (camAnswer) { camAnswer.hidden = false; camAnswer.textContent = 'Looking…'; camAnswer.classList.add('thinking'); camSay(o.question ? 'Looking at the picture…' : 'Looking at the picture…'); }
    setCamAskBusy(true);
    try {
      const jpeg = (await shrinkForVision(png)) || png;
      const res = await fetch('/api/vision', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: JSON.stringify({ image: jpeg, question: o.question || '', address: (settings.address || 'sir').trim() })
      });
      let data = null;
      try { data = await res.json(); } catch { data = null; }
      if (!res.ok || !data || !data.ok) {
        const e = data && data.error;
        const text = (e && e.message) || 'I could not see the picture, sir. Try again.';
        if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = text; }
        camSay(text);
        return { ok: false, message: text };
      }
      const text = data.description || 'I see something, sir, but I cannot put it into words.';
      if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = text; }
      camSay('Boris looked at the picture.');
      return { ok: true, message: text };
    } catch {
      const text = 'I cannot reach my eyes right now, sir. Check the connection and try again.';
      if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = text; }
      camSay(text);
      return { ok: false, message: text };
    } finally {
      setCamAskBusy(false);
    }
  }

  // Live eyes: watch the camera like a desk assistant. A small picture is sent
  // only when the view changes, at most every 12 seconds and 30 pictures per
  // watch, so the free vision plan lasts. "Identify this" names what is held up.
  const CAM_WATCH_MAX = 30;
  const CAM_WATCH_GAP_MS = 12000;
  let camWatch = { on: false, timer: 0, prevGray: null, lastSent: 0, count: 0, lastNote: '', busy: false };

  function camFrameJpeg(maxW, quality) {
    if (!camVideo || !camStream) return '';
    const w = camVideo.videoWidth, h = camVideo.videoHeight;
    if (!w || !h) return '';
    const scale = Math.min(1, maxW / w);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(camVideo, 0, 0, canvas.width, canvas.height);
    try { return canvas.toDataURL('image/jpeg', quality || 0.8); } catch { return ''; }
  }
  function camGrayFrame() {
    if (!camVideo || !camStream || !camVideo.videoWidth) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 24; canvas.height = 18;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    try {
      ctx.drawImage(camVideo, 0, 0, 24, 18);
      const d = ctx.getImageData(0, 0, 24, 18).data;
      const out = new Float32Array(24 * 18);
      for (let i = 0, j = 0; i < d.length; i += 4, j++) out[j] = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      return out;
    } catch { return null; }
  }
  function camGrayDiff(a, b) {
    if (!a || !b) return 1;
    let s = 0;
    for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
    return s / a.length;
  }
  function camWatchSay(text) { if (camWatchMsg) camWatchMsg.textContent = text || ''; }
  function setCamWatchUi() {
    if (camWatchBtn) {
      camWatchBtn.textContent = camWatch.on ? 'Stop watching' : 'Watch live';
      camWatchBtn.classList.toggle('on', camWatch.on);
      camWatchBtn.setAttribute('aria-pressed', camWatch.on ? 'true' : 'false');
    }
    if (camIdentifyBtn) camIdentifyBtn.hidden = !camStream;
  }
  function stopCamWatch() {
    if (camWatch.timer) { clearInterval(camWatch.timer); camWatch.timer = 0; }
    const was = camWatch.on;
    camWatch = { on: false, timer: 0, prevGray: null, lastSent: 0, count: 0, lastNote: '', busy: false };
    setCamWatchUi();
    if (was) camWatchSay('Live watch is off.');
    return was;
  }
  function speakWatchLine(text) {
    try {
      if (settings.muted || appState !== 'idle') return; // do not talk over the user or Boris
      showAssistant(text);
      setState('thinking');
      enqueueSpeech(text);
    } catch { /* ignore */ }
  }
  async function camWatchTick() {
    if (!camWatch.on || camWatch.busy || !camStream || !camVideo) return;
    if (camWatch.count >= CAM_WATCH_MAX) {
      stopCamWatch();
      camWatchSay('I watched ' + CAM_WATCH_MAX + ' pictures, sir. That is my share for now. Press “Watch live” again to keep going.');
      return;
    }
    if (Date.now() - camWatch.lastSent < CAM_WATCH_GAP_MS) return;
    const gray = camGrayFrame();
    if (!gray) return;
    if (camWatch.prevGray && camGrayDiff(gray, camWatch.prevGray) < 0.055) return; // same view: no picture sent
    const jpeg = camFrameJpeg(512, 0.7);
    if (!jpeg) return;
    camWatch.busy = true;
    camWatch.prevGray = gray;
    camWatch.lastSent = Date.now();
    camWatch.count += 1;
    camWatchSay('Looking at the camera…');
    try {
      const res = await fetch('/api/vision', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: JSON.stringify({ image: jpeg, mode: 'watch', last: camWatch.lastNote, address: (settings.address || 'sir').trim() })
      });
      let data = null;
      try { data = await res.json(); } catch { data = null; }
      if (!camWatch.on) return;
      if (res.ok && data && data.ok) {
        const text = String(data.description || '').trim();
        if (text && !/^same as before/i.test(text)) {
          camWatch.lastNote = text.slice(0, 300);
          if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = text; }
          camWatchSay('Watching the camera. Last thing I saw: ' + text);
          speakWatchLine(text);
        } else {
          camWatchSay('Watching the camera… nothing new.');
        }
      } else if (res.status === 429) {
        camWatch.lastSent = Date.now() + 30000; // asked to slow down: wait longer
        camWatchSay('I am being asked to slow down on pictures, sir. I will wait a moment.');
      } else {
        camWatchSay('I could not look at the camera just now, sir. I will try again.');
      }
    } catch {
      if (camWatch.on) camWatchSay('I cannot reach my eyes right now, sir. I will try again.');
    } finally {
      camWatch.busy = false;
    }
  }
  async function startCamWatch() {
    if (!camStream) {
      const ok = await startCamera();
      if (!ok) return false;
    }
    if (camWatch.on) return true;
    camWatch = { on: true, timer: 0, prevGray: null, lastSent: 0, count: 0, lastNote: '', busy: false };
    setCamWatchUi();
    camWatchSay('Watching the camera, sir. Show me things and I will tell you what I see.');
    camWatch.timer = setInterval(camWatchTick, 1500);
    setTimeout(camWatchTick, 800);
    return true;
  }
  async function identifyNow() {
    if (!camStream) {
      const ok = await startCamera();
      if (!ok) return { ok: false, message: (camMsgEl && camMsgEl.textContent) || 'I could not turn the camera on.' };
    }
    const jpeg = camFrameJpeg(1024, 0.82);
    if (!jpeg) return { ok: false, message: 'The camera picture is not ready yet. Wait a second and try again.' };
    if (camAnswer) { camAnswer.hidden = false; camAnswer.textContent = 'Looking…'; camAnswer.classList.add('thinking'); }
    camSay('Looking at what is in front of the camera…');
    if (camIdentifyBtn) { camIdentifyBtn.disabled = true; camIdentifyBtn.textContent = 'Looking…'; }
    try {
      const res = await fetch('/api/vision', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: JSON.stringify({ image: jpeg, mode: 'identify', address: (settings.address || 'sir').trim() })
      });
      let data = null;
      try { data = await res.json(); } catch { data = null; }
      if (!res.ok || !data || !data.ok) {
        const e = data && data.error;
        const text = (e && e.message) || 'I could not see the picture, sir. Try again.';
        if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = text; }
        camSay(text);
        return { ok: false, message: text };
      }
      const text = data.description || 'I see something, sir, but I cannot put it into words.';
      if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = text; }
      camSay('Boris looked at what is in front of the camera.');
      return { ok: true, message: text };
    } catch {
      const text = 'I cannot reach my eyes right now, sir. Check the connection and try again.';
      if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = text; }
      camSay(text);
      return { ok: false, message: text };
    } finally {
      if (camIdentifyBtn) { camIdentifyBtn.disabled = false; camIdentifyBtn.textContent = 'Identify this'; }
    }
  }

  // Snapchat reply from a screenshot (phone or computer): pick a picture of the
  // chat, Boris reads the newest message and writes a short reply to copy.
  // Nothing is sent by Boris this way; the user pastes the reply themselves.
  let lastSnapShot = '';
  let lastSnapReply = '';

  function pickScreenshot() {
    if (!camFile) { camSay('This browser cannot pick a picture. Open Boris in Chrome, Edge or Safari.'); return; }
    camFile.value = '';
    try { camFile.click(); } catch { camSay('Press “Pick a screenshot” to choose the picture.'); }
  }

  async function draftSnapReplyFromImage(dataUrl) {
    if (camAnswer) { camAnswer.hidden = false; camAnswer.textContent = 'Reading the chat…'; camAnswer.classList.add('thinking'); }
    if (chatReplyBox) chatReplyBox.hidden = true;
    if (chatReplyMsg) chatReplyMsg.textContent = '';
    camSay('Reading the chat and writing a reply…');
    try {
      const jpeg = (await shrinkForVision(dataUrl)) || dataUrl;
      const res = await fetch('/api/snapchat/read', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: JSON.stringify({ image: jpeg, address: (settings.address || 'sir').trim() })
      });
      let data = null;
      try { data = await res.json(); } catch { data = null; }
      if (!res.ok || !data || !data.ok) {
        const e = data && data.error;
        const text = (e && e.message) || 'I could not read that picture, sir. Try again.';
        if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = text; }
        camSay(text);
        return { ok: false, message: text };
      }
      const read = String(data.read || '').trim();
      const reply = String(data.reply || '').trim();
      lastSnapReply = reply;
      if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = read || 'I read the chat.'; }
      if (chatReplyBox) chatReplyBox.hidden = false;
      if (chatReplyText) chatReplyText.textContent = reply || 'I could not write a reply for that screenshot. Try a clearer picture, or type one yourself.';
      if (chatReplyCopy) chatReplyCopy.hidden = !reply;
      if (chatReplyMsg) chatReplyMsg.textContent = reply ? 'Press “Copy reply”, then paste it into Snapchat.' : '';
      camSay(reply ? 'Reply ready. Press “Copy reply”, then paste it into Snapchat.' : 'I read the picture, but I could not write a reply.');
      return { ok: true, read, reply };
    } catch {
      const text = 'I cannot reach my eyes right now, sir. Check the connection and try again.';
      if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = text; }
      camSay(text);
      return { ok: false, message: text };
    }
  }

  async function takeScreenshotFile(file) {
    if (!file) return;
    if (!/^image\//i.test(file.type || '')) { camSay('Choose a picture, like a screenshot of the chat.'); return; }
    if (file.size > 8 * 1024 * 1024) { camSay('That picture is too large. Use a smaller screenshot.'); return; }
    const url = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
    if (!url) { camSay('I could not open that picture. Try another one.'); return; }
    if (camStream) stopCamera();
    lastSnapShot = url;
    if (camPhoto) { camPhoto.src = url; camPhoto.hidden = false; }
    if (camVideo) camVideo.hidden = true;
    if (camPlaceholder) camPlaceholder.hidden = true;
    if (camSaveBtn) { camSaveBtn.href = url; camSaveBtn.hidden = false; }
    if (camQuestion) camQuestion.hidden = true;
    if (camAskBtn) camAskBtn.hidden = true;
    await draftSnapReplyFromImage(url);
  }

  async function handleSnapchatReplyIntent(said) {
    if (openPanelName !== 'camera') openPanel('camera');
    pickScreenshot();
    localSay(activeTurn, said, `Pick a screenshot of the Snapchat chat${addr()}. I will read it and write a reply for you to copy.`);
  }

  // ---------------------------------------------------------------------------
  // Snapchat on the computer or Chromebook: the helper sends new chats here.
  // Every reply waits for your OK. The server checks a one-time approval token
  // (message.send) before it hands the reply to the helper.
  // ---------------------------------------------------------------------------
  let snapPollTimer = 0;
  let snapDialogOpen = false;
  let snapSending = false;
  let snapDialogId = '';
  let snapRemoteClose = null;

  function snapEl(id) { return document.getElementById(id); }

  function snapSetOpen(open) {
    const d = snapEl('snap-dialog');
    if (!d) return;
    d.classList.toggle('show', Boolean(open));
    d.setAttribute('aria-hidden', open ? 'false' : 'true');
    pinPromptOpen = Boolean(open);
  }

  function showSnapDialog(item) {
    return new Promise((resolve) => {
      const d = snapEl('snap-dialog');
      if (!d) { resolve({ ok: false }); return; }
      snapDialogOpen = true;
      snapDialogId = item.id;
      snapSending = false;
      const fromEl = snapEl('snap-from'), inEl = snapEl('snap-in'), textEl = snapEl('snap-text');
      const errEl = snapEl('snap-error'), okBtn = snapEl('snap-ok'), cancelBtn = snapEl('snap-cancel');
      if (fromEl) fromEl.textContent = item.friend || 'A friend';
      if (inEl) inEl.textContent = item.text || '';
      if (textEl) { textEl.value = item.draft || ''; textEl.disabled = false; }
      if (errEl) errEl.textContent = '';
      if (okBtn) { okBtn.disabled = false; okBtn.textContent = 'Approve and send'; }
      if (cancelBtn) cancelBtn.disabled = false;
      snapSetOpen(true);
      const finish = (result) => {
        snapDialogOpen = false;
        snapDialogId = '';
        snapRemoteClose = null;
        snapSetOpen(false);
        // Hands-free listening was paused while the box was open: start again.
        if (settings.handsFree && appState === 'idle') scheduleHF(800);
        resolve(result);
      };
      snapRemoteClose = () => finish({ ok: false, gone: true });
      const onOk = async () => {
        if (snapSending) return;
        const text = textEl ? textEl.value.trim() : '';
        if (!text) { if (errEl) errEl.textContent = 'Type a reply first, sir.'; return; }
        snapSending = true;
        if (okBtn) { okBtn.disabled = true; okBtn.textContent = 'Sending…'; }
        if (cancelBtn) cancelBtn.disabled = true;
        if (errEl) errEl.textContent = '';
        const out = await sendSnapReply(item, text);
        snapSending = false;
        if (out.ok) {
          pushMsg('assistant', `Reply sent to ${item.friend || 'your friend'} on Snapchat${addr()}.`);
          finish({ ok: true });
          return;
        }
        if (out.code === 'snapchat_gone') {
          // Another device already sent or dropped this reply.
          finish({ ok: false, gone: true });
          return;
        }
        if (okBtn) { okBtn.disabled = false; okBtn.textContent = 'Approve and send'; }
        if (cancelBtn) cancelBtn.disabled = false;
        if (errEl) errEl.textContent = out.message || 'I could not send that reply, sir.';
      };
      const onCancel = () => {
        if (snapSending) return;
        if (errEl) errEl.textContent = '';
        // Log the "no" and drop the waiting reply.
        fetch('/api/permissions/deny', { method: 'POST', headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' }, body: JSON.stringify({ category: 'message.send', summary: 'Snapchat reply to ' + (item.friend || 'a friend') }) }).catch(() => {});
        fetch('/api/snapchat/dismiss', { method: 'POST', headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' }, body: JSON.stringify({ id: item.id }) }).catch(() => {});
        finish({ ok: false });
      };
      if (okBtn) okBtn.onclick = onOk;
      if (cancelBtn) cancelBtn.onclick = onCancel;
      try { if (textEl) textEl.focus({ preventScroll: true }); } catch { /* ignore */ }
    });
  }

  async function sendSnapReply(item, text) {
    // One-time approval for one message; the server refuses the send without it.
    let token = '';
    try {
      const res = await fetch('/api/permissions/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: JSON.stringify({ category: 'message.send', summary: ('Snapchat reply to ' + (item.friend || 'a friend')).slice(0, 100) })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.token) throw new Error((data && data.error && data.error.message) || 'I could not record your approval.');
      token = String(data.token);
    } catch (err) { return { ok: false, message: (err && err.message) || 'I could not record your approval.' }; }
    try {
      const res = await fetch('/api/snapchat/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: JSON.stringify({ id: item.id, text: text, approval: token })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) {
        const e = data && data.error;
        return { ok: false, code: e && e.code, message: (e && e.message) || 'I could not send that reply, sir.' };
      }
      return { ok: true, message: data.message || 'Reply sent on Snapchat.' };
    } catch { return { ok: false, message: 'I cannot reach the Snapchat helper right now, sir.' }; }
  }

  function renderSnapStatus(data) {
    if (!snapStatusEl) return;
    if (data && data.watching) snapStatusEl.textContent = 'Snapchat: watching web.snapchat.com. New chats and Boris\'s replies wait for your OK here.';
    else if (data && data.helper && data.helper.online) snapStatusEl.textContent = 'Snapchat: helper connected. Open web.snapchat.com in a Chrome tab and sign in.';
    else snapStatusEl.textContent = 'Snapchat: open web.snapchat.com in a Chrome tab on your computer or Chromebook with the helper. New chats come to Boris for your OK. On a phone, press “Pick a screenshot” in the camera panel.';
  }

  // Every device with Boris open checks the same waiting Snapchat replies, so
  // a chat that came in on the computer shows up on the phone too. The shared
  // Transcript is pulled on the same beat, so the message appears there as well.
  async function pollSnapchat() {
    clearTimeout(snapPollTimer);
    try {
      if (!document.hidden && !snapSending) {
        const res = await fetch('/api/snapchat/status', { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } });
        if (res.ok) {
          const data = await res.json();
          renderSnapStatus(data);
          const pending = Array.isArray(data.pending) ? data.pending : [];
          const locked = window.FaceId && FaceId.isLocked && FaceId.isLocked();
          if (snapDialogOpen && snapDialogId && !pending.some((p) => p && p.id === snapDialogId)) {
            // Another device already sent or dropped this reply: close the box.
            if (snapRemoteClose) snapRemoteClose();
          } else if (!snapDialogOpen && pending.length && !locked) {
            if (listeningActive()) cancelHF(); // stop the microphone while the box is open
            showSnapDialog(pending[0]);
          }
          // Keep the shared conversation fresh on this device.
          if (!streamActive && !snapDialogOpen) syncSharedHistory();
        }
      }
    } catch { /* offline: try again later */ }
    snapPollTimer = setTimeout(pollSnapchat, 4000);
  }

  async function handleCameraIntent(intent, said) {
    const turn = activeTurn;
    if (intent.action === 'stop') {
      stopCamera();
      if (openPanelName === 'camera') closePanels();
      localSay(turn, said, 'Camera is off' + addr() + '.');
      return;
    }
    if (intent.action === 'watch-off') {
      const was = stopCamWatch();
      localSay(turn, said, was ? 'Live watch is off' + addr() + '.' : 'I am not watching the camera' + addr() + '.');
      return;
    }
    if (openPanelName !== 'camera') openPanel('camera');
    setState('thinking');
    if (intent.action === 'watch') {
      const ok = await startCamera();
      if (turn !== activeTurn) return;
      if (!ok) { localSay(turn, said, (camMsgEl && camMsgEl.textContent) || ('I could not turn the camera on' + addr() + '.')); return; }
      startCamWatch();
      localSay(turn, said, 'I am watching the camera' + addr() + '. Show me things and I will tell you what I see. Say “stop watching” to stop.');
      return;
    }
    if (intent.action === 'identify') {
      showAssistant('…', { placeholder: true });
      const seen = await identifyNow();
      if (turn !== activeTurn) return;
      localSay(turn, said, seen.message);
      return;
    }
    if (intent.action === 'scanparts') {
      const ok = await startCamera();
      if (turn !== activeTurn) return;
      if (!ok) { localSay(turn, said, (camMsgEl && camMsgEl.textContent) || ('I could not turn the camera on' + addr() + '.')); return; }
      showAssistant('…', { placeholder: true });
      const seen = await scanParts();
      if (turn !== activeTurn) return;
      localSay(turn, said, seen.message);
      return;
    }
    if (intent.action === 'start') {
      const ok = await startCamera();
      if (turn !== activeTurn) return;
      localSay(turn, said, ok ? 'The camera is on' + addr() + '. You can take a photo now.' : (camMsgEl && camMsgEl.textContent) || ('I could not turn the camera on' + addr() + '.'));
      return;
    }
    if (intent.action === 'see' || intent.action === 'ask') {
      showAssistant('…', { placeholder: true });
      const seen = await askWhatISee({ question: intent.action === 'ask' ? (intent.question || '') : '' });
      if (turn !== activeTurn) return;
      localSay(turn, said, seen.message);
      return;
    }
    const url = await takePhoto();
    if (turn !== activeTurn) return;
    localSay(turn, said, url ? 'Photo taken' + addr() + '. Press “Save photo” in the camera panel to keep it on your device.' : (camMsgEl && camMsgEl.textContent) || ('I could not take a photo' + addr() + '.'));
  }

  // Clip maker panel: cut a short clip from a direct video link or a file.
  async function refreshClipPanel() {
    if (!clipMsgEl) return;
    try {
      const r = await fetch('/api/clip/status');
      const d = await r.json();
      if (d && d.ready === false) clipMsgEl.textContent = 'The clip tool is not ready on this server yet. It needs the free ffmpeg program.';
    } catch { /* ignore */ }
  }

  function handleClipIntent(intent, said) {
    const turn = activeTurn;
    if (openPanelName !== 'clip') openPanel('clip');
    if (intent.url && clipUrlEl) {
      clipUrlEl.value = intent.url;
      clipFile = null;
      if (clipFileEl) clipFileEl.value = '';
      if (clipFileName) clipFileName.textContent = '';
    }
    if (Number.isFinite(intent.start) && clipStartEl) clipStartEl.value = clipSecondsLabel(intent.start);
    if (Number.isFinite(intent.length) && clipLenEl) clipLenEl.value = String(Math.max(1, Math.min(90, Math.round(intent.length))));
    if (clipMsgEl) clipMsgEl.textContent = '';
    if (intent.url && /(?:youtube\.com|youtu\.be|youtube-nocookie\.com)/i.test(intent.url)) {
      if (clipMsgEl) clipMsgEl.textContent = 'YouTube links cannot be downloaded by the server, sir. Paste a direct video link or choose a video file.';
      localSay(turn, said, 'I cannot download from YouTube on the server' + addr() + '. Paste a direct video link, or choose a video file in the clip maker.');
      return;
    }
    if (intent.url) {
      localSay(turn, said, 'The clip maker is open with that link' + addr() + '. Check the start time and length, then press “Make clip”.');
      return;
    }
    if (MUSIC.videoId && MUSIC.source !== 'spotify') {
      localSay(turn, said, 'That video plays from YouTube, so I cannot cut it on the server' + addr() + '. Paste a direct video link, or choose a video file in the clip maker.');
      return;
    }
    localSay(turn, said, 'The clip maker is open' + addr() + '. Paste a direct video link or choose a video file, set the start and length, then press “Make clip”.');
  }

  async function makeClip() {
    if (!clipRunBtn || clipBusyClient) return;
    const url = clipUrlEl ? clipUrlEl.value.trim() : '';
    const start = parseClipTime(clipStartEl ? clipStartEl.value : '0');
    const length = Number(String(clipLenEl ? clipLenEl.value : '30').trim());
    const say = (t) => { if (clipMsgEl) clipMsgEl.textContent = t; };
    if (!clipFile && !/^https?:\/\//i.test(url)) { say('Paste a full video link that starts with http (or choose a video file), sir.'); return; }
    if (!Number.isFinite(length) || length < 1 || length > 90) { say('The clip length must be from 1 to 90 seconds, sir.'); return; }
    if (!Number.isFinite(start) || start < 0) { say('That start time is not right, sir. Use minutes:seconds like 0:30, or a number of seconds.'); return; }
    clipBusyClient = true;
    clipRunBtn.disabled = true;
    const oldText = clipRunBtn.textContent;
    clipRunBtn.textContent = 'Making clip…';
    say(clipFile ? 'Sending the video file and cutting the clip…' : 'Downloading the video and cutting the clip… This can take a moment.');
    if (clipVideoEl) clipVideoEl.hidden = true;
    if (clipSaveEl) clipSaveEl.hidden = true;
    try {
      let resp;
      if (clipFile) {
        resp = await fetch(`/api/clip/upload?start=${encodeURIComponent(start)}&length=${encodeURIComponent(length)}`, {
          method: 'POST', headers: { 'Content-Type': clipFile.type || 'application/octet-stream' }, body: clipFile
        });
      } else {
        resp = await fetch('/api/clip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, start, length }) });
      }
      const type = resp.headers.get('content-type') || '';
      if (!resp.ok || !type.includes('video/')) {
        let msg = 'I could not make that clip, sir.';
        if (resp.status === 413) msg = 'That video is too big for me, sir. Choose a video under 150 MB.';
        else { try { const d = await resp.json(); if (d && d.error && d.error.message) msg = d.error.message; } catch { /* keep the plain message */ } }
        say(msg);
        return;
      }
      const blob = await resp.blob();
      if (clipObjectUrl) { try { URL.revokeObjectURL(clipObjectUrl); } catch { /* ignore */ } }
      clipObjectUrl = URL.createObjectURL(blob);
      if (clipVideoEl) { clipVideoEl.src = clipObjectUrl; clipVideoEl.hidden = false; }
      if (clipSaveEl) { clipSaveEl.href = clipObjectUrl; clipSaveEl.hidden = false; }
      say(`Your clip is ready, sir. It is about ${Math.max(1, Math.round(blob.size / 1024))} KB. Press “Save clip” to keep it.`);
    } catch (e) {
      say('I could not reach the server to make the clip, sir. Check the connection and try again.');
    } finally {
      clipBusyClient = false;
      clipRunBtn.disabled = false;
      clipRunBtn.textContent = oldText;
    }
  }

  async function handleLockIntent(intent) {
    if (!(window.FaceId && FaceId.lockNow)) return;
    if (intent && intent.all && window.FaceId.lockAll) {
      localSay(activeTurn, 'lock jarvis on all devices', 'Locking Boris on all your devices' + addr() + '.');
      const ok = await FaceId.lockAll();
      if (!ok) localSay(activeTurn, 'lock jarvis on all devices', 'Face ID lock is off' + addr() + '. Turn it on in Settings first.');
      return;
    }
    const ok = FaceId.lockNow();
    if (!ok) { localSay(activeTurn, 'lock jarvis', 'Face ID lock is off' + addr() + '. Turn it on in Settings first.'); return; }
    localSay(activeTurn, 'lock jarvis', 'Locking now' + addr() + '.');
  }

  // ---------------------------------------------------------------------------
  // Maker workspace: projects with a plan and a parts list, a parts box, and
  // CAD parts written as OpenSCAD code. Server: /api/maker*.
  // ---------------------------------------------------------------------------
  const MK = { projects: [], inventory: [], activeId: '', busy: false };

  function mkSay(text) { if (mkMsg) mkMsg.textContent = text || ''; }
  function mkEl(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  async function makerFetch(path, body) {
    const opts = body
      ? { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' }, body: JSON.stringify(body) }
      : { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } };
    const res = await fetch(path, opts);
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (!res.ok || !data || !data.ok) {
      const e = data && data.error;
      throw new Error((e && e.message) || 'The maker workspace did not answer, sir. Try again.');
    }
    return data;
  }
  function mkApply(data) {
    if (data && Array.isArray(data.projects)) MK.projects = data.projects;
    if (data && Array.isArray(data.inventory)) MK.inventory = data.inventory;
    if (data && data.project) MK.activeId = data.project.id;
    if (!MK.projects.some((p) => p.id === MK.activeId)) MK.activeId = MK.projects.length ? MK.projects[MK.projects.length - 1].id : '';
  }
  function mkHave(name) {
    const key = String(name || '').toLowerCase();
    let have = 0;
    for (const item of MK.inventory) {
      const k = item.name.toLowerCase();
      if (k === key || k.includes(key) || key.includes(k)) have += item.qty;
    }
    return have;
  }

  // ---- 3D part viewer and STL file -------------------------------------
  // The server sends a small shape list with each 3D part. mesh3d.js turns it
  // into triangles; viewer3d.js draws them on a canvas with touch controls.
  let partViewer = null;
  let partStlUrl = '';

  function mkSlug(name) {
    return String(name || 'part').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'part';
  }
  function latestScadWithShape(proj) {
    if (!proj || !Array.isArray(proj.cad)) return null;
    for (let i = proj.cad.length - 1; i >= 0; i--) {
      const c = proj.cad[i];
      if (c && c.kind !== 'svg' && c.shape) return c;
    }
    return null;
  }
  function buildPartMesh(cad) {
    if (!cad || !cad.shape || !window.BorisMesh3D) return null;
    try { return window.BorisMesh3D.buildMesh(cad.shape); } catch { return null; }
  }
  function closePartViewer() {
    if (!v3dEl || v3dEl.hidden) return;
    v3dEl.hidden = true;
  }
  function openPartViewer(cad) {
    if (!v3dEl || !v3dCanvas || !window.BorisViewer3D) {
      mkSay('The 3D viewer did not load, sir. Reload the page and try again.');
      return false;
    }
    if (!cad || !cad.shape) {
      mkSay('This part has no 3D model, sir. Design the part again and I will make the model too.');
      return false;
    }
    const mesh = buildPartMesh(cad);
    if (!mesh) {
      mkSay('I could not build the 3D model for this part, sir. Design it again with a simpler shape, or download the .scad file.');
      return false;
    }
    if (window.BorisMesh3D) {
      try {
        if (partStlUrl) URL.revokeObjectURL(partStlUrl);
        partStlUrl = URL.createObjectURL(window.BorisMesh3D.stlBinary(cad.name, mesh));
        if (v3dStl) { v3dStl.href = partStlUrl; v3dStl.download = mkSlug(cad.name) + '.stl'; }
      } catch { /* the 3D view still works without the STL link */ }
    }
    const size = [0, 1, 2].map((i) => (mesh.max[i] - mesh.min[i]).toFixed(1)).join(' × ');
    if (v3dTitle) v3dTitle.textContent = cad.name;
    if (v3dMsg) v3dMsg.textContent = size + ' mm · ' + mesh.count + ' triangles · ready for an STL file';
    v3dEl.hidden = false;
    if (!partViewer) partViewer = window.BorisViewer3D(v3dCanvas);
    partViewer.setMesh(mesh);
    partViewer.reset();
    requestAnimationFrame(() => { if (partViewer) partViewer.resize(); });
    return true;
  }
  function downloadPartStl(cad) {
    if (!cad || !cad.shape || !window.BorisMesh3D) {
      mkSay('This part has no 3D model to make an STL file from, sir. Design the part again first.');
      return false;
    }
    const mesh = buildPartMesh(cad);
    if (!mesh) {
      mkSay('I could not build the 3D model, sir. Try again with a simpler part.');
      return false;
    }
    try {
      const url = URL.createObjectURL(window.BorisMesh3D.stlBinary(cad.name, mesh));
      const a = document.createElement('a');
      a.href = url;
      a.download = mkSlug(cad.name) + '.stl';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      mkSay('Saved “' + mkSlug(cad.name) + '.stl”, sir. Open it in your 3D printer app or slicer and send it to your printer.');
      return true;
    } catch (e) {
      mkSay('I could not save the STL file, sir. Try again from “View in 3D”.');
      return false;
    }
  }

  function renderMaker() {
    if (!mkProjects) return;
    mkProjects.textContent = '';
    if (!MK.projects.length) mkProjects.appendChild(mkEl('p', 'panel-hint', 'No projects yet, sir. Type an idea above and press “Draft with Boris”.'));
    for (const p of MK.projects) {
      const b = mkEl('button', 'mk-item' + (p.id === MK.activeId ? ' active' : ''), p.name);
      b.type = 'button';
      b.addEventListener('click', () => { MK.activeId = p.id; renderMaker(); });
      mkProjects.appendChild(b);
    }
    const proj = MK.projects.find((p) => p.id === MK.activeId);
    if (mkProject) mkProject.hidden = !proj;
    if (proj) {
      if (mkName) mkName.textContent = proj.name;
      if (mkBrief) mkBrief.textContent = proj.brief || '';
      if (mkPlan) {
        mkPlan.textContent = '';
        proj.plan.forEach((step, i) => {
          const li = mkEl('li', 'mk-step' + (step.done ? ' done' : ''));
          const lab = mkEl('label', 'mk-check');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = Boolean(step.done);
          cb.addEventListener('change', async () => {
            try { const d = await makerFetch('/api/maker/step', { id: proj.id, index: i, done: cb.checked }); mkApply(d); renderMaker(); }
            catch (e) { mkSay(e.message); cb.checked = !cb.checked; }
          });
          lab.appendChild(cb);
          lab.appendChild(mkEl('span', '', step.title));
          li.appendChild(lab);
          if (step.detail) li.appendChild(mkEl('p', 'panel-hint', step.detail));
          mkPlan.appendChild(li);
        });
      }
      if (mkParts) {
        mkParts.textContent = '';
        if (!proj.parts.length) mkParts.appendChild(mkEl('li', 'panel-hint', 'No parts list yet, sir. Press “Update plan” with a note, or ask Boris to add parts.'));
        for (const part of proj.parts) {
          const have = mkHave(part.name);
          const li = mkEl('li', 'mk-part' + (have >= part.qty ? ' have' : ''));
          li.appendChild(mkEl('span', 'mk-part-name', part.name + (part.qty > 1 ? ' ×' + part.qty : '')));
          li.appendChild(mkEl('span', 'mk-part-have', have >= part.qty ? 'have ' + have : (have ? 'have ' + have + ', need ' + part.qty : 'missing')));
          if (part.note) li.appendChild(mkEl('span', 'mk-part-note', part.note));
          mkParts.appendChild(li);
        }
      }
      if (mkCadList) {
        mkCadList.textContent = '';
        if (!proj.cad.length) mkCadList.appendChild(mkEl('p', 'panel-hint', 'No CAD parts yet, sir. Type a part above and press “Design for 3D print” or “Design for CNC”.'));
        for (const c of proj.cad.slice().reverse()) {
          const isSvg = c.kind === 'svg';
          const box = mkEl('div', 'mk-cad-item');
          box.appendChild(mkEl('b', '', c.name));
          box.appendChild(mkEl('span', 'mk-kind', isSvg ? ' CNC · SVG' : ' 3D print · SCAD'));
          if (c.note) box.appendChild(mkEl('span', 'mk-cad-note', ' ' + c.note));
          const code = mkEl('pre', 'mk-code', c.code);
          code.hidden = true;
          const view = mkEl('button', 'link-btn', 'Show code');
          view.type = 'button';
          view.addEventListener('click', () => { code.hidden = !code.hidden; view.textContent = code.hidden ? 'Show code' : 'Hide code'; });
          const dl = document.createElement('a');
          dl.className = 'link-btn';
          dl.textContent = isSvg ? 'Download .svg' : 'Download .scad';
          dl.download = (String(c.name || 'part').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase() || 'part') + (isSvg ? '.svg' : '.scad');
          dl.href = (isSvg ? 'data:image/svg+xml;charset=utf-8,' : 'data:text/plain;charset=utf-8,') + encodeURIComponent(c.code);
          const row = mkEl('div', 'vl-actions');
          if (!isSvg && c.shape) {
            const show3d = mkEl('button', 'link-btn', 'View in 3D');
            show3d.type = 'button';
            show3d.addEventListener('click', () => openPartViewer(c));
            row.appendChild(show3d);
            const getStl = mkEl('button', 'link-btn', 'Download STL');
            getStl.type = 'button';
            getStl.addEventListener('click', () => downloadPartStl(c));
            row.appendChild(getStl);
          }
          let pv = null;
          let img = null;
          if (isSvg) {
            pv = mkEl('button', 'link-btn', 'Show preview');
            pv.type = 'button';
            img = document.createElement('img');
            img.className = 'mk-svg-preview';
            img.alt = 'Preview of ' + c.name + ' (CNC SVG)';
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(c.code);
            img.hidden = true;
            pv.addEventListener('click', () => { img.hidden = !img.hidden; pv.textContent = img.hidden ? 'Show preview' : 'Hide preview'; });
            row.appendChild(pv);
          }
          row.appendChild(view);
          row.appendChild(dl);
          box.appendChild(row);
          if (img) box.appendChild(img);
          box.appendChild(code);
          mkCadList.appendChild(box);
        }
      }
    }
    if (mkInventory) {
      mkInventory.textContent = '';
      if (!MK.inventory.length) mkInventory.appendChild(mkEl('li', 'panel-hint', 'Your parts box is empty, sir. Add parts above, or hold them up to the camera and press “Scan parts”.'));
      for (const item of MK.inventory) {
        const li = mkEl('li', 'mk-inv-item');
        li.appendChild(mkEl('span', 'mk-inv-name', item.name + ' ×' + item.qty));
        const rm = mkEl('button', 'link-btn', '−1');
        rm.type = 'button';
        rm.title = 'Remove one';
        rm.addEventListener('click', async () => {
          try { const d = await makerFetch('/api/maker/parts', { action: 'remove', name: item.name, qty: 1 }); mkApply(d); renderMaker(); }
          catch (e) { mkSay(e.message); }
        });
        li.appendChild(rm);
        mkInventory.appendChild(li);
      }
    }
  }

  async function refreshMakerPanel() {
    try { const d = await makerFetch('/api/maker'); mkApply(d); renderMaker(); }
    catch (e) { mkSay(e.message); }
  }

  async function makerNewProject(idea, name) {
    const text = String(idea || '').trim();
    if (text.length < 3) return { ok: false, message: 'Tell me what you want to build, sir. For example: “a propeller that flies off a small motor”.' };
    if (MK.busy) return { ok: false, message: 'I am still working on the last thing, sir.' };
    MK.busy = true;
    if (mkNew) { mkNew.disabled = true; mkNew.textContent = 'Drafting the plan…'; }
    mkSay('Drafting the project plan and parts list…');
    try {
      const body = { idea: text };
      if (name) body.name = String(name).trim().slice(0, 48);
      const d = await makerFetch('/api/maker/project', body);
      mkApply(d);
      if (mkIdea && !name) mkIdea.value = '';
      renderMaker();
      const n = d.project.plan.length;
      const m = d.project.parts.length;
      const message = d.drafted
        ? 'Project “' + d.project.name + '” is ready with ' + n + ' phases and ' + m + ' parts. Press “Update plan” to correct it, or “Design in CAD” to write code for a part.'
        : 'Project “' + d.project.name + '” is saved. My brain was busy, so the plan is a simple starting list. Press “Update plan” to improve it.';
      mkSay(message);
      return { ok: true, message, project: d.project };
    } catch (e) {
      mkSay(e.message);
      return { ok: false, message: e.message };
    } finally {
      MK.busy = false;
      if (mkNew) { mkNew.disabled = false; mkNew.textContent = 'Draft with Boris'; }
    }
  }

  async function makerUpdatePlan(project, message) {
    const proj = project || MK.projects.find((p) => p.id === MK.activeId);
    const text = String(message || '').trim();
    if (!proj) return { ok: false, message: 'Start a project first, sir, then tell me what to change.' };
    if (text.length < 2) return { ok: false, message: 'Tell me what to change in the plan, sir.' };
    if (MK.busy) return { ok: false, message: 'I am still working on the last thing, sir.' };
    MK.busy = true;
    if (mkPlanSend) { mkPlanSend.disabled = true; mkPlanSend.textContent = 'Updating…'; }
    mkSay('Updating the plan…');
    try {
      const d = await makerFetch('/api/maker/plan', { id: proj.id, message: text });
      mkApply(d);
      if (mkChange) mkChange.value = '';
      renderMaker();
      mkSay(d.answer);
      return { ok: true, message: d.answer, project: d.project };
    } catch (e) {
      mkSay(e.message);
      return { ok: false, message: e.message };
    } finally {
      MK.busy = false;
      if (mkPlanSend) { mkPlanSend.disabled = false; mkPlanSend.textContent = 'Update plan'; }
    }
  }

  async function makerDesignCad(project, prompt, kind) {
    const svg = kind === 'svg';
    const proj = project || MK.projects.find((p) => p.id === MK.activeId);
    const text = String(prompt || '').trim();
    if (!proj) return { ok: false, message: 'I need a project first, sir. Say “start a project for …” and I will draft the plan, then I can design parts for it.' };
    if (text.length < 2) return { ok: false, message: 'Tell me which part to design, sir. For example: “a motor mount for a 28 mm motor” or “an arc reactor ring for the CNC”.' };
    if (MK.busy) return { ok: false, message: 'I am still working on the last thing, sir.' };
    MK.busy = true;
    const btn = svg ? mkSvgGo : mkCadGo;
    const btnLabel = svg ? 'Design for CNC (.svg)' : 'Design for 3D print (3D model)';
    if (btn) { btn.disabled = true; btn.textContent = 'Designing…'; }
    mkSay(svg ? 'Writing the CNC vector drawing as SVG… This can take a moment.' : 'Writing the CAD code for the part… This can take a moment.');
    try {
      const d = await makerFetch(svg ? '/api/maker/svg' : '/api/maker/cad', { id: proj.id, prompt: text });
      mkApply(d);
      if (mkCadPrompt) mkCadPrompt.value = '';
      renderMaker();
      const message = svg
        ? '“' + d.cad.name + '” is ready as an SVG drawing for the CNC. ' + (d.cad.note || '') + ' Download the .svg file in the Maker panel and import it in Makera CAM (or your CAM program). Set the stock and the tool, check the toolpath, then send the G-code to the machine. I cannot make toolpaths or start a machine myself, sir.'
        : d.cad.shape
          ? '“' + d.cad.name + '” is ready, sir. Here is its 3D model: drag to turn it, pinch to zoom. Press “Download STL” to save the file, then open it in your 3D printer app or slicer to send it to your printer. ' + (d.cad.note || '') + ' I cannot slice or start the printer myself.'
          : '“' + d.cad.name + '” is ready as OpenSCAD code. ' + (d.cad.note || '') + ' Download the .scad file in the Maker panel, open it in the free OpenSCAD app, export an STL, then slice it for your printer. I cannot slice or start a printer myself, sir.';
      mkSay(message);
      if (!svg && d.cad.shape) openPartViewer(d.cad);
      return { ok: true, message, cad: d.cad };
    } catch (e) {
      mkSay(e.message);
      return { ok: false, message: e.message };
    } finally {
      MK.busy = false;
      if (btn) { btn.disabled = false; btn.textContent = btnLabel; }
    }
  }

  async function makerAddPart(name, qty) {
    const text = String(name || '').trim();
    if (!text) return { ok: false, message: 'Tell me the name of the part, sir.' };
    const amount = Math.max(1, Math.min(999, parseInt(qty, 10) || 1));
    try {
      const d = await makerFetch('/api/maker/parts', { action: 'add', name: text, qty: amount });
      mkApply(d);
      renderMaker();
      const message = 'Added ' + amount + ' × ' + text + ' to your parts, sir.';
      mkSay(message);
      return { ok: true, message };
    } catch (e) {
      mkSay(e.message);
      return { ok: false, message: e.message };
    }
  }

  async function makerRemovePart(name, qty) {
    const text = String(name || '').trim();
    if (!text) return { ok: false, message: 'Tell me the name of the part, sir.' };
    const amount = Math.max(1, Math.min(999, parseInt(qty, 10) || 1));
    try {
      const d = await makerFetch('/api/maker/parts', { action: 'remove', name: text, qty: amount });
      mkApply(d);
      renderMaker();
      const message = d.item ? 'Removed ' + amount + ' × ' + d.item.name + ' from your parts, sir.' : 'I did not find ' + text + ' in your parts, sir.';
      mkSay(message);
      return { ok: true, message };
    } catch (e) {
      mkSay(e.message);
      return { ok: false, message: e.message };
    }
  }

  async function makerDeleteProject() {
    const proj = MK.projects.find((p) => p.id === MK.activeId);
    if (!proj) return { ok: false, message: 'There is no project to delete, sir.' };
    try {
      const d = await makerFetch('/api/maker/delete', { id: proj.id });
      mkApply(d);
      renderMaker();
      const message = 'Deleted the project “' + proj.name + '”, sir.';
      mkSay(message);
      return { ok: true, message };
    } catch (e) {
      mkSay(e.message);
      return { ok: false, message: e.message };
    }
  }

  // Read the parts in the camera picture and add them to the parts box.
  async function scanParts() {
    if (!camStream) {
      const ok = await startCamera();
      if (!ok) return { ok: false, message: (camMsgEl && camMsgEl.textContent) || 'I could not turn the camera on.' };
    }
    const jpeg = camFrameJpeg(1024, 0.82);
    if (!jpeg) return { ok: false, message: 'The camera picture is not ready yet. Hold the parts in view and try again.' };
    if (camAnswer) { camAnswer.hidden = false; camAnswer.textContent = 'Looking at the parts…'; camAnswer.classList.add('thinking'); }
    camSay('Looking at the parts for your inventory…');
    if (camScanPartsBtn) { camScanPartsBtn.disabled = true; camScanPartsBtn.textContent = 'Scanning…'; }
    try {
      const d = await makerFetch('/api/maker/parts/scan', { image: jpeg });
      mkApply(d);
      const found = (d.found || []).map((p) => p.qty + ' × ' + p.name).join(', ');
      let message = found ? 'I found ' + found + '. Added to your parts box, sir.' : 'I did not see any separate parts clearly, sir. Put them on a plain surface in good light and try again.';
      if (!found && MK.inventory.length) message += ' Your parts box has ' + MK.inventory.length + ' kind(s) of part in it.';
      if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = message; }
      camSay('Parts scan done.');
      if (openPanelName === 'maker') renderMaker();
      return { ok: true, message, found: d.found || [] };
    } catch (e) {
      const text = (e && e.message) || 'I could not read the parts in that picture, sir.';
      if (camAnswer) { camAnswer.hidden = false; camAnswer.classList.remove('thinking'); camAnswer.textContent = text; }
      camSay(text);
      return { ok: false, message: text };
    } finally {
      if (camScanPartsBtn) { camScanPartsBtn.disabled = false; camScanPartsBtn.textContent = 'Scan parts'; }
    }
  }

  function qtyWord(w) {
    const s = String(w || '').trim();
    if (!s) return 1;
    if (/^\d+$/.test(s)) return Math.max(1, Math.min(999, parseInt(s, 10)));
    const words = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
    return words[s] || 1;
  }

  // Maker commands: new project, change the plan, design a part in CAD, parts box.
  function parseMaker(text) {
    let norm = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm) return null;
    let m;
    if ((m = norm.match(/^(?:start|create|begin|make|open|new)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:new\s+)?(?:maker\s+)?project\s+(?:called|named)\s+(.+)$/))) {
      const rest = m[1].trim();
      const split = rest.match(/^(.{2,48}?)\s+(?:to|for|that|which)\s+(.+)$/);
      if (split) return { kind: 'maker', action: 'new', name: split[1], idea: rest };
      return { kind: 'maker', action: 'new', name: rest, idea: rest };
    }
    if ((m = norm.match(/^(?:start|create|begin|make|open|new)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:new\s+)?(?:maker\s+)?project(?:\s+(?:for|to\s+build|to\s+make|about|on))?\s*(.*)$/))) {
      const idea = (m[1] || '').trim();
      if (!idea) return { kind: 'maker', action: 'open' };
      return { kind: 'maker', action: 'new', idea };
    }
    if ((m = norm.match(/^(?:change|update|edit|fix)\s+(?:the\s+|my\s+)?(?:project\s+)?plan\s*[:,]?\s*(?:to\s+|so\s+)?(.+)$/))) return { kind: 'maker', action: 'plan', message: m[1].trim() };
    if (/^(?:show|open|continue|resume|view)\s+(?:my\s+|the\s+)?(?:maker|projects?|project workspace|workspace)(?:\s+(?:panel|workspace|plan|status))?$/.test(norm)) return { kind: 'maker', action: 'open' };
    if (/^(?:what(?:'s|\s+is)\s+(?:the\s+|my\s+)?(?:project\s+)?(?:status|plan)|project status)$/.test(norm)) return { kind: 'maker', action: 'status' };
    if ((m = norm.match(/^(?:add|put|log|store|save)\s+((?:\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?(.+?)\s+(?:to|in|into)\s+(?:my\s+|the\s+)?(?:parts|inventory|parts box|parts list|parts drawer|maker inventory)$/))) {
      const name = m[2].trim();
      if (name && name !== 'it' && name !== 'them') return { kind: 'maker', action: 'addpart', name, qty: qtyWord(m[1]) };
    }
    if ((m = norm.match(/^(?:remove|delete|take|use)\s+((?:\d+|a|an|one|two|three|four|five)\s+)?(.+?)\s+(?:from|out of)\s+(?:my\s+|the\s+)?(?:parts|inventory|parts box|parts list|maker inventory)$/))) {
      const name = m[2].trim();
      if (name) return { kind: 'maker', action: 'removepart', name, qty: qtyWord(m[1]) };
    }
    if (/^(?:what|which)\s+(?:parts|things|components)\s+(?:do\s+i\s+have|have\s+i\s+got|are\s+in\s+my\s+(?:parts|inventory|parts box))(?:\s+.*)?$/.test(norm) || /^(?:show|list|read|check)\s+(?:me\s+)?(?:my\s+)?(?:parts|inventory|parts inventory|parts box)(?:\s+list)?$/.test(norm)) return { kind: 'maker', action: 'inventory' };
    if (/\b(?:cnc|mill|milling machine|carvera)\b/.test(norm)) {
      if ((m = norm.match(/^(?:(?:can|could|would|will)\s+you\s+)?(?:design|cad|mill|make|draw|create|model|cut)\s+(.+?)(?:\s+(?:for|on|with|in)\s+(?:the\s+|my\s+)?(?:cnc|mill|milling machine|carvera)(?:\s+(?:mill|machine|cnc))?)?$/))) {
        const prompt = m[1].replace(/^(?:me\s+)?(?:a|an|the)\s+/, '').replace(/\s+(?:for|on)\s+(?:the\s+|my\s+)?(?:cnc|mill|carvera).*$/, '').trim();
        if (prompt.length >= 2 && !/^(?:it|this|that|the part)$/i.test(prompt)) return { kind: 'maker', action: 'cnc', prompt };
      }
      if ((m = norm.match(/^(?:cnc|svg)\s+(?:design\s+|draw\s+|file\s+(?:of|for)\s+)?(.+)$/))) return { kind: 'maker', action: 'cnc', prompt: m[1].trim() };
    }
    if ((m = norm.match(/^(?:design|cad|draw|make|create)\s+(?:me\s+)?(?:a\s+|an\s+)?svg\s+(?:of\s+|for\s+)?(.+)$/))) return { kind: 'maker', action: 'cnc', prompt: m[1].trim() };
    if ((m = norm.match(/^(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:design|cad|model)\s+(?:me\s+)?(.+)$/))) {
      if (/^(?:a\s+|an\s+)?(?:new\s+)?(?:suit|weapon|armou?r|exosuit)\b/.test(m[1])) return null;
      const prompt = m[1].replace(/^(?:a|an|the)\s+/, '').trim();
      if (prompt.length >= 2) return { kind: 'maker', action: 'cad', prompt };
    }
    // "make me a spiderman web shooter", "build me a wrist mount": build things,
    // not apps or games. Make, create and build are only taken when the thing is
    // clearly a physical part or prop.
    const MAKER_THING_RE = /\b(?:web[-\s]?shooter|wrist|3d|printable|holder|mount|housing|bracket|case|stand|adapter|prop|toy|gadget|robot|drone|model|part|helmet|mask|armou?r|shield|gauntlet|emblem|badge|keychain|hook|clip|clamp|enclosure)\b/;
    const NOT_MAKER_RE = /\b(?:app|game|website|site|page|song|music|story|poem|joke|video|clip|picture|image|drawing|screenshot|plan|list)\b/;
    if ((m = norm.match(/^(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:make|build|create|3d[-\s]?print)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?(.+)$/)) && MAKER_THING_RE.test(m[1]) && (!NOT_MAKER_RE.test(m[1]) || /web[-\s]?shooter|3d[-\s]?print|printable/.test(m[1]))) {
      const thing = m[1].trim();
      if (thing.length >= 2) return { kind: 'maker', action: 'cad', prompt: thing };
    }
    if ((m = norm.match(/^(?:i\s+(?:want|need|would\s+like)\s+to|help\s+me|let'?s)\s+(?:build|make|design|create)\s+(?:me\s+)?(?:a\s+|an\s+|the\s+)?(.+)$/)) && MAKER_THING_RE.test(m[1]) && !NOT_MAKER_RE.test(m[1])) {
      const idea = m[1].trim();
      if (idea.length >= 2) return { kind: 'maker', action: 'new', idea };
    }
    if ((m = norm.match(/^(?:make|draw|create)\s+(?:me\s+)?(?:a|an)\s+(?:3d\s+)?(?:printable\s+)?part(?:\s+(?:for|called|that|to\s+\w+))?\s*(.*)$/))) {
      return { kind: 'maker', action: 'cad', prompt: (m[1] || norm.replace(/^(?:make|draw|create)\s+(?:me\s+)?(?:a|an)\s+/, '')).trim() };
    }
    if (/^(?:print|slice|mill|machine|cut)\s+(?:it|this|that|the part)(?:\s+(?:for me|now|please))?$/.test(norm) || /^(?:start|send)\s+(?:the\s+)?(?:print|job|file|part)(?:\s+to\s+(?:the\s+|my\s+)?(?:printer|cnc|mill|machine))?$/.test(norm)) return { kind: 'maker', action: 'printhelp' };
    if (/\b(?:send|give|bring|take)\b.*\b(?:3\s?d\s+printer|printer)\b/.test(norm) || /^(?:how\s+(?:do|can)\s+i|can\s+you|could\s+you)\b.*\bprint\b/.test(norm)) return { kind: 'maker', action: 'printhow' };
    if (/^(?:show|view|open|see|display)\s+(?:me\s+)?(?:(?:the|my|it)\s+)?(?:in\s+)?(?:3\s?d|three\s?d)(?:\s+(?:model|view|part|version|object))?$/.test(norm)) return { kind: 'maker', action: 'view3d' };
    if (/^(?:show|view|open|see|display)\s+(?:me\s+)?(?:the\s+|my\s+)?(?:part|model|it)\s+(?:in\s+)?3\s?d$/.test(norm)) return { kind: 'maker', action: 'view3d' };
    if (/^(?:download|export|get|save|make)\s+(?:me\s+)?(?:the\s+|a\s+|my\s+)?stl(?:\s+file)?$/.test(norm)) return { kind: 'maker', action: 'stl' };
    return null;
  }

  async function handleMakerIntent(intent, said) {
    const turn = activeTurn;
    if (intent.action === 'printhelp') {
      localSay(turn, said, 'I cannot slice a model, make toolpaths or start a machine' + addr() + '. For a 3D printer, press “View in 3D” in the Maker panel, look at the model, then press “Download STL” and open that file in your 3D printer app (like Bambu Studio, PrusaSlicer or Cura) to send it to your printer. For a CNC like the Carvera Air, download the .svg file and import it in Makera CAM, set the stock and tool, check the toolpath, then send the G-code to the machine. Check the sizes first.');
      return;
    }
    if (intent.action === 'view3d' || intent.action === 'stl' || intent.action === 'printhow') {
      if (!MK.projects.length) await refreshMakerPanel();
      if (turn !== activeTurn) return;
      const proj = MK.projects.find((p) => p.id === MK.activeId);
      const cad = proj ? latestScadWithShape(proj) : null;
      if (!cad) {
        if (openPanelName !== 'maker') openPanel('maker');
        localSay(turn, said, 'I have no 3D part to show yet' + addr() + '. In the Maker panel, type a part and press “Design for 3D print (3D model)”, or say “design a motor mount”.');
        return;
      }
      if (intent.action === 'stl') {
        const saved = downloadPartStl(cad);
        localSay(turn, said, saved ? 'I saved the STL file for “' + cad.name + '”, sir. It is in your downloads. Open it in your 3D printer app to send it to your printer.' : 'I could not save the STL file just now, sir. Say “show the part in 3D” and press “Download STL”.');
        return;
      }
      const opened = openPartViewer(cad);
      localSay(turn, said, opened
        ? 'Here is the 3D model of “' + cad.name + '”, sir. Drag it to turn it and pinch to zoom. Press “Download STL” to save the file, then open it in your 3D printer app to print it. I cannot send the job to the printer myself.'
        : 'I could not open the 3D model just now, sir. Try again from the Maker panel.');
      return;
    }
    if (intent.action === 'open' || intent.action === 'status') {
      if (openPanelName !== 'maker') openPanel('maker');
      showAssistant('…', { placeholder: true });
      await refreshMakerPanel();
      if (turn !== activeTurn) return;
      const proj = MK.projects.find((p) => p.id === MK.activeId);
      if (!proj) { localSay(turn, said, 'The Maker panel is open' + addr() + '. Tell me what you want to build and I will draft a project plan.'); return; }
      const open = proj.plan.filter((s) => !s.done).length;
      const missing = proj.parts.filter((p) => mkHave(p.name) < p.qty).length;
      let line = 'Project “' + proj.name + '”: ' + (proj.plan.length - open) + ' of ' + proj.plan.length + ' phases done, ' + open + ' left. ';
      line += missing ? missing + ' part(s) still missing from your parts box. ' : 'You have the parts for it. ';
      if (proj.cad.length) line += proj.cad.length + ' CAD part(s) designed.';
      localSay(turn, said, line.trim());
      return;
    }
    if (openPanelName !== 'maker') openPanel('maker');
    setState('thinking');
    showAssistant('…', { placeholder: true });
    let res = { ok: false, message: 'I did not catch that, sir.' };
    // "design me a spiderman web shooter" with no project yet: start one first.
    if ((intent.action === 'cad' || intent.action === 'cnc') && !MK.projects.length) {
      await refreshMakerPanel();
      if (turn !== activeTurn) return;
      if (!MK.projects.length) {
        const made = await makerNewProject(intent.prompt, null);
        if (!made.ok || turn !== activeTurn) { if (turn === activeTurn) localSay(turn, said, made.message); return; }
      }
    }
    if (intent.action === 'new') res = await makerNewProject(intent.idea, intent.name);
    else if (intent.action === 'plan') res = await makerUpdatePlan(null, intent.message);
    else if (intent.action === 'cad') res = await makerDesignCad(null, intent.prompt);
    else if (intent.action === 'cnc') res = await makerDesignCad(null, intent.prompt, 'svg');
    else if (intent.action === 'addpart') res = await makerAddPart(intent.name, intent.qty);
    else if (intent.action === 'removepart') res = await makerRemovePart(intent.name, intent.qty);
    else if (intent.action === 'inventory') {
      await refreshMakerPanel();
      const text = MK.inventory.length
        ? 'In your parts box' + addr() + ': ' + MK.inventory.map((p) => p.qty + ' × ' + p.name).join(', ') + '.'
        : 'Your parts box is empty' + addr() + '. Add parts in the Maker panel, or hold them up to the camera and say “scan my parts”.';
      res = { ok: true, message: text };
    }
    if (turn !== activeTurn) return;
    localSay(turn, said, res.message);
  }

  const PANELS = { timers: panelTimers, history: panelHistory, settings: panelSettings, computer: panelComputer, tasks: panelTasks, vinted: panelVinted, scan: panelScan, camera: panelCamera, clip: panelClip, maker: panelMaker };
  const PANEL_FOR_ICON = { computer: 'computer', calendar: 'timers', tasks: 'tasks', scan: 'scan', mail: 'history', gear: 'settings' };
  let openPanelName = null;

  function closePanels() {
    for (const el of Object.values(PANELS)) {
      if (!el) continue;
      el.classList.remove('open');
      el.setAttribute('aria-hidden', 'true');
    }
    clearTimeout(deskPollTimer);
    if (clipVideoEl && !clipVideoEl.paused) { try { clipVideoEl.pause(); } catch { /* ignore */ } }
    stopCamWatch();
    stopCamera();
    const micTestWasRunning = Boolean(micTest.mode);
    stopMicTest();
    if (micTestWasRunning) {
      refreshMicList();
      if (settings.handsFree && appState === 'idle' && !listeningActive()) scheduleHF(350);
    }
    openPanelName = null;
    iconButtons.forEach((b) => {
      b.classList.remove('active');
      if (b.dataset.icon !== 'grid') b.setAttribute('aria-expanded', 'false');
    });
  }

  // Ask the server for the brief. Every item is tagged; the transcript shows one
  // line per tag and Boris speaks the short version.
  async function handleBriefingIntent(intent, said) {
    const turn = activeTurn;
    const now = Date.now();
    const hour = new Date(now).getHours();
    const part = intent.part === 'evening' ? 'evening' : intent.part === 'morning' ? 'morning' : (hour >= 15 ? 'evening' : 'morning');
    const reminders = timers
      .filter((t) => t && t.endsAt && t.endsAt > now - 3600000 && t.endsAt <= now + 36 * 3600000)
      .map((t) => ({ label: String(t.label || 'Reminder'), dueAt: t.endsAt }));
    showAssistant('…', { placeholder: true });
    setState('thinking');
    let data = null;
    try {
      const res = await fetch('/api/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: JSON.stringify({ part, reminders, address: title() })
      });
      if (!res.ok) throw await readError(res, `I could not put your briefing together${addr()}.`);
      data = await res.json();
      if (!data || !data.speak) throw new Error('The briefing came back empty.');
    } catch (err) {
      if (turn !== activeTurn) return;
      showFailure(normalizeErr(err, `I could not put your briefing together${addr()}.`));
      return;
    }
    if (turn !== activeTurn) return;
    const lines = Array.isArray(data.lines) ? data.lines : [];
    for (const line of lines) pushMsg('assistant', line);
    const speak = String(data.speak || '').trim() || `Here is your ${part} briefing${addr()}.`;
    // Share the same tagged lines with the other device (one message, one line each).
    try {
      fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, messages: [{ role: 'user', text: String(said || `${part} briefing`) }, { role: 'assistant', text: [...lines, speak].join('\n') }] })
      }).catch(() => { /* offline: the brief stays on this device */ });
    } catch { /* ignore */ }
    showAssistant(speak);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(speak);
  }

  // Settings -> Morning briefing: shows the Google link state.
  let googleRedirect = '';
  let briefCopyTimer = 0;
  async function refreshBriefingUI() {
    if (!briefStateEl) return;
    let info = null;
    try {
      const res = await fetch('/api/google/status', { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } });
      info = res.ok ? await res.json() : null;
    } catch { info = null; }
    googleRedirect = (info && info.redirectUri) || '';
    const showRedirect = Boolean(info && !info.configured && info.redirectUri);
    if (briefRedirectRow) briefRedirectRow.hidden = !showRedirect;
    if (showRedirect && briefRedirectEl) briefRedirectEl.textContent = googleRedirect;
    if (!info) {
      briefStateEl.textContent = 'Unknown';
      if (briefGoogleBtn) briefGoogleBtn.hidden = true;
      if (briefGoogleOffBtn) briefGoogleOffBtn.hidden = true;
      return;
    }
    if (!info.configured) {
      briefStateEl.textContent = 'Not set up';
      if (briefGoogleBtn) briefGoogleBtn.hidden = true;
      if (briefGoogleOffBtn) briefGoogleOffBtn.hidden = true;
      if (briefMsgEl) {
        briefMsgEl.textContent = 'To turn Google on: put GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env, and add the redirect address above to your Google sign-in client (see the guide “Google link guide”). Then restart Boris and reload this page. Reminders and tasks work now.';
      }
      return;
    }
    if (info.connected) {
      briefStateEl.textContent = info.email ? 'Connected: ' + info.email : 'Connected';
      if (briefGoogleBtn) briefGoogleBtn.hidden = true;
      if (briefGoogleOffBtn) briefGoogleOffBtn.hidden = false;
      if (briefMsgEl) briefMsgEl.textContent = 'Google is connected (read only). Say “morning briefing”, “evening briefing” or “brief me”.';
      return;
    }
    briefStateEl.textContent = 'Not connected';
    if (briefGoogleBtn) briefGoogleBtn.hidden = false;
    if (briefGoogleOffBtn) briefGoogleOffBtn.hidden = true;
    if (briefMsgEl) briefMsgEl.textContent = 'Press Connect Google and sign in once. Boris only reads your mail and calendar; it never sends or changes anything.';
  }

  // Copy the redirect address for the Google Cloud client form.
  async function copyRedirectUri() {
    if (!googleRedirect) return;
    let copied = false;
    try { await navigator.clipboard.writeText(googleRedirect); copied = true; } catch { copied = false; }
    if (!copied && briefRedirectEl) {
      try {
        const range = document.createRange();
        range.selectNodeContents(briefRedirectEl);
        const sel = window.getSelection();
        if (sel) { sel.removeAllRanges(); sel.addRange(range); copied = Boolean(document.execCommand && document.execCommand('copy')); }
      } catch { copied = false; }
    }
    if (briefCopyBtn) {
      briefCopyBtn.textContent = copied ? 'Copied' : 'Press Ctrl+C to copy';
      clearTimeout(briefCopyTimer);
      briefCopyTimer = setTimeout(() => { briefCopyBtn.textContent = 'Copy redirect address'; }, 2500);
    }
  }

  async function disconnectGoogle() {
    if (briefMsgEl) briefMsgEl.textContent = 'Disconnecting Google…';
    try {
      const res = await fetch('/api/google/disconnect', { method: 'POST', headers: { 'ngrok-skip-browser-warning': '1' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
    } catch {
      if (briefMsgEl) briefMsgEl.textContent = 'I could not disconnect Google. Check the connection and try again.';
      return;
    }
    await refreshBriefingUI();
    loadStatus();
    if (window.Permissions && Permissions.refresh) Permissions.refresh();
  }

  // Google sends the browser back to /?google=connected|denied|expired|failed.
  function handleGoogleReturn() {
    if (!briefGoogleBtn) return;
    let result = '';
    try {
      const url = new URL(window.location.href);
      result = url.searchParams.get('google') || '';
      if (result) {
        url.searchParams.delete('google');
        window.history.replaceState(null, '', url.pathname + (url.search || '') + url.hash);
      }
    } catch { result = ''; }
    if (!result) return;
    const text = result === 'connected'
      ? 'Google is connected. Say “morning briefing” to try it.'
      : result === 'denied'
        ? 'Google sign-in was cancelled, so nothing was connected.'
        : result === 'expired'
          ? 'The Google sign-in link timed out. Open Settings and press Connect Google again.'
          : 'Google sign-in did not finish. Open Settings and try Connect Google again.';
    showToast(text, 7000, result === 'connected' ? 'info' : 'alert');
    if (window.Permissions && Permissions.refresh) Permissions.refresh();
  }

  // Auto briefing (Settings -> Morning briefing): once per morning and evening.
  function maybeAutoBriefing() {
    if (!settings.autoBrief) return;
    const now = new Date();
    const hour = now.getHours();
    const part = hour >= 17 ? 'evening' : hour < 12 ? 'morning' : '';
    if (!part) return;
    const stamp = now.toDateString() + '|' + part;
    try {
      if (localStorage.getItem('jarvis.briefing.last') === stamp) return;
    } catch { /* private mode: brief once per page load */ }
    setTimeout(() => {
      if (appState !== 'idle' || openPanelName) return;
      try { localStorage.setItem('jarvis.briefing.last', stamp); } catch { /* ignore */ }
      handleUserText(part === 'evening' ? 'evening briefing' : 'morning briefing', {});
    }, 7000);
  }

  // ---------------------------------------------------------------------------
  // Commitment tracker: "check my commitments" reads recent SENT mail (read
  // only) and finds promises ("I'll send that Friday"). You approve which ones
  // go on the task list. Server: /api/commitments*, rules: commitments.js.
  // ---------------------------------------------------------------------------
  let taskList = [];
  let taskGoogle = false;
  let pendingPromises = [];
  let pendingPromisesAt = 0;

  const promisesPending = () => pendingPromises.length > 0 && Date.now() - pendingPromisesAt < 10 * 60 * 1000;

  function parseCommitments(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    let norm = raw.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm) return null;
    let body = norm.replace(/^(?:(?:give|show|tell|read|get)\s+me\s+|what(?:'s| is)\s+)/, '').trim();
    body = body.replace(/^(?:my|the)\s+/, '').trim();
    // Scan sent mail for new promises.
    if (/^(?:check|scan|find|look for|search(?: for)?)\s+(?:my\s+)?(?:commitments?|promises?)$/.test(body)
      || /^commitments?$/.test(body)
      || /^(?:did|have)\s+i\s+promis(?:e|ed)\s+anything$/.test(norm)
      || /^what\s+(?:did|have)\s+i\s+promised?$/.test(norm)
      || /^what\s+have\s+i\s+promised$/.test(norm)
      || /^(?:scan|check)\s+(?:my\s+)?(?:sent mail|sent emails?|emails?|inbox|mail)\s+for\s+(?:commitments?|promises?)$/.test(body)
      || /^what\s+did\s+i\s+say\s+i(?:'d| would)\s+do$/.test(norm)) {
      return { kind: 'commitments', action: 'scan' };
    }
    // List open tasks.
    if (/^(?:open\s+)?tasks?$/.test(body) || /^(?:my\s+)?task list$/.test(body) || /^to-?do list$/.test(body)
      || /^(?:show|list|read)\s+(?:me\s+)?(?:my\s+|the\s+)?(?:open\s+)?tasks?$/.test(norm)) {
      return { kind: 'commitments', action: 'list' };
    }
    // Mark done or remove: "task 2 done", "mark task 2 as done", "remove task 2".
    let m = /^(?:mark\s+)?task\s+(?:number\s+|no\.?\s*|#)?(\d{1,2})\s+(?:as\s+)?(?:done|finished|complete|completed)$/.exec(body);
    if (m) return { kind: 'commitments', action: 'done', n: Number(m[1]) };
    m = /^(?:remove|delete|drop|cancel)\s+task\s+(?:number\s+|no\.?\s*|#)?(\d{1,2})$/.exec(body);
    if (m) return { kind: 'commitments', action: 'remove', n: Number(m[1]) };
    // Answers to "Add them?" only count while found promises are still fresh.
    if (!promisesPending()) return null;
    if (/^(?:add|save|keep)\s+(?:them|those|all|it|all of them)(?:\s+to (?:my )?task list)?$/.test(body) || /^yes,?\s+(?:add|save|keep)(?:\s+them|\s+all)?$/.test(body)) {
      return { kind: 'commitments', action: 'save-all' };
    }
    m = /^(?:add|save|keep)\s+((?:(?:number\s+|no\.?\s*|#)?\d{1,2})(?:\s*(?:,|and|&)\s*(?:(?:number\s+|no\.?\s*|#)?\d{1,2}))*)$/.exec(body);
    if (m) {
      const ns = m[1].split(/\s*(?:,|and|&)\s*/).map((x) => Number(String(x).replace(/[^\d]/g, ''))).filter((n) => n >= 1 && n <= pendingPromises.length);
      if (ns.length) return { kind: 'commitments', action: 'save-some', ns };
    }
    if (/^(?:no|nope|none|skip|skip them|skip those|skip all|no thanks|cancel|drop|discard|don'?t add|do not add|not now)(?:\s+(?:them|those|all|it))?$/.test(body)) {
      return { kind: 'commitments', action: 'skip' };
    }
    return null;
  }

  function dayWordText(ms) {
    const d = new Date(ms);
    const t = new Date();
    d.setHours(0, 0, 0, 0);
    t.setHours(0, 0, 0, 0);
    const diff = Math.round((d.getTime() - t.getTime()) / 86400000);
    if (diff === 0) return 'today';
    if (diff === 1) return 'tomorrow';
    if (diff === -1) return 'yesterday';
    return 'on ' + new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function taskMetaText(t) {
    const bits = [];
    if (t.dueAt) {
      const late = t.status === 'open' && t.dueAt < Date.now();
      const time = t.hasTime ? ' ' + new Date(t.dueAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
      bits.push((late ? 'Overdue: ' : 'Due ') + new Date(t.dueAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + time);
    } else bits.push('No due date');
    if (t.to) bits.push('to ' + t.to);
    if (t.sourceSubject) bits.push('from mail “' + t.sourceSubject + '”');
    return bits.join(' · ');
  }

  async function refreshTasks() {
    try {
      const res = await fetch('/api/commitments', { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } });
      const data = res.ok ? await res.json() : null;
      if (data && Array.isArray(data.tasks)) { taskList = data.tasks; taskGoogle = Boolean(data.google); }
    } catch { /* keep the old list */ }
    renderTasks();
  }

  function renderPromiseCandidates() {
    if (!tasksFound) return;
    tasksFound.textContent = '';
    if (!promisesPending()) { pendingPromises = []; return; }
    const head = document.createElement('div');
    head.className = 'tasks-sub';
    head.textContent = 'Found in your sent mail';
    tasksFound.appendChild(head);
    pendingPromises.forEach((c, i) => {
      const item = document.createElement('div');
      item.className = 'item';
      const what = document.createElement('div');
      what.className = 'what';
      const b = document.createElement('b');
      b.textContent = (i + 1) + '. ' + c.text;
      const span = document.createElement('span');
      const bits = [];
      if (c.dueAt) bits.push(c.dueLabel || 'due');
      if (c.to) bits.push('to ' + c.to);
      if (c.subject) bits.push('mail: ' + c.subject);
      span.textContent = bits.join(' · ') || 'no date in the message';
      what.append(b, span);
      const btns = document.createElement('div');
      btns.className = 'task-btns';
      const add = document.createElement('button');
      add.type = 'button';
      add.textContent = 'Add';
      add.setAttribute('aria-label', 'Add task ' + (i + 1));
      add.addEventListener('click', () => approvePromises([c]));
      const skip = document.createElement('button');
      skip.type = 'button';
      skip.textContent = 'Skip';
      skip.setAttribute('aria-label', 'Skip task ' + (i + 1));
      skip.addEventListener('click', () => { pendingPromises = pendingPromises.filter((x) => x !== c); renderPromiseCandidates(); });
      btns.append(add, skip);
      item.append(what, btns);
      tasksFound.appendChild(item);
    });
    if (pendingPromises.length > 1) {
      const all = document.createElement('button');
      all.type = 'button';
      all.className = 'link-btn';
      all.textContent = 'Add all ' + pendingPromises.length;
      all.addEventListener('click', () => approvePromises(pendingPromises.slice()));
      tasksFound.appendChild(all);
    }
  }

  function renderTasks() {
    if (!tasksList) return;
    tasksList.textContent = '';
    const open = taskList.filter((t) => t.status === 'open');
    const done = taskList.filter((t) => t.status !== 'open').slice(0, 6);
    const row = (t) => {
      const item = document.createElement('div');
      item.className = 'item' + (t.status === 'open' ? '' : ' done');
      const what = document.createElement('div');
      what.className = 'what';
      const b = document.createElement('b');
      b.textContent = t.text;
      const span = document.createElement('span');
      span.textContent = taskMetaText(t);
      what.append(b, span);
      const btns = document.createElement('div');
      btns.className = 'task-btns';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.textContent = t.status === 'open' ? 'Done' : 'Restore';
      toggle.addEventListener('click', () => updateTask(t.id, t.status === 'open' ? 'done' : 'open'));
      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = 'Remove';
      del.addEventListener('click', () => removeTask(t.id));
      btns.append(toggle, del);
      item.append(what, btns);
      return item;
    };
    if (!open.length && !done.length) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'No tasks yet. Press “Scan sent mail for promises” or say “check my commitments”.';
      tasksList.appendChild(p);
      return;
    }
    if (open.length) {
      const head = document.createElement('div');
      head.className = 'tasks-sub';
      head.textContent = 'Open (' + open.length + ')';
      tasksList.appendChild(head);
      for (const t of open) tasksList.appendChild(row(t));
    }
    if (done.length) {
      const head = document.createElement('div');
      head.className = 'tasks-sub';
      head.textContent = 'Done';
      tasksList.appendChild(head);
      for (const t of done) tasksList.appendChild(row(t));
    }
  }

  async function postTasks(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
      body: JSON.stringify(body || {})
    });
    if (!res.ok) throw await readError(res, `I could not update your task list${addr()}.`);
    const data = await res.json();
    if (data && Array.isArray(data.tasks)) taskList = data.tasks;
    renderTasks();
    return data;
  }

  async function approvePromises(items) {
    const picked = (items || []).filter(Boolean);
    if (!picked.length) return 0;
    try {
      const data = await postTasks('/api/commitments', {
        items: picked.map((c) => ({ text: c.text, dueAt: c.dueAt || 0, hasTime: Boolean(c.hasTime), to: c.to || '', sourceSubject: c.subject || '' }))
      });
      pendingPromises = pendingPromises.filter((c) => !picked.includes(c));
      renderPromiseCandidates();
      if (tasksMsg) tasksMsg.textContent = data.added ? `Added ${data.added} task${data.added === 1 ? '' : 's'} to your list.` : 'Those promises are already on your list.';
      return data.added || 0;
    } catch (err) {
      if (tasksMsg) tasksMsg.textContent = normalizeErr(err, `I could not save that task${addr()}.`).message;
      return 0;
    }
  }

  async function updateTask(id, status) {
    try {
      await postTasks('/api/commitments/update', { id, status });
      if (tasksMsg) tasksMsg.textContent = status === 'done' ? 'Task marked done.' : 'Task opened again.';
    } catch (err) {
      if (tasksMsg) tasksMsg.textContent = normalizeErr(err, `I could not update that task${addr()}.`).message;
    }
  }

  async function removeTask(id) {
    try {
      await postTasks('/api/commitments/remove', { id });
      if (tasksMsg) tasksMsg.textContent = 'Task removed.';
    } catch (err) {
      if (tasksMsg) tasksMsg.textContent = normalizeErr(err, `I could not remove that task${addr()}.`).message;
    }
  }

  async function scanSentMail() {
    if (tasksScanBtn) tasksScanBtn.disabled = true;
    if (tasksMsg) tasksMsg.textContent = 'Reading your sent mail (read only)…';
    let data = null;
    try {
      const res = await fetch('/api/commitments/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: '{}'
      });
      if (!res.ok) throw await readError(res, `I could not scan your sent mail${addr()}.`);
      data = await res.json();
    } catch (err) {
      const e = normalizeErr(err, `I could not scan your sent mail${addr()}.`);
      if (tasksMsg) tasksMsg.textContent = e.message;
      if (tasksScanBtn) tasksScanBtn.disabled = false;
      return { ok: false, error: e };
    }
    if (tasksScanBtn) tasksScanBtn.disabled = false;
    const fresh = (Array.isArray(data.candidates) ? data.candidates : []).filter((c) => !c.exists);
    pendingPromises = fresh;
    pendingPromisesAt = Date.now();
    renderPromiseCandidates();
    if (tasksMsg) {
      tasksMsg.textContent = fresh.length
        ? `Found ${fresh.length} new promise${fresh.length === 1 ? '' : 's'} in ${data.scanned} sent message${data.scanned === 1 ? '' : 's'}. Add the ones you want to keep.`
        : (data.scanned ? `No new promises in ${data.scanned} sent message${data.scanned === 1 ? '' : 's'} from the last 14 days.` : 'No sent messages from the last 14 days.');
    }
    return { ok: true, data, fresh };
  }

  function localSay(turn, said, reply) {
    if (turn !== activeTurn) return;
    pushMsg('assistant', reply);
    recordLocalTurn(said, reply);
    showAssistant(reply);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(reply);
  }

  async function handleCommitmentsIntent(intent, said) {
    const turn = activeTurn;
    if (intent.action === 'scan') {
      showAssistant('…', { placeholder: true });
      setState('thinking');
      const result = await scanSentMail();
      if (turn !== activeTurn) return;
      if (!result.ok) { showFailure(result.error); return; }
      const fresh = result.fresh;
      const scanned = (result.data && result.data.scanned) || 0;
      if (!fresh.length) {
        localSay(turn, said, scanned ? `I read ${scanned} sent message${scanned === 1 ? '' : 's'} from the last 14 days${addr()}. I found no new promises.` : `I found no sent messages from the last 14 days${addr()}.`);
        return;
      }
      pushMsg('assistant', `I found ${fresh.length} promise${fresh.length === 1 ? '' : 's'} in your sent mail${addr()}.`);
      fresh.forEach((c, i) => {
        const bits = [];
        if (c.dueAt) bits.push(c.dueLabel || 'due');
        if (c.to) bits.push('to ' + c.to);
        pushMsg('note', `${i + 1}. ${c.text}${bits.length ? ' (' + bits.join(', ') + ')' : ''}`);
      });
      const spoken = `I found ${fresh.length} promise${fresh.length === 1 ? '' : 's'} in your sent mail${addr()}. ` +
        fresh.slice(0, 4).map((c, i) => `${i + 1}: ${c.text}${c.dueAt ? ', ' + c.dueLabel : ''}.`).join(' ') +
        (fresh.length > 4 ? ` And ${fresh.length - 4} more on your screen.` : '') +
        ' Say “add them” to save all, “add 1 and 3” to pick, or “no” to skip.';
      showAssistant(spoken);
      if (settings.muted) { goIdleAfterTurn(); return; }
      setState('thinking');
      enqueueSpeech(spoken);
      return;
    }
    if (intent.action === 'list') {
      showAssistant('…', { placeholder: true });
      setState('thinking');
      await refreshTasks();
      if (turn !== activeTurn) return;
      const open = taskList.filter((t) => t.status === 'open');
      if (!open.length) { localSay(turn, said, `Your task list is empty${addr()}. Say “check my commitments” to scan your sent mail.`); return; }
      pushMsg('assistant', `You have ${open.length} open task${open.length === 1 ? '' : 's'}${addr()}.`);
      for (const t of open.slice(0, 8)) pushMsg('note', `${open.indexOf(t) + 1}. ${t.text}${t.dueAt ? ' (' + dayWordText(t.dueAt) + ')' : ''}`);
      const spoken = `You have ${open.length} open task${open.length === 1 ? '' : 's'}${addr()}. ` +
        open.slice(0, 5).map((t, i) => `${i + 1}: ${t.text}${t.dueAt ? ', due ' + dayWordText(t.dueAt) : ''}.`).join(' ') +
        (open.length > 5 ? ` And ${open.length - 5} more on screen.` : '') +
        ' Say “task 2 done” to finish one.';
      showAssistant(spoken);
      if (settings.muted) { goIdleAfterTurn(); return; }
      setState('thinking');
      enqueueSpeech(spoken);
      return;
    }
    if (intent.action === 'done' || intent.action === 'remove') {
      if (!taskList.length) await refreshTasks();
      if (turn !== activeTurn) return;
      const open = taskList.filter((t) => t.status === 'open');
      const t = open[intent.n - 1];
      if (!t) { localSay(turn, said, `I do not have a task number ${intent.n}${addr()}. Say “show my tasks” to hear the list.`); return; }
      showAssistant('…', { placeholder: true });
      setState('thinking');
      try {
        if (intent.action === 'done') await postTasks('/api/commitments/update', { id: t.id, status: 'done' });
        else await postTasks('/api/commitments/remove', { id: t.id });
      } catch (err) {
        if (turn !== activeTurn) return;
        showFailure(normalizeErr(err, `I could not update that task${addr()}.`));
        return;
      }
      localSay(turn, said, intent.action === 'done' ? `Task ${intent.n}, “${t.text}”, is done${addr()}.` : `I removed task ${intent.n}, “${t.text}”${addr()}.`);
      return;
    }
    if (intent.action === 'skip') {
      pendingPromises = [];
      renderPromiseCandidates();
      localSay(turn, said, `Okay, I did not add them${addr()}.`);
      return;
    }
    if (intent.action === 'save-all' || intent.action === 'save-some') {
      const picks = intent.action === 'save-all' ? pendingPromises.slice() : intent.ns.map((n) => pendingPromises[n - 1]).filter(Boolean);
      if (!picks.length) { localSay(turn, said, `Nothing to add${addr()}.`); return; }
      const added = await approvePromises(picks);
      if (turn !== activeTurn) return;
      localSay(turn, said, added ? `Saved ${added} task${added === 1 ? '' : 's'} to your task list${addr()}.` : `Those promises are already on your list${addr()}.`);
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // Vinted helper: "check my Vinted", "when should I post my Vinted sale",
  // "I sold my blue jacket on Vinted, post it by Friday". Server: /api/vinted*,
  // rules: vinted.js. Boris only reads Vinted mail (read only) or items you add
  // by hand; he never logs in to Vinted, lists items or sends messages.
  // ---------------------------------------------------------------------------
  let vintedManual = [];
  let vintedEmail = null;
  let vintedGoogle = false;

  function parseVinted(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    let norm = raw.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    norm = norm.replace(/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/, '').replace(/[\s,]+please$/, '').trim();
    if (!norm) return null;
    if (/\bvinted\b/.test(norm)) {
      if (/^(?:open|show|check|scan|manage|see|read|refresh|update)\b/.test(norm)) return { kind: 'vinted', action: 'check' };
      if (/^(?:i\s+)?(?:sold|sell|listed|ordered|bought|purchased)\b/.test(norm)) return { kind: 'vinted', action: 'add', text: raw };
      if (/(?:when|what).*(?:deliver|send|post|drop|coming|arrive|pick ?up|collect)|^(?:my\s+)?vinted(?:\s+.*)?$/.test(norm)) return { kind: 'vinted', action: 'check' };
    }
    if (/^(?:when should i (?:send|post|drop(?: it)? off|deliver)|what should i (?:send|post|deliver)|when (?:is|will) my (?:vinted )?(?:parcel|package|order) (?:coming|arriving|arrive|come))$/.test(norm)) {
      return { kind: 'vinted', action: 'check' };
    }
    return null;
  }

  function vintedByWhen(a, b) {
    return (a.whenAt || Infinity) - (b.whenAt || Infinity);
  }

  function renderVinted() {
    if (!vintedSold || !vintedBuying) return;
    const email = vintedEmail || { sold: [], ordered: [] };
    const sold = vintedManual.filter((x) => x.kind === 'sold').concat(email.sold || []).sort(vintedByWhen);
    const ordered = vintedManual.filter((x) => x.kind === 'ordered').concat(email.ordered || []).sort(vintedByWhen);
    const draw = (host, list, empty) => {
      host.textContent = '';
      if (!list.length) {
        const p = document.createElement('p');
        p.className = 'muted';
        p.textContent = empty;
        host.appendChild(p);
        return;
      }
      for (const x of list) {
        const item = document.createElement('div');
        item.className = 'item' + (x.overdue ? ' vinted-overdue' : '');
        const what = document.createElement('div');
        what.className = 'what';
        const b = document.createElement('b');
        b.textContent = x.item;
        const span = document.createElement('span');
        const bits = [x.whenLabel || ''];
        bits.push(x.source === 'email' ? 'from email' : 'added by hand');
        if (x.order) bits.push('order ' + x.order);
        span.textContent = bits.filter(Boolean).join(' · ');
        what.append(b, span);
        item.appendChild(what);
        if (x.source !== 'email' && x.id) {
          const btns = document.createElement('div');
          btns.className = 'task-btns';
          const del = document.createElement('button');
          del.type = 'button';
          del.textContent = 'Remove';
          del.addEventListener('click', () => removeVinted(x.id));
          btns.appendChild(del);
          item.appendChild(btns);
        }
        host.appendChild(item);
      }
    };
    draw(vintedSold, sold, 'Nothing to send right now.');
    draw(vintedBuying, ordered, 'No parcels on the way right now.');
  }

  async function refreshVinted() {
    try {
      const res = await fetch('/api/vinted', { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } });
      const d = res.ok ? await res.json() : null;
      if (d) {
        vintedManual = Array.isArray(d.items) ? d.items : [];
        vintedGoogle = Boolean(d.google);
      }
    } catch { /* keep the old list */ }
    renderVinted();
  }

  async function scanVinted() {
    if (vintedScanBtn) vintedScanBtn.disabled = true;
    if (vintedMsg) vintedMsg.textContent = 'Reading your Vinted emails (read only)…';
    try {
      const res = await fetch('/api/vinted/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: '{}'
      });
      if (!res.ok) throw await readError(res, `I could not read your Vinted emails${addr()}.`);
      const d = await res.json();
      vintedEmail = {
        sold: Array.isArray(d.sold) ? d.sold : [],
        ordered: Array.isArray(d.ordered) ? d.ordered : [],
        scanned: d.scanned || 0,
        done: d.done || 0
      };
      if (Array.isArray(d.items)) vintedManual = d.items;
      vintedGoogle = true;
      renderVinted();
      if (vintedMsg) {
        vintedMsg.textContent = d.scanned
          ? `Read ${d.scanned} Vinted message${d.scanned === 1 ? '' : 's'}: ${vintedEmail.sold.length} to send and ${vintedEmail.ordered.length} on the way.`
          : 'No Vinted emails found in the last 45 days.';
      }
      return { ok: true, data: d };
    } catch (err) {
      const e = normalizeErr(err, `I could not read your Vinted emails${addr()}.`);
      if (vintedMsg) vintedMsg.textContent = e.message;
      return { ok: false, error: e };
    } finally {
      if (vintedScanBtn) vintedScanBtn.disabled = false;
    }
  }

  async function addVinted(body) {
    const res = await fetch('/api/vinted/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
      body: JSON.stringify(body || {})
    });
    if (!res.ok) throw await readError(res, `I could not add that Vinted item${addr()}.`);
    const d = await res.json();
    if (Array.isArray(d.items)) vintedManual = d.items;
    renderVinted();
    return d.item;
  }

  async function removeVinted(id) {
    try {
      const res = await fetch('/api/vinted/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: JSON.stringify({ id })
      });
      if (!res.ok) throw await readError(res, `I could not remove that Vinted item${addr()}.`);
      const d = await res.json();
      if (Array.isArray(d.items)) vintedManual = d.items;
      renderVinted();
      if (vintedMsg) vintedMsg.textContent = 'Removed.';
    } catch (err) {
      if (vintedMsg) vintedMsg.textContent = normalizeErr(err, `I could not remove that Vinted item${addr()}.`).message;
    }
  }

  async function addVintedFromForm() {
    const item = vintedItemInput ? vintedItemInput.value.trim() : '';
    if (item.length < 2) { if (vintedMsg) vintedMsg.textContent = 'Type the item name first.'; return; }
    try {
      const added = await addVinted({ kind: vintedKind ? vintedKind.value : 'sold', item, when: vintedWhen && vintedWhen.value ? vintedWhen.value : '' });
      if (vintedItemInput) vintedItemInput.value = '';
      if (vintedWhen) vintedWhen.value = '';
      if (vintedMsg) vintedMsg.textContent = `Added: ${added.item} — ${added.whenLabel}.`;
    } catch (err) {
      if (vintedMsg) vintedMsg.textContent = normalizeErr(err, `I could not add that Vinted item${addr()}.`).message;
    }
  }

  function vintedVoiceLine(sold, ordered) {
    const bits = [];
    if (sold.length) {
      bits.push(`${sold.length} to send: ` + sold.slice(0, 3).map((x) => `${x.item}, ${x.whenLabel}`).join('; ') + (sold.length > 3 ? `; and ${sold.length - 3} more` : '') + '.');
    }
    if (ordered.length) {
      bits.push(`${ordered.length} on the way: ` + ordered.slice(0, 3).map((x) => `${x.item}, ${x.whenLabel}`).join('; ') + (ordered.length > 3 ? `; and ${ordered.length - 3} more` : '') + '.');
    }
    return bits.join(' ');
  }

  async function handleVintedIntent(intent, said) {
    const turn = activeTurn;
    if (intent.action === 'add') {
      showAssistant('…', { placeholder: true });
      setState('thinking');
      let item = null;
      try {
        item = await addVinted({ text: intent.text });
      } catch (err) {
        if (turn !== activeTurn) return;
        showFailure(normalizeErr(err, `I could not add that Vinted item${addr()}.`));
        return;
      }
      if (turn !== activeTurn) return;
      if (openPanelName !== 'vinted') openPanel('vinted'); else renderVinted();
      localSay(turn, said, `Added to your Vinted list${addr()}: ${item.item}, ${item.whenLabel}.`);
      return;
    }
    showAssistant('…', { placeholder: true });
    setState('thinking');
    const result = await scanVinted();
    if (turn !== activeTurn) return;
    if (openPanelName !== 'vinted') openPanel('vinted'); else renderVinted();
    const manualSold = vintedManual.filter((x) => x.kind === 'sold');
    const manualOrdered = vintedManual.filter((x) => x.kind === 'ordered');
    if (!result.ok) {
      if (!manualSold.length && !manualOrdered.length) {
        localSay(turn, said, `I cannot read your Vinted emails yet because Google is not connected${addr()}. Connect Google in Settings, or tell me: “I sold my camera on Vinted, post it by Friday.”`);
        return;
      }
      const sold = manualSold.slice().sort(vintedByWhen);
      const ordered = manualOrdered.slice().sort(vintedByWhen);
      const spoken = `I cannot read your Vinted emails yet because Google is not connected${addr()}. From your hand-added list: ` + vintedVoiceLine(sold, ordered);
      pushMsg('assistant', spoken);
      showAssistant(spoken);
      if (settings.muted) { goIdleAfterTurn(); return; }
      setState('thinking');
      enqueueSpeech(spoken);
      return;
    }
    const email = vintedEmail || { sold: [], ordered: [] };
    const sold = manualSold.concat(email.sold || []).sort(vintedByWhen);
    const ordered = manualOrdered.concat(email.ordered || []).sort(vintedByWhen);
    if (!sold.length && !ordered.length) {
      localSay(turn, said, `I found no open Vinted sales or orders in your emails${addr()}.`);
      return;
    }
    pushMsg('assistant', `Vinted${addr()}: ${sold.length} to send, ${ordered.length} on the way.`);
    let n = 0;
    for (const x of sold.slice(0, 8)) { n += 1; pushMsg('note', `${n}. ${x.item} — ${x.whenLabel}${x.overdue ? ' (overdue)' : ''}`); }
    for (const x of ordered.slice(0, 8)) { n += 1; pushMsg('note', `${n}. ${x.item} — ${x.whenLabel}${x.overdue ? ' (overdue)' : ''}`); }
    const spoken = `Here is your Vinted list${addr()}. ` + vintedVoiceLine(sold, ordered);
    showAssistant(spoken);
    if (settings.muted) { goIdleAfterTurn(); return; }
    setState('thinking');
    enqueueSpeech(spoken);
  }

  // ---------------------------------------------------------------------------
  // Contract and terms scanner: paste a contract or say "check this clause: …".
  // The rules run on your own server (contracts.js); the text is not saved.
  // ---------------------------------------------------------------------------
  const CONTRACT_LEVEL = { high: 'High', medium: 'Medium', low: 'Low' };
  let lastContractScan = null;

  function parseContract(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const norm = raw.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/[.?!]+$/g, '').trim();
    if (!norm) return null;
    if (/^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?(?:open\s+)?(?:the\s+)?(?:contract|terms?|clause)\s+scanner$/.test(norm)
      || /^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?open\s+(?:the\s+)?(?:scanner|contract\s+checker)$/.test(norm)) {
      return { kind: 'contract', action: 'open' };
    }
    const m = /^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?(?:check|scan|review|read)\s+(?:this|the|these|my|following)\s+(?:clause|contract|terms|agreement|terms of service|lease|policy)(?:\s+(?:for\s+(?:me|red flags|problems|traps|risks)))?(?:[\s,]+please)?\s*[:,—–-]\s*(.+)$/i.exec(raw);
    if (m && m[1] && m[1].trim().length >= 20) return { kind: 'contract', action: 'scan', text: m[1].trim() };
    return null;
  }

  function contractSummaryLine(data) {
    const c = data.counts || {};
    return `Checked ${data.clauses} clause${data.clauses === 1 ? '' : 's'} (${c.high || 0} high, ${c.medium || 0} medium, ${c.low || 0} low)${data.truncated ? ' — only the first 20,000 characters were checked' : ''}.`;
  }

  function renderContractScan(state) {
    if (!scanResults) return;
    scanResults.textContent = '';
    if (!state || !state.data) return;
    const data = state.data;
    const summary = document.createElement('p');
    summary.className = 'scan-summary';
    summary.textContent = contractSummaryLine(data);
    scanResults.appendChild(summary);
    if (!data.findings.length) {
      const none = document.createElement('p');
      none.className = 'scan-why';
      none.textContent = 'No common red flags found. The text may still contain unusual terms, so read it fully.';
      scanResults.appendChild(none);
    }
    for (const f of data.findings) {
      const box = document.createElement('div');
      box.className = 'scan-finding ' + f.level;
      const head = document.createElement('div');
      head.className = 'scan-head';
      const title = document.createElement('span');
      title.className = 'scan-title';
      title.textContent = f.title + (f.hits > 1 ? ' (' + f.hits + ' places)' : '');
      const badge = document.createElement('span');
      badge.className = 'scan-badge';
      badge.textContent = CONTRACT_LEVEL[f.level] || f.level;
      head.append(title, badge);
      box.appendChild(head);
      for (const q of (f.quotes || []).slice(0, 2)) {
        const quote = document.createElement('p');
        quote.className = 'scan-quote';
        quote.textContent = '“' + q + '”';
        box.appendChild(quote);
      }
      const why = document.createElement('p');
      why.className = 'scan-why';
      why.textContent = f.why;
      const ask = document.createElement('p');
      ask.className = 'scan-ask';
      ask.textContent = 'Ask them: ' + f.ask;
      box.append(why, ask);
      scanResults.appendChild(box);
    }
    if (data.clean && data.clean.length) {
      const clean = document.createElement('p');
      clean.className = 'scan-clean';
      clean.textContent = 'Checked, nothing found: ' + data.clean.join(' · ');
      scanResults.appendChild(clean);
    }
    const note = document.createElement('p');
    note.className = 'scan-note';
    note.textContent = data.disclaimer || 'This is a pattern check, not legal advice.';
    scanResults.appendChild(note);
  }

  async function runContractScan(text, fromPanel) {
    const body = String(text || '').trim();
    if (body.length < 40) {
      const message = `I need more text to check${addr()}. Paste the contract in the scanner, or say “check this clause: …”.`;
      if (fromPanel && scanMsgEl) scanMsgEl.textContent = message;
      return { ok: false, error: { message, technical: 'Text is too short.' } };
    }
    if (fromPanel && scanRunBtn) scanRunBtn.disabled = true;
    if (fromPanel && scanMsgEl) scanMsgEl.textContent = 'Checking the text…';
    let data = null;
    try {
      const res = await fetch('/api/contracts/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
        body: JSON.stringify({ text: body, address: title() })
      });
      data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) {
        const msg = (data && data.error && data.error.message) || `I could not check that text${addr()}.`;
        const e = new Error(msg);
        e.technical = 'HTTP ' + res.status;
        throw e;
      }
    } catch (err) {
      const e = normalizeErr(err, `I could not check that text${addr()}.`);
      if (fromPanel && scanRunBtn) scanRunBtn.disabled = false;
      if (fromPanel && scanMsgEl) scanMsgEl.textContent = e.message;
      return { ok: false, error: e };
    }
    if (fromPanel && scanRunBtn) scanRunBtn.disabled = false;
    lastContractScan = { at: Date.now(), data };
    renderContractScan(lastContractScan);
    if (fromPanel && scanMsgEl) scanMsgEl.textContent = data.counts.high || data.counts.medium || data.counts.low ? 'Done. See the red flags below.' : 'Done. No common red flags found.';
    return { ok: true, data };
  }

  async function scanFromPanel() {
    const result = await runContractScan(scanTextEl ? scanTextEl.value : '', true);
    if (!result.ok && scanMsgEl) scanMsgEl.textContent = (result.error && result.error.message) || 'I could not check that text.';
  }

  function clearScanner() {
    if (scanTextEl) scanTextEl.value = '';
    if (scanResults) scanResults.textContent = '';
    if (scanMsgEl) scanMsgEl.textContent = '';
    lastContractScan = null;
  }

  async function handleContractIntent(intent, said) {
    const turn = activeTurn;
    if (intent.action === 'open') {
      if (openPanelName !== 'scan') openPanel('scan');
      localSay(turn, said, `The contract scanner is open${addr()}. Paste the contract text and press “Scan for red flags”.`);
      return;
    }
    showAssistant('…', { placeholder: true });
    setState('thinking');
    const result = await runContractScan(intent.text, false);
    if (turn !== activeTurn) return;
    if (!result.ok) { showFailure(result.error); return; }
    const data = result.data;
    if (!data.findings.length) {
      pushMsg('assistant', `I checked ${data.clauses} clause${data.clauses === 1 ? '' : 's'}${addr()} and found no common red flags.`);
      localSay(turn, said, data.speak);
      return;
    }
    pushMsg('assistant', `I checked ${data.clauses} clause${data.clauses === 1 ? '' : 's'}${addr()} and found ${data.findings.length} red flag${data.findings.length === 1 ? '' : 's'}:`);
    for (const f of data.findings.slice(0, 6)) {
      pushMsg('note', `[${CONTRACT_LEVEL[f.level]}] ${f.title}: “${f.quotes[0]}”`);
      pushMsg('assistant', `${f.why} Ask: ${f.ask}`);
    }
    if (data.findings.length > 6) pushMsg('note', `And ${data.findings.length - 6} more — open the Scan panel for the full list.`);
    pushMsg('note', data.disclaimer);
    localSay(turn, said, data.speak);
  }

  // ---------------------------------------------------------------------------
  // Command deck: a BORIS-style home screen. Greeting by time of day, the date,
  // service status, a command box, suggested commands and quick actions.
  // ---------------------------------------------------------------------------
  const weatherEl = $('#weather');
  const wxForm = $('#wx-form');
  const wxCityInput = $('#wx-city');
  const wxLocBtn = $('#wx-loc');
  const wxUnitBtn = $('#wx-unit');
  const wxMsgEl = $('#wx-msg');
  const wxBodyEl = $('#wx-body');
  let lastWeatherQuery = null;

  function deckGreeting() {
    const hour = new Date().getHours();
    const part = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    return `${part}, ${title()}`;
  }

  function refreshDeckHead() {
    if (deckGreetEl) deckGreetEl.textContent = deckGreeting();
    if (deckDateEl) {
      deckDateEl.textContent = new Date().toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    }
  }

  async function refreshDeckStatus() {
    if (!deckStatusEl) return;
    try {
      const res = await fetch('/api/status', { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } });
      if (!res.ok) throw new Error('status');
      const d = await res.json();
      const mark = (on) => (on ? 'ready' : 'off');
      deckStatusEl.textContent = `Brain ${mark(d.brain)} · Voice ${mark(d.voice)} · Vision ${mark(d.vision)} · Music ${mark(d.music)} · Google ${d.google ? 'linked' : 'not linked'}`;
    } catch {
      deckStatusEl.textContent = 'Service status is not available right now.';
    }
  }

  function openDeck() {
    if (!deckEl) return;
    if (window.JarvisHolo && window.JarvisHolo.isOpen && window.JarvisHolo.isOpen()) window.JarvisHolo.close();
    closePanels();
    refreshDeckHead();
    deckEl.hidden = false;
    refreshDeckStatus();
    clearInterval(deckTimer);
    deckTimer = setInterval(refreshDeckHead, 15000);
  }

  function closeDeck() {
    if (!deckEl) return;
    clearInterval(deckTimer);
    deckTimer = 0;
    deckEl.hidden = true;
  }

  function sendFromDeck() {
    if (!deckInput) return;
    const text = deckInput.value.replace(/\s+/g, ' ').trim();
    if (!text) { deckInput.focus(); return; }
    deckInput.value = '';
    closeDeck();
    handleUserText(text, { viaVoice: false });
  }

  function runDeckAction(act) {
    // Boredom mode: glass panes in the air, a live screen, hand tracking and the air guitar.
    if (act === 'boredom') {
      closeDeck();
      if (window.JarvisBoredom && window.JarvisBoredom.open) window.JarvisBoredom.open();
      return;
    }
    closeDeck();
    if (act === 'brief') { handleUserText('brief me', { viaVoice: false }); return; }
    if (act === 'weather') { handleUserText('what is the weather', { viaVoice: false }); return; }
    if (act === 'music') { handleUserText('play relaxing music', { viaVoice: false }); return; }
    if (act === 'tasks') { openPanel('tasks'); return; }
    if (act === 'vinted') { openPanel('vinted'); return; }
    if (act === 'camera') { openPanel('camera'); return; }
    if (act === 'clip') { openPanel('clip'); return; }
    if (act === 'maker') { openPanel('maker'); return; }
    if (act === 'history') { openPanel('history'); return; }
    if (act === 'timers') { openPanel('timers'); return; }
    if (act === 'skills') { handleUserText('what skills do you know', { viaVoice: false }); return; }
    if (act === 'settings') { openPanel('settings'); return; }
    if (act === 'holo') { openHoloView('iron-man', null); return; }
    if (act === 'combat') { handleUserText(settings.combat ? 'exit combat mode' : 'activate combat mode', { viaVoice: false }); return; }
  }

  // ---------------------------------------------------------------------------
  // Weather HUD: live weather from Open-Meteo (free, no key) through /api/weather.
  // Voice and typed commands: "what's the weather", "weather in London",
  // "next screen" / "previous screen", "go back", "go home".
  // ---------------------------------------------------------------------------
  const HUD_PAGES = ['weather', 'deck', 'holo'];
  const WX_ICONS = {
    clear: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="12" fill="currentColor" opacity=".9"/><g stroke="currentColor" stroke-width="3.4" stroke-linecap="round">' + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
      const r1 = 19, r2 = 26, rad = (a * Math.PI) / 180;
      return `<line x1="${(32 + r1 * Math.cos(rad)).toFixed(1)}" y1="${(32 + r1 * Math.sin(rad)).toFixed(1)}" x2="${(32 + r2 * Math.cos(rad)).toFixed(1)}" y2="${(32 + r2 * Math.sin(rad)).toFixed(1)}"/>`;
    }).join('') + '</g></svg>',
    partly: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="25" cy="24" r="10" fill="currentColor" opacity=".85"/><path d="M18 48h27a9 9 0 0 0 1-17.9A13 13 0 0 0 20.6 33 8 8 0 0 0 18 48z" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/></svg>',
    cloud: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 47h29a9.5 9.5 0 0 0 1-18.9A14 14 0 0 0 20.2 31 8.5 8.5 0 0 0 17 47z" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/></svg>',
    fog: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 36h28a9 9 0 0 0 1-17.9A13 13 0 0 0 21 22" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/><g stroke="currentColor" stroke-width="3.4" stroke-linecap="round"><line x1="14" y1="42" x2="50" y2="42"/><line x1="18" y1="49" x2="46" y2="49"/><line x1="22" y1="56" x2="42" y2="56"/></g></svg>',
    rain: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 38h29a9.5 9.5 0 0 0 1-18.9A14 14 0 0 0 20.2 22 8.5 8.5 0 0 0 17 38z" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/><g stroke="currentColor" stroke-width="3.4" stroke-linecap="round"><line x1="22" y1="45" x2="19" y2="54"/><line x1="32" y1="45" x2="29" y2="54"/><line x1="42" y1="45" x2="39" y2="54"/></g></svg>',
    snow: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 38h29a9.5 9.5 0 0 0 1-18.9A14 14 0 0 0 20.2 22 8.5 8.5 0 0 0 17 38z" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/><g fill="currentColor"><circle cx="21" cy="48" r="2.2"/><circle cx="32" cy="45" r="2.2"/><circle cx="43" cy="48" r="2.2"/><circle cx="26" cy="56" r="2.2"/><circle cx="38" cy="56" r="2.2"/></g></svg>',
    storm: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 36h29a9.5 9.5 0 0 0 1-18.9A14 14 0 0 0 20.2 20 8.5 8.5 0 0 0 17 36z" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round"/><path d="M33 40l-6 10h6l-2 9 9-12h-6l3-7z" fill="currentColor"/></svg>'
  };

  function wxIconSvg(icon) { return WX_ICONS[icon] || WX_ICONS.cloud; }

  function updateWxUnitBtn() {
    if (wxUnitBtn) wxUnitBtn.textContent = settings.weatherUnit === 'f' ? '°F' : '°C';
  }

  function setWxMsg(text) {
    if (wxMsgEl) wxMsgEl.textContent = text || '';
  }

  function closeWeather() {
    if (weatherEl) weatherEl.hidden = true;
  }

  function getPosition(timeoutMs) {
    return new Promise((resolve) => {
      if (!navigator.geolocation) { resolve(null); return; }
      let done = false;
      const finish = (v) => { if (!done) { done = true; resolve(v); } };
      try {
        navigator.geolocation.getCurrentPosition((p) => finish(p), () => finish(null), { timeout: timeoutMs || 7000, maximumAge: 600000 });
      } catch (err) { finish(null); }
      setTimeout(() => finish(null), (timeoutMs || 7000) + 600);
    });
  }

  async function fetchWeather(query) {
    const params = new URLSearchParams();
    if (query && query.city) params.set('city', query.city);
    else if (query && typeof query.lat === 'number') { params.set('lat', String(query.lat)); params.set('lon', String(query.lon)); }
    else if (settings.weatherCity) params.set('city', settings.weatherCity);
    params.set('units', settings.weatherUnit === 'f' ? 'f' : 'c');
    const res = await fetch('/api/weather?' + params.toString(), { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } });
    let data = null;
    try { data = await res.json(); } catch (err) { data = null; }
    if (!res.ok) {
      const msg = data && data.error && data.error.message ? data.error.message : `I could not get the weather right now${addr()}.`;
      throw new Error(msg);
    }
    return data;
  }

  // Chance of rain in percent for today (next 12 hours) or for tomorrow.
  function rainChance(d, tomorrow) {
    const days = d.daily || [];
    let pct = null;
    if (tomorrow) {
      const day = days[1];
      if (day && typeof day.rain === 'number' && isFinite(day.rain)) pct = day.rain;
    } else {
      const hours = (d.hourly || []).slice(0, 12).map((h) => h.rain).filter((v) => typeof v === 'number' && isFinite(v));
      if (hours.length) pct = Math.max.apply(null, hours);
    }
    return pct == null ? null : Math.round(pct);
  }

  function rainWords(pct) {
    if (pct == null) return '';
    const lead = pct >= 50 ? 'Take an umbrella.' : pct >= 25 ? 'An umbrella may help.' : 'You likely do not need an umbrella.';
    return `Chance of rain: ${pct} percent. ${lead}`;
  }

  function weatherSpeech(d, opts) {
    const o = opts || {};
    const c = d.current || {};
    const deg = d.units && d.units.temp === '°F' ? ' degrees Fahrenheit' : ' degrees';
    const t = (v) => (v == null ? 'unknown' : Math.round(v) + deg);
    const days = d.daily || [];
    const name = (d.place && d.place.name) || 'Your location';
    // "What's the weather tomorrow?" uses tomorrow's forecast.
    if (o.when === 'tomorrow' && days[1]) {
      const d1 = days[1];
      const parts1 = [`Tomorrow in ${name}: ${d1.condition || 'weather'}, a high of ${t(d1.max)} and a low of ${t(d1.min)}.`];
      const p1 = rainChance(d, true);
      if (p1 != null) parts1.push(`Chance of rain: ${p1} percent.`);
      return parts1.join(' ');
    }
    const today = days[0] || {};
    const parts = [`${name}: ${c.condition || 'weather'}, ${t(c.temperature)}, feels like ${t(c.feelsLike)}.`];
    if (o.wantRain) {
      const r = rainWords(rainChance(d, false));
      if (r) parts.push(r);
    }
    parts.push(`Today, a high of ${t(today.max)} and a low of ${t(today.min)}.`);
    return parts.join(' ');
  }

  function renderWeather(d) {
    if (!weatherEl) return;
    updateWxUnitBtn();
    const c = d.current || {};
    const place = d.place || {};
    const unit = (d.units && d.units.temp) || '°C';
    const where = [place.name, place.admin1 && place.admin1 !== place.name ? place.admin1 : '', place.country].filter(Boolean).join(', ');
    const q = (sel) => weatherEl.querySelector(sel);
    if (q('#wx-place')) q('#wx-place').textContent = where || 'Weather';
    if (q('#wx-temp')) q('#wx-temp').textContent = c.temperature == null ? '—' : Math.round(c.temperature);
    if (q('#wx-deg')) q('#wx-deg').textContent = unit;
    if (q('#wx-cond')) q('#wx-cond').textContent = c.condition || '—';
    if (q('#wx-feels')) q('#wx-feels').textContent = c.feelsLike == null ? '' : `Feels like ${Math.round(c.feelsLike)}${unit}`;
    if (q('#wx-icon')) q('#wx-icon').innerHTML = wxIconSvg(c.icon);
    if (q('#wx-wind')) q('#wx-wind').textContent = c.wind == null ? '—' : `${Math.round(c.wind)} ${(d.units && d.units.wind) || 'km/h'}`;
    if (q('#wx-humidity')) q('#wx-humidity').textContent = c.humidity == null ? '—' : `${Math.round(c.humidity)}%`;
    const today = (d.daily && d.daily[0]) || {};
    if (q('#wx-hilo')) q('#wx-hilo').textContent = today.max == null ? '—' : `${Math.round(today.max)}° / ${Math.round(today.min)}°`;
    if (q('#wx-updated')) q('#wx-updated').textContent = c.time ? String(c.time).slice(11, 16) : '—';
    const hours = q('#wx-hours');
    if (hours) {
      hours.innerHTML = '';
      (d.hourly || []).slice(0, 24).forEach((h) => {
        const b = document.createElement('div');
        b.className = 'wx-hour';
        b.innerHTML = `<span class="wx-hour-time">${String(h.time).slice(11, 16)}</span><span class="wx-hour-icon">${wxIconSvg(h.icon)}</span><b>${h.temperature == null ? '—' : Math.round(h.temperature) + '°'}</b><span class="wx-hour-rain">${h.rain == null ? '' : Math.round(h.rain) + '%'}</span>`;
        hours.appendChild(b);
      });
    }
    const days = q('#wx-days');
    if (days) {
      days.innerHTML = '';
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      (d.daily || []).forEach((day, i) => {
        const dt = new Date(day.date + 'T12:00:00');
        const b = document.createElement('div');
        b.className = 'wx-day';
        b.innerHTML = `<span class="wx-day-name">${i === 0 ? 'Today' : dayNames[dt.getDay()]}</span><span class="wx-day-icon">${wxIconSvg(day.icon)}</span><span class="wx-day-cond">${day.condition || ''}</span><b>${Math.round(day.max)}° <i>${Math.round(day.min)}°</i></b>`;
        days.appendChild(b);
      });
    }
    if (q('#wx-coords')) q('#wx-coords').textContent = place.latitude != null ? `${Number(place.latitude).toFixed(2)}°, ${Number(place.longitude).toFixed(2)}°` : '';
  }

  // Open the weather HUD and show the weather for a city, a place (lat/lon), the
  // saved city, or the current location. Returns { ok, data } or { ok:false, error }.
  async function weatherRun(query) {
    if (!weatherEl) return { ok: false, error: `The weather screen is not available${addr()}.` };
    closeDeck();
    closePanels();
    if (window.JarvisHolo && window.JarvisHolo.isOpen && window.JarvisHolo.isOpen()) window.JarvisHolo.close();
    weatherEl.hidden = false;
    updateWxUnitBtn();
    if (wxBodyEl) wxBodyEl.hidden = true;
    setWxMsg('Getting the live weather…');
    let q = query || null;
    try {
      if (!q && !settings.weatherCity) {
        setWxMsg('Finding your location…');
        const pos = await getPosition(7000);
        if (pos) q = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      }
      if (!q && !settings.weatherCity) {
        setWxMsg('Which city? Type it above, or say “weather in London”.');
        pendingWeatherCity = true;
        pendingWeatherAt = Date.now();
        if (weatherEl && !weatherEl.hidden && wxCityInput) { try { wxCityInput.focus(); } catch (err) { /* ignore */ } }
        return { ok: false, error: `Which city${addr()}? Say the city name, and I will pull up the weather.` };
      }
      lastWeatherQuery = q;
      const d = await fetchWeather(q);
      pendingWeatherCity = false;
      if (q && q.city && d.place && d.place.name) { settings.weatherCity = d.place.name; saveSettings(); }
      renderWeather(d);
      if (wxBodyEl) wxBodyEl.hidden = false;
      setWxMsg('');
      return { ok: true, data: d };
    } catch (err) {
      setWxMsg(err.message || `I could not get the weather right now${addr()}.`);
      return { ok: false, error: err.message || 'I could not get the weather right now.' };
    }
  }

  async function handleWeatherIntent(intent, text) {
    const turn = activeTurn;
    setState('thinking');
    const ackTimer = thinkingAck(turn, () => false, 900);
    const result = await weatherRun(intent && intent.city ? { city: intent.city } : null);
    clearTimeout(ackTimer);
    if (turn !== activeTurn) return;
    if (!result.ok) { localSay(turn, text, result.error || `I could not get the weather right now${addr()}.`); return; }
    localSay(turn, text, weatherSpeech(result.data, { when: intent && intent.when, wantRain: Boolean(intent && intent.wantRain) }));
  }

  function activeHudName() {
    if (weatherEl && !weatherEl.hidden) return 'weather';
    if (deckEl && !deckEl.hidden) return 'deck';
    if (window.JarvisHolo && window.JarvisHolo.isOpen && window.JarvisHolo.isOpen()) return 'holo';
    return null;
  }

  function closeHud(name) {
    if (name === 'weather') closeWeather();
    else if (name === 'deck') closeDeck();
    else if (name === 'holo' && window.JarvisHolo) window.JarvisHolo.close();
  }

  function openHud(name) {
    if (name === 'weather') { weatherRun(null); return; }
    if (name === 'deck') { openDeck(); return; }
    if (name === 'holo') { openHoloView('iron-man', null); return; }
  }

  // ---------------------------------------------------------------------------
  // Full screen and "app" mode: the Settings button, the voice command
  // ("full screen" / "exit full screen") and the installed app (manifest + sw).
  // ---------------------------------------------------------------------------
  function fsElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function updateFullscreenBtn() {
    if (fullscreenBtn) fullscreenBtn.textContent = fsElement() ? 'Exit full screen' : 'Full screen';
  }

  // Add to your devices: install Boris as an app (manifest + service worker).
  function isInstalledApp() {
    try {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    } catch { return false; }
  }

  function updateInstallUI() {
    const installed = isInstalledApp();
    if (installStateEl) installStateEl.textContent = installed ? 'Installed' : (deferredInstall ? 'Ready to install' : 'Not installed');
    if (installBtn) {
      installBtn.textContent = installed ? 'Boris is installed on this device' : (deferredInstall ? 'Install Boris on this device' : 'How to install Boris on this device');
      installBtn.disabled = installed;
    }
  }

  async function installJarvis() {
    const msg = (t) => { if (installMsgEl) installMsgEl.textContent = t; };
    if (isInstalledApp()) { msg('Boris is already installed here. Open it from your home screen or app list.'); return; }
    if (deferredInstall) {
      const promptEvent = deferredInstall;
      deferredInstall = null;
      try {
        promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') msg('Installing Boris. Its icon will appear on your home screen or app list.');
        else msg('Install was cancelled. You can press the button again when you want.');
      } catch { msg('This browser did not open the install box. Follow the steps below for your device.'); }
      updateInstallUI();
      return;
    }
    const coarse = (() => { try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; } })();
    msg(coarse
      ? 'This browser has no one-tap install. On a phone or tablet: open the Boris link in Chrome or Safari, press the menu (⋮ or Share), then Add to Home screen.'
      : 'This browser has no one-tap install. On a computer: open the Boris link in Chrome or Edge, then press the Install icon at the right end of the address bar.');
  }

  async function copyDeviceLink() {
    const link = location.origin + '/';
    let copied = false;
    try { await navigator.clipboard.writeText(link); copied = true; } catch { copied = false; }
    if (installMsgEl) installMsgEl.textContent = copied
      ? 'Link copied. Send it to your other device, open it there, then add Boris to the home screen or install it.'
      : 'Copy this link and open it on your other device: ' + link;
    if (copyDeviceLinkBtn) {
      copyDeviceLinkBtn.textContent = copied ? 'Copied' : 'Copy the Boris link';
      if (copied) setTimeout(() => { if (copyDeviceLinkBtn) copyDeviceLinkBtn.textContent = 'Copy the Boris link'; }, 1800);
    }
  }

  // Microphone test and picker: check that Boris hears you, and choose which
  // microphone to use (phone microphone, headset, or Bluetooth glasses).
  const micTest = { mode: '', stream: null, ctx: null, source: null, zero: null, analyser: null, data: null, proc: null, procLevel: 0, procAt: 0, raf: 0, timer: 0, recorder: null, chunks: [], startedAt: 0, heardAt: 0, peak: 0, maxRms: 0, lastMsgAt: 0 };

  function setMicMsg(t) { if (micMsgEl) micMsgEl.textContent = t; }

  // One line the user can copy and send back, so nobody has to type numbers by hand.
  function micReportText() {
    const ctxState = micTest.ctx ? micTest.ctx.state : 'none';
    const track = micTest.stream && micTest.stream.getAudioTracks ? micTest.stream.getAudioTracks()[0] : null;
    const micLine = track ? `${track.label || 'microphone'} (${track.readyState}${track.muted ? ', muted' : ''})` : 'not open';
    const msg = (micMsgEl && micMsgEl.textContent) || 'no test run yet';
    return `Microphone test report: ${msg} | Sound system: ${ctxState} | Microphone: ${micLine} | Device: ${navigator.platform || 'unknown'} | Browser: ${navigator.userAgent}`;
  }

  function setMicState(t, on = false) {
    if (!micStateEl) return;
    micStateEl.textContent = t;
    micStateEl.classList.toggle('on', Boolean(on));
  }

  function micTestError(err) {
    const name = (err && err.name) || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      return 'Microphone access was denied. Allow the microphone for this page in your browser, then try again.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'I cannot find a microphone. Connect one, or pick another microphone above.';
    if (name === 'NotReadableError' || name === 'TrackStartError') return 'The microphone is busy in another app. Close that app and try again.';
    if (name === 'OverconstrainedError') return 'That microphone is not available now. Pick another microphone above.';
    return 'The microphone test could not start. Open Boris in Chrome or Safari and try again.';
  }

  function micAudioConstraint() {
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    if (settings.micId) audio.deviceId = { exact: settings.micId };
    return audio;
  }

  // Fill the microphone list. Names appear only after the browser has microphone permission.
  async function refreshMicList(keepState = false) {
    if (!micSelect) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      micSelect.disabled = true;
      if (!keepState) setMicState('Not supported');
      return;
    }
    let inputs = [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      inputs = devices.filter((d) => d.kind === 'audioinput');
    } catch { inputs = []; }
    const hasLabels = inputs.some((d) => d.label);
    // If the saved microphone is gone now (unplugged, or Bluetooth off), go back to the default.
    if (hasLabels && settings.micId && !inputs.some((d) => d.deviceId === settings.micId)) {
      settings.micId = '';
      saveSettings();
      if (!keepState) setMicMsg('The microphone you picked is not here now. Using the default microphone.');
    }
    micSelect.innerHTML = '';
    const def = document.createElement('option');
    def.value = '';
    def.textContent = hasLabels ? 'Default microphone' : 'Default microphone (allow the microphone to see its name)';
    micSelect.appendChild(def);
    inputs.forEach((d, i) => {
      const o = document.createElement('option');
      o.value = d.deviceId || '';
      o.textContent = d.label || `Microphone ${i + 1}`;
      if (!o.value) o.disabled = true;
      micSelect.appendChild(o);
    });
    micSelect.value = settings.micId || '';
    if (keepState || micTest.mode) return;
    if (!navigator.mediaDevices.getUserMedia) setMicState('Not supported');
    else if (!inputs.length) setMicState('No microphone found');
    else if (!hasLabels) setMicState('Permission needed');
    else setMicState(inputs.length === 1 ? '1 microphone' : `${inputs.length} microphones`);
  }

  // Disconnect the test meter from the sound engine. The shared engine stays open.
  function dropMicTestAudio() {
    try { if (micTest.source) micTest.source.disconnect(); } catch { /* ignore */ }
    try { if (micTest.analyser) micTest.analyser.disconnect(); } catch { /* ignore */ }
    try { if (micTest.proc) { micTest.proc.onaudioprocess = null; micTest.proc.disconnect(); } } catch { /* ignore */ }
    try { if (micTest.zero) micTest.zero.disconnect(); } catch { /* ignore */ }
    micTest.source = null; micTest.zero = null; micTest.analyser = null; micTest.data = null; micTest.proc = null; micTest.ctx = null;
    micTest.procLevel = 0; micTest.procAt = 0;
    micTest.maxRms = 0; micTest.lastMsgAt = 0;
  }

  function stopMicTest(keepMsg = false) {
    cancelAnimationFrame(micTest.raf);
    micTest.raf = 0;
    clearTimeout(micTest.timer);
    micTest.timer = 0;
    if (micTest.recorder) {
      const mr = micTest.recorder;
      micTest.recorder = null;
      mr.onstop = null;
      mr.ondataavailable = null;
      try { if (mr.state !== 'inactive') mr.stop(); } catch { /* ignore */ }
    }
    micTest.chunks = [];
    if (micTest.stream) { try { micTest.stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ } }
    micTest.stream = null;
    dropMicTestAudio();
    micTest.mode = '';
    micTest.peak = 0; micTest.heardAt = 0;
    if (micMeterFill) micMeterFill.style.width = '0%';
    if (micLiveBtn) micLiveBtn.textContent = 'Test the microphone (live level)';
    if (micSayBtn) { micSayBtn.disabled = false; micSayBtn.textContent = 'Record, then show what Boris hears'; }
    if (!keepMsg) setMicMsg('');
  }

  // Open the chosen microphone for the test. Boris pauses listening while the test runs.
  async function openMicTestStream() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return { ok: false, error: 'This browser cannot test the microphone. Open Boris in Chrome or Safari.' };
    }
    cancelHF();
    if (rec.active) stopListening('cancel', true);
    if (sr) stopSrListening('cancel', true);
    releaseMic();
    stopMicTest(true);
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: micAudioConstraint() });
    } catch (err) {
      const name = (err && err.name) || '';
      if (settings.micId && (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'NotReadableError' || name === 'TrackStartError')) {
        // The picked microphone is not there now: use the default one.
        settings.micId = '';
        saveSettings();
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: micAudioConstraint() }); }
        catch (err2) { return { ok: false, error: micTestError(err2) }; }
      } else {
        return { ok: false, error: micTestError(err) };
      }
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      try { stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
      return { ok: false, error: 'This browser cannot show the sound level. Open Boris in Chrome or Safari.' };
    }
    // Use the same sound engine as Boris himself. It was already started by the tap on the
    // button, so the phone keeps it running even after the microphone permission box.
    let ctx = null;
    try { ctx = ensureAudio(); } catch { ctx = null; }
    if (!ctx) {
      try { stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
      return { ok: false, error: 'This browser cannot show the sound level. Open Boris in Chrome or Safari.' };
    }
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* ignore */ } }
    micTest.stream = stream;
    micTest.ctx = ctx;
    micTest.maxRms = 0;
    micTest.lastMsgAt = 0;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.55;
    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);
    // Some phones only process the sound when the analyser leads to the speaker.
    // This gain is 0, so nothing is played out loud.
    const zero = ctx.createGain();
    zero.gain.value = 0;
    analyser.connect(zero);
    zero.connect(ctx.destination);
    // A second level reading from the raw samples. On some phones the analyser
    // reads zero while these samples still show your voice.
    let proc = null;
    micTest.procLevel = 0;
    micTest.procAt = 0;
    try {
      proc = ctx.createScriptProcessor ? ctx.createScriptProcessor(2048, 1, 1) : null;
      if (proc) {
        proc.onaudioprocess = (ev) => {
          const ch = ev.inputBuffer.getChannelData(0);
          let s2 = 0;
          for (let i = 0; i < ch.length; i++) s2 += ch[i] * ch[i];
          micTest.procLevel = Math.sqrt(s2 / ch.length);
          micTest.procAt = performance.now();
        };
        source.connect(proc);
        proc.connect(zero);
      }
    } catch { proc = null; }
    micTest.source = source;
    micTest.zero = zero;
    micTest.analyser = analyser;
    micTest.proc = proc;
    micTest.data = new Float32Array(analyser.fftSize);
    refreshMicList(true);
    return { ok: true };
  }

  function micTestMeter() {
    const mode = micTest.mode;
    if ((mode !== 'live' && mode !== 'record') || !micTest.analyser || !micTest.data) return;
    micTest.analyser.getFloatTimeDomainData(micTest.data);
    let sum = 0;
    for (let i = 0; i < micTest.data.length; i++) sum += micTest.data[i] * micTest.data[i];
    let rms = Math.sqrt(sum / micTest.data.length);
    const now = performance.now();
    // Use the raw-sample reading when the analyser gives less (some phones read zero there).
    if (micTest.proc && now - micTest.procAt < 600 && micTest.procLevel > rms) rms = micTest.procLevel;
    // Normal level bar: silence is 0%, speech is about half, a loud voice near full.
    const level = clamp((rms - 0.003) / 0.08, 0, 1);
    if (micMeterFill) micMeterFill.style.width = Math.round(level * 100) + '%';
    if (rms > micTest.maxRms) micTest.maxRms = rms;
    if (rms > 0.006) { micTest.heardAt = now; if (rms > micTest.peak) micTest.peak = rms; }
    if (mode === 'live' && now - micTest.lastMsgAt > 500) {
      micTest.lastMsgAt = now;
      const ctxState = micTest.ctx ? micTest.ctx.state : 'none';
      if (micTest.heardAt && now - micTest.heardAt < 700) {
        setMicState('I hear you', true);
        setMicMsg(`I hear you. Loudest sound: ${micTest.maxRms.toFixed(3)}. The bar moves with your voice. Press the button again to stop the test.`);
      } else if (micTest.heardAt) {
        setMicState('Quiet now');
        setMicMsg(`I heard you a moment ago. Loudest sound: ${micTest.maxRms.toFixed(3)}. Say something again to check, or press the button again to stop the test.`);
      } else if (ctxState !== 'running') {
        setMicState('Sound is blocked');
        setMicMsg(`The phone has not started the sound system in this page yet (state: ${ctxState}). Tap anywhere on the screen once, then look here again. If it stays blocked, reload the page and press the test button again.`);
      } else if (now - micTest.startedAt > 2500) {
        setMicState('Nothing yet');
        const track = micTest.stream && micTest.stream.getAudioTracks ? micTest.stream.getAudioTracks()[0] : null;
        const micLine = track ? `${track.label || 'microphone'} (${track.readyState}${track.muted ? ', muted' : ''})` : 'unknown';
        const zeroHint = now - micTest.startedAt > 7000 && micTest.maxRms < 0.0005
          ? ' The bar stays near zero after a few seconds. On some phones this meter reads zero even when the microphone works. Press “Record, then show what Boris hears” below: it checks the recording itself, and Boris hears you from recordings. Also try Chrome or Safari (not another app\'s browser), allow the microphone for this site, close other apps that use the microphone, and pick “Default microphone” above.'
          : '';
        setMicMsg(`I do not hear you yet. Loudest sound so far: ${micTest.maxRms.toFixed(3)}; I need above 0.006. Sound system: ${ctxState}. Microphone: ${micLine}. Say something now.${zeroHint}`);
      }
    }
    micTest.raf = requestAnimationFrame(micTestMeter);
  }

  async function toggleMicLive() {
    if (micTest.mode === 'busy') return;
    if (micTest.mode === 'live') {
      stopMicTest();
      refreshMicList(true);
      setMicMsg('Test stopped.');
      if (settings.handsFree && appState === 'idle' && !listeningActive()) scheduleHF(350);
      return;
    }
    if (micTest.mode === 'record') stopMicTest();
    setMicMsg('Starting the microphone test…');
    const r = await openMicTestStream();
    if (!r.ok) { setMicState('Test failed'); setMicMsg(r.error); return; }
    micTest.mode = 'live';
    micTest.startedAt = performance.now();
    micTest.heardAt = 0;
    micTest.peak = 0;
    setMicState('Listening…');
    if (micLiveBtn) micLiveBtn.textContent = 'Stop the microphone test';
    setMicMsg('Say something now. The bar moves when Boris hears you.');
    micTest.raf = requestAnimationFrame(micTestMeter);
  }

  function stopMicRecord() {
    const mr = micTest.recorder;
    if (!mr || micTest.mode !== 'record') return;
    clearTimeout(micTest.timer);
    micTest.timer = 0;
    micTest.mode = 'busy';
    setMicState('Checking…');
    if (micSayBtn) micSayBtn.textContent = 'Checking what Boris heard…';
    try { if (mr.state !== 'inactive') mr.stop(); else micTestRecDone(mr); } catch { micTestRecDone(mr); }
  }

  async function toggleMicSay() {
    if (micTest.mode === 'busy') return;
    if (micTest.mode === 'record') { stopMicRecord(); return; }
    if (micTest.mode === 'live') stopMicTest();
    if (!window.MediaRecorder) { setMicMsg('This browser cannot record sound. Open Boris in Chrome or Safari.'); return; }
    setMicMsg('Starting the microphone test…');
    const r = await openMicTestStream();
    if (!r.ok) { setMicState('Test failed'); setMicMsg(r.error); return; }
    let mr;
    try {
      const mime = pickMime();
      try { mr = new MediaRecorder(micTest.stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined); }
      catch { mr = new MediaRecorder(micTest.stream); }
    } catch {
      stopMicTest();
      setMicMsg('This browser cannot record sound. Open Boris in Chrome or Safari.');
      return;
    }
    micTest.chunks = [];
    micTest.recorder = mr;
    micTest.mode = 'record';
    micTest.startedAt = performance.now();
    micTest.heardAt = 0;
    micTest.peak = 0;
    mr.ondataavailable = (e) => { if (e.data && e.data.size) micTest.chunks.push(e.data); };
    mr.onstop = () => micTestRecDone(mr);
    try { mr.start(200); } catch {
      stopMicTest();
      setMicMsg('This browser cannot record sound. Open Boris in Chrome or Safari.');
      return;
    }
    setMicState('Recording…');
    if (micSayBtn) micSayBtn.textContent = 'Stop recording now';
    setMicMsg('Say a short phrase now, like “Boris, test the microphone”. Recording stops by itself in 5 seconds.');
    micTest.timer = setTimeout(() => { if (micTest.mode === 'record' && micTest.recorder === mr) stopMicRecord(); }, 5000);
    micTest.raf = requestAnimationFrame(micTestMeter);
  }

  // Loudness of a finished recording, read from the recording itself.
  async function recordingRms(blob) {
    try {
      if (!blob || !blob.size) return 0;
      const ctx = ensureAudio();
      if (!ctx || !ctx.decodeAudioData) return 0;
      const buf = await new Promise((res, rej) => {
        try {
          const p = ctx.decodeAudioData(blob.slice(0), res, rej);
          if (p && typeof p.then === 'function') p.then(res, rej);
        } catch (e) { rej(e); }
      });
      const d = buf.getChannelData(0);
      const step = Math.max(1, Math.floor(d.length / 200000));
      let sum = 0, n = 0;
      for (let i = 0; i < d.length; i += step) { sum += d[i] * d[i]; n++; }
      return Math.sqrt(sum / Math.max(1, n));
    } catch { return 0; }
  }

  async function micTestRecDone(mr) {
    cancelAnimationFrame(micTest.raf);
    micTest.raf = 0;
    clearTimeout(micTest.timer);
    micTest.timer = 0;
    micTest.recorder = null;
    if (micMeterFill) micMeterFill.style.width = '0%';
    const peak = micTest.peak || 0;
    const maxRms = micTest.maxRms || 0;
    const blob = new Blob(micTest.chunks, { type: (mr.mimeType || 'audio/webm').split(';')[0] });
    micTest.chunks = [];
    if (micTest.stream) { try { micTest.stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ } }
    micTest.stream = null;
    dropMicTestAudio();
    micTest.mode = 'busy';
    const finish = () => {
      micTest.mode = '';
      if (micSayBtn) { micSayBtn.disabled = false; micSayBtn.textContent = 'Record, then show what Boris hears'; }
      refreshMicList(true);
      if (settings.handsFree && appState === 'idle' && !listeningActive()) scheduleHF(350);
    };
    if (blob.size < 800) {
      setMicState('Too quiet');
      setMicMsg(`The microphone sent no recording (loudest: ${maxRms.toFixed(3)}). Check that nothing covers the microphone. Pick another microphone above, and try again.`);
      finish();
      return;
    }
    setMicState('Checking…');
    setMicMsg('Sending the recording to Boris…');
    const quietMeter = peak <= 0.003;
    const recRms = await recordingRms(blob);
    if (quietMeter && recRms > 0.004) markMeterDead(); // the recording has sound though the bar read zero
    try {
      const text = await transcribe(blob);
      if (text) {
        setMicState('I hear you', true);
        if (quietMeter) markMeterDead(); // the recording has words even though the meter read zero
        setMicMsg(`Boris heard: “${text}”. Recording loudness: ${recRms.toFixed(3)} (the bar read ${maxRms.toFixed(3)}). ${quietMeter && recRms > 0.004 ? 'The bar on this phone reads zero, but your recording has sound. Boris uses recordings, so he can hear you.' : ''}`.trim());
      } else {
        setMicState('Sound, but no words');
        setMicMsg(quietMeter
          ? `Boris could not make out words in that recording (recording loudness: ${recRms.toFixed(3)}). Speak a little louder and slower, and try again.`
          : 'The bar moved, so the microphone works. Boris could not make out words in that recording. Try again and speak a little louder and slower.');
      }
    } catch (err) {
      if (err && err.name === 'AbortError') { finish(); return; }
      const e = normalizeErr(err, `I could not make out that recording${addr()}.`);
      setMicState('Test failed');
      setMicMsg(e.message || 'The recording reached Boris, but the speech service could not check it. Try again in a moment.');
    }
    finish();
  }

  async function setFullscreen(on) {
    const want = typeof on === 'boolean' ? on : !fsElement();
    try {
      if (want) {
        const el = document.documentElement;
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (!req) return { ok: false, error: `This browser cannot go full screen${addr()}. Press F11 on a computer, or install the app from Chrome or Edge.` };
        await req.call(el);
      } else {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit && fsElement()) await exit.call(document);
      }
      updateFullscreenBtn();
      return { ok: true, want: want };
    } catch (err) {
      const blocked = want && err && err.name === 'NotAllowedError';
      if (blocked) return { ok: false, error: `The browser blocked full screen${addr()}. It needs a click or a key. Press F11, or press the Full screen button in Settings.` };
      return { ok: false, error: `I could not change the screen size${addr()}. Press F11 on a computer.` };
    }
  }

  async function handleFullscreenIntent(intent, turn, text) {
    const want = intent && intent.on === false ? false : (intent && intent.on === true ? true : !fsElement());
    const r = await setFullscreen(want);
    if (turn !== activeTurn) return;
    if (!r.ok) { localSay(turn, text, r.error); return; }
    localSay(turn, text, want ? `Full screen on${addr()}. Press F11 or say “exit full screen” to leave it.` : `Back to a normal window${addr()}.`);
  }

  function hudBack(turn, text) {
    const cur = activeHudName();
    if (cur) closeHud(cur); else closePanels();
    localSay(turn, text, `Back to the main screen${addr()}.`);
  }

  function hudHome(turn, text) {
    const had = Boolean(activeHudName() || hasOpenPanel());
    closeDeck();
    closeWeather();
    if (window.JarvisHolo && window.JarvisHolo.isOpen && window.JarvisHolo.isOpen()) window.JarvisHolo.close();
    closePanels();
    localSay(turn, text, had ? `Home${addr()}.` : `We are already on the main screen${addr()}.`);
  }

  function hudStep(dir, turn, text) {
    const cur = activeHudName();
    if (!cur) return;
    const idx = HUD_PAGES.indexOf(cur);
    const next = HUD_PAGES[(idx + dir + HUD_PAGES.length) % HUD_PAGES.length];
    closeHud(cur);
    const label = next === 'weather' ? 'Weather' : next === 'deck' ? 'Command deck' : 'Hologram';
    localSay(turn, text, `${label}${addr()}.`);
    openHud(next);
  }

  function openPanel(name) {
    if (openPanelName === name) { closePanels(); return; }
    closePanels();
    const el = PANELS[name];
    if (!el) return;
    openPanelName = name;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    iconButtons.forEach((b) => b.classList.toggle('active', PANEL_FOR_ICON[b.dataset.icon] === name));
    if (name === 'timers') renderTimers();
    if (name === 'history') { renderHistory(); syncSharedHistory(); }
    if (name === 'settings') { syncSettingsUI(); loadStatus(); refreshBriefingUI(); if (window.VoiceLock && VoiceLock.refresh) VoiceLock.refresh(); if (window.Permissions && Permissions.refresh) Permissions.refresh(); if (window.FaceId && FaceId.refresh) FaceId.refresh(); }
    if (name === 'tasks') { renderPromiseCandidates(); renderTasks(); refreshTasks(); }
    if (name === 'vinted') { renderVinted(); refreshVinted(); }
    if (name === 'scan') renderContractScan(lastContractScan);
    if (name === 'computer') loadDesktopStatus();
    if (name === 'clip') refreshClipPanel();
    if (name === 'maker') refreshMakerPanel();
  }

  function hasOpenPanel() {
    return openPanelName !== null;
  }

  function updateHFBadge() {
    hfBadge.hidden = !settings.handsFree || musicBlocksWake();
    const gridBtn = iconButtons.find((b) => b.dataset.icon === 'grid');
    if (gridBtn) {
      gridBtn.classList.toggle('active', settings.handsFree);
      gridBtn.setAttribute('aria-pressed', settings.handsFree ? 'true' : 'false');
    }
  }

  function setHandsFree(on) {
    on = Boolean(on);
    if (settings.handsFree === on) { syncSettingsUI(); return; }
    if (on && !(navigator.mediaDevices && window.MediaRecorder)) {
      note('Hands-free needs microphone recording (getUserMedia + MediaRecorder), which this browser does not provide.');
      syncSettingsUI();
      return;
    }
    settings.handsFree = on;
    saveSettings();
    syncSettingsUI();
    updateHFBadge();
    if (on) {
      awaitingCommand = false;
      followUpUntil = 0;
      if (musicBlocksWake()) {
        showToast('Wake word is on. It will listen again when the music stops. Press Space or click the orb to talk now.', 8000, 'info');
      } else {
        showToast('Wake word is on. Say "Boris" or "Computer", then your request. Microphone audio is sent to Groq for transcription.', 8000, 'info');
        if (appState === 'idle') startListening('handsFree');
      }
    } else {
      awaitingCommand = false;
      convoAfterTurn = false;
      followUpUntil = 0;
      clearTimeout(hfTimer);
      cancelHF();
      if (!(rec.active && rec.mode === 'manual')) releaseMic();
      if (appState === 'listening' && !listeningActive()) setState('idle');
    }
  }

  function onIcon(icon) {
    unlockAudio();
    if (icon === 'home') { closePanels(); newConversation(); }
    else if (icon === 'grid') setHandsFree(!settings.handsFree);
    else if (PANEL_FOR_ICON[icon]) openPanel(PANEL_FOR_ICON[icon]);
  }

  async function newConversation() {
    awaitingCommand = false;
    convoAfterTurn = false;
    followUpUntil = 0;
    cancelHF();
    clearTimeout(hfTimer);
    interruptAll();
    Overlay.setInputLevel(0);
    setState('idle');
    showUserCaption('');
    showAssistant('');
    dismissToast();
    messages.length = 0;
    renderHistory();
    try {
      await fetch('/api/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId })
      });
    } catch { /* the server keeps its own memory; the next message still works */ }
    const reply = `A fresh start${addr()}. How may I help?`;
    showAssistant(reply);
    if (settings.muted) {
      if (settings.handsFree) scheduleHF(400);
      return;
    }
    setState('thinking');
    enqueueSpeech(reply);
  }

  // ---------------------------------------------------------------------------
  // Settings UI + service status
  // ---------------------------------------------------------------------------
  let services = null;

  function syncSettingsUI() {
    if (addressInput && document.activeElement !== addressInput) addressInput.value = settings.address;
    if (volumeInput) volumeInput.value = String(Math.round(settings.volume * 100));
    if (volumeOut) volumeOut.textContent = Math.round(settings.volume * 100) + '%';
    if (muteInput) muteInput.checked = settings.muted;
    if (handsFreeInput) handsFreeInput.checked = settings.handsFree;
    if (autoBriefInput) autoBriefInput.checked = Boolean(settings.autoBrief);
    if (sfxInput) sfxInput.checked = settings.sfx !== false;
    if (combatInput) combatInput.checked = Boolean(settings.combat);
    syncUpgradesUI();
  }

  async function loadStatus() {
    try {
      const res = await fetch('/api/status', { headers: { 'ngrok-skip-browser-warning': '1' } });
      services = res.ok ? await res.json() : null;
    } catch { services = null; }
    renderServices();
  }

  function renderServices() {
    if (!svcStatus) return;
    svcStatus.textContent = '';
    const add = (ok, text) => {
      const line = document.createElement('div');
      line.className = 'line';
      const dot = document.createElement('span');
      dot.className = 'svc-dot' + (ok ? '' : ' bad');
      const span = document.createElement('span');
      span.textContent = text;
      line.append(dot, span);
      svcStatus.appendChild(line);
    };
    if (!services) { add(false, 'Cannot read server status. Is the server running?'); return; }
    const m = services.models || {};
    let brainLine = 'Brain: APINEX_API_KEY / GROQ_API_KEY is missing in .env';
    if (services.brain) {
      const bits = [m.chat];
      if (services.brainProvider === 'apinex') {
        bits.push('via APInex');
        if (m.chatFallback) bits.push(`spare: ${m.chatFallback}`);
      } else if (services.brainProvider === 'groq') {
        bits.push('via Groq');
        if (m.reasoning) bits.push(`reasoning ${m.reasoning}`);
      }
      brainLine = `Brain: ready (${bits.filter(Boolean).join(', ')})`;
    }
    add(services.brain, brainLine);
    const sttBackup = services.stt && m.sttBackup && m.sttBackup !== m.stt ? ` · free backup model: ${m.sttBackup}` : '';
    add(services.stt, services.stt ? `Speech to text: ready (${m.stt}${sttBackup})` : 'Speech to text: GROQ_API_KEY is missing in .env');
    add(services.voice, services.voice ? `Voice: ready (${m.voice})` : 'Voice: FISH_AUDIO_API_KEY / FISH_VOICE_ID is missing in .env — browser voice is used');
    const notes = Number(services.memories) || 0;
    add(true, `Memory: ${notes} note${notes === 1 ? '' : 's'} saved`);
    const phoneLine = services.callMe
      ? `Phone: ready (talk with Boris in his voice; “call my phone” on ${services.phoneNumber || 'your Twilio number'})`
      : services.freeCall
        ? 'Phone: free test call only (short WakeCall message, not Boris’s voice; add Twilio for real calls)'
        : services.phone
          ? `Phone: Twilio is set up on ${services.phoneNumber || 'your Twilio number'}, but MY_PHONE_NUMBER is missing in .env`
          : 'Phone: MY_PHONE_NUMBER is missing in .env';
    add(Boolean(services.callMe), phoneLine);
    add(Boolean(services.music), services.music ? 'Music: ready (say “play” and a song name; songs play from YouTube in the player)' : 'Music: YouTube search is not ready');
    const d = services.desktop || {};
    const deskLine = d.online
      ? `Computer helper: connected (${d.deviceName || 'your computer'})`
      : d.devices
        ? 'Computer helper: paired, but not running on your computer'
        : 'Computer helper: not paired yet';
    add(Boolean(d.online), deskLine);
  }

  // ---------------------------------------------------------------------------
  // Computer helper panel: pairing code + live connection state
  // ---------------------------------------------------------------------------
  function renderDesktopStatus(d) {
    if (!deskStatusEl || !deskDotEl) return;
    const online = Boolean(d && d.online);
    const paired = Boolean(d && d.devices);
    deskDotEl.classList.toggle('bad', !online);
    if (online) {
      deskStatusEl.textContent = `Connected: ${d.deviceName || 'your computer'}`;
    } else if (paired) {
      deskStatusEl.textContent = 'Paired, but the helper is not running. Start it on your computer.';
    } else {
      deskStatusEl.textContent = 'Not paired yet. Run the helper on your computer, then enter a code below.';
    }
    if (deskCodeBtn) deskCodeBtn.textContent = paired ? 'Get a new pairing code' : 'Get pairing code';
  }

  async function loadDesktopStatus() {
    clearTimeout(deskPollTimer);
    if (!deskStatusEl) return;
    try {
      const res = await fetch('/api/desktop/status', { headers: { 'ngrok-skip-browser-warning': '1' } });
      if (!res.ok) throw new Error('status');
      renderDesktopStatus(await res.json());
    } catch {
      deskDotEl.classList.add('bad');
      deskStatusEl.textContent = 'Cannot read the computer helper status. Is the server running?';
    }
    if (openPanelName === 'computer') deskPollTimer = setTimeout(loadDesktopStatus, 2500);
  }

  async function getPairingCode() {
    if (!deskCodeBtn || !deskPairCodeEl) return;
    deskCodeBtn.disabled = true;
    deskPairCodeEl.classList.remove('has-code');
    deskPairCodeEl.textContent = 'Making a code…';
    if (deskServerEl) deskServerEl.textContent = '';
    if (deskCopyServerBtn) { deskCopyServerBtn.hidden = true; deskCopyServerBtn.textContent = 'Copy address'; }
    if (deskServerNoteEl) deskServerNoteEl.hidden = true;
    try {
      const res = await fetch('/api/desktop/pairing-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!res.ok) throw await readError(res, 'I could not make a pairing code, sir.');
      const data = await res.json();
      const code = String(data.code || '');
      deskPairCodeEl.classList.add('has-code');
      deskPairCodeEl.textContent = code.length === 6 ? code.slice(0, 3) + ' ' + code.slice(3) : code;
      deskServerUrl = data.serverUrl || '';
      if (deskServerEl) {
        deskServerEl.textContent = deskServerUrl ? 'Server address: ' + deskServerUrl : '';
        deskServerEl.title = 'Enter this address in the helper window.';
      }
      if (deskCopyServerBtn) deskCopyServerBtn.hidden = !deskServerUrl;
      if (deskServerNoteEl) {
        const preview = /\.freebuff\.site$/i.test(deskServerUrl);
        const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|$)/i.test(deskServerUrl);
        deskServerNoteEl.hidden = !deskServerUrl;
        deskServerNoteEl.textContent = preview
          ? 'This is a private chat preview address. It works in this chat, not from a Chromebook. For a Chromebook, set PUBLIC_URL in .env to a public address of this Boris server.'
          : local
            ? 'This address only works on this computer. For a Chromebook, set PUBLIC_URL in .env to a public address of this Boris server.'
            : 'Copy this address into the helper on your computer. On a Chromebook, press Test in the extension first.';
      }
      showAssistant(`Your pairing code is ${code.split('').join(' ')}. Enter it in the helper on your computer within ten minutes${addr()}.`);
    } catch (err) {
      const e = normalizeErr(err, `I could not make a pairing code${addr()}.`);
      deskPairCodeEl.classList.remove('has-code');
      deskPairCodeEl.textContent = 'Could not make a code. Try again.';
      note(e.technical);
    } finally {
      if (deskCodeBtn) deskCodeBtn.disabled = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Keyboard, debug mode, dialog events
  // ---------------------------------------------------------------------------
  function isTyping(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  function toggleDebug() {
    stage.classList.toggle('debug');
  }

  function onEscape() {
    if (openDialog.classList.contains('show')) { closeOpenDialog(false); return; }
    if (weatherEl && !weatherEl.hidden) { closeWeather(); return; }
    if (v3dEl && !v3dEl.hidden) { closePartViewer(); return; }
    if (deckEl && !deckEl.hidden) { closeDeck(); return; }
    if (hasOpenPanel()) { closePanels(); return; }
    if (rec.active && rec.mode === 'manual') {
      stopListening('cancel', true);
      setAssistantCancelled();
      setState('idle');
      musicResumeAfter();
      return;
    }
    if (sr && sr.mode === 'manual') {
      stopSrListening('cancel', true);
      return;
    }
    if (appState === 'speaking' || appState === 'thinking' || appState === 'error') {
      const wasHF = settings.handsFree;
      clearTimeout(errorTimer);
      interruptAll();
      setState('idle');
      Overlay.setInputLevel(0);
      if (wasHF) scheduleHF(300);
    }
  }

  // ---------------------------------------------------------------------------
  // Boot sequence
  // ---------------------------------------------------------------------------
  function greetingText() {
    const hour = new Date().getHours();
    const part = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const tail = jarvisPick([
      'All systems are online, and entirely at your service.',
      'All systems online. What can I do for you?',
      'All systems nominal. How may I be of service?'
    ]);
    return `${part}${addr()}. ${tail}`;
  }

  async function boot() {
    setState('boot');
    fitStage();
    tickClock();
    setInterval(tickClock, 1000);

    if (bootReadout) { bootReadout.classList.remove('gone'); bootReadout.classList.add('show'); }
    await wait(350);
    bootCover.classList.add('gone');
    scanline.classList.add('run');
    if (window.Sfx) Sfx.powerUp();

    await wait(260);
    clockEl.classList.add('lit');
    dateEl.classList.add('lit');
    await wait(200);
    sidebar.classList.add('lit');
    await wait(210);
    statusEl.classList.add('lit');
    dotEl.classList.add('lit');
    await wait(250);
    dock.classList.add('lit');
    await wait(420);
    stage.classList.add('booted');
    if (bootReadout) bootReadout.classList.add('gone');

    setState('idle');
    const greeting = greetingText();
    showAssistant(greeting);
    pendingGreeting = greeting;
    if (settings.muted) {
      pendingGreeting = '';
    } else if (audioCtx && audioCtx.state === 'running') {
      pendingGreeting = '';
      enqueueSpeech(greeting);
    }
    // Start listening for the wake word by itself, with no click.
    if (settings.handsFree && !(window.FaceId && FaceId.isLocked && FaceId.isLocked())) scheduleHF(120);
  }

  // ---------------------------------------------------------------------------
  // Event wiring
  // ---------------------------------------------------------------------------
  function wireEvents() {
    window.addEventListener('resize', fitStage);
    fitStage();

    document.addEventListener('pointerdown', () => {
      if (window.Sfx) Sfx.unlock();
      if (!audioUnlocked) unlockAudio();
      primeDirectAudio();
      // The phone wanted a tap before it played Boris's voice: try the line again.
      if (out.pausedForTap) { out.pausedForTap = false; startQueue(); }
      // On phones the browser can block the microphone until the first tap.
      // When that happens, start hands-free listening again after the tap.
      if (hfNeedsTap && settings.handsFree && appState === 'idle' && !listeningActive()) {
        hfNeedsTap = false;
        scheduleHF(250);
      }
    }, { capture: true, passive: true });

    document.addEventListener('keydown', (e) => {
      if (window.FaceId && FaceId.isLocked && FaceId.isLocked()) return;
      if (window.Sfx) Sfx.unlock();
      if (e.key === 'Escape') { onEscape(); return; }
      if (openDialog.classList.contains('show')) return;
      if (!audioUnlocked) unlockAudio();
      if (isTyping(e.target)) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (e.repeat) return;
        toggleListen();
        return;
      }
      if ((e.key === 'd' || e.key === 'D') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        toggleDebug();
      }
    });

    coreHit.addEventListener('click', () => toggleListen());
    // Small tick when any button is pressed (the wake blip still plays when listening starts).
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (t && t.closest && t.closest('button') && window.Sfx) Sfx.click();
    }, { passive: true });

    iconButtons.forEach((btn) => btn.addEventListener('click', () => onIcon(btn.dataset.icon)));

    document.querySelectorAll('[data-close-panel]').forEach((btn) => {
      btn.addEventListener('click', () => closePanels());
    });

    openConfirmBtn.addEventListener('click', () => closeOpenDialog(true));
    openCancelBtn.addEventListener('click', () => closeOpenDialog(false));
    openDialog.addEventListener('click', (e) => { if (e.target === openDialog) closeOpenDialog(false); });

    toastClose.addEventListener('click', dismissToast);

    addressInput.addEventListener('input', () => {
      settings.address = addressInput.value.slice(0, 24);
      saveSettings();
    });
    volumeInput.addEventListener('input', () => {
      settings.volume = clamp(Number(volumeInput.value) / 100, 0, 1);
      volumeOut.textContent = Math.round(settings.volume * 100) + '%';
      saveSettings();
      applyGain();
    });
    muteInput.addEventListener('change', () => {
      settings.muted = muteInput.checked;
      saveSettings();
      applyGain();
      if (settings.muted) {
        if (appState === 'speaking' || appState === 'thinking') {
          clearTimeout(errorTimer);
          interruptAll();
          setState('idle');
        }
        if (settings.handsFree) scheduleHF(300);
      } else if (appState === 'idle' && settings.handsFree) {
        scheduleHF(300);
      }
    });
    if (sfxInput) sfxInput.addEventListener('change', () => {
      settings.sfx = sfxInput.checked;
      saveSettings();
      if (window.Sfx) Sfx.setEnabled(settings.sfx);
    });
    if (voiceTestBtn) voiceTestBtn.addEventListener('click', () => {
      if (window.Sfx) Sfx.unlock();
      unlockAudio();
      if (settings.muted) {
        settings.muted = false;
        saveSettings();
        applyGain();
        syncSettingsUI();
      }
      cancelHF();
      interruptAll();
      out.fishBroken = false;
      out.fishBrokenUntil = 0;
      setState('thinking');
      enqueueSpeech('Testing the voice' + addr() + '. Can you hear me?');
    });
    handsFreeInput.addEventListener('change', () => setHandsFree(handsFreeInput.checked));
    if (autoBriefInput) autoBriefInput.addEventListener('change', () => { settings.autoBrief = Boolean(autoBriefInput.checked); saveSettings(); });
    if (combatInput) combatInput.addEventListener('change', () => setCombat(combatInput.checked));
    if (combatBadge) combatBadge.addEventListener('click', () => { handleUserText('exit combat mode', { viaVoice: false }); });
    if (briefGoogleBtn) briefGoogleBtn.addEventListener('click', () => { window.location.href = '/api/google/start'; });
    if (briefGoogleOffBtn) briefGoogleOffBtn.addEventListener('click', disconnectGoogle);
    if (briefCopyBtn) briefCopyBtn.addEventListener('click', copyRedirectUri);
    if (tasksScanBtn) tasksScanBtn.addEventListener('click', () => { scanSentMail(); });
    if (vintedScanBtn) vintedScanBtn.addEventListener('click', () => { scanVinted(); });
    if (vintedAddBtn) vintedAddBtn.addEventListener('click', () => { addVintedFromForm(); });
    if (vintedOpenSettingsBtn) vintedOpenSettingsBtn.addEventListener('click', () => { openPanel('settings'); });
    if (scanRunBtn) scanRunBtn.addEventListener('click', () => { scanFromPanel(); });
    if (scanClearBtn) scanClearBtn.addEventListener('click', clearScanner);
    if (themeSelect) {
      themeSelect.addEventListener('change', () => {
        settings.theme = themeSelect.value === 'photo' ? 'photo' : 'orb';
        saveSettings();
        applyTheme();
      });
    }
    if (openComputerBtn) openComputerBtn.addEventListener('click', () => openPanel('computer'));
    if (openCameraBtn) openCameraBtn.addEventListener('click', () => openPanel('camera'));
    if (wxForm) wxForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const city = wxCityInput ? wxCityInput.value.trim() : '';
      if (!city) { setWxMsg('Type a city name, then press Show.'); return; }
      weatherRun({ city: city });
    });
    if (wxLocBtn) wxLocBtn.addEventListener('click', async () => {
      setWxMsg('Finding your location…');
      if (wxBodyEl) wxBodyEl.hidden = true;
      const pos = await getPosition(9000);
      if (!pos) { setWxMsg('Location is not available. Allow location for this page, or type a city above.'); return; }
      weatherRun({ lat: pos.coords.latitude, lon: pos.coords.longitude });
    });
    if (wxUnitBtn) wxUnitBtn.addEventListener('click', () => {
      settings.weatherUnit = settings.weatherUnit === 'f' ? 'c' : 'f';
      saveSettings();
      updateWxUnitBtn();
      weatherRun(lastWeatherQuery || (settings.weatherCity ? { city: settings.weatherCity } : null));
    });
    if (weatherEl) {
      const wxCloseBtn = $('#wx-close');
      if (wxCloseBtn) wxCloseBtn.addEventListener('click', closeWeather);
    }
    if (deckOpenBtn) deckOpenBtn.addEventListener('click', openDeck);
    if (openDeckBtn) openDeckBtn.addEventListener('click', openDeck);
    if (fullscreenBtn) fullscreenBtn.addEventListener('click', () => { setFullscreen(); });
    document.addEventListener('fullscreenchange', updateFullscreenBtn);
    document.addEventListener('webkitfullscreenchange', updateFullscreenBtn);
    updateFullscreenBtn();
    if ('serviceWorker' in navigator) {
      // Only makes the page installable as an app. It never caches anything.
      try { navigator.serviceWorker.register('/sw.js').catch(() => {}); } catch (err) { /* ignore */ }
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstall = e;
      updateInstallUI();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstall = null;
      if (installMsgEl) installMsgEl.textContent = 'Boris is now installed on this device. Open it from your home screen or app list.';
      updateInstallUI();
    });
    if (installBtn) installBtn.addEventListener('click', installJarvis);
    if (copyDeviceLinkBtn) copyDeviceLinkBtn.addEventListener('click', copyDeviceLink);
    if (micSelect) micSelect.addEventListener('change', () => {
      if (micTest.mode) stopMicTest();
      settings.micId = micSelect.value || '';
      saveSettings();
      cancelHF();
      if (rec.active) stopListening('cancel', true);
      if (sr) stopSrListening('cancel', true);
      releaseMic();
      mic.meterDead = false; // a different microphone gets a fresh level check
      mic.meterTried = false;
      if (settings.meterDead) { settings.meterDead = false; saveSettings(); }
      setMicMsg(settings.micId ? 'Microphone chosen. Press a test button to check it.' : 'Using the default microphone. Press a test button to check it.');
      refreshMicList(true);
      if (settings.handsFree && appState === 'idle') scheduleHF(400);
    });
    if (micLiveBtn) micLiveBtn.addEventListener('click', toggleMicLive);
    if (micSayBtn) micSayBtn.addEventListener('click', toggleMicSay);
    if (micReportBtn) micReportBtn.addEventListener('click', async () => {
      const text = micReportText();
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; }
      } catch { ok = false; }
      if (!ok) {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          ok = document.execCommand('copy');
          ta.remove();
        } catch { ok = false; }
      }
      micReportBtn.textContent = ok ? 'Report copied' : 'Copy failed';
      setTimeout(() => { if (micReportBtn) micReportBtn.textContent = 'Copy the test report'; }, 1800);
      if (!ok) setMicMsg(text);
    });
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', () => {
        if (!micTest.mode) refreshMicList(true);
      });
    }

    if (deckEl) {
      const deckClose = $('#deck-close');
      if (deckClose) deckClose.addEventListener('click', closeDeck);
      if (deckForm) deckForm.addEventListener('submit', (e) => { e.preventDefault(); sendFromDeck(); });
      if (deckSuggestEl) deckSuggestEl.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-ask]');
        if (!b) return;
        closeDeck();
        handleUserText(b.dataset.ask, { viaVoice: false });
      });
      if (deckGridEl) deckGridEl.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-act]');
        if (b) runDeckAction(b.dataset.act);
      });
    }
    if (camStartBtn) camStartBtn.addEventListener('click', () => { startCamera(); });
    if (camStopBtn) camStopBtn.addEventListener('click', () => { stopCamera(); camSay('Camera is off.'); });
    if (camSnapBtn) camSnapBtn.addEventListener('click', () => { takePhoto(); });
    const runCamAsk = async () => {
      if (!camAskBtn || camAskBtn.disabled) return;
      const turn = activeTurn;
      const q = camQuestion && !camQuestion.hidden ? camQuestion.value.trim() : '';
      const seen = await askWhatISee({ question: q });
      if (turn !== activeTurn) return;
      localSay(turn, q || 'what do you see', seen.message);
    };
    if (camAskBtn) camAskBtn.addEventListener('click', runCamAsk);
    if (camQuestion) camQuestion.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runCamAsk(); } });
    if (camPickBtn) camPickBtn.addEventListener('click', () => { pickScreenshot(); });
    if (camIdentifyBtn) camIdentifyBtn.addEventListener('click', async () => {
      const turn = activeTurn;
      const seen = await identifyNow();
      if (turn === activeTurn && seen && seen.message) localSay(turn, 'identify this', seen.message);
    });
    if (camWatchBtn) camWatchBtn.addEventListener('click', () => {
      if (camWatch.on) { stopCamWatch(); return; }
      startCamWatch();
    });
    if (camScanPartsBtn) camScanPartsBtn.addEventListener('click', async () => {
      const turn = activeTurn;
      const seen = await scanParts();
      if (turn === activeTurn && seen && seen.message) localSay(turn, 'scan parts', seen.message);
    });
    if (mkNew) mkNew.addEventListener('click', () => { makerNewProject(mkIdea ? mkIdea.value : ''); });
    if (mkIdea) mkIdea.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); makerNewProject(mkIdea.value); } });
    if (mkPlanSend) mkPlanSend.addEventListener('click', () => { makerUpdatePlan(null, mkChange ? mkChange.value : ''); });
    if (mkChange) mkChange.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); makerUpdatePlan(null, mkChange.value); } });
    if (mkCadGo) mkCadGo.addEventListener('click', () => { makerDesignCad(null, mkCadPrompt ? mkCadPrompt.value : ''); });
    if (mkSvgGo) mkSvgGo.addEventListener('click', () => { makerDesignCad(null, mkCadPrompt ? mkCadPrompt.value : '', 'svg'); });
    if (mkCadPrompt) mkCadPrompt.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); makerDesignCad(null, mkCadPrompt.value); } });
    if (mkDel) mkDel.addEventListener('click', () => { makerDeleteProject(); });
    if (mkPartAdd) mkPartAdd.addEventListener('click', () => {
      makerAddPart(mkPartName ? mkPartName.value : '', mkPartQty ? mkPartQty.value : 1).then((r) => { if (r && r.ok && mkPartName) mkPartName.value = ''; });
    });
    if (mkPartName) mkPartName.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (mkPartAdd) mkPartAdd.click(); } });
    if (v3dClose) v3dClose.addEventListener('click', () => closePartViewer());
    if (v3dReset) v3dReset.addEventListener('click', () => { if (partViewer) partViewer.reset(); });
    if (mkScan) mkScan.addEventListener('click', async () => {
      if (openPanelName !== 'camera') openPanel('camera');
      const ok = await startCamera();
      if (!ok) { mkSay((camMsgEl && camMsgEl.textContent) || 'I could not turn the camera on, sir.'); return; }
      camSay('Hold the parts in view, then press “Scan parts”.');
      localSay(activeTurn, 'scan parts', 'The camera is on' + addr() + '. Hold the parts in view and press “Scan parts”, or say “scan my parts” again.');
    });
    if (clipPickBtn) clipPickBtn.addEventListener('click', () => { if (clipFileEl) clipFileEl.click(); });
    if (clipFileEl) clipFileEl.addEventListener('change', () => {
      clipFile = (clipFileEl.files && clipFileEl.files[0]) || null;
      if (clipFileName) clipFileName.textContent = clipFile ? `Chosen file: ${clipFile.name}` : '';
      if (clipFile && clipUrlEl) clipUrlEl.value = '';
      if (clipMsgEl) clipMsgEl.textContent = '';
    });
    if (clipUrlEl) {
      clipUrlEl.addEventListener('input', () => {
        if (clipUrlEl.value.trim() && clipFile) {
          clipFile = null;
          if (clipFileEl) clipFileEl.value = '';
          if (clipFileName) clipFileName.textContent = '';
        }
      });
      clipUrlEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); makeClip(); } });
    }
    if (clipStartEl) clipStartEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); makeClip(); } });
    if (clipLenEl) clipLenEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); makeClip(); } });
    if (clipRunBtn) clipRunBtn.addEventListener('click', () => { makeClip(); });
    if (camFile) camFile.addEventListener('change', () => {
      const file = camFile.files && camFile.files[0];
      if (file) takeScreenshotFile(file);
    });
    if (chatReplyCopy) chatReplyCopy.addEventListener('click', async () => {
      const text = String(lastSnapReply || '').trim();
      if (!text) return;
      let copied = false;
      try { await navigator.clipboard.writeText(text); copied = true; } catch { copied = false; }
      if (copied) {
        if (chatReplyMsg) chatReplyMsg.textContent = 'Reply copied. Paste it into Snapchat.';
        chatReplyCopy.textContent = 'Copied';
        setTimeout(() => { if (chatReplyCopy) chatReplyCopy.textContent = 'Copy reply'; }, 1800);
      } else {
        // Older browsers: select the text so the user can copy it by hand.
        try {
          const range = document.createRange();
          range.selectNodeContents(chatReplyText);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        } catch { /* ignore */ }
        if (chatReplyMsg) chatReplyMsg.textContent = 'Selected the reply. Press Copy (or hold it and press Copy) to copy it.';
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      stopCamera();
      if (micTest.mode) {
        stopMicTest();
        refreshMicList(true);
        if (settings.handsFree && appState === 'idle' && !listeningActive()) scheduleHF(350);
      }
    });
    window.addEventListener('jarvis-unlocked', () => {
      setTimeout(() => { if (settings.handsFree && appState === 'idle' && !(window.FaceId && FaceId.isLocked && FaceId.isLocked())) scheduleHF(350); }, 700);
    });
    // New Year animation (public/js/newyear.js) fires this at midnight on Jan 1.
    window.addEventListener('jarvis-newyear', (e) => {
      if (window.FaceId && FaceId.isLocked && FaceId.isLocked()) return;
      const year = (e && e.detail && e.detail.year) || (new Date()).getFullYear();
      const line = `Happy New Year${addr()}. Welcome to ${year}. I wish you a bright year ahead.`;
      pushMsg('assistant', line);
      showAssistant(line);
      enqueueSpeech(line);
    });
    if (deskCodeBtn) deskCodeBtn.addEventListener('click', getPairingCode);
    if (deskCopyServerBtn) deskCopyServerBtn.addEventListener('click', async () => {
      if (!deskServerUrl) return;
      let copied = false;
      try { await navigator.clipboard.writeText(deskServerUrl); copied = true; } catch { copied = false; }
      deskCopyServerBtn.textContent = copied ? 'Copied' : 'Press Ctrl+C to copy';
      if (copied) deskServerEl.textContent = 'Server address: ' + deskServerUrl + ' (copied)';
      clearTimeout(deskCopyTimer);
      deskCopyTimer = setTimeout(() => {
        deskCopyServerBtn.textContent = 'Copy address';
        if (deskServerUrl && deskServerEl) deskServerEl.textContent = 'Server address: ' + deskServerUrl;
      }, 1800);
    });
    if (musicToggleBtn) musicToggleBtn.addEventListener('click', handleMusicToggle);
    if (musicCoverEl) musicCoverEl.addEventListener('click', musicUserPlay);
    if (musicPrevBtn) musicPrevBtn.addEventListener('click', () => musicStep(-1));
    if (musicNextBtn) musicNextBtn.addEventListener('click', () => musicStep(1));
    if (musicStopBtn) musicStopBtn.addEventListener('click', musicStopFromButton);
    if (musicCloseBtn) musicCloseBtn.addEventListener('click', musicStopFromButton);
    if (appCloseBtn) appCloseBtn.addEventListener('click', hideAppCard);

    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.onvoiceschanged = () => { preferredVoice = undefined; }; } catch { /* ignore */ }
    }

    // Keep the "Listening…" state in sync if the tab is hidden while recording? No: recording continues,
    // the silence detector still stops it. Timers keep running while the page is open.
    setInterval(tickTimers, 500);
  }

  // ---------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------
  function init() {
    applyTheme();
    applyCombat();
    if (UPGRADE_API) UPGRADE_API.apply(settings.upgrades);
    Overlay.start();
    syncSettingsUI();
    if (window.Sfx) { Sfx.setEnabled(settings.sfx !== false); Sfx.setVolume(settings.muted ? 0 : settings.volume); }
    updateInstallUI();
    refreshMicList();
    if (window.Permissions && Permissions.setupUI) Permissions.setupUI();
    updateHFBadge();
    renderHistory();
    syncSharedHistory();
    renderTimers();
    wireEvents();
    loadStatus();
    handleGoogleReturn();
    pollSnapchat();

    if (settings.handsFree) {
      showToast('Listening for "Boris" or "Computer" is on. Say either one, then your request. Microphone audio is sent to Groq for transcription until you turn it off.', 8000, 'info');
    }
    boot();
    maybeAutoBriefing();
  }

  init();
})();
