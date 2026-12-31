/*
 * BORIS permissions (browser side).
 *
 * Some things are always safe and run without a question: reading your inbox,
 * your calendar or files (when connected), opening apps and routine computer
 * actions, and playing music.
 *
 * Three things ALWAYS need your approval first, every single time:
 *   - write code      (the app maker builds a small app; that is code)
 *   - message people  (typing, sending or posting a message to another person)
 *   - spend money     (paying, buying, ordering, transferring)
 *
 * The approval box is a one-time gate. "Approve once" asks the server for a
 * single-use approval token (two minutes). The protected request sends the
 * token with it, and the server refuses the request without a valid token, so
 * the question cannot be skipped. Every approval, refusal and blocked request
 * is saved on the server in data/permission-log.json.
 *
 * The matching server code is in server.js, section "Permissions".
 */
(function () {
  'use strict';

  const HEAD = { 'ngrok-skip-browser-warning': '1' };
  const API = '/api/permissions';

  let state = null;
  let dialog = null;
  let resolveDialog = null;
  let onDialogChange = null; // app.js uses this to pause the wake word while the box is open

  function $(id) { return document.getElementById(id); }

  // ---------------------------------------------------------------------------
  // Which requests count as "message people" or "spend money"
  // ---------------------------------------------------------------------------
  const MONEY_RE = /\b(pay|pays|paying|payment|buy|buys|buying|purchase|purchasing|order|ordering|checkout|check out|transfer|transferring|spend|spending|donate|donating|donation|subscribe|subscribing|subscription|top ?up|pre-?order|refund|tip)\b/i;
  const SEND_RE = /\b(send|sends|sending|reply|replying|respond|respond to|write to|forward|tweet|post|posting|post a|dm|text|texting|whatsapp|telegram|message|messaging|email|e-mail|mail|contact)\b/i;
  // "check my email", "read my messages", "open gmail": looking only, not sending.
  const READ_ONLY_START_RE = /^(?:(?:hey|ok|okay|please)[\s,]+)*(?:(?:jarvis|boris)[\s,]+)?(?:can you\s+|could you\s+|would you\s+|will you\s+|please\s+)?(?:check|read|show|open|see|list|triage|sort|look at|look through|what'?s|whats|what is|any|give me|tell me)\b/i;
  const SEND_VERB_RE = /\b(send|sending|reply|replying|respond|write|forward|post|posting|tweet|dm|text|texting|message|messaging|contact|tell)\b/i;
  const DELETE_RE = /\b(delete|deleting|remove|removing|erase|erasing|wipe|wiping|trash|trashing|get rid of|clear out)\b/i;
  const FILE_RE = /\b(files?|folders?|documents?|photos?|pictures?|downloads?|videos?|drive)\b/i;
  const PUSH_RE = /\b(push|pushing|commit|committing|deploy|deploying|release|releasing)\b/i;
  const CODE_RE = /\b(code|git|github|branch|branches|repo|repository|commit|pull request|pr|changes|site|server|app)\b/i;

  // Returns a protected category, or null for ordinary (safe) requests.
  // The four protected kinds are money, messages, deleting files and pushing code.
  function riskOf(text) {
    const t = String(text || '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
    if (!t) return null;
    const low = t.toLowerCase();
    if (MONEY_RE.test(low)) return 'money.spend';
    const stripped = low.replace(/^(?:(?:hey|ok|okay|please)[\s,]+)*(?:(?:jarvis|boris)[\s,]+)?/, '');
    const readOnly = READ_ONLY_START_RE.test(low) && !SEND_VERB_RE.test(stripped);
    if (SEND_RE.test(low) && !readOnly) return 'message.send';
    if (DELETE_RE.test(low) && FILE_RE.test(low)) return 'files.delete';
    if (PUSH_RE.test(low) && CODE_RE.test(low)) return 'code.push';
    return null;
  }

  // ---------------------------------------------------------------------------
  // Server state (policy + recent decisions)
  // ---------------------------------------------------------------------------
  async function getState(force) {
    if (state && !force) return state;
    const res = await fetch(API, { headers: HEAD });
    if (!res.ok) throw new Error('I could not read the permission list.');
    state = await res.json();
    return state;
  }

  async function post(path, body) {
    const res = await fetch(API + path, {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, HEAD),
      body: JSON.stringify(body || {})
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const e = data && data.error;
      const err = new Error((e && e.message) || 'The permission request did not work.');
      err.code = e && e.code;
      throw err;
    }
    return data || {};
  }

  function notifyDialog(open) {
    if (typeof onDialogChange === 'function') {
      try { onDialogChange(Boolean(open)); } catch { /* ignore */ }
    }
  }

  // ---------------------------------------------------------------------------
  // Approval dialog (own box, added to the page body)
  // ---------------------------------------------------------------------------
  function buildDialog() {
    if (dialog) return dialog;
    const d = document.createElement('div');
    d.id = 'approval-dialog';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-labelledby', 'approval-title');
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML =
      '<h2 id="approval-title">Approval needed</h2>' +
      '<p class="dialog-label" id="approval-lead">Boris needs your approval first.</p>' +
      '<div class="perm-what" id="approval-what"></div>' +
      '<p class="perm-warn" id="approval-note"></p>' +
      '<p class="vl-error" id="approval-error" role="alert"></p>' +
      '<div class="dialog-actions">' +
      '<button id="approval-cancel" class="btn-ghost" type="button">Cancel</button>' +
      '<button id="approval-ok" class="btn-primary" type="button">Approve once</button>' +
      '</div>';
    document.body.appendChild(d);
    d.querySelector('#approval-cancel').addEventListener('click', () => closeDialog({ ok: false }));
    d.querySelector('#approval-ok').addEventListener('click', () => closeDialog({ ok: true }));
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closeDialog({ ok: false }); }
    });
    dialog = d;
    return d;
  }

  function closeDialog(result) {
    if (!dialog) return;
    dialog.classList.remove('show');
    dialog.setAttribute('aria-hidden', 'true');
    notifyDialog(false);
    const resolve = resolveDialog;
    resolveDialog = null;
    if (resolve) resolve(result || { ok: false });
  }

  function askApproval(cat, opts) {
    const o = opts || {};
    const d = buildDialog();
    const what = d.querySelector('#approval-what');
    what.textContent = '';
    const head = document.createElement('p');
    head.className = 'perm-what-head';
    head.textContent = cat.label;
    what.appendChild(head);
    const lines = Array.isArray(o.lines) && o.lines.length ? o.lines : (o.summary ? [o.summary] : []);
    for (const line of lines) {
      const p = document.createElement('p');
      p.textContent = String(line);
      what.appendChild(p);
    }
    d.querySelector('#approval-lead').textContent = o.lead || 'Boris needs your approval first.';
    d.querySelector('#approval-note').textContent = 'This is always asked, every time. Press Approve once to let this one action run.';
    d.querySelector('#approval-error').textContent = '';
    d.classList.add('show');
    d.setAttribute('aria-hidden', 'false');
    notifyDialog(true);
    try { d.querySelector('#approval-cancel').focus({ preventScroll: true }); } catch { /* ignore */ }
    return new Promise((resolve) => { resolveDialog = resolve; });
  }

  // Guard one action. Safe categories pass at once. The protected ones show the
  // approval box and give back a one-time token after you press "Approve once".
  async function guard(categoryId, opts) {
    const o = opts || {};
    let cat = null;
    try {
      const st = await getState();
      cat = (st.categories || []).find((c) => c.id === categoryId) || null;
    } catch { cat = null; }
    if (cat && cat.group !== 'approval') return { ok: true, safe: true, token: '' };
    if (!cat) return { ok: false, reason: 'offline', message: 'I cannot check my permission list right now, so I did not do that.' };
    const answer = await askApproval(cat, o);
    if (!answer || !answer.ok) {
      deny(categoryId, o.summary || '', false);
      return { ok: false, reason: 'denied' };
    }
    try {
      const data = await post('/approve', { category: categoryId, summary: o.summary || '' });
      if (!data || !data.token) throw new Error('The server did not send an approval.');
      state = null;
      return { ok: true, token: String(data.token), category: categoryId };
    } catch (err) {
      return { ok: false, reason: 'error', message: (err && err.message) || 'I could not save your approval.' };
    }
  }

  // Log the "no": either you pressed Cancel, or the request was stopped at once.
  function deny(categoryId, summary, isBlocked) {
    state = null;
    return post('/deny', { category: categoryId, summary: summary || '', blocked: Boolean(isBlocked) }).catch(() => ({}));
  }

  // A request that matches a protected kind but has nothing connected to run it.
  function blocked(categoryId, summary) {
    return deny(categoryId, summary, true);
  }

  // ---------------------------------------------------------------------------
  // Settings panel block
  // ---------------------------------------------------------------------------
  function msg(text) { const el = $('perm-msg'); if (el) el.textContent = text || ''; }

  function tag(text, ok) {
    const span = document.createElement('span');
    span.className = 'perm-tag' + (ok ? ' ok' : ' wait');
    span.textContent = text;
    return span;
  }

  function render() {
    const lists = $('perm-lists');
    const stEl = $('perm-state');
    const logEl = $('perm-log');
    if (!lists || !stEl) return;
    if (!state || !Array.isArray(state.categories)) { stEl.textContent = '…'; return; }
    const safe = state.categories.filter((c) => c.group !== 'approval');
    const ask = state.categories.filter((c) => c.group === 'approval');
    stEl.textContent = safe.length + ' safe · ' + ask.length + ' always ask';
    stEl.classList.add('on');
    lists.textContent = '';

    const addGroup = (title, items, isAsk) => {
      const h = document.createElement('p');
      h.className = 'perm-group';
      h.textContent = title;
      lists.appendChild(h);
      for (const c of items) {
        const row = document.createElement('div');
        row.className = 'perm-row';
        const name = document.createElement('span');
        name.className = 'perm-name';
        name.textContent = c.label;
        row.appendChild(name);
        row.appendChild(tag(isAsk ? 'always asks' : (c.connected ? 'ready' : 'not connected yet'), isAsk ? false : Boolean(c.connected)));
        lists.appendChild(row);
        if (c.note) {
          const n = document.createElement('p');
          n.className = 'perm-note';
          n.textContent = c.note;
          lists.appendChild(n);
        }
      }
    };
    addGroup('Works without asking', safe, false);
    addGroup('Always asks you first', ask, true);

    if (logEl) {
      const log = Array.isArray(state.log) ? state.log : [];
      if (!log.length) { logEl.textContent = 'Recent decisions: none yet.'; return; }
      const lines = log.slice(0, 5).map((e) => {
        let when = '';
        try { when = new Date(e.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); } catch { when = ''; }
        const what = e.label || e.category || 'action';
        const how = e.blocked ? 'Blocked' : e.approved ? 'Approved' : 'Declined';
        return when + ' — ' + how + ': ' + what + (e.summary ? ' (' + e.summary + ')' : '');
      });
      logEl.textContent = 'Recent decisions: ' + lines.join(' · ');
    }
  }

  async function refresh() {
    try {
      await getState(true);
      render();
      msg('');
    } catch {
      const stEl = $('perm-state');
      if (stEl) stEl.textContent = 'offline';
      msg('I cannot read the permission list. Check that Boris is running.');
    }
  }

  function setupUI() {
    if (!$('permissions')) return;
    render();
    refresh();
  }

  window.Permissions = {
    riskOf,
    guard,
    blocked,
    deny,
    refresh,
    setupUI,
    getState,
    set onDialogChange(fn) { onDialogChange = typeof fn === 'function' ? fn : null; }
  };
})();
