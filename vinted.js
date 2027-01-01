'use strict';

/**
 * Vinted helper: reads Vinted messages (through the read-only Google link) and
 * finds two things for the user:
 *   - sold items: when the parcel must be sent or dropped off
 *   - ordered items: when the parcel is expected, or by when it must be picked up
 *
 * It also reads one plain sentence for a manual entry ("I sold my bike on
 * Vinted, post it by Friday"). Pure functions only: no network, no file access.
 * Vinted has no official app connection for personal accounts, so Boris never
 * logs in, never lists items and never sends messages. The rules are described
 * in README.md, section "Vinted helper".
 */

const commitments = require('./commitments');

const DAY_MS = 86400000;
const MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
  sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
};
const MONTH_RE = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

function clean(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 300);
}

function cut(value, max) {
  const n = max || 60;
  const s = clean(value, n + 20);
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

function startOfDay(ms) {
  const d = new Date(Number(ms) || Date.now());
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function makeDate(y, month, day) {
  if (month == null || month < 0 || month > 11 || day < 1 || day > 31) return null;
  const d = new Date(y, month, day, 12, 0, 0, 0);
  if (d.getFullYear() !== y || d.getMonth() !== month || d.getDate() !== day) return null;
  return d.getTime();
}

function withYear(y, month, day, anchorMs) {
  if (y != null) return makeDate(y, month, day);
  const a = new Date(Number(anchorMs) || Date.now());
  let t = makeDate(a.getFullYear(), month, day);
  if (t != null && t < startOfDay(anchorMs) - DAY_MS) t = makeDate(a.getFullYear() + 1, month, day);
  return t;
}

function addBusinessDays(anchorMs, n) {
  const d = new Date(Number(anchorMs) || Date.now());
  d.setHours(12, 0, 0, 0);
  let added = 0;
  let guard = 0;
  while (added < n && guard < 120) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) added += 1;
    guard += 1;
  }
  return d.getTime();
}

// Find a date in a sentence. `anchorMs` is the day the mail arrived, so words
// like "tomorrow" and "within 5 days" count from the mail date, not today.
function parseDateIn(text, anchorMs) {
  const raw = String(text || '').replace(/[’]/g, "'");
  const s = ' ' + raw.toLowerCase().replace(/\s+/g, ' ') + ' ';
  const anchor = Number(anchorMs) || Date.now();
  let m;

  // "within 5 working days", "5 days to send", "you have 3 days to post"
  if ((m = /\b(?:within|in|you have)\s+(\d{1,2})\s+(working|business)\s+days?\b/.exec(s))
    || (m = /\b(\d{1,2})\s+(working|business)\s+days?\s+to\s+(?:send|post|ship|drop|dispatch|deliver)\b/.exec(s))) {
    const n = Math.min(30, Math.max(1, Number(m[1]) || 1));
    return addBusinessDays(anchor, n);
  }
  if ((m = /\b(?:within|you have)\s+(\d{1,2})\s+days?\b/.exec(s))
    || (m = /\b(\d{1,2})\s+days?\s+to\s+(?:send|post|ship|drop|dispatch|deliver)\b/.exec(s))) {
    const n = Math.min(60, Math.max(1, Number(m[1]) || 1));
    const d = new Date(anchor);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + n);
    return d.getTime();
  }

  // 2027-01-05
  if ((m = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/.exec(s))) {
    const t = makeDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (t != null) return t;
  }
  // 5/1/2027 or 05.01.2027 (day first, as used by Vinted in Europe)
  if ((m = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](20\d{2})\b/.exec(s))) {
    let day = Number(m[1]);
    let month = Number(m[2]);
    if (month > 12 && day <= 12) { const x = day; day = month; month = x; }
    const t = makeDate(Number(m[3]), month - 1, day);
    if (t != null) return t;
  }
  // "5 January", "5 Jan 2027", "5th of January"
  m = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(' + MONTH_RE + ')\\.?(?:,?\\s+(20\\d{2}))?\\b').exec(s);
  if (m) {
    const t = withYear(m[3] ? Number(m[3]) : null, MONTHS[m[2]], Number(m[1]), anchor);
    if (t != null) return t;
  }
  // "January 5", "Jan 5, 2027"
  m = new RegExp('\\b(' + MONTH_RE + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?\\b').exec(s);
  if (m) {
    const t = withYear(m[3] ? Number(m[3]) : null, MONTHS[m[1]], Number(m[2]), anchor);
    if (t != null) return t;
  }

  // "tomorrow", "Friday", "next week", "in 3 days", "on 30 December" and more.
  const due = commitments.parseDue(raw, anchor);
  if (due && due.dueAt) return due.dueAt;
  return 0;
}

function formatDay(ms, now) {
  const d = new Date(ms);
  const diff = Math.round((startOfDay(ms) - startOfDay(now)) / DAY_MS);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// Add the plain-words date line shown in the panel and spoken by Boris.
function decorate(item, now) {
  const n = Number(now) || Date.now();
  const out = Object.assign({}, item);
  const at = Number(item.whenAt) || 0;
  out.whenAt = at;
  out.overdue = Boolean(at && at < startOfDay(n));
  if (item.kind === 'sold') {
    out.whenLabel = at
      ? (out.overdue ? 'was due ' : 'send by ') + formatDay(at, n)
      : 'no drop-off date yet';
  } else {
    if (item.stage === 'pickup' || item.stage === 'delivered') {
      out.whenLabel = at ? (out.overdue ? 'pickup was due ' : 'pick up by ') + formatDay(at, n) : (item.stage === 'delivered' ? 'delivered' : 'ready for pickup');
    } else {
      out.whenLabel = at ? (out.overdue ? 'was expected ' : 'arriving ') + formatDay(at, n) : 'arrival date not stated yet';
    }
  }
  return out;
}

function sentencesOf(body) {
  return String(body || '')
    .replace(/\r/g, '')
    .split(/\n+/)
    .map((line) => line.replace(/^[\s\-–—•*>]+/, '').trim())
    .filter(Boolean)
    .join('. ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 4);
}

const SOLD_RE = /\b(?:your item\b[^.\n]{0,80}\bsold|item (?:has been|was|is) sold|you(?:'ve| have)? (?:made a sale|sold)|sale (?:is )?confirmed|new sale|congratulations on your sale|buyer (?:has )?(?:paid|bought)|has bought your|sold for)\b/i;
const SENT_RE = /\b(?:item (?:has been |was )?(?:sent|shipped|delivered)|you(?:'ve| have)? (?:sent|shipped|posted|dropped (?:it )?off)|has been shipped|in transit|on its way|out for delivery|buyer (?:has )?received|order (?:is )?completed|sale completed|payout (?:has been )?(?:sent|released)|tracking (?:number|code) (?:is|was) (?:added|uploaded))\b/i;
const ORDER_RE = /\b(?:your order|order confirmed|thanks for your (?:order|purchase)|purchase confirmed|you(?:'ve| have)? (?:bought|ordered)|payment (?:was )?(?:successful|received)|on its way|shipped|ready for pickup|ready to collect|available for pickup|out for delivery|estimated delivery|expected delivery|delivery estimate|arriving|track (?:your )?(?:parcel|package|order))\b/i;
const PICKUP_RE = /\b(?:ready (?:for|to) (?:pick ?up|collect)|available (?:for|at) (?:pickup|collection)|arrived at (?:the )?(?:pickup|parcel|locker|collection|drop ?off)|at (?:the )?(?:pickup point|parcel shop|locker)|waiting (?:for you )?(?:at|in) (?:the )?(?:pickup|parcel shop|locker)|collect (?:it|your (?:parcel|package|order))\s+(?:by|before|until))\b/i;
const DELIVERED_RE = /\b(?:order (?:has been |was )?delivered|parcel (?:has been |was )?delivered|package (?:has been |was )?delivered|item (?:has been |was )?delivered|(?:it|your (?:parcel|package|order)) (?:has been |was )?delivered|delivered (?:to|on|at)\b|already collected|picked up by (?:you|the buyer))\b/i;

const DEADLINE_RE = /\b(?:send|post|ship|drop(?:ping)? off|drop it off|deliver|dispatch|hand (?:it )?over|deadline|have until|you have|before)\b/i;
const ETA_RE_PLAIN = /\b(?:deliver(?:ed|y)?|arriv(?:e|es|ing|al)?|coming|on its way|expected|estimated|eta|pick ?up|collect|ready|available|locker|pickup point|parcel shop)\b/i;

function orderIdOf(text) {
  const m = /\b(?:order|transaction)\s*(?:number|no\.?|#|id)?\s*[:#]?\s*(\d{6,12})\b/i.exec(String(text || ''));
  return m ? m[1] : '';
}

function itemNameFrom(subject, body) {
  const patterns = [
    /\byour item\s+["“”']([^"“”']{2,70})["“”']/i,
    /\b(?:item|order|purchase)\s+["“”']([^"“”']{2,70})["“”']/i,
    /\byou(?:'ve| have)? sold\s+(?:your\s+)?(.{2,70}?)(?=\s+(?:for|to|on|at|and|with)\b|[.,!?]|$)/i,
    /\byour item\s+(.{2,70}?)\s+(?:has been|was)\s+sold/i,
    /\byour item (?:is|was) sold\s*[!:\-]*\s*(.{2,70}?)(?=[.,!?]|$)/i,
    /\bsold\s*[!:\-]+\s*(.{2,70}?)(?=\s+(?:for|to|on|at)\b|[.,!?]|$)/i,
    /\b(?:bought|ordered|purchased)\s+(?:the\s+|a\s+|an\s+)?(.{2,70}?)(?=\s+(?:from|on|for|at|with|is|are|was|will|has)\b|[.,!?]|$)/i,
    /\b(?:order|purchase|parcel|package)\s+(?:for|of)\s+(?:the\s+|a\s+|an\s+)?(.{2,70}?)(?=\s+(?:is|are|was|has|will|shipped|on its way|ready)\b|[.,!?]|$)/i,
    /\b(?:arriving|delivered|shipped)[:\s]+(.{2,70}?)(?=\s+(?:is|has|was|will|to|by|on)\b|[.,!?]|$)/i
  ];
  const generic = /^(?:sold|order|vinted|item|parcel|package|sale|today|tomorrow|your (?:order|item|parcel|package|purchase|sale)|vinted (?:item|order))$/i;
  for (const text of [clean(subject, 200), String(body || '').slice(0, 2500)]) {
    if (!text) continue;
    for (const re of patterns) {
      const m = re.exec(text);
      if (m && m[1]) {
        let v = clean(m[1], 60).replace(/^["“”']|["“”']$/g, '').replace(/[.,;:!?]+$/, '').trim();
        v = v.replace(/\s+(?:is|are|was|were|has been|will be)\s*$/i, '').trim();
        if (v.length >= 2 && !generic.test(v)) return v;
      }
    }
  }
  let s = clean(subject, 80)
    .replace(/^(?:vinted\s*[-:|]\s*)?(?:your\s+)?(?:vinted\s+)?(?:order|item|sale|parcel|package)?\s*(?:#?\d+)?\s*[-:|]?\s*/i, '')
    .replace(/\s*[-|]\s*vinted.*$/i, '')
    .replace(/^(?:has been sold|sold|confirmed|shipped|delivered|is on its way|update)\b[:\s-]*/i, '')
    .replace(/^\s*(?:is|are|was|has been|has)\s+(?:on its way|ready for pickup|ready to collect|shipped|delivered|sold|confirmed)\b.*$/i, '')
    .replace(/\s+(?:is|has been|was) (?:on its way|ready for pickup|ready to collect|shipped|delivered|sold|confirmed)\b.*$/i, '')
    .trim();
  if (!s || generic.test(s) || /^(?:order update|delivery update|shipping update)$/i.test(s)) return 'Vinted item';
  return cut(s, 60);
}

function isVintedMail(msg) {
  const from = String(msg && msg.from || '').toLowerCase();
  const subject = String(msg && msg.subject || '').toLowerCase();
  const text = String(msg && msg.text || '').toLowerCase().slice(0, 1500);
  return from.includes('vinted') || subject.includes('vinted') || /\bvinted\b/.test(text);
}

function classify(msg) {
  const subject = clean(msg && msg.subject, 200);
  const body = String(msg && msg.text || '');
  const all = subject + ' . ' + body;
  const sold = SOLD_RE.test(all);
  const order = ORDER_RE.test(all);
  if (!sold && !order) return null;
  if (sold && !/\b(?:your order|you(?:'ve| have)? (?:bought|ordered)|purchase confirmed|thanks for your (?:order|purchase))\b/i.test(all)) return 'sold';
  if (order) return 'ordered';
  return 'sold';
}

function findDeadline(body, anchorMs) {
  const list = sentencesOf(body);
  for (const s of list) {
    if (!DEADLINE_RE.test(s)) continue;
    // Avoid sentences that only talk about the label, tracking or delivery to the buyer.
    if (/\b(?:tracking|label|buyer|review|feedback)\b/i.test(s) && !/\b(?:send|post|ship|drop|deadline|have until)\b/i.test(s)) continue;
    const t = parseDateIn(s, anchorMs);
    if (t) return { at: t, quote: cut(s, 140) };
  }
  // A date line on its own ("Send by: 5 January") can be split across short lines.
  for (const s of list) {
    if (!/\b(?:by|before|until)\b/i.test(s)) continue;
    if (!/\b(?:send|post|ship|drop|deliver|dispatch|label|parcel|package)\b/i.test(s + ' ' + body.slice(0, 400))) continue;
    const t = parseDateIn(s, anchorMs);
    if (t) return { at: t, quote: cut(s, 140) };
  }
  return { at: 0, quote: '' };
}

function findEta(body, anchorMs) {
  const list = sentencesOf(body);
  for (const s of list) {
    if (!ETA_RE_PLAIN.test(s)) continue;
    const t = parseDateIn(s, anchorMs);
    if (t) return { at: t, quote: cut(s, 140) };
  }
  // "Estimated delivery" heading followed by the date on the next line.
  for (let i = 0; i < list.length; i++) {
    if (!/\b(?:estimated|expected|delivery|arriving|arrives|eta|pick ?up|collect)\b/i.test(list[i])) continue;
    for (let j = i; j < Math.min(list.length, i + 3); j++) {
      const t = parseDateIn(list[j], anchorMs);
      if (t) return { at: t, quote: cut(list[i] + ' ' + list[j], 140) };
    }
  }
  return { at: 0, quote: '' };
}

/**
 * messages: [{ id, from, subject, date, text }] from Gmail.
 * Returns { sold, ordered, scanned, done } with active items only, soonest first.
 */
function extractVinted(messages, now, limit) {
  const n = Number(now) || Date.now();
  const max = Math.min(20, Math.max(1, Number(limit) || 12));
  const list = (Array.isArray(messages) ? messages : []).filter(Boolean);
  // Newest first, so newer updates win over older mail for the same order/item.
  const sorted = list.map((msg, i) => ({ msg, i, at: Date.parse(msg.date) || 0 })).sort((a, b) => (b.at - a.at) || (b.i - a.i));
  const records = new Map();
  let doneCount = 0;
  for (const { msg } of sorted) {
    if (!isVintedMail(msg)) continue;
    const kind = classify(msg);
    if (!kind) continue;
    const body = String(msg.text || '');
    const subject = clean(msg.subject, 140);
    const anchor = Date.parse(msg.date) || n;
    const order = orderIdOf(subject + ' ' + body);
    const itemName = itemNameFrom(subject, body);
    const key = (order ? 'o:' + order : 'i:' + itemName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()) + ':' + kind;
    const existing = records.get(key);
    const all = subject + ' ' + body;

    if (kind === 'sold') {
      const sent = SENT_RE.test(all) || DELIVERED_RE.test(all);
      const dl = findDeadline(body, anchor);
      if (existing) {
        if (!existing.whenAt && dl.at) { existing.whenAt = dl.at; existing.whenQuote = dl.quote; }
        if (sent) existing.status = 'done';
        continue;
      }
      records.set(key, {
        id: 'mail-' + (msg.id || key),
        kind: 'sold',
        item: itemName,
        order,
        whenAt: dl.at || 0,
        whenQuote: dl.quote || '',
        status: sent ? 'done' : 'open',
        source: 'email',
        subject: cut(subject, 100),
        date: clean(msg.date, 40),
        sourceId: String(msg.id || '')
      });
    } else {
      const delivered = DELIVERED_RE.test(all);
      const pickup = PICKUP_RE.test(all);
      const eta = findEta(body, anchor);
      // If pickup is ready but no collect date is stated, keep the arrival date only as background.
      const stage = delivered ? 'delivered' : pickup ? 'pickup' : 'transit';
      if (existing) {
        if (!existing.whenAt && eta.at) { existing.whenAt = eta.at; existing.whenQuote = eta.quote; }
        if (pickup) { existing.stage = 'pickup'; if (eta.at) existing.whenAt = eta.at; }
        if (delivered) existing.stage = 'delivered';
        continue;
      }
      records.set(key, {
        id: 'mail-' + (msg.id || key),
        kind: 'ordered',
        item: itemName,
        order,
        whenAt: eta.at || 0,
        whenQuote: eta.quote || '',
        stage,
        status: delivered ? 'done' : 'open',
        source: 'email',
        subject: cut(subject, 100),
        date: clean(msg.date, 40),
        sourceId: String(msg.id || '')
      });
    }
  }

  const sold = [];
  const ordered = [];
  for (const rec of records.values()) {
    if (rec.status === 'done') { doneCount += 1; continue; }
    const item = decorate(rec, n);
    if (rec.kind === 'sold') sold.push(item); else ordered.push(item);
  }
  const byWhen = (a, b) => (a.whenAt || Infinity) - (b.whenAt || Infinity) || a.item.localeCompare(b.item);
  sold.sort(byWhen);
  ordered.sort(byWhen);
  return { sold: sold.slice(0, max), ordered: ordered.slice(0, max), scanned: list.length, done: doneCount };
}

// Read one plain sentence for a manual entry, for example:
// "I sold my old camera on Vinted, post it by Friday"
// "I ordered shoes on Vinted, arriving Tuesday"
function parseVintedManual(text, now) {
  const n = Number(now) || Date.now();
  const raw = clean(text, 300);
  if (!raw) return null;
  const lead = /^(?:(?:hey|ok|okay)[\s,]+)?(?:(?:jarvis|boris)[\s,]+)?(?:please\s+)?/i;
  const body = raw.replace(lead, '').trim();
  const lower = body.toLowerCase().replace(/[’]/g, "'");
  let kind = '';
  if (/\b(?:sold|sell|sale|posted|listed)\b/.test(lower)) kind = 'sold';
  else if (/\b(?:ordered|order|bought|buy|purchased|purchase)\b/.test(lower)) kind = 'ordered';
  if (!kind) return null;
  const verb = kind === 'sold' ? 'sold|sell|listed|posted' : 'ordered|bought|purchased';
  const m = new RegExp('\\b(?:' + verb + ')\\s+(?:my\\s+|a\\s+|an\\s+|the\\s+|some\\s+)?(.+?)(?=\\s+(?:on|from|at)\\s+vinted\\b|\\s+vinted\\b|,|\\s+(?:and|to|for|by|before|coming|arriving|due|should|need|must|which|that)\\b|$)', 'i').exec(body);
  let item = m && m[1] ? clean(m[1], 60) : '';
  item = item.replace(/^(?:my|a|an|the|some)\s+/i, '').replace(/[.,;:!?]+$/, '').trim();
  if (!item || item.length < 2 || /^(?:it|this|that|something|anything|vinted)$/i.test(item)) return null;
  const whenAt = parseDateIn(body, n);
  return { kind, item, whenAt, hasDate: Boolean(whenAt), text: cut(body, 160) };
}

module.exports = { extractVinted, parseVintedManual, parseDateIn, decorate, formatDay, clean };
