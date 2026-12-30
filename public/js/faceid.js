/* J.A.R.V.I.S. Face ID lock (WebAuthn)
 *
 * Locks the page when Jarvis opens and unlocks it with the device's own check:
 * Face ID or Touch ID (iPhone, iPad, Mac), fingerprint or screen lock (Android),
 * Windows Hello (Windows), screen lock (Chromebook). The device does the face or
 * fingerprint check; the server only stores a public key and checks the signed
 * answer (server.js, "Face ID lock").
 *
 * This is a screen lock for the page on this browser. It does not lock the
 * server API routes. A recovery code (shown at setup and under Show recovery
 * code in Settings) unlocks it if Face ID is not available.
 */
(function () {
  'use strict';

  const API = '/api/faceid';
  const HEAD = { 'ngrok-skip-browser-warning': '1' };
  const UNLOCK_KEY = 'jarvis.faceid.unlocked';
  const ON_KEY = 'jarvis.faceid.on';
  const SETUP_KEY = 'jarvis.faceid.setup';
  const DEV_KEY = 'jarvis.faceid.device';
  const EPOCH_KEY = 'jarvis.faceid.epoch';

  let status = { enabled: false, count: 0, thisAddressSetUp: false, needsSetupHere: false, credentialIds: [] };
  let locked = false;
  let busy = false;
  let setupToken = '';
  let deviceId = '';
  let pendingSetup = false;

  function thisDeviceKnown() {
    return Boolean(deviceId && Array.isArray(status.credentialIds) && status.credentialIds.includes(deviceId));
  }
  function saveDeviceId(id) {
    deviceId = String(id || '');
    try { if (deviceId) localStorage.setItem(DEV_KEY, deviceId); else localStorage.removeItem(DEV_KEY); } catch { /* ignore */ }
  }

  function $(id) { return document.getElementById(id); }
  function msg(text) { const el = $('faceid-msg'); if (el) el.textContent = text || ''; }
  function lockMsg(text) { const el = $('lock-msg'); if (el) el.textContent = text || ''; }

  function storeSetupToken(out) {
    const t = out && out.setupToken;
    if (!t) return;
    setupToken = String(t);
    try { sessionStorage.setItem(SETUP_KEY, setupToken); } catch { /* ignore */ }
  }
  function clearSetupToken() {
    setupToken = '';
    try { sessionStorage.removeItem(SETUP_KEY); } catch { /* ignore */ }
  }

  // Unlock is tied to the server's lockedAt value ("epoch"). When another
  // device presses "Lock Jarvis on all devices", lockedAt changes and every
  // unlocked browser locks again.
  function getSessionUnlock() {
    let on = false;
    let epoch = 0;
    try {
      on = sessionStorage.getItem(UNLOCK_KEY) === '1';
      epoch = Number(sessionStorage.getItem(EPOCH_KEY)) || 0;
    } catch { on = false; }
    return { on, epoch };
  }
  function setSessionUnlock() {
    try {
      sessionStorage.setItem(UNLOCK_KEY, '1');
      sessionStorage.setItem(EPOCH_KEY, String(Number(status.lockedAt) || 0));
    } catch { /* ignore */ }
  }
  function clearSessionUnlock() {
    try {
      sessionStorage.removeItem(UNLOCK_KEY);
      sessionStorage.removeItem(EPOCH_KEY);
    } catch { /* ignore */ }
  }
  function lockedOnAll() {
    if (!status.enabled || locked) return false;
    const s = getSessionUnlock();
    const epoch = Number(status.lockedAt) || 0;
    if (s.on && s.epoch !== epoch) {
      clearSessionUnlock();
      showLock();
      lockMsg('Locked on all devices, sir. Unlock to continue.');
      return true;
    }
    return false;
  }

  function b64urlToBuf(s) {
    const str = String(s || '');
    const base64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const bin = atob(base64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }

  function bufToB64url(buf) {
    const bytes = new Uint8Array(buf || new ArrayBuffer(0));
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  async function call(path, body) {
    const res = await fetch(API + path, {
      method: body === undefined ? 'GET' : 'POST',
      cache: 'no-store',
      headers: body === undefined ? HEAD : Object.assign({ 'Content-Type': 'application/json' }, HEAD),
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (!res.ok) {
      const e = data && data.error;
      const err = new Error((e && e.message) || 'The request did not work.');
      err.code = e && e.code;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function supported() {
    return Boolean(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create && navigator.credentials.get);
  }

  function refreshUI() {
    const st = $('faceid-state');
    const en = $('faceid-enable');
    const lk = $('faceid-lock');
    const lkAll = $('faceid-lock-all');
    const off = $('faceid-off');
    const show = $('faceid-show-recovery');
    if (!st) return;
    const mine = thisDeviceKnown();
    const canAddHere = Boolean(status.enabled && !mine);
    st.textContent = status.enabled ? (mine ? 'On' : 'On (not set up on this device)') : 'Off';
    st.classList.toggle('on', Boolean(status.enabled));
    if (en) {
      en.hidden = Boolean(status.enabled && mine);
      en.textContent = status.enabled ? 'Add Face ID on this device' : 'Turn on Face ID lock';
      en.disabled = !supported();
    }
    const codeRow = $('faceid-code-row');
    if (codeRow) codeRow.hidden = !canAddHere;
    if (lk) lk.hidden = !status.enabled;
    if (lkAll) lkAll.hidden = !status.enabled;
    if (show) show.hidden = !status.enabled;
    if (off) off.hidden = !status.enabled;
    if (!status.enabled) { const box = $('faceid-recovery-box'); if (box) box.hidden = true; }
  }

  async function refresh() {
    try {
      status = await call('/status');
      try { localStorage.setItem(ON_KEY, status.enabled ? '1' : '0'); } catch { /* ignore */ }
      refreshUI();
      return true;
    } catch {
      // Keep the last known state when the server cannot be reached (for
      // example while a free host wakes up), so the lock does not drop by itself.
      refreshUI();
      return false;
    }
  }

  function showLock() {
    const el = $('lock-screen');
    if (!el) return;
    locked = true;
    el.hidden = false;
    const btn = $('lock-unlock');
    if (btn) btn.hidden = !supported();
    const notHere = Boolean(status.enabled && !thisDeviceKnown());
    const setupBtn = $('lock-setup');
    if (setupBtn) setupBtn.hidden = !(notHere && supported());
    lockMsg(notHere ? 'This device is not set up with Face ID yet, sir. Use your recovery code, or press Set up Face ID on this device to add it here.' : '');
    setTimeout(() => { if (btn && !btn.hidden && btn.focus) btn.focus(); }, 80);
  }

  function hideLock() {
    const el = $('lock-screen');
    locked = false;
    pendingSetup = false;
    if (el) el.hidden = true;
    setSessionUnlock();
    window.dispatchEvent(new Event('jarvis-unlocked'));
  }

  function isLocked() { return locked; }

  function lockNow() {
    if (!status.enabled) return false;
    clearSessionUnlock();
    showLock();
    return true;
  }

  async function lockAll() {
    if (busy) return false;
    if (!status.enabled) {
      msg('Face ID lock is off. Turn it on in Settings first.');
      return false;
    }
    busy = true;
    try {
      const out = await call('/lock-all', {});
      if (out && out.status) status = out.status;
      refreshUI();
      clearSessionUnlock();
      showLock();
      lockMsg('Locked on all devices, sir. Unlock to continue.');
      return true;
    } catch (err) {
      msg((err && err.message) || 'I could not lock your other devices, sir.');
      return false;
    } finally {
      busy = false;
    }
  }

  async function watchTick() {
    if (document.hidden) return;
    const ok = await refresh();
    if (ok) lockedOnAll();
  }

  function startWatch() {
    setInterval(watchTick, 5000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) watchTick(); });
    window.addEventListener('focus', watchTick);
  }

  async function unlockWithPasskey() {
    if (busy) return;
    busy = true;
    const btn = $('lock-unlock');
    if (btn) btn.disabled = true;
    lockMsg('Waiting for Face ID…');
    try {
      if (!supported()) throw new Error('This browser cannot use Face ID or a screen lock, sir. Use your recovery code below.');
      const opts = await call('/login/options', {});
      const pk = opts.publicKey;
      const publicKey = {
        challenge: b64urlToBuf(pk.challenge),
        rpId: pk.rpId,
        timeout: pk.timeout || 60000,
        userVerification: pk.userVerification || 'required',
        allowCredentials: (pk.allowCredentials || []).map((c) => ({ type: c.type || 'public-key', id: b64urlToBuf(c.id), transports: c.transports }))
      };
      let cred = null;
      try {
        cred = await navigator.credentials.get({ publicKey });
      } catch (err) {
        const name = err && err.name;
        if (name === 'NotAllowedError' || name === 'AbortError') throw new Error('Face ID was cancelled or did not match, sir. Press Unlock to try again, or use your recovery code.');
        if (name === 'SecurityError') throw new Error('Face ID is not ready on this address, sir. Use your recovery code, or reload the page.');
        throw new Error('Face ID did not work, sir. ' + ((err && err.message) || 'Try again.'));
      }
      if (!cred || !cred.response) throw new Error('Face ID did not answer, sir. Try again.');
      const r = cred.response;
      const out = await call('/login/verify', {
        id: cred.id,
        clientDataJSON: bufToB64url(r.clientDataJSON),
        authenticatorData: bufToB64url(r.authenticatorData),
        signature: bufToB64url(r.signature)
      });
      storeSetupToken(out);
      // The passkey that just unlocked is this device's passkey: remember it so
      // this browser counts as set up (also for passkeys saved before this update).
      saveDeviceId(cred.id);
      refreshUI();
      lockMsg('');
      hideLock();
    } catch (err) {
      if (err && err.code === 'faceid_not_on') {
        await refresh();
        if (!status.enabled) { hideLock(); return; }
      }
      if (err && err.code === 'faceid_unknown') {
        status.needsSetupHere = true;
        refreshUI();
      }
      lockMsg((err && err.message) || 'Face ID did not work, sir. Use your recovery code.');
    } finally {
      busy = false;
      if (btn) btn.disabled = false;
    }
  }

  async function unlockWithRecovery() {
    const input = $('lock-recovery-code');
    const code = input ? input.value.trim() : '';
    if (code.replace(/[^A-Za-z0-9]/g, '').length < 6) {
      lockMsg('Type the recovery code from when you turned Face ID lock on.');
      return;
    }
    lockMsg('Checking the code…');
    try {
      const out = await call('/recovery', { code });
      storeSetupToken(out);
      lockMsg('');
      if (input) input.value = '';
      if (pendingSetup) {
        pendingSetup = false;
        const form = $('lock-recovery-form');
        if (form) form.hidden = true;
        lockMsg('Recovery code is right, sir. Now set up Face ID on this device.');
        const ok = await enable(true);
        if (!ok) lockMsg('You are in, sir. You can set up Face ID later in Settings.');
        hideLock();
        return;
      }
      hideLock();
    } catch (err) {
      lockMsg((err && err.message) || 'That recovery code is not right, sir.');
    }
  }

  async function enable(fromLock) {
    if (busy) return false;
    const say = (text) => { if (fromLock) lockMsg(text); else msg(text); };
    if (!supported()) {
      say('This browser cannot use Face ID or a screen lock. Open Jarvis in Safari, Chrome or Edge on your phone or computer.');
      return false;
    }
    busy = true;
    say('Waiting for Face ID…');
    let ok = false;
    try {
      const opts = await call('/register/options', {});
      const pk = opts.publicKey;
      const publicKey = {
        challenge: b64urlToBuf(pk.challenge),
        rp: { id: pk.rp.id, name: pk.rp.name },
        user: { id: b64urlToBuf(pk.user.id), name: pk.user.name, displayName: pk.user.displayName },
        pubKeyCredParams: pk.pubKeyCredParams,
        timeout: pk.timeout || 60000,
        attestation: pk.attestation || 'none',
        authenticatorSelection: pk.authenticatorSelection,
        excludeCredentials: (pk.excludeCredentials || []).map((c) => ({ type: c.type || 'public-key', id: b64urlToBuf(c.id), transports: c.transports }))
      };
      let cred = null;
      try {
        cred = await navigator.credentials.create({ publicKey });
      } catch (err) {
        const name = err && err.name;
        if (name === 'InvalidStateError') throw new Error('Face ID is already set up on this device for this address, sir.');
        if (name === 'NotAllowedError' || name === 'AbortError') throw new Error('Face ID setup was cancelled, sir.');
        throw new Error('Face ID setup did not work here, sir. ' + ((err && err.message) || 'This device may not offer Face ID or a screen lock.'));
      }
      if (!cred || !cred.response) throw new Error('Face ID setup did not finish, sir.');
      const r = cred.response;
      const out = await call('/register/verify', {
        id: cred.id,
        clientDataJSON: bufToB64url(r.clientDataJSON),
        attestationObject: bufToB64url(r.attestationObject),
        label: 'This device',
        setupToken: setupToken || undefined
      });
      ok = true;
      clearSetupToken();
      saveDeviceId(cred.id);
      if (out.status) status = out.status;
      if (out.recoveryCode) {
        const box = $('faceid-recovery-box');
        const codeEl = $('faceid-recovery');
        if (box) box.hidden = false;
        if (codeEl) codeEl.textContent = out.recoveryCode;
        say('Face ID lock is on. Write down your recovery code; you can see it again here under Show recovery code.');
      } else {
        say(fromLock ? 'Face ID is set up on this device, sir.' : 'Face ID is set up on this device. Press Show recovery code to see your recovery code.');
      }
    } catch (err) {
      say((err && err.message) || 'Face ID setup did not work, sir.');
    } finally {
      busy = false;
      try { await refresh(); } catch { /* ignore */ }
    }
    return ok;
  }

  async function disable() {
    if (busy) return;
    busy = true;
    try {
      const out = await call('/remove', {});
      if (out.status) status = out.status;
      const box = $('faceid-recovery-box');
      const codeEl = $('faceid-recovery');
      if (box) box.hidden = true;
      if (codeEl) codeEl.textContent = '';
      try { localStorage.setItem(ON_KEY, '0'); } catch { /* ignore */ }
      clearSessionUnlock();
      clearSetupToken();
      saveDeviceId('');
      msg('Face ID lock is off.');
    } catch (err) {
      msg((err && err.message) || 'I could not turn Face ID lock off.');
    } finally {
      busy = false;
      refreshUI();
    }
  }

  function setupUI() {
    const en = $('faceid-enable');
    const lk = $('faceid-lock');
    const off = $('faceid-off');
    if (en) en.addEventListener('click', async () => {
      if (busy) return;
      // When the lock is already on, a new device needs the recovery code to
      // add its own passkey (or a fresh setup token from this unlock).
      if (status.enabled && !thisDeviceKnown()) {
        const inp = $('faceid-code');
        const code = inp ? inp.value.trim() : '';
        if (code) {
          busy = true;
          try {
            const out = await call('/recovery', { code });
            storeSetupToken(out);
            if (inp) inp.value = '';
          } catch (err) {
            msg((err && err.message) || 'That recovery code is not right, sir.');
            busy = false;
            return;
          }
          busy = false;
        }
      }
      enable(false);
    });
    if (lk) lk.addEventListener('click', () => { lockNow(); });
    const lkAll = $('faceid-lock-all');
    if (lkAll) lkAll.addEventListener('click', () => { lockAll(); });
    if (off) off.addEventListener('click', disable);
    const show = $('faceid-show-recovery');
    if (show) show.addEventListener('click', async () => {
      try {
        const out = await call('/recovery-code', {});
        const box = $('faceid-recovery-box');
        const codeEl = $('faceid-recovery');
        if (codeEl) codeEl.textContent = out.code || '';
        if (box) box.hidden = !out.code;
        msg('');
      } catch (err) {
        msg((err && err.message) || 'I could not get the recovery code, sir.');
      }
    });
    const unlock = $('lock-unlock');
    if (unlock) unlock.addEventListener('click', unlockWithPasskey);
    const toggle = $('lock-recovery-toggle');
    const form = $('lock-recovery-form');
    if (toggle && form) toggle.addEventListener('click', () => {
      pendingSetup = false;
      form.hidden = !form.hidden;
      const input = $('lock-recovery-code');
      if (!form.hidden && input) input.focus();
    });
    const setupBtn = $('lock-setup');
    if (setupBtn) setupBtn.addEventListener('click', () => {
      pendingSetup = true;
      const f = $('lock-recovery-form');
      if (f) f.hidden = false;
      const inp = $('lock-recovery-code');
      if (inp) inp.focus();
      lockMsg('Type your recovery code, sir. Jarvis will then add Face ID to this device.');
    });
    const go = $('lock-recovery-go');
    if (go) go.addEventListener('click', unlockWithRecovery);
    const input = $('lock-recovery-code');
    if (input) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') unlockWithRecovery(); });
  }

  async function start() {
    // Show the lock straight away if it was on last time and this tab is not unlocked.
    let lastOn = false;
    let unlocked = false;
    try { lastOn = localStorage.getItem(ON_KEY) === '1'; } catch { lastOn = false; }
    try { unlocked = sessionStorage.getItem(UNLOCK_KEY) === '1'; } catch { unlocked = false; }
    try { setupToken = sessionStorage.getItem(SETUP_KEY) || ''; } catch { setupToken = ''; }
    try { deviceId = localStorage.getItem(DEV_KEY) || ''; } catch { deviceId = ''; }
    if (lastOn && !unlocked) showLock();
    const ok = await refresh();
    const s = getSessionUnlock();
    const epoch = Number(status.lockedAt) || 0;
    if (status.enabled && (!s.on || s.epoch !== epoch)) {
      if (s.on && s.epoch !== epoch) {
        clearSessionUnlock();
        showLock();
        lockMsg('Locked on all devices, sir. Unlock to continue.');
      } else {
        showLock();
      }
    } else if (ok && !status.enabled && locked) hideLock();
    startWatch();
  }

  window.FaceId = {
    start,
    refresh,
    setupUI,
    enable,
    disable,
    lockNow,
    lockAll,
    unlockWithPasskey,
    unlockWithRecovery,
    isLocked,
    supported
  };

  function boot() {
    setupUI();
    start();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
