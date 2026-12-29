/*
 * Jarvis Chromebook helper (Chrome extension).
 *
 * Pairs with the Jarvis server using the same one-time code as the desktop
 * helper. It polls for approved actions through an offscreen document, opens
 * sites or Chromebook web apps in new tabs, and runs the fixed mouse, keyboard
 * and typing actions in a normal web page. It cannot run shell commands and
 * cannot move the real ChromeOS pointer or open the launcher.
 */
'use strict';

// Snapchat replies through the user's own Snapchat Web tab (extension/snapchat.js).
importScripts('snapchat.js');

const OFFSCREEN_URL = 'offscreen.html';
let creatingOffscreen = null;

// Apps from the Jarvis safe list, mapped to pages or web apps that work on a
// Chromebook. The first target that opens wins, with its own clear message.
const APP_TARGETS = {
  chrome: [{ url: 'https://www.google.com/', done: 'Chrome is open' }],
  browser: [{ url: 'https://www.google.com/', done: 'Your browser is open' }],
  explorer: [
    { url: 'chrome://file-manager', done: 'Files is open' },
    { url: 'https://drive.google.com/', done: 'Google Drive is open' }
  ],
  settings: [
    { url: 'chrome://os-settings', done: 'Settings is open' },
    { url: 'chrome://settings', done: 'Chrome settings is open' }
  ],
  control: [
    { url: 'chrome://os-settings', done: 'Settings is open' },
    { url: 'chrome://settings', done: 'Chrome settings is open' }
  ],
  calculator: [{ url: 'https://calculator.apps.chrome/', done: 'Calculator is open' }],
  paint: [{ url: 'https://canvas.apps.chrome/', done: 'Chrome Canvas is open' }],
  camera: [{ url: 'chrome://camera-app', done: 'Camera is open' }],
  terminal: [{ url: 'chrome://terminal', done: 'Terminal is open' }],
  notepad: [{ url: 'https://keep.google.com/', done: 'Google Keep is open' }],
  word: [{ url: 'https://docs.google.com/document/u/0/', done: 'Google Docs is open' }],
  excel: [{ url: 'https://docs.google.com/spreadsheets/u/0/', done: 'Google Sheets is open' }],
  powerpoint: [{ url: 'https://docs.google.com/presentation/u/0/', done: 'Google Slides is open' }],
  outlook: [{ url: 'https://outlook.live.com/mail/', done: 'Outlook is open' }],
  spotify: [{ url: 'https://open.spotify.com/', done: 'Spotify is open' }],
  discord: [{ url: 'https://discord.com/app', done: 'Discord is open' }],
  steam: [{ url: 'https://store.steampowered.com/', done: 'Steam is open' }],
  vscode: [{ url: 'https://vscode.dev/', done: 'VS Code is open' }],
  photos: [{ url: 'https://photos.google.com/', done: 'Google Photos is open' }]
};

const APP_LABELS = {
  explorer: 'Files', settings: 'Settings', control: 'Settings', calculator: 'Calculator', paint: 'Paint',
  camera: 'Camera', terminal: 'Terminal', notepad: 'Notepad', word: 'Word', excel: 'Excel',
  powerpoint: 'PowerPoint', outlook: 'Outlook', spotify: 'Spotify', discord: 'Discord', steam: 'Steam',
  vscode: 'Visual Studio Code', photos: 'Photos', chrome: 'Chrome', browser: 'your browser'
};

const APP_NOTES = {
  edge: 'Microsoft Edge is not on a Chromebook, sir. Use Chrome.',
  firefox: 'Firefox is not on a Chromebook, sir. Use Chrome.',
  cmd: 'There is no Command Prompt on a Chromebook, sir. Open Terminal for Linux commands.',
  powershell: 'There is no PowerShell on a Chromebook, sir. Open Terminal for Linux commands.',
  taskmgr: 'Press Shift and Escape on your Chromebook to open Task Manager, sir.',
  store: 'The Microsoft Store is not on a Chromebook, sir. Use the Play Store app from the launcher.'
};

function cleanError(err) {
  return String((err && err.message) || err || 'unknown error')
    .replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
}

async function getConfig() {
  try {
    const data = await chrome.storage.local.get('jarvisConfig');
    const cfg = data && data.jarvisConfig;
    if (cfg && cfg.serverUrl && cfg.deviceId && cfg.token) return cfg;
  } catch { /* not paired */ }
  return null;
}

async function hasOffscreen() {
  if (!chrome.runtime.getContexts) return false;
  try {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)]
    });
    return contexts.length > 0;
  } catch { return false; }
}

async function ensureOffscreen() {
  if (!(await getConfig())) return;
  if (await hasOffscreen()) return;
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ['WORKERS'],
      justification: 'Keep the Jarvis server long-poll and action queue running while Chrome is open.'
    }).catch((err) => {
      // Another event may have created it a moment ago. That is fine.
      if (!/single offscreen|already exists/i.test(String(err))) throw err;
    });
  }
  try { await creatingOffscreen; } finally { creatingOffscreen = null; }
}

async function stopOffscreen() {
  try {
    if (await hasOffscreen()) await chrome.offscreen.closeDocument();
  } catch { /* already closed */ }
}

async function syncHelper() {
  const cfg = await getConfig();
  try {
    await chrome.action.setBadgeText({ text: cfg ? 'ON' : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#0b7fa5' });
  } catch { /* badge is optional */ }
  if (cfg) await ensureOffscreen();
  else await stopOffscreen();
}

// ---------------------------------------------------------------------------
// Open a site or web app in a new tab
// ---------------------------------------------------------------------------
function isBlockedHost(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (/(^|\.)chromewebstore\.google\.com$/i.test(u.hostname)) return true;
    if (/^chrome\.google\.com$/i.test(u.hostname) && /^\/webstore/i.test(u.pathname)) return true;
    return false;
  } catch { return true; }
}

async function openApp(app) {
  const name = String(app || '').toLowerCase().trim();
  if (APP_NOTES[name]) return { ok: false, message: APP_NOTES[name] };
  const targets = APP_TARGETS[name];
  if (!targets) return { ok: false, message: 'I cannot open that on a Chromebook, sir.' };
  let lastError = '';
  for (const target of targets) {
    try {
      await chrome.tabs.create({ url: target.url });
      return { ok: true, message: target.done };
    } catch (err) {
      lastError = cleanError(err);
    }
  }
  return {
    ok: false,
    message: 'I could not open ' + (APP_LABELS[name] || name) + ' on this Chromebook, sir. Open it from the launcher.' +
      (lastError ? ' (' + lastError + ')' : '')
  };
}

// ---------------------------------------------------------------------------
// Pick the page Jarvis should control: the most recently used normal web page,
// ignoring the Jarvis tab and Chrome-protected pages.
// ---------------------------------------------------------------------------
function usablePage(tab, jarvisOrigin) {
  const url = String((tab && tab.url) || '');
  if (!/^https?:\/\//i.test(url)) return false;
  if (isBlockedHost(url)) return false;
  try {
    if (jarvisOrigin && new URL(url).origin === jarvisOrigin) return false;
  } catch { return false; }
  if (/J\.A\.R\.V\.I\.S\./i.test(String((tab && tab.title) || ''))) return false;
  return true;
}

async function pickTargetTab() {
  const cfg = await getConfig();
  let jarvisOrigin = '';
  try { if (cfg) jarvisOrigin = new URL(cfg.serverUrl).origin; } catch { /* ignore */ }
  const tabs = await chrome.tabs.query({});
  const usable = tabs.filter((t) => usablePage(t, jarvisOrigin) && !t.discarded);
  usable.sort((a, b) => (Number(b.lastAccessed) || 0) - (Number(a.lastAccessed) || 0));
  if (!usable.length) {
    throw new Error('No normal web page is open, sir. Open a website in another tab, then ask me again.');
  }
  return usable[0];
}

async function pageAction(payload) {
  const tab = await pickTargetTab();
  let results;
  try {
    results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: jarvisPageAction,
      args: [payload]
    });
  } catch (err) {
    throw new Error('I cannot control this page, sir. Open a normal website in another tab and try again.');
  }
  const out = results && results[0] && results[0].result;
  if (!out || typeof out.ok !== 'boolean') throw new Error('The page did not answer, sir.');
  return out;
}

async function executeCommand(command) {
  const cmd = command || {};
  const action = String(cmd.action || '');
  const p = cmd.params && typeof cmd.params === 'object' ? cmd.params : {};
  try {
    if (action === 'open_app') return await openApp(p.app);
    if (action === 'mouse_move') {
      if (p.to === 'center') return await pageAction({ type: 'move', to: 'center' });
      const dx = Math.max(-2000, Math.min(2000, Math.trunc(Number(p.dx) || 0)));
      const dy = Math.max(-2000, Math.min(2000, Math.trunc(Number(p.dy) || 0)));
      if (!dx && !dy) return { ok: false, message: 'There was no movement, sir.' };
      return await pageAction({ type: 'move', dx, dy });
    }
    if (action === 'click') {
      const button = ['left', 'right', 'double'].includes(p.button) ? p.button : 'left';
      return await pageAction({ type: 'click', button });
    }
    if (action === 'scroll') {
      const clicks = Math.max(-30, Math.min(30, Math.trunc(Number(p.clicks) || 0)));
      if (!clicks) return { ok: false, message: 'There was no scroll amount, sir.' };
      return await pageAction({ type: 'scroll', clicks });
    }
    if (action === 'type_text') {
      const text = String(p.text == null ? '' : p.text).slice(0, 500);
      if (!text.trim()) return { ok: false, message: 'There was no text to type, sir.' };
      return await pageAction({ type: 'type', text });
    }
    if (action === 'press_key') {
      const key = String(p.key || '').trim().toLowerCase();
      if (!key) return { ok: false, message: 'There was no key to press, sir.' };
      return await pageAction({ type: 'key', key });
    }
    if (action === 'snapchat_reply') return await snapchatReply(p);
    return { ok: false, message: 'I do not know that computer action, sir.' };
  } catch (err) {
    return { ok: false, message: cleanError(err) };
  }
}

// ---------------------------------------------------------------------------
// Runs inside the target web page (in the extension's isolated world). Must be
// self-contained: Chrome turns this function into source and injects it.
// It draws a small Jarvis pointer, moves it, clicks at it, scrolls the page
// under it, types into a field and handles common keys. It never uses eval.
// ---------------------------------------------------------------------------
async function jarvisPageAction(payload) {
  const p = payload || {};
  const win = window;
  const doc = document;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const HOST_ID = 'jarvis-pointer-host';
  let st = win.__jarvisPointerState;

  function draw() {
    if (!st || !st.wrap) return;
    st.wrap.style.transform = 'translate(' + Math.round(st.x) + 'px,' + Math.round(st.y) + 'px)';
  }

  function makeEl(tag, css) {
    const el = doc.createElement(tag);
    el.style.cssText = css;
    return el;
  }

  function ensurePointer() {
    if (st && st.host && st.host.isConnected) return st;
    const old = doc.getElementById(HOST_ID);
    if (old) old.remove();
    const host = doc.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
    const root = host.attachShadow({ mode: 'open' });
    const wrap = makeEl('div', 'position:absolute;left:0;top:0;pointer-events:none;will-change:transform;font-family:system-ui,sans-serif;');
    const ring = makeEl('span', 'position:absolute;left:-12px;top:-12px;width:24px;height:24px;border-radius:50%;border:2px solid rgba(127,230,255,.92);background:rgba(127,230,255,.12);box-shadow:0 0 12px rgba(90,210,255,.85),inset 0 0 8px rgba(127,230,255,.35);box-sizing:border-box;');
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;left:-3px;top:-3px;width:23px;height:23px;overflow:visible;filter:drop-shadow(0 1px 2px rgba(0,10,20,.65));';
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M2.5 2.2 L2.5 19.4 L7.4 14.8 L10.8 22 L14 20.6 L10.7 13.6 L18.4 13.6 Z');
    path.setAttribute('fill', '#eafcff');
    path.setAttribute('stroke', '#0a7fa6');
    path.setAttribute('stroke-width', '1.5');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    wrap.appendChild(ring);
    wrap.appendChild(svg);
    root.appendChild(wrap);
    (doc.documentElement || doc.body).appendChild(host);
    st = {
      host, root, wrap,
      x: Math.round(win.innerWidth / 2),
      y: Math.round(win.innerHeight / 2),
      lastHover: null
    };
    win.__jarvisPointerState = st;
    draw();
    return st;
  }

  function setPos(x, y) {
    ensurePointer();
    st.x = clamp(Math.round(x), 0, Math.max(0, win.innerWidth - 1));
    st.y = clamp(Math.round(y), 0, Math.max(0, win.innerHeight - 1));
    draw();
  }

  function mkInit(extra) {
    return Object.assign({
      bubbles: true, cancelable: true, composed: true, view: win,
      clientX: st.x, clientY: st.y, screenX: st.x, screenY: st.y
    }, extra || {});
  }

  function pointerEv(el, type, extra) {
    try {
      el.dispatchEvent(new PointerEvent(type, mkInit(Object.assign({
        pointerId: 1, pointerType: 'mouse', isPrimary: true
      }, extra || {}))));
    } catch { /* older page */ }
  }

  function mouseEv(el, type, extra) {
    try { el.dispatchEvent(new MouseEvent(type, mkInit(extra || {}))); } catch { /* ignore */ }
  }

  function hoverAt() {
    ensurePointer();
    const el = doc.elementFromPoint(st.x, st.y);
    if (!el) { st.lastHover = null; return null; }
    if (st.lastHover && st.lastHover !== el) {
      pointerEv(st.lastHover, 'pointerout', { relatedTarget: el, buttons: 0 });
      pointerEv(st.lastHover, 'pointerleave', { relatedTarget: el, buttons: 0 });
      mouseEv(st.lastHover, 'mouseout', { relatedTarget: el, buttons: 0, button: 0 });
      mouseEv(st.lastHover, 'mouseleave', { relatedTarget: el, buttons: 0, button: 0 });
    }
    if (st.lastHover !== el) {
      pointerEv(el, 'pointerover', { buttons: 0 });
      pointerEv(el, 'pointerenter', { buttons: 0 });
      mouseEv(el, 'mouseover', { buttons: 0, button: 0 });
      mouseEv(el, 'mouseenter', { buttons: 0, button: 0 });
    }
    pointerEv(el, 'pointermove', { buttons: 0, button: -1 });
    mouseEv(el, 'mousemove', { buttons: 0, button: -1 });
    st.lastHover = el;
    return el;
  }

  function isEditable(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA') return !el.disabled && !el.readOnly;
    if (tag === 'INPUT') {
      const type = String(el.type || 'text').toLowerCase();
      return !el.disabled && !el.readOnly &&
        ['text', 'search', 'email', 'url', 'tel', 'password', 'number', 'date', 'datetime-local', 'month', 'week', 'time'].includes(type);
    }
    return Boolean(el.isContentEditable);
  }

  function editableFrom(el) {
    if (!el || el.nodeType !== 1) return null;
    let c = null;
    try { c = el.closest && el.closest('input, textarea, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]'); } catch { c = null; }
    if (c && isEditable(c)) return c;
    return isEditable(el) ? el : null;
  }

  function setNativeValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
  }

  async function doMove() {
    ensurePointer();
    if (p.to === 'center') setPos(win.innerWidth / 2, win.innerHeight / 2);
    else setPos(st.x + (Number(p.dx) || 0), st.y + (Number(p.dy) || 0));
    hoverAt();
    return {
      ok: true,
      message: p.to === 'center' ? 'I moved the pointer to the center of the page' : 'I moved the pointer on the page'
    };
  }

  async function doClick() {
    ensurePointer();
    const button = p.button === 'right' || p.button === 'double' ? p.button : 'left';
    hoverAt();
    const el = doc.elementFromPoint(st.x, st.y);
    if (!el) return { ok: false, message: 'There is nothing under the pointer, sir.' };
    const edit = editableFrom(el);
    if (edit && button !== 'right') { try { edit.focus(); } catch { /* ignore */ } }
    if (button === 'right') {
      const ev = new MouseEvent('contextmenu', mkInit({ button: 2, buttons: 2 }));
      el.dispatchEvent(ev);
      return {
        ok: true,
        message: 'I right-clicked on the page',
        note: 'A page cannot open the browser’s own right-click menu.'
      };
    }
    const times = button === 'double' ? 2 : 1;
    for (let i = 0; i < times; i++) {
      pointerEv(el, 'pointerdown', { button: 0, buttons: 1 });
      mouseEv(el, 'mousedown', { button: 0, buttons: 1, detail: i + 1 });
      pointerEv(el, 'pointerup', { button: 0, buttons: 0 });
      mouseEv(el, 'mouseup', { button: 0, buttons: 0, detail: i + 1 });
      mouseEv(el, 'click', { button: 0, buttons: 0, detail: i + 1 });
      if (i + 1 < times) await sleep(80);
    }
    if (button === 'double') {
      mouseEv(el, 'dblclick', { button: 0, buttons: 0, detail: 2 });
      return { ok: true, message: 'I double-clicked on the page' };
    }
    return { ok: true, message: 'I clicked on the page' };
  }

  async function doScroll() {
    ensurePointer();
    const clicks = Math.trunc(Number(p.clicks) || 0);
    if (!clicks) return { ok: false, message: 'There was no scroll amount, sir.' };
    const amount = -clicks * 100;
    let el = doc.elementFromPoint(st.x, st.y);
    let scroller = null;
    while (el && el !== doc.body && el !== doc.documentElement) {
      try {
        const cs = win.getComputedStyle(el);
        if (/(auto|scroll|overlay)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) {
          scroller = el;
          break;
        }
      } catch { /* ignore */ }
      el = el.parentElement;
    }
    if (scroller) scroller.scrollBy({ top: amount, behavior: 'auto' });
    else win.scrollBy({ top: amount, behavior: 'auto' });
    return { ok: true, message: clicks > 0 ? 'I scrolled up on the page' : 'I scrolled down on the page' };
  }

  async function doType() {
    const text = String(p.text == null ? '' : p.text).slice(0, 500);
    if (!text.trim()) return { ok: false, message: 'There was no text to type, sir.' };
    ensurePointer();
    let el = editableFrom(doc.activeElement);
    if (!el) el = editableFrom(doc.elementFromPoint(st.x, st.y));
    if (!el) return { ok: false, message: 'No text box is selected, sir. Click a text box first, then ask me to type.' };
    try { el.focus(); } catch { /* ignore */ }
    if (el.isContentEditable) {
      let done = false;
      try { done = doc.execCommand('insertText', false, text); } catch { done = false; }
      if (!done) {
        try {
          const sel = win.getSelection();
          const range = doc.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
          doc.execCommand('insertText', false, text);
        } catch { /* ignore */ }
        if (!String(el.textContent || '').includes(text.slice(0, 8))) el.textContent = String(el.textContent || '') + text;
      }
    } else {
      const before = String(el.value == null ? '' : el.value);
      const start = typeof el.selectionStart === 'number' ? el.selectionStart : before.length;
      const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : before.length;
      const expected = before.slice(0, start) + text + before.slice(end);
      let done = false;
      try { el.setSelectionRange(start, end); done = doc.execCommand('insertText', false, text); } catch { done = false; }
      if (!done || String(el.value) !== expected) {
        setNativeValue(el, expected);
        try { el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: text })); } catch { /* ignore */ }
        try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch { /* ignore */ }
        try { el.setSelectionRange(start + text.length, start + text.length); } catch { /* ignore */ }
      }
    }
    return { ok: true, message: 'I typed the text on the page' };
  }

  function keyLabels() {
    return {
      enter: 'Enter', tab: 'Tab', escape: 'Escape', space: 'Space', backspace: 'Backspace', delete: 'Delete',
      insert: 'Insert', up: 'Up Arrow', down: 'Down Arrow', left: 'Left Arrow', right: 'Right Arrow',
      home: 'Home', end: 'End', pageup: 'Page Up', pagedown: 'Page Down', win: 'Windows'
    };
  }

  function dispatchKey(target, key, code, keyCode, mods) {
    if (!target) return;
    const m = mods || [];
    const init = {
      bubbles: true, cancelable: true, composed: true, key, code, keyCode, which: keyCode,
      ctrlKey: m.includes('ctrl'), altKey: m.includes('alt'), shiftKey: m.includes('shift'), metaKey: false
    };
    try { target.dispatchEvent(new KeyboardEvent('keydown', init)); } catch { /* ignore */ }
    if (key.length === 1) { try { target.dispatchEvent(new KeyboardEvent('keypress', init)); } catch { /* ignore */ } }
    try { target.dispatchEvent(new KeyboardEvent('keyup', init)); } catch { /* ignore */ }
  }

  function cycleFocus(backwards) {
    const list = Array.from(doc.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'))
      .filter((el) => el.getClientRects().length > 0 && !el.hasAttribute('inert'));
    if (!list.length) return false;
    const at = list.indexOf(doc.activeElement);
    let next;
    if (at < 0) next = backwards ? list.length - 1 : 0;
    else next = backwards ? (at - 1 + list.length) % list.length : (at + 1) % list.length;
    try { list[next].focus(); } catch { return false; }
    return true;
  }

  async function doKey() {
    const raw = String(p.key || '').toLowerCase();
    const bits = raw.split('+').filter(Boolean);
    const base = bits.pop() || '';
    const mods = bits;
    if (!base) return { ok: false, message: 'There was no key to press, sir.' };
    const labels = keyLabels();
    const pretty = labels[base] || (base.length === 1 ? base.toUpperCase() : base.toUpperCase());
    if (mods.includes('win') || base === 'win') return { ok: false, message: 'A web page cannot press the Windows key, sir.' };
    ensurePointer();
    const active = editableFrom(doc.activeElement);

    if (base === 'tab') {
      if (!cycleFocus(mods.includes('shift'))) return { ok: false, message: 'There is nothing to move focus to on this page, sir.' };
      return { ok: true, message: 'I pressed ' + (mods.includes('shift') ? 'Shift + ' : '') + 'Tab' };
    }
    if (mods.includes('ctrl') && base === 'a') {
      if (active && typeof active.select === 'function') {
        try { active.select(); return { ok: true, message: 'I selected all the text' }; } catch { /* ignore */ }
      }
      try {
        const sel = win.getSelection();
        const range = doc.createRange();
        range.selectNodeContents(doc.body);
        sel.removeAllRanges();
        sel.addRange(range);
        return { ok: true, message: 'I selected all the text on the page' };
      } catch { return { ok: false, message: 'I could not select the text, sir.' }; }
    }
    if (mods.length) {
      return { ok: false, message: 'I cannot press ' + mods.concat(base).map((x) => labels[x] || x.toUpperCase()).join(' + ') + ' inside a web page, sir.' };
    }

    if (base === 'enter') {
      if (active && active.form) {
        try {
          if (typeof active.form.requestSubmit === 'function') active.form.requestSubmit();
          else active.form.submit();
          return { ok: true, message: 'I pressed Enter' };
        } catch { /* fall through */ }
      }
      const under = doc.elementFromPoint(st.x, st.y);
      const target = (under && under.closest && under.closest('button, [role="button"], a[href], summary')) ||
        (doc.activeElement && doc.activeElement.closest && doc.activeElement.closest('button, [role="button"], a[href], summary'));
      if (target) {
        target.click();
        return { ok: true, message: 'I pressed Enter' };
      }
      dispatchKey(doc.activeElement || doc.body, 'Enter', 'Enter', 13);
      return { ok: true, message: 'I pressed Enter' };
    }

    if (base === 'escape') {
      if (active && doc.activeElement === active) { try { active.blur(); } catch { /* ignore */ } }
      dispatchKey(doc.activeElement || doc.body, 'Escape', 'Escape', 27);
      return { ok: true, message: 'I pressed Escape' };
    }

    if (base === 'backspace' || base === 'delete') {
      if (!active) return { ok: false, message: 'No text box is selected, sir.' };
      if (active.isContentEditable) {
        try { doc.execCommand(base === 'backspace' ? 'delete' : 'forwardDelete'); } catch { /* ignore */ }
        return { ok: true, message: 'I pressed ' + pretty };
      }
      const val = String(active.value == null ? '' : active.value);
      let s = active.selectionStart == null ? val.length : active.selectionStart;
      let e = active.selectionEnd == null ? s : active.selectionEnd;
      if (s === e) {
        if (base === 'backspace' && s > 0) s--;
        else if (base === 'delete' && e < val.length) e++;
      }
      if (s === e) return { ok: true, message: 'I pressed ' + pretty };
      setNativeValue(active, val.slice(0, s) + val.slice(e));
      try { active.setSelectionRange(s, s); } catch { /* ignore */ }
      try {
        active.dispatchEvent(new InputEvent('input', {
          bubbles: true, composed: true,
          inputType: base === 'backspace' ? 'deleteContentBackward' : 'deleteContentForward'
        }));
      } catch { /* ignore */ }
      return { ok: true, message: 'I pressed ' + pretty };
    }

    if (['up', 'down', 'left', 'right', 'pageup', 'pagedown', 'home', 'end'].includes(base)) {
      if (active && !active.isContentEditable && typeof active.selectionStart === 'number') {
        try {
          const val = String(active.value || '');
          const s = active.selectionStart == null ? 0 : active.selectionStart;
          const e = active.selectionEnd == null ? s : active.selectionEnd;
          let pos = s;
          if (base === 'left') pos = Math.max(0, s - 1);
          else if (base === 'right') pos = Math.min(val.length, e + 1);
          else if (base === 'home') pos = 0;
          else if (base === 'end') pos = val.length;
          else if (base === 'up') { const i = val.lastIndexOf('\n', s - 1); pos = i < 0 ? 0 : i; }
          else if (base === 'down') { const i = val.indexOf('\n', e); pos = i < 0 ? val.length : i + 1; }
          active.setSelectionRange(pos, pos);
          return { ok: true, message: 'I pressed ' + pretty };
        } catch { /* fall through to scroll */ }
      }
      const h = win.innerHeight;
      let amount = 0;
      if (base === 'up') amount = -80;
      else if (base === 'down') amount = 80;
      else if (base === 'pageup') amount = -Math.round(h * 0.85);
      else if (base === 'pagedown') amount = Math.round(h * 0.85);
      else if (base === 'home') amount = -10000000;
      else if (base === 'end') amount = 10000000;
      win.scrollBy({ top: amount, behavior: 'auto' });
      return { ok: true, message: 'I pressed ' + pretty };
    }

    if (base === 'space' && !active) {
      win.scrollBy({ top: Math.round(win.innerHeight * 0.85), behavior: 'auto' });
      return { ok: true, message: 'I pressed Space' };
    }
    if (active && (base === 'space' || /^[a-z0-9]$/.test(base))) {
      try {
        doc.execCommand('insertText', false, base === 'space' ? ' ' : base);
        return { ok: true, message: 'I pressed ' + pretty };
      } catch { /* fall through */ }
    }

    const under = doc.elementFromPoint(st.x, st.y);
    const target = (doc.activeElement && doc.activeElement !== doc.body && doc.activeElement !== doc.documentElement ? doc.activeElement : null) || under || doc.body;
    let code = '';
    let keyCode = 0;
    if (/^[a-z]$/.test(base)) { code = 'Key' + base.toUpperCase(); keyCode = base.toUpperCase().charCodeAt(0); }
    else if (/^[0-9]$/.test(base)) { code = 'Digit' + base; keyCode = base.charCodeAt(0); }
    else if (/^f([1-9]|1[0-2])$/.test(base)) { code = base.toUpperCase(); keyCode = 111 + Number(base.slice(1)); }
    else if (base === 'space') { code = 'Space'; keyCode = 32; }
    else if (base === 'insert') { code = 'Insert'; keyCode = 45; }
    else return { ok: false, message: 'I cannot press that key on a web page, sir.' };
    dispatchKey(target, base === 'space' ? ' ' : base, code, keyCode);
    return { ok: true, message: 'I pressed ' + pretty };
  }

  switch (p.type) {
    case 'move': return doMove();
    case 'click': return doClick();
    case 'scroll': return doScroll();
    case 'type': return doType();
    case 'key': return doKey();
    default: return { ok: false, message: 'I do not know that page action, sir.' };
  }
}

// ---------------------------------------------------------------------------
// Extension events and messages
// ---------------------------------------------------------------------------
chrome.runtime.onInstalled.addListener(() => { syncHelper().catch(() => {}); });
chrome.runtime.onStartup.addListener(() => { syncHelper().catch(() => {}); });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes && changes.jarvisConfig) syncHelper().catch(() => {});
});
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;
  if (msg.type === 'jarvis-command') {
    executeCommand(msg.command)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, message: 'I could not do that, sir. ' + cleanError(err) }));
    return true;
  }
  if (msg.type === 'jarvis-start') {
    ensureOffscreen()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: cleanError(err) }));
    return true;
  }
  if (msg.type === 'jarvis-stop') {
    stopOffscreen()
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.type === 'jarvis-snapchat-tick') {
    snapchatTick()
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (msg.type === 'jarvis-snapchat-status') {
    sendResponse(typeof snapInfo === 'function' ? snapInfo() : null);
    return false;
  }
  return false;
});

// When Chrome wakes this worker for any reason, make sure the poller is running
// if this Chromebook is paired.
syncHelper().catch(() => {});

// Small test surface for automated checks (not used by Chrome).
if (typeof globalThis !== 'undefined') {
  globalThis.__jarvisBackgroundTest = {
    APP_TARGETS, APP_NOTES, usablePage, isBlockedHost, cleanError, openApp, executeCommand,
    jarvisPageAction, pickTargetTab, pageAction
  };
}
