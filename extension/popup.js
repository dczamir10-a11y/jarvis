/* Jarvis Chromebook helper: pairing, address test and connection status. */
(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const pairView = $('#pair-view');
  const pairedView = $('#paired-view');
  const serverInput = $('#server');
  const codeInput = $('#code');
  const connectBtn = $('#connect');
  const testBtn = $('#test-addr');
  const addrResult = $('#addr-result');
  const errorEl = $('#form-error');
  const statusDot = $('#status-dot');
  const statusText = $('#status-text');
  const deviceLine = $('#device-line');
  const snapLine = $('#snap-line');
  const openJarvisBtn = $('#open-jarvis');
  const disconnectBtn = $('#disconnect');

  let config = null;
  let statusTimer = 0;

  // Pull a web address out of text: "Server address: https://x.life" -> "https://x.life".
  function extractUrl(raw) {
    let value = String(raw || '').trim();
    const found = value.match(/https?:\/\/[^\s<>"']+/i);
    if (found) value = found[0];
    value = value.replace(/[),.;:]+$/, '');
    if (!value) return '';
    if (!/^https?:\/\//i.test(value)) {
      const local = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(\/|$)/i.test(value);
      value = (local ? 'http://' : 'https://') + value;
    }
    try {
      const u = new URL(value);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return (u.origin + u.pathname).replace(/\/+$/, '');
    } catch { return ''; }
  }

  function hostOf(url) {
    try { return new URL(url).host; } catch { return url; }
  }

  function showError(text) {
    errorEl.textContent = text || '';
    errorEl.hidden = !text;
    if (text) { addrResult.hidden = true; }
  }

  function showAddrResult(text, kind) {
    addrResult.textContent = text;
    addrResult.className = 'addr-result ' + (kind || '');
    addrResult.hidden = !text;
    if (text) showError('');
  }

  function showPair(lastServer) {
    clearInterval(statusTimer);
    pairedView.hidden = true;
    pairView.hidden = false;
    if (lastServer) serverInput.value = lastServer;
    showError('');
    connectBtn.disabled = false;
    connectBtn.textContent = 'Connect this Chromebook';
    setTimeout(() => { try { codeInput.focus(); } catch { /* ignore */ } }, 30);
  }

  // Check if the typed address is a Jarvis server this Chromebook can reach.
  // Returns { ok, kind, text } so Connect can reuse the same judgement.
  async function checkAddress(serverUrl) {
    let res;
    try {
      res = await fetch(serverUrl + '/api/desktop/status', {
        method: 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(10000)
      });
    } catch (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        return { ok: false, kind: 'bad', text: 'The address did not answer in 10 seconds. Check the internet connection and try again.' };
      }
      return {
        ok: false, kind: 'bad',
        text: 'This Chromebook cannot reach ' + hostOf(serverUrl) + '. Check the address from Jarvis → Computer → Copy address. Do not use localhost, and do not use a .freebuff.site chat preview link on a Chromebook.'
      };
    }
    const type = String(res.headers.get('content-type') || '').toLowerCase();
    let data = null;
    if (type.includes('json')) { try { data = await res.json(); } catch { data = null; } }
    if (res.ok && data && typeof data === 'object' && 'devices' in data && 'online' in data) {
      return { ok: true, kind: 'ok', text: 'Address works. Jarvis is there.' };
    }
    if (res.status === 403 || (type.includes('html') && !res.ok)) {
      return {
        ok: false, kind: 'bad',
        text: 'That address answered with a sign-in page, not Jarvis. A .freebuff.site chat preview link only works inside that chat. Copy the public Jarvis address instead.'
      };
    }
    if (res.status === 404) {
      return { ok: false, kind: 'bad', text: 'That address is a server, but it has no Jarvis computer helper. Update Jarvis on that server.' };
    }
    return { ok: false, kind: 'bad', text: 'That address answered, but it is not Jarvis. Check the address.' };
  }

  async function testAddress() {
    const serverUrl = extractUrl(serverInput.value);
    if (!serverUrl) { showError('Enter the Jarvis server address first, for example https://your-jarvis-address.'); return; }
    serverInput.value = serverUrl;
    showError('');
    testBtn.disabled = true;
    testBtn.textContent = 'Testing…';
    showAddrResult('Checking the address…', 'wait');
    try {
      const out = await checkAddress(serverUrl);
      showAddrResult(out.text, out.kind);
      chrome.storage.local.set({ jarvisLastServer: serverUrl }).catch(() => {});
    } finally {
      testBtn.disabled = false;
      testBtn.textContent = 'Test';
    }
  }

  async function refreshStatus() {
    if (!config) return;
    let info = null;
    try { info = await chrome.runtime.sendMessage({ type: 'jarvis-connection' }); } catch { info = null; }
    let text = 'Starting the helper…';
    let cls = 'wait';
    if (info && info.status === 'connected') {
      text = 'Connected. Jarvis can use this Chromebook.';
      cls = 'ok';
    } else if (info && info.status === 'unpaired') {
      text = 'This pairing is no longer valid. Disconnect, then pair again.';
      cls = 'bad';
    } else if (info && info.status === 'offline') {
      text = 'Cannot reach Jarvis at ' + hostOf(config.serverUrl) + '. Retrying…';
      cls = 'bad';
    } else if (info === null) {
      text = 'The helper is starting…';
      cls = 'wait';
    }
    statusDot.className = 'dot ' + cls;
    statusText.textContent = text;
    refreshSnapLine();
  }

  // Snapchat Web watch state, shown under the connection line.
  async function refreshSnapLine() {
    if (!snapLine) return;
    let info = null;
    try { info = await chrome.runtime.sendMessage({ type: 'jarvis-snapchat-status' }); } catch { info = null; }
    if (info && info.tab) {
      snapLine.textContent = info.error
        ? 'Snapchat: the Snapchat tab is open, but Jarvis cannot read it yet (' + info.error + '). Reload the tab and sign in.'
        : 'Snapchat: watching web.snapchat.com. New chats and Jarvis’s replies wait for your OK in Jarvis.';
    } else {
      snapLine.textContent = 'Snapchat: open web.snapchat.com in a Chrome tab and sign in. Jarvis reads new chats there.';
    }
  }

  function showPaired() {
    clearInterval(statusTimer);
    pairView.hidden = true;
    pairedView.hidden = false;
    deviceLine.textContent = 'Paired as “' + (config.name || 'Chromebook') + '” with ' + config.serverUrl;
    refreshStatus();
    statusTimer = setInterval(refreshStatus, 1200);
  }

  async function load() {
    const data = await chrome.storage.local.get(['jarvisConfig', 'jarvisLastServer']);
    config = (data && data.jarvisConfig) || null;
    if (config) {
      showPaired();
    } else {
      showPair((data && data.jarvisLastServer) || '');
    }
  }

  async function pairOnce(serverUrl, code) {
    const res = await fetch(serverUrl + '/api/desktop/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, name: 'Chromebook' }),
      signal: AbortSignal.timeout(15000)
    });
    const type = String(res.headers.get('content-type') || '').toLowerCase();
    let data = {};
    if (type.includes('json')) { try { data = await res.json(); } catch { data = {}; } }
    if (!res.ok) {
      const err = new Error((data && data.error && data.error.message) || ('The server refused the pairing (HTTP ' + res.status + ').'));
      err.status = res.status;
      err.html = type.includes('html');
      throw err;
    }
    if (!data.deviceId || !data.token) {
      const err = new Error('The server did not send a pairing. Make sure this is the Jarvis server.');
      err.notJarvis = true;
      throw err;
    }
    return data;
  }

  function explainConnectError(err) {
    if (!err) return 'Could not connect. Try again.';
    if (err.name === 'TimeoutError') return 'The server did not answer in time. Press Test to check the address.';
    if (err.html || err.status === 403) {
      return 'That address is a sign-in or preview page, not Jarvis. A .freebuff.site chat preview link only works inside that chat. Use the public Jarvis address from Jarvis → Computer → Copy address.';
    }
    if (err.notJarvis) return 'That address answered, but it is not Jarvis. Check the address.';
    if (err.status === 400) return (err.message || 'That pairing code is wrong or expired.') + ' Press Get a new pairing code in Jarvis, then try again.';
    if (err.status === 429) return 'Too many wrong codes. Wait a few minutes, then get a new code.';
    if (err.name === 'TypeError') {
      return 'Failed to fetch: this Chromebook cannot reach ' + hostOf(serverInput.value) + '. Press Test to check the address. Use the address from Jarvis → Computer → Copy address. Do not use localhost. A .freebuff.site chat preview link does not work on a Chromebook.';
    }
    return err.message || 'Could not connect. Try again.';
  }

  async function connect() {
    const serverUrl = extractUrl(serverInput.value);
    const code = String(codeInput.value || '').replace(/\D/g, '');
    if (!serverUrl) { showError('Enter the Jarvis server address, for example https://your-jarvis-address.'); return; }
    serverInput.value = serverUrl;
    if (code.length !== 6) { showError('Enter the 6-digit pairing code from Jarvis → Computer → Get pairing code.'); return; }
    showError('');
    connectBtn.disabled = true;
    connectBtn.textContent = 'Connecting…';
    let lastErr = null;
    // One quiet retry covers a slow or restarting tunnel.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const data = await pairOnce(serverUrl, code);
        config = { serverUrl, deviceId: data.deviceId, token: data.token, name: data.name || 'Chromebook' };
        await chrome.storage.local.set({ jarvisConfig: config, jarvisLastServer: serverUrl });
        codeInput.value = '';
        showPaired();
        try { await chrome.runtime.sendMessage({ type: 'jarvis-start' }); } catch { /* storage change also starts it */ }
        return;
      } catch (err) {
        lastErr = err;
        const network = err && err.name === 'TypeError';
        if (!network || attempt === 1) break;
        await new Promise((resolve) => setTimeout(resolve, 900));
      }
    }
    showError(explainConnectError(lastErr));
    connectBtn.disabled = false;
    connectBtn.textContent = 'Connect this Chromebook';
  }

  async function disconnect() {
    clearInterval(statusTimer);
    await chrome.storage.local.remove('jarvisConfig');
    config = null;
    try { await chrome.runtime.sendMessage({ type: 'jarvis-stop' }); } catch { /* ignore */ }
    const data = await chrome.storage.local.get('jarvisLastServer');
    showPair((data && data.jarvisLastServer) || serverInput.value);
  }

  connectBtn.addEventListener('click', connect);
  testBtn.addEventListener('click', testAddress);
  codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') connect(); });
  serverInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') codeInput.focus(); });
  serverInput.addEventListener('paste', () => {
    // Let the paste land, then keep only the web address.
    setTimeout(() => {
      const url = extractUrl(serverInput.value);
      if (url) serverInput.value = url;
    }, 0);
  });
  serverInput.addEventListener('input', () => { showError(''); });
  disconnectBtn.addEventListener('click', disconnect);
  openJarvisBtn.addEventListener('click', () => {
    if (config && config.serverUrl) chrome.tabs.create({ url: config.serverUrl });
  });

  load().catch((err) => showError('Could not read the helper settings: ' + ((err && err.message) || err)));
})();
