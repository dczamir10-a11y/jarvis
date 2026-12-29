/*
 * Jarvis helper: Snapchat replies through the user's own Snapchat Web tab.
 *
 * Snapchat gives no outside app a way to read or send a personal chat. This
 * file runs inside the open https://web.snapchat.com tab (Chrome calls it a
 * "main world" page script), uses Snapchat's own page store to list the newest
 * text messages and Snapchat's own send function to send one reply. It only
 * runs when the user has opened Snapchat Web and signed in, and a reply is
 * sent only after the user presses "Approve and send" in Jarvis.
 *
 * Snapchat's rules do not allow plugins, and an account can be locked for
 * using one. Keep this helper only on your own account.
 *
 * The two page functions below (snapchatReadPage, snapchatSendPage) must stay
 * self-contained: Chrome turns each function into source text and injects it.
 */
'use strict';

const SNAPCHAT_URL_RE = /^https:\/\/web\.snapchat\.com\//i;
const SNAP_FRESH_MS = 6 * 60 * 1000; // only chats from the last few minutes get a reply

// ---------------------------------------------------------------------------
// Runs inside web.snapchat.com. Lists text messages from other people.
// ---------------------------------------------------------------------------
function snapchatReadPage() {
  const idOf = (v) => {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'bigint') return String(v);
    if (typeof v === 'object') {
      if (typeof v.str === 'string') return v.str;
      if (v.value != null) return String(v.value);
      if (v.messageId != null) return idOf(v.messageId);
    }
    return '';
  };
  const readVarint = (buf, pos) => {
    let shift = 0;
    let val = 0;
    for (;;) {
      if (pos >= buf.length) return [0, pos];
      const b = buf[pos++];
      val |= (b & 0x7f) << shift;
      if (!(b & 0x80)) return [val >>> 0, pos];
      shift += 7;
      if (shift > 35) return [val >>> 0, pos];
    }
  };
  // Snapchat text is a small protobuf: field 2 = text (field 1 inside is the string).
  const decodeContent = (buf) => {
    let pos = 0;
    let text = '';
    let kind = 'unknown';
    while (pos < buf.length) {
      const [tag, p1] = readVarint(buf, pos);
      pos = p1;
      const field = tag >>> 3;
      const wire = tag & 7;
      if (wire === 2) {
        const [len, p2] = readVarint(buf, pos);
        pos = p2;
        const end = Math.min(buf.length, pos + len);
        if (field === 2) {
          kind = 'text';
          let j = pos;
          while (j < end) {
            const [t2, q1] = readVarint(buf, j);
            j = q1;
            const f2 = t2 >>> 3;
            const w2 = t2 & 7;
            if (w2 === 2) {
              const [l2, q2] = readVarint(buf, j);
              j = q2;
              const e2 = Math.min(buf.length, j + l2);
              if (f2 === 1) {
                try { text = new TextDecoder('utf-8').decode(buf.slice(j, e2)); } catch { /* ignore */ }
              }
              j = e2;
            } else if (w2 === 0) {
              const [, q] = readVarint(buf, j);
              j = q;
            } else if (w2 === 5) j += 4;
            else if (w2 === 1) j += 8;
            else break;
          }
        } else if (field === 3) kind = 'media';
        else if (field === 4) kind = 'snap';
        pos = end;
      } else if (wire === 0) {
        const [, p] = readVarint(buf, pos);
        pos = p;
      } else if (wire === 5) pos += 4;
      else if (wire === 1) pos += 8;
      else break;
    }
    return { text: text.replace(/\s+$/, ''), kind };
  };
  // Snapchat's web bundle changes its module numbers on new builds, so look
  // for the store by its shape instead of trusting one number.
  const pickStore = (exp) => {
    if (!exp) return null;
    const cands = [exp.M, exp.default && exp.default.M, exp];
    for (const M of cands) {
      if (M && typeof M.getState === 'function') {
        try {
          const s = M.getState();
          if (s && s.messaging && s.messaging.conversations) return M;
        } catch { /* not this module */ }
      }
    }
    return null;
  };
  try {
    if (!Array.isArray(window.webpackChunk_snapchat_web_calling_app)) return { ok: false, reason: 'not_loaded' };
    let req = null;
    window.webpackChunk_snapchat_web_calling_app.push([[Math.floor(Math.random() * 1e9)], {}, (x) => { req = x; }]);
    if (typeof req !== 'function') return { ok: false, reason: 'not_loaded' };
    let store = null;
    try { store = pickStore(req(68047)); } catch { store = null; }
    if (!store) {
      const cache = req.c || {};
      for (const k of Object.keys(cache)) {
        store = pickStore(cache[k] && cache[k].exports);
        if (store) break;
      }
    }
    if (!store) return { ok: false, reason: 'store_missing' };
    const state = store.getState();
    const selfId = idOf(state.auth && state.auth.userId);
    const messaging = state.messaging || {};
    const convs = messaging.conversations;
    const friendNames = {};
    try {
      const fm = messaging.friendMap || messaging.friends;
      const arr = fm instanceof Map ? Array.from(fm.values()) : (Array.isArray(fm) ? fm : Object.values(fm || {}));
      for (const f of arr) {
        if (!f) continue;
        const fid = idOf(f.id) || idOf(f.userId);
        if (fid) friendNames[fid] = String(f.display_name || f.displayName || f.username || f.name || '').trim();
      }
    } catch { /* names are optional */ }
    const entries = convs instanceof Map
      ? Array.from(convs.entries())
      : Object.keys(convs || {}).map((k) => [k, convs[k]]);
    const items = [];
    for (const [key, conv] of entries) {
      if (!conv || !conv.messages) continue;
      const convId = String(key);
      const msgs = conv.messages instanceof Map ? Array.from(conv.messages.values()) : Object.values(conv.messages);
      for (const m of msgs) {
        if (!m || !m.descriptor) continue;
        const md = m.metadata || {};
        if (md.tombstone) continue;
        const senderId = idOf(m.senderId);
        if (!senderId || senderId === selfId) continue; // only messages from other people
        const mc = m.messageContent || {};
        let text = '';
        let kind = 'unknown';
        const c = mc.content;
        if (c && typeof c === 'object' && c.$case) {
          kind = c.$case;
          if (c.$case === 'text') text = (c.text && c.text.text) || '';
          else if (c.$case === 'snapReply' && c.snapReply && c.snapReply.replyContent && c.snapReply.replyContent.$case === 'replyText') {
            kind = 'text';
            text = (c.snapReply.replyContent.replyText && c.snapReply.replyContent.replyText.text) || '';
          }
        } else if (c && typeof c.length === 'number' && c.length > 0) {
          const dec = decodeContent(c);
          kind = dec.kind;
          text = dec.text;
        }
        if (kind !== 'text') continue;
        text = String(text || '').trim();
        if (!text) continue;
        const id = idOf(m.descriptor.messageId);
        if (!id) continue;
        let ts = Number(idOf(md.createdAt) || 0);
        if (ts > 1e14) ts = ts / 1000; // Snapchat often stores microseconds
        else if (ts > 0 && ts < 1e11) ts = ts * 1000; // or seconds
        let friend = '';
        try {
          const parts = conv.participants || conv.participantIds || [];
          for (const p of (Array.isArray(parts) ? parts : [])) {
            const pid = idOf(p && (p.id || p.userId || p));
            if (pid && pid !== selfId && friendNames[pid]) { friend = friendNames[pid]; break; }
          }
        } catch { /* ignore */ }
        if (!friend) friend = String(conv.title || conv.name || conv.displayName || '').trim();
        if (!friend) friend = friendNames[senderId] || '';
        items.push({ convId, friend: friend || 'A friend', id, text: text.slice(0, 600), ts });
      }
    }
    items.sort((a, b) => (a.ts || 0) - (b.ts || 0));
    return { ok: true, selfId, items: items.slice(-60) };
  } catch (e) {
    return { ok: false, reason: 'error: ' + String((e && e.message) || e).slice(0, 120) };
  }
}

// ---------------------------------------------------------------------------
// Runs inside web.snapchat.com. Sends one plain text reply with Snapchat's
// own sendTextMessage function (the same one the chat box uses).
// ---------------------------------------------------------------------------
function snapchatSendPage(params) {
  return (async () => {
    try {
      const p = params || {};
      const text = String(p.text == null ? '' : p.text).slice(0, 500);
      const convId = String(p.convId == null ? '' : p.convId);
      if (!text.trim()) return { ok: false, message: 'There was no reply text, sir.' };
      if (!convId) return { ok: false, message: 'I do not know which Snapchat chat to answer, sir.' };
      if (!Array.isArray(window.webpackChunk_snapchat_web_calling_app)) return { ok: false, message: 'Snapchat is not loaded in this tab, sir.' };
      let req = null;
      window.webpackChunk_snapchat_web_calling_app.push([[Math.floor(Math.random() * 1e9)], {}, (x) => { req = x; }]);
      if (typeof req !== 'function') return { ok: false, message: 'Snapchat is not ready yet, sir.' };
      const pickStore = (exp) => {
        if (!exp) return null;
        const cands = [exp.M, exp.default && exp.default.M, exp];
        for (const M of cands) {
          if (M && typeof M.getState === 'function') {
            try {
              const s = M.getState();
              if (s && s.messaging && s.messaging.conversations) return M;
            } catch { /* not this module */ }
          }
        }
        return null;
      };
      let store = null;
      try { store = pickStore(req(68047)); } catch { store = null; }
      if (!store) {
        const cache = req.c || {};
        for (const k of Object.keys(cache)) {
          store = pickStore(cache[k] && cache[k].exports);
          if (store) break;
        }
      }
      if (!store) return { ok: false, message: 'I cannot reach Snapchat on this page, sir. Reload the Snapchat tab and try again.' };
      const api = store.getState().messaging;
      if (!api || typeof api.sendTextMessage !== 'function') return { ok: false, message: 'Snapchat send is not ready, sir. Reload the Snapchat tab and try again.' };
      // Snapchat turns the chat id text into the form its sender expects with a
      // small helper module. Its number can change on new builds, so try the
      // known one first, then look for the helper by its function name.
      const isUuidHelper = (u) => Boolean(u && typeof u.Bh === 'function');
      let uuid = null;
      try { const u = req(74918); if (isUuidHelper(u)) uuid = u; } catch { uuid = null; }
      if (!uuid) {
        try {
          const cache = req.c || {};
          for (const k of Object.keys(cache)) {
            const exp = cache[k] && cache[k].exports;
            if (!isUuidHelper(exp)) continue;
            try { if (exp.Bh(convId)) { uuid = exp; break; } } catch { /* not the one */ }
          }
        } catch { uuid = null; }
      }
      let arg = convId;
      if (uuid) {
        try { const made = uuid.Bh(convId); if (made) arg = made; } catch { arg = convId; }
      }
      await api.sendTextMessage(arg, text);
      return { ok: true, message: 'Reply sent' };
    } catch (e) {
      return { ok: false, message: 'Snapchat did not send that reply, sir. ' + String((e && e.message) || e).slice(0, 120) };
    }
  })();
}

// ---------------------------------------------------------------------------
// Service-worker side: watch the Snapchat tab, report new chats, send replies
// ---------------------------------------------------------------------------
let snapBusy = false;
let snapInfo = { tab: false, at: 0, error: '' }; // what the popup shows

function snapHeaders(cfg, extra) {
  return Object.assign({
    'X-Jarvis-Device': cfg.deviceId,
    'Authorization': 'Bearer ' + cfg.token
  }, extra || {});
}

async function snapPost(cfg, path, body) {
  try {
    const res = await fetch(cfg.serverUrl + path, {
      method: 'POST',
      headers: snapHeaders(cfg, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(body || {}),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000)
    });
    return res.ok;
  } catch { return false; }
}

async function snapFindTab() {
  const tabs = await chrome.tabs.query({ url: 'https://web.snapchat.com/*' });
  return (tabs || []).find((t) => t && !t.discarded) || null;
}

// Called every few seconds by the offscreen page. Quiet when no Snapchat tab
// is open; reports only chats newer than a few minutes, once each.
async function snapchatTick() {
  if (typeof getConfig !== 'function') return { ok: false };
  const cfg = await getConfig();
  if (!cfg) return { ok: false };
  if (snapBusy) return { ok: true, busy: true };
  snapBusy = true;
  try {
    const tab = await snapFindTab();
    if (!tab) {
      snapInfo = { tab: false, at: Date.now(), error: '' };
      await snapPost(cfg, '/api/desktop/snapchat/incoming', { ping: true });
      return { ok: true, tab: false };
    }
    let out = null;
    try {
      const results = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: snapchatReadPage });
      out = results && results[0] && results[0].result;
    } catch (err) {
      snapInfo = { tab: true, at: Date.now(), error: cleanError(err) };
      await snapPost(cfg, '/api/desktop/snapchat/incoming', { ping: true });
      return { ok: false };
    }
    if (!out || !out.ok) {
      snapInfo = { tab: true, at: Date.now(), error: String((out && out.reason) || 'not ready').slice(0, 80) };
      await snapPost(cfg, '/api/desktop/snapchat/incoming', { ping: true });
      return { ok: false };
    }
    const data = await chrome.storage.local.get(['jarvisSnapSeen', 'jarvisSnapPrimed']);
    let seen = Array.isArray(data.jarvisSnapSeen) ? data.jarvisSnapSeen.slice() : [];
    const primed = Boolean(data.jarvisSnapPrimed);
    const items = Array.isArray(out.items) ? out.items : [];
    if (!primed) {
      // First look: remember what is already there so old chats get no reply.
      seen = items.map((i) => i && i.id).filter(Boolean);
      await chrome.storage.local.set({ jarvisSnapSeen: seen.slice(-300), jarvisSnapPrimed: true });
      snapInfo = { tab: true, at: Date.now(), error: '' };
      await snapPost(cfg, '/api/desktop/snapchat/incoming', { ping: true });
      return { ok: true, primed: true };
    }
    const now = Date.now();
    const fresh = items.filter((m) => m && m.id && m.convId && !seen.includes(m.id)
      && m.ts && now - m.ts <= SNAP_FRESH_MS && m.ts <= now + 60 * 1000).slice(0, 3);
    for (const m of fresh) {
      seen.push(m.id);
      await snapPost(cfg, '/api/desktop/snapchat/incoming', {
        friend: m.friend,
        text: m.text,
        messageId: String(m.convId) + ':' + m.id,
        convId: m.convId,
        at: m.ts
      });
    }
    // Remember every message in the store, so old history that loads later
    // (when another chat is opened) is never answered.
    for (const m of items) if (m && m.id && !seen.includes(m.id)) seen.push(m.id);
    await chrome.storage.local.set({ jarvisSnapSeen: seen.slice(-300) });
    snapInfo = { tab: true, at: Date.now(), error: '' };
    if (!fresh.length) await snapPost(cfg, '/api/desktop/snapchat/incoming', { ping: true });
    return { ok: true, fresh: fresh.length };
  } catch (err) {
    snapInfo = { tab: true, at: Date.now(), error: cleanError(err) };
    return { ok: false };
  } finally {
    snapBusy = false;
  }
}

// Send one reply that the user approved in Jarvis.
async function snapchatReply(params) {
  const p = params || {};
  const text = String(p.text == null ? '' : p.text).trim();
  const convId = String(p.convId == null ? '' : p.convId);
  if (!text) return { ok: false, message: 'There was no reply text, sir.' };
  if (!convId) return { ok: false, message: 'I do not know which Snapchat chat to answer, sir.' };
  const tab = await snapFindTab();
  if (!tab) return { ok: false, message: 'Snapchat is not open in a Chrome tab, sir. Open web.snapchat.com and sign in, then try again.' };
  let results;
  try {
    results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN',
      func: snapchatSendPage,
      args: [{ convId, text }]
    });
  } catch {
    return { ok: false, message: 'I cannot reach the Snapchat tab, sir. Reload it and try again.' };
  }
  const out = results && results[0] && results[0].result;
  if (!out || typeof out.ok !== 'boolean') return { ok: false, message: 'The Snapchat tab did not answer, sir.' };
  if (out.ok) return { ok: true, message: 'Reply sent on Snapchat to ' + String(p.friend || 'your friend') };
  return out;
}

// Small test surface for automated checks (not used by Chrome).
if (typeof globalThis !== 'undefined') {
  globalThis.__jarvisSnapchatTest = {
    snapchatReadPage, snapchatSendPage, snapchatTick, snapchatReply, snapPost,
    snapInfo: () => snapInfo
  };
}
