/*
 * Jarvis Chromebook helper: stays open in the background and polls the Jarvis
 * server for approved actions. When one arrives, background.js runs it and this
 * page sends the result back. It only talks to the server saved at pairing.
 */
(() => {
  'use strict';

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clean = (err) => String((err && err.message) || err || 'unknown error').replace(/\s+/g, ' ').trim().slice(0, 140);

  let status = 'starting'; // starting | connected | offline | unpaired
  let lastOkAt = 0;
  let lastError = '';
  let fails = 0;

  function setStatus(next) {
    status = next;
    // The toolbar badge shows the state at a glance: ON, …, or !.
    try {
      if (chrome.action && chrome.action.setBadgeText) {
        const text = next === 'connected' ? 'ON' : next === 'unpaired' ? '!' : '…';
        const color = next === 'connected' ? '#0b7fa5' : next === 'unpaired' ? '#a5460b' : '#5a6f7d';
        chrome.action.setBadgeText({ text });
        chrome.action.setBadgeBackgroundColor({ color });
      }
    } catch { /* badge is optional */ }
  }

  function hostOf(url) {
    try { return new URL(url).host; } catch { return url; }
  }

  // Wait a little longer after each network failure, up to 12 seconds.
  function retryDelay() {
    fails = Math.min(fails + 1, 8);
    const base = fails <= 2 ? 900 : Math.min(12000, 900 * Math.pow(1.7, fails - 2));
    return Math.round(base + Math.random() * 400);
  }

  async function getConfig() {
    try {
      const data = await chrome.storage.local.get('jarvisConfig');
      const cfg = data && data.jarvisConfig;
      if (cfg && cfg.serverUrl && cfg.deviceId && cfg.token) return cfg;
    } catch { /* not paired */ }
    return null;
  }

  function headers(cfg, extra) {
    return Object.assign({
      'X-Jarvis-Device': cfg.deviceId,
      'Authorization': 'Bearer ' + cfg.token
    }, extra || {});
  }

  async function sendResult(cfg, id, out) {
    try {
      const res = await fetch(cfg.serverUrl + '/api/desktop/result', {
        method: 'POST',
        headers: headers(cfg, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id,
          ok: Boolean(out && out.ok),
          message: String((out && out.message) || (out && out.ok ? 'Done' : 'The action failed')).slice(0, 300)
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(12000)
      });
      if (res.status === 401) {
        setStatus('unpaired');
        lastError = 'This pairing is no longer valid. Pair again with a new code.';
      } else if (!res.ok) {
        lastError = 'Jarvis answered HTTP ' + res.status + ' when I sent the result.';
      }
      return res.ok;
    } catch (err) {
      lastError = 'Could not send the result: ' + clean(err);
      return false;
    }
  }

  async function pollLoop() {
    while (true) {
      const cfg = await getConfig();
      if (!cfg) {
        setStatus('starting');
        fails = 0;
        await sleep(1500);
        continue;
      }
      let res;
      try {
        res = await fetch(cfg.serverUrl + '/api/desktop/poll?wait=15', {
          headers: headers(cfg),
          cache: 'no-store',
          signal: AbortSignal.timeout(30000)
        });
      } catch (err) {
        // A server long-poll can time out quietly. That is not an error.
        if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          if (status !== 'unpaired') setStatus(lastOkAt ? 'connected' : 'offline');
          await sleep(1500);
          continue;
        }
        setStatus('offline');
        lastError = 'Cannot reach ' + hostOf(cfg.serverUrl) + ' (' + clean(err) + ')';
        await sleep(retryDelay());
        continue;
      }

      fails = 0;
      if (res.status === 204) {
        setStatus('connected');
        lastOkAt = Date.now();
        lastError = '';
        continue;
      }
      if (res.status === 401) {
        setStatus('unpaired');
        lastError = 'This pairing is no longer valid. Pair again with a new code.';
        await sleep(8000);
        continue;
      }
      if (!res.ok) {
        setStatus('offline');
        lastError = 'Jarvis answered HTTP ' + res.status + ' at ' + hostOf(cfg.serverUrl) + '.';
        await sleep(retryDelay());
        continue;
      }

      setStatus('connected');
      lastOkAt = Date.now();
      lastError = '';

      let data;
      try { data = await res.json(); } catch { continue; }
      const cmd = data && data.command;
      if (!cmd || !cmd.id || !cmd.action) continue;

      let out;
      try {
        out = await chrome.runtime.sendMessage({ type: 'jarvis-command', command: cmd });
      } catch (err) {
        out = { ok: false, message: 'The Chromebook helper could not run that action, sir.' };
      }
      if (!out || typeof out.ok !== 'boolean') out = { ok: false, message: 'The Chromebook helper did not answer, sir.' };
      await sendResult(cfg, cmd.id, out);
    }
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'jarvis-connection') {
      sendResponse({ status, lastOkAt, lastError });
    }
  });

  // Every few seconds, wake the background worker so it can look in the
  // user's Snapchat Web tab for new chats while this helper is connected.
  async function snapchatLoop() {
    while (true) {
      try {
        const cfg = await getConfig();
        if (cfg) {
          try { await chrome.runtime.sendMessage({ type: 'jarvis-snapchat-tick' }); } catch { /* worker is waking */ }
        }
      } catch { /* ignore and try again */ }
      await sleep(4000);
    }
  }

  pollLoop();
  snapchatLoop();
})();
