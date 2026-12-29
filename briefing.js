'use strict';

/**
 * J.A.R.V.I.S. briefing builder (morning and evening).
 *
 * Pure functions only: server.js reads the facts (unread Gmail, today's or
 * tomorrow's Google Calendar events, GitHub activity) and this file sorts them
 * into four tags and writes the brief:
 *
 *   critical  = needs you now        (calendar clash, failed checks, overdue payment)
 *   warning   = needs you soon       (event within the hour, review request, urgent mail)
 *   healthy   = normal, under control
 *   ignorable = noise                (newsletters, receipts, automated notices)
 *
 * Nothing here calls the network and nothing is saved. The same rules are
 * described in README.md, section "Morning briefing".
 */

const TAG_WORD = { critical: 'Critical', warning: 'Warning', healthy: 'Healthy', ignorable: 'Ignorable' };

// Senders and subjects that are almost always noise.
const NOISE_SENDER = /(no-?reply|do-?not-?reply|notification|newsletter|marketing|promotion|promo|deals?|offers?|billing@|alerts?@|updates?@|news@|mailer)/i;
const NOISE_SUBJECT = /\b(newsletter|weekly digest|daily digest|digest|sale|% off|deal of the day|special offer|webinar|unsubscribe|promotion|roundup|receipt|statement|order (?:confirm\w*|shipped|delivered|update)|verification code|security code|login code|sign-?in code|password reset|has been updated)\b/i;
// Words that make a mail need you now, or soon.
const CRITICAL_SUBJECT = /\b(payment failed|card declined|declined|overdue|final notice|security alert|action required|account (?:is |was )?suspended|invoice overdue|breach|outage|service down|build failed|failed)\b/i;
const WARNING_SUBJECT = /\b(urgent|asap|deadline|due today|due tomorrow|expires today|expires tomorrow|expiring|please review|waiting for you|follow[- ]?up|needs your approval|confirm your|important)\b/i;

function clean(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 140);
}

function cut(value, max) {
  const n = max || 70;
  const s = clean(value, n + 20);
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

function clock(ms) {
  try {
    return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '--:--';
  }
}

function dayWord(ms, now) {
  const a = new Date(ms);
  const b = new Date(now);
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  const diff = Math.round((a.getTime() - b.getTime()) / 86400000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  try {
    return 'on ' + new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

function senderName(from) {
  const raw = clean(from, 120);
  const m = raw.match(/^\s*"?([^"<]+?)"?\s*<[^>]+>\s*$/);
  const name = m ? m[1].trim() : raw.replace(/<[^>]*>/g, '').trim();
  return name || 'someone';
}

function shortSubject(subject) {
  const s = clean(subject, 120).replace(/^(?:(?:re|fwd?|aw)\s*:\s*)+/i, '');
  return s || '(no subject)';
}

// ---------------------------------------------------------------------------
// Email
// ---------------------------------------------------------------------------
function tagEmail(msg) {
  const m = msg || {};
  const subject = String(m.subject || '');
  const from = String(m.from || '');
  const snippet = String(m.snippet || '');
  const text = subject + ' ' + snippet;
  if (CRITICAL_SUBJECT.test(text)) return 'critical';
  if (WARNING_SUBJECT.test(text)) return 'warning';
  if (m.listUnsub || m.listId || NOISE_SENDER.test(from) || NOISE_SUBJECT.test(subject)) return 'ignorable';
  return 'healthy';
}

function emailItems(email) {
  const src = email || {};
  if (!src.connected) return { missing: true, items: [] };
  if (src.error) return { items: [{ tag: 'ignorable', text: 'Email could not be read just now: ' + cut(src.error, 80) }] };
  const msgs = Array.isArray(src.messages) ? src.messages : [];
  if (!msgs.length) return { items: [{ tag: 'healthy', text: 'Inbox is clear: no new unread email in the last few days.' }] };
  const order = { critical: 0, warning: 1, healthy: 2, ignorable: 3 };
  const tagged = msgs.map((m) => ({ tag: tagEmail(m), m })).sort((a, b) => order[a.tag] - order[b.tag]);
  const items = [];
  let junk = 0;
  for (const { tag, m } of tagged) {
    if (tag === 'ignorable') { junk++; continue; }
    items.push({ tag, text: `Email from ${cut(senderName(m.from), 36)}: “${cut(shortSubject(m.subject), 70)}”` });
  }
  if (junk) {
    items.push({ tag: 'ignorable', text: `${junk} unread ${junk === 1 ? 'message looks like junk or an automated notice' : 'messages look like junk or automated notices'}.` });
  }
  return { items };
}

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------
function calendarItems(calendar, now, part) {
  const src = calendar || {};
  if (!src.connected) return { missing: true, items: [] };
  if (src.error) return { items: [{ tag: 'ignorable', text: 'Calendar could not be read just now: ' + cut(src.error, 80) }] };
  const events = (Array.isArray(src.events) ? src.events : [])
    .filter((e) => e && Number.isFinite(e.startMs))
    .sort((a, b) => a.startMs - b.startMs);
  const dayText = part === 'evening' ? 'tomorrow' : 'today';
  if (!events.length) return { items: [{ tag: 'healthy', text: `Calendar is clear ${dayText}.` }] };

  const items = [];
  const timed = events.filter((e) => !e.allDay);
  // A clash is two timed events that overlap.
  const clashes = [];
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length; j++) {
      const a = timed[i];
      const b = timed[j];
      if (a.startMs < b.endMs && b.startMs < a.endMs) clashes.push([a, b]);
    }
  }
  const seen = new Set();
  for (const [a, b] of clashes) {
    const key = Math.min(a.startMs, b.startMs) + '|' + Math.max(a.startMs, b.startMs);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      tag: 'critical',
      text: `Calendar clash at ${clock(Math.max(a.startMs, b.startMs))}: “${cut(a.title, 40)}” overlaps “${cut(b.title, 40)}”.`
    });
  }
  const inClash = (e) => clashes.some(([a, b]) => a === e || b === e);
  for (const e of events) {
    if (e.allDay) {
      items.push({ tag: 'healthy', text: `All day ${dayWord(e.startMs, now)}: ${cut(e.title, 60)}.` });
      continue;
    }
    if (inClash(e)) continue; // already named in the clash line
    const mins = Math.round((e.startMs - now) / 60000);
    if (part !== 'evening' && e.startMs <= now && e.endMs > now) {
      items.push({ tag: 'warning', text: `“${cut(e.title, 50)}” is on now until ${clock(e.endMs)}.` });
    } else if (part !== 'evening' && mins >= 0 && mins <= 60) {
      items.push({ tag: 'warning', text: `“${cut(e.title, 50)}” starts in ${mins <= 1 ? 'a minute' : mins + ' minutes'} (${clock(e.startMs)}).` });
    } else {
      const place = e.location ? ' in ' + cut(e.location, 30) : '';
      items.push({ tag: 'healthy', text: `“${cut(e.title, 50)}” at ${clock(e.startMs)} ${dayWord(e.startMs, now)}${place}.` });
    }
  }
  if (part === 'morning') {
    const first = timed.find((e) => e.startMs > now);
    if (first) items.push({ tag: 'healthy', text: `First event starts at ${clock(first.startMs)}.` });
  }
  return { items };
}

// ---------------------------------------------------------------------------
// GitHub (optional; only read when GITHUB_TOKEN and GITHUB_REPOS are set)
// ---------------------------------------------------------------------------
function githubItems(github) {
  const src = github || {};
  if (!src.connected) return { missing: true, items: [] };
  if (src.error) return { items: [{ tag: 'ignorable', text: 'GitHub could not be read just now: ' + cut(src.error, 80) }] };
  const repos = Array.isArray(src.repos) ? src.repos : [];
  const items = [];
  let activity = false;
  let errored = false;
  for (const r of repos) {
    const repo = String(r.repo || 'a repo');
    if (r.error) {
      if (!errored) items.push({ tag: 'ignorable', text: `GitHub for ${repo} answered with an error: ${cut(r.error, 70)}` });
      errored = true;
    }
    const commits = Array.isArray(r.commits) ? r.commits : [];
    const pulls = Array.isArray(r.pulls) ? r.pulls : [];
    const issues = Array.isArray(r.issues) ? r.issues : [];

    for (const p of pulls) {
      if (p.checks && p.checks.failed > 0) {
        activity = true;
        items.push({ tag: 'critical', text: `Checks failed on your pull request #${p.number} “${cut(p.title, 50)}” in ${repo}.` });
      } else if (p.reviewRequested) {
        activity = true;
        items.push({ tag: 'warning', text: `Pull request #${p.number} “${cut(p.title, 50)}” in ${repo} wants your review.` });
      } else if (p.mine && p.checks && p.checks.pending > 0) {
        activity = true;
        items.push({ tag: 'warning', text: `Checks are still running on your pull request #${p.number} “${cut(p.title, 50)}” in ${repo}.` });
      } else if (p.mine && p.checks && p.checks.ok) {
        activity = true;
        items.push({ tag: 'healthy', text: `Your pull request #${p.number} “${cut(p.title, 50)}” in ${repo} passed its checks.` });
      }
    }
    if (issues.length) {
      activity = true;
      items.push({
        tag: 'warning',
        text: `${issues.length} open ${issues.length === 1 ? 'issue is' : 'issues are'} assigned to you in ${repo}: ${issues.slice(0, 3).map((i) => '#' + i.number + ' ' + cut(i.title, 30)).join(', ')}.`
      });
    }
    if (commits.length) {
      activity = true;
      const authors = Array.from(new Set(commits.map((c) => c && c.author).filter(Boolean)));
      items.push({
        tag: 'healthy',
        text: `${commits.length} ${commits.length === 1 ? 'commit' : 'commits'} in ${repo} since yesterday${authors.length ? ' (' + authors.slice(0, 3).map((a) => cut(a, 18)).join(', ') + ')' : ''}.`
      });
    }
  }
  if (!activity && !errored) items.push({ tag: 'healthy', text: 'GitHub is quiet: no new commits, pull requests or issues.' });
  return { items };
}

// ---------------------------------------------------------------------------
// Reminders from the Jarvis app (collected in the browser, sent with the request)
// ---------------------------------------------------------------------------
function reminderItems(reminders, now, part) {
  const list = (Array.isArray(reminders) ? reminders : [])
    .filter((r) => r && r.label && Number.isFinite(Number(r.dueAt)))
    .map((r) => ({ label: clean(r.label, 80), dueAt: Number(r.dueAt) }))
    .sort((a, b) => a.dueAt - b.dueAt);
  if (!list.length) return [{ tag: 'healthy', text: `No reminders coming up for ${part === 'evening' ? 'tomorrow' : 'today'}.` }];
  return list.slice(0, 6).map((r) => {
    const mins = Math.round((r.dueAt - now) / 60000);
    return {
      tag: mins <= 90 ? 'warning' : 'healthy',
      text: `Reminder at ${clock(r.dueAt)} ${dayWord(r.dueAt, now)}: ${cut(r.label, 60)}.`
    };
  });
}

// ---------------------------------------------------------------------------
// Tasks (commitment tracker): promises you saved from your sent mail
// ---------------------------------------------------------------------------
function taskItems(tasks, now) {
  const list = (Array.isArray(tasks) ? tasks : [])
    .filter((t) => t && t.text && (t.status == null || t.status === 'open'))
    .map((t) => ({ text: clean(t.text, 120), dueAt: Number(t.dueAt) || 0, createdAt: Number(t.createdAt) || 0 }))
    .sort((a, b) => (a.dueAt || Infinity) - (b.dueAt || Infinity) || a.createdAt - b.createdAt);
  if (!list.length) return [{ tag: 'healthy', text: 'No open tasks on your list.' }];
  return list.slice(0, 6).map((t) => {
    if (t.dueAt && t.dueAt < now) return { tag: 'warning', text: `Task overdue since ${dayWord(t.dueAt, now)}: ${t.text}.` };
    if (t.dueAt && t.dueAt - now <= 24 * 3600000) return { tag: 'warning', text: `Task due ${dayWord(t.dueAt, now)} at ${clock(t.dueAt)}: ${t.text}.` };
    return { tag: 'healthy', text: `Task${t.dueAt ? ' due ' + dayWord(t.dueAt, now) : ''}: ${t.text}.` };
  });
}

// ---------------------------------------------------------------------------
// The whole brief
// ---------------------------------------------------------------------------
function buildBriefing(input) {
  const data = input || {};
  const part = data.part === 'evening' ? 'evening' : 'morning';
  const now = Number(data.now) || Date.now();
  const email = emailItems(data.email);
  const calendar = calendarItems(data.calendar, now, part);
  const github = githubItems(data.github);
  const tasks = taskItems(data.tasks, now);
  const reminders = reminderItems(data.reminders, now, part);

  const sections = [
    { key: 'tasks', title: 'Tasks', items: tasks },
    { key: 'calendar', title: 'Calendar', items: calendar.items },
    { key: 'email', title: 'Email', items: email.items },
    { key: 'github', title: 'GitHub', items: github.items },
    { key: 'reminders', title: 'Reminders', items: reminders }
  ];

  const missing = [];
  if (calendar.missing) missing.push('Calendar');
  if (email.missing) missing.push('Email');
  if (github.missing) missing.push('GitHub');

  const counts = { critical: 0, warning: 0, healthy: 0, ignorable: 0 };
  const byTag = { critical: [], warning: [], healthy: [] };
  const lines = [];
  let junk = 0;
  for (const sec of sections) {
    for (const it of sec.items) {
      if (!it || counts[it.tag] == null) continue;
      if (it.tag === 'ignorable') {
        // A source that failed to answer is a note for you, not noise.
        if (/could not be read just now|answered with an error/.test(it.text)) {
          lines.push(`[Note] ${it.text}`);
          continue;
        }
        counts.ignorable += 1;
        if (it.text.includes('unread')) junk += Number((it.text.match(/^(\d+)/) || [])[1]) || 0;
        else junk += 1;
        continue;
      }
      counts[it.tag] += 1;
      byTag[it.tag].push(it.text);
      lines.push(`[${TAG_WORD[it.tag]}] ${it.text}`);
    }
  }
  if (junk) lines.push(`[Ignorable] ${junk} ${junk === 1 ? 'item' : 'items'} you can ignore.`);
  if (missing.length) lines.push('Not connected yet: ' + missing.join(', ') + '.');

  // Short spoken version: counts first, then the items that matter most.
  const hello = part === 'evening' ? 'Good evening' : 'Good morning';
  const name = clean(data.address, 24) || 'sir';
  const label = part === 'evening' ? 'Tomorrow' : 'Today';
  const headline = [];
  if (counts.critical) headline.push(`${counts.critical} critical`);
  if (counts.warning) headline.push(`${counts.warning} warning`);
  if (counts.healthy) headline.push(`${counts.healthy} healthy`);
  if (junk) headline.push(`${junk} ignorable`);
  const bits = [`${hello}, ${name}.`];
  bits.push(headline.length ? `${label}: ${headline.join(', ')}.` : 'Nothing needs you yet.');
  const say = (t) => (/[.!?…]$/.test(t) ? t : t + '.');
  for (const t of byTag.critical.slice(0, 3)) bits.push('Critical: ' + say(t));
  for (const t of byTag.warning.slice(0, 4)) bits.push('Warning: ' + say(t));
  for (const t of byTag.healthy.slice(0, 3)) bits.push('Healthy: ' + say(t));
  if (junk) bits.push(`${junk} ${junk === 1 ? 'item is' : 'items are'} ignorable.`);
  if (missing.length) {
    const names = missing.length === 1 ? missing[0] : missing.slice(0, -1).join(', ') + ' and ' + missing[missing.length - 1];
    bits.push(`${names} ${missing.length === 1 ? 'is' : 'are'} not connected yet.`);
  }
  let speak = bits.join(' ');
  if (speak.length > 820) speak = speak.slice(0, 790).replace(/\s+\S*$/, '') + '. The rest is on your screen.';

  return { part, at: now, counts, missing, sections, lines, speak };
}

module.exports = { tagEmail, buildBriefing, taskItems, TAG_WORD };
