'use strict';

/**
 * Commitment tracker: finds promises in your SENT mail ("I'll send that over
 * Friday") and turns each one into a task with an optional due date.
 *
 * Pure functions only: server.js reads the sent messages and saves the tasks
 * you approve; this file only reads text and never touches the network.
 * The rules are described in README.md, section "Commitment tracker".
 */

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4, jun: 5, june: 5,
  jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
};
const MONTH_WORDS = Object.keys(MONTHS).join('|');
const WD_WORDS = WEEKDAYS.join('|');
const DAY_MS = 86400000;

// First-person future ("I'll", "I will", "let me", "I promised to") ...
const PROMISE_RE = /\b(?:i['’]?ll|i will|i['’]?m going to|i am going to|i shall|i promise(?: to| that)?|i owe you|let me|i can)\b/i;
// ... followed by something you do for the other person.
const ACTION_RE = /\b(?:send|e-?mail|share|get back|reply|respond|call|ring|check|look into|look at|fix|review|book|order|pay|write|draft|prepare|update|finish|forward|pass (?:on|along|that)|follow up|schedule|confirm|arrange|set up|sort (?:out|that)|take care of|have (?:it|that|this) (?:done|ready|for you)|come back to you|circle back|put together|deliver|submit|file|renew|cancel|return|bring|pick up|drop off|read|sign|approve|complete|post|ship)\b/i;
// Sentences that only look like promises.
const BOILERPLATE = /(?:unsubscribe|out of (?:the )?office|automatic reply|auto-?reply|do not reply|on behalf of|this email was sent|confidential|privacy policy|manage (?:your )?preferences|\bif you (?:have|need|want|would|are|can)|i hope (?:you|this|that throws)|hope you are well)/i;
const NEGATIVE = /\b(?:i (?:will not|won['’]?t|can['’]?t|cannot|am unable)|i['’]?m not going to|i['’]?m unable|unfortunately i (?:can['’]?t|won['’]?t)|i don['’]?t think i can)\b/i;

function clean(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 200);
}

function cut(value, max) {
  const n = max || 60;
  const s = clean(value, n + 20);
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

function nameOf(header) {
  const raw = clean(header, 120);
  if (!raw) return '';
  const first = raw.split(',')[0].trim();
  const m = first.match(/^\s*"?([^"<]+?)"?\s*<[^>]+>\s*$/);
  const name = (m ? m[1] : first.replace(/<[^>]*>/g, '')).trim();
  if (!name) return '';
  if (name.includes('@')) return name.split('@')[0].slice(0, 30);
  return cut(name, 30);
}

// Split a mail body into single sentences. Quoted lines ("> ...") are dropped.
function sentencesOf(body) {
  const text = String(body || '')
    .replace(/\r/g, '')
    .split('\n')
    .filter((line) => !/^\s*>/.test(line))
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .replace(/\n/g, '. ');
  return text
    .split(/[.!?]+\s+|(?<=[.!?])$/)
    .map((s) => s.replace(/^[\s\-–—•*]+/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

// A sentence that is only a quote or reply header ("On 12 Dec, Alice wrote: …").
function isQuoteHeader(sentence) {
  return /^(?:on\s+.{1,120}?wrote:|-----original message|-{2,}\s*original message|from:\s.*|sent:\s.*|subject:\s.*|_{5,}$)/i.test(String(sentence || '').trim());
}

// "I'll send you the report by Friday" -> "Send you the report by Friday".
function toTaskText(sentence) {
  let s = clean(sentence, 240);
  s = s.replace(/^(?:(?:hi|hello|hey|dear)\b[^,]{0,30},\s*)?/i, '');
  s = s.replace(/^(?:and|so|also|but|anyway|ok(?:ay)?)[,\s]+/i, '');
  s = s.replace(/\b(?:i['’]?ll|i will|i['’]?m going to|i am going to|i shall|i promise(?: to| that)?(?:\s+i['’]?ll|\s+i will)?|i owe you(?:\s+a)?|let me|i can)\s+/i, '');
  s = s.replace(/^(?:just\s+|quickly\s+|definitely\s+|also\s+)+/i, '').trim();
  s = s.replace(/[\s,;:]+$/, '').replace(/[.]+$/, '').trim();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Due date from a sentence: "by Friday", "tomorrow", "end of day", "on 30 Dec"...
// Returns { dueAt, hasTime, dueLabel } or null when the sentence has no date.
function parseDue(sentence, now) {
  const raw = String(sentence || '').replace(/[’]/g, "'");
  const s = ' ' + raw.toLowerCase().replace(/[’]/g, "'") + ' ';
  const base = new Date(Number(now) || Date.now());
  base.setHours(0, 0, 0, 0);
  const todayMs = base.getTime();

  let hour = 17;
  let minute = 0;
  let hasTime = false;
  const tm = /\b(?:by|before|at|around|until|till)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/.exec(s) || /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/.exec(s);
  if (tm) {
    hour = (Number(tm[1]) % 12) + (tm[3] === 'pm' ? 12 : 0);
    minute = Math.min(59, Number(tm[2] || 0));
    hasTime = true;
  }

  let dayMs = null;
  let m;
  if (/\bday after tomorrow\b/.test(s)) dayMs = todayMs + 2 * DAY_MS;
  else if (/\b(?:tomorrow|tmrw|tmr)\b/.test(s)) dayMs = todayMs + DAY_MS;
  else if (/\b(?:today|tonight|this (?:morning|afternoon|evening)|end of (?:the )?day|eod)\b/.test(s)) {
    dayMs = todayMs;
    if (!hasTime) {
      if (/\b(?:tonight|this evening|end of (?:the )?day|eod)\b/.test(s)) hour = 18;
      else if (/\bthis afternoon\b/.test(s)) hour = 17;
      else if (/\bthis morning\b/.test(s)) hour = 12;
    }
  }
  if (dayMs == null && (m = new RegExp('\\b(?:(next|this|coming|by|on|before)\\s+)?(' + WD_WORDS + ')\\b').exec(s))) {
    const target = WEEKDAYS.indexOf(m[2]);
    const cur = base.getDay();
    let diff = (target - cur + 7) % 7;
    if (m[1] === 'next') diff = diff === 0 ? 7 : diff + 7;
    dayMs = todayMs + diff * DAY_MS;
  }
  if (dayMs == null && /\b(?:end of (?:the )?week|by the weekend|this weekend|weekend|end of week)\b/.test(s)) {
    const target = /\bthis weekend\b|\bby the weekend\b/.test(s) ? 6 : 5;
    const diff = (target - base.getDay() + 7) % 7;
    dayMs = todayMs + diff * DAY_MS;
  }
  if (dayMs == null && /\b(?:next week|start of (?:next )?week)\b/.test(s)) {
    let diff = (1 - base.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    dayMs = todayMs + diff * DAY_MS;
  }
  if (dayMs == null && (m = /\bin\s+(\d{1,2})\s+(day|days|week|weeks)\b/.exec(s))) {
    const n = Math.min(60, Math.max(1, Number(m[1]) || 1));
    dayMs = todayMs + (/^week/.test(m[2]) ? n * 7 : n) * DAY_MS;
  }
  if (dayMs == null && (m = /\bin\s+(?:a|an|couple of|couple|few)\s+days?\b/.exec(s))) {
    dayMs = todayMs + (/\bfew\b/.test(m[0]) ? 3 : 2) * DAY_MS;
  }
  if (dayMs == null && (m = new RegExp('\\b(?:on|by|before)\\s+(?:the\\s+)?(?:(' + MONTH_WORDS + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(' + MONTH_WORDS + '))\\b').exec(s))) {
    const month = MONTHS[m[1] || m[4]];
    const dom = Number(m[2] || m[3]);
    if (month != null && dom >= 1 && dom <= 31) {
      const d = new Date(base.getFullYear(), month, dom);
      if (d.getDate() === dom) {
        if (d.getTime() < todayMs) d.setFullYear(d.getFullYear() + 1);
        dayMs = d.getTime();
      }
    }
  }
  if (dayMs == null && (m = /\b(?:on|by|before)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b/.exec(s))) {
    const dom = Number(m[1]);
    if (dom >= 1 && dom <= 31) {
      const d = new Date(base.getFullYear(), base.getMonth(), dom);
      if (d.getDate() === dom) {
        if (dom < base.getDate()) d.setMonth(d.getMonth() + 1);
        if (d.getDate() === dom) dayMs = d.getTime();
      }
    }
  }
  if (dayMs == null) return null;

  const due = new Date(dayMs);
  due.setHours(hour, minute, 0, 0);
  return { dueAt: due.getTime(), hasTime, dueLabel: dueLabel(due.getTime(), now, hasTime) };
}

function dueLabel(dueMs, now, hasTime) {
  const d = new Date(dueMs);
  const d0 = new Date(dueMs);
  d0.setHours(0, 0, 0, 0);
  const n0 = new Date(Number(now) || Date.now());
  n0.setHours(0, 0, 0, 0);
  const diff = Math.round((d0.getTime() - n0.getTime()) / DAY_MS);
  let day;
  if (diff === 0) day = 'today';
  else if (diff === 1) day = 'tomorrow';
  else if (diff === -1) day = 'yesterday';
  else if (diff < 0) day = 'on ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  else day = 'on ' + d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const time = hasTime ? ' at ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
  return 'due ' + day + time;
}

// One sentence -> a promise task, or null.
function promiseFromSentence(sentence, now) {
  const s = clean(sentence, 400);
  if (s.length < 8 || s.length > 320) return null;
  if (isQuoteHeader(s)) return null;
  if (/\?$/.test(s)) return null;
  if (/^(?:if|when|unless|should|would|could|did|do|does|have|has|will you|can you)\b/i.test(s)) return null;
  if (BOILERPLATE.test(s) || NEGATIVE.test(s)) return null;
  if (!PROMISE_RE.test(s) || !ACTION_RE.test(s)) return null;
  const text = toTaskText(s);
  if (text.length < 6 || !/^[A-Za-z0-9]/.test(text)) return null;
  const due = parseDue(s, now);
  return {
    text: cut(text, 140),
    dueAt: due ? due.dueAt : 0,
    dueLabel: due ? due.dueLabel : '',
    hasTime: Boolean(due && due.hasTime)
  };
}

function sameText(a, b) {
  const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const wx = new Set(x.split(' '));
  const wy = new Set(y.split(' '));
  let common = 0;
  for (const w of wx) if (wy.has(w)) common += 1;
  const union = new Set([...wx, ...wy]).size;
  return union > 0 && common / union >= 0.8;
}

/**
 * messages: [{ id, to, subject, date, text }] from the SENT folder.
 * Returns up to `limit` promise candidates, soonest due first.
 */
function extractCommitments(messages, now, limit) {
  const max = Math.min(12, Math.max(1, Number(limit) || 8));
  const out = [];
  const seen = new Set();
  for (const msg of Array.isArray(messages) ? messages : []) {
    if (!msg) continue;
    const subject = clean(msg.subject, 140);
    const body = String(msg.text || '');
    if (/^\s*(?:automatic reply|auto(?:matic)?[- ]?reply|out of (?:the )?office|re:\s*automatic reply)/i.test(subject)) continue;
    if (/\b(?:i am|i['’]m) (?:currently )?out of (?:the )?office\b/i.test(body)) continue;
    const to = nameOf(msg.to);
    for (const sentence of sentencesOf(body)) {
      const hit = promiseFromSentence(sentence, now);
      if (!hit) continue;
      const key = hit.text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        key,
        text: hit.text,
        dueAt: hit.dueAt,
        dueLabel: hit.dueLabel,
        hasTime: hit.hasTime,
        to,
        subject: cut(subject, 80),
        sourceId: String(msg.id || ''),
        date: clean(msg.date, 40)
      });
    }
  }
  out.sort((a, b) => (a.dueAt || Infinity) - (b.dueAt || Infinity));
  return out.slice(0, max);
}

module.exports = { extractCommitments, parseDue, promiseFromSentence, toTaskText, sameText };
