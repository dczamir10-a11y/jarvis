'use strict';

/**
 * BORIS backend.
 * All API keys stay in this process (loaded from .env). The browser never sees them.
 *
 *   POST /api/transcribe  raw audio bytes  -> { text }            (Groq Whisper)
 *   POST /api/chat        { sessionId, text, address, now } -> streamed plain text (APInex chat, Groq spare)
 *   POST /api/tts         { text }         -> audio/mpeg bytes    (Fish Audio)
 *   GET  /api/status      which services are ready (booleans only)
 *   POST /api/reset       { sessionId } -> clears the session memory
 *   POST /api/call        rings MY_PHONE_NUMBER (Twilio when set up; otherwise a free WakeCall test call, no account)
 *   GET  /api/music/search?q=...  song search for "play <song>" (YouTube results page, no key)
 *   GET  /api/hero?id=...         real summary and picture from Wikipedia for the hologram files (no key)
 *   /api/desktop/*        pairing + queued mouse/keyboard/app actions for the computer helper
 *   POST /twilio/voice    twilio webhook: answers a call and listens
 *   POST /twilio/turn     twilio webhook: hears the caller, starts the answer, listens again
 *   GET  /twilio/wait/:id twilio webhook: plays a short hold line until the answer is ready
 *   GET  /twilio/audio/:id  spoken reply audio for the current phone call
 */

require('dotenv').config();

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');
const { spawn, spawnSync } = require('node:child_process');
const express = require('express');
const BorisMesh3D = require('./public/js/mesh3d.js');

const app = express();
app.disable('x-powered-by');

const PORT = Number(process.env.PORT) || 3000;

// ---------------------------------------------------------------------------
// Configuration (server side only)
// ---------------------------------------------------------------------------
const GROQ_API_KEY = (process.env.GROQ_API_KEY || '').trim();
const GROQ_BASE_URL = (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, '');
const GROQ_STT_MODEL = (process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo').trim();
// Free backup listening model. Groq free-plan limits are per model, so this one has its own daily allowance.
const GROQ_STT_BACKUP_MODEL = (() => {
  const raw = (process.env.GROQ_STT_BACKUP_MODEL || 'whisper-large-v3').trim();
  return raw && raw !== GROQ_STT_MODEL ? raw : '';
})();
const GROQ_STT_LANGUAGE = (process.env.GROQ_STT_LANGUAGE || '').trim();
const GROQ_CHAT_MODEL = (process.env.GROQ_CHAT_MODEL || 'openai/gpt-oss-120b').trim();
// Optional fast/cheap model for short, plain chat turns (for example
// "llama-3.1-8b-instant" on Groq). Empty = every turn uses the main brain.
const GROQ_FAST_MODEL = (() => {
  const raw = (process.env.GROQ_FAST_MODEL || '').trim();
  return raw && raw !== GROQ_CHAT_MODEL ? raw : '';
})();
const GROQ_REASONING_EFFORT = (process.env.GROQ_REASONING_EFFORT || 'low').trim();
const GROQ_SYSTEM_ROLE = /^(1|true|yes)$/i.test((process.env.GROQ_SYSTEM_ROLE || '').trim());

// APInex (optional main brain). When APINEX_API_KEY is set, Boris thinks through
// APInex first. Groq stays as the spare brain. The key stays in .env only.
const APINEX_API_KEY = (process.env.APINEX_API_KEY || '').trim();
const APINEX_BASE_URL = (process.env.APINEX_BASE_URL || 'https://api.apinex.bond/v1').replace(/\/+$/, '');
const APINEX_CHAT_MODEL = (process.env.APINEX_CHAT_MODEL || 'free/deepseek-v4.1-flash').trim();

const FISH_API_KEY = (process.env.FISH_AUDIO_API_KEY || '').trim();
const FISH_VOICE_ID = (process.env.FISH_VOICE_ID || '').trim();
const FISH_TTS_MODEL = (process.env.FISH_MODEL || 's2.1-pro').trim();
const FISH_TTS_URL = (process.env.FISH_TTS_URL || 'https://api.fish.audio/v1/tts').trim();

// Spotify (optional music source). A free Spotify developer app gives a Client
// ID and Client Secret; no user login is needed for search. Keys stay in .env.
const SPOTIFY_CLIENT_ID = (process.env.SPOTIFY_CLIENT_ID || '').trim();
const SPOTIFY_CLIENT_SECRET = (process.env.SPOTIFY_CLIENT_SECRET || '').trim();

// Morning briefing sources (optional). Google = read-only Gmail + Google
// Calendar through a Google sign-in; GitHub = optional read-only token. Keys
// stay in .env only; the Google sign-in result is kept in data/google-tokens.json.
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const GOOGLE_CLIENT_SECRET = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
// Read lazily: PUBLIC_URL and PORT are set further down the file.
const googleRedirectUri = () => (process.env.GOOGLE_REDIRECT_URI || '').trim() || (PUBLIC_URL ? PUBLIC_URL + '/api/google/callback' : '');
const GOOGLE_SCOPES = 'openid email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly';
const GITHUB_TOKEN = (process.env.GITHUB_TOKEN || '').trim();
const GITHUB_REPOS = (process.env.GITHUB_REPOS || '').split(',').map((s) => s.trim()).filter((s) => /^[\w.-]+\/[\w.-]+$/.test(s)).slice(0, 5);

// Twilio phone calls. The Sid, token and numbers stay in .env only.
const TWILIO_SID = (process.env.TWILIO_ACCOUNT_SID || '').trim();
const TWILIO_TOKEN = (process.env.TWILIO_AUTH_TOKEN || '').trim();
const TWILIO_FROM = normalizePhoneEnv(process.env.TWILIO_PHONE_NUMBER);
const MY_PHONE = normalizePhoneEnv(process.env.MY_PHONE_NUMBER);
// On Render (a free host), RENDER_EXTERNAL_URL is the public https address of the app.
const PUBLIC_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
const TWILIO_API = `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}`;
// Free "call my phone" when Twilio is not set up. WakeCall's test call needs no
// account or key. Each number gets a limited number of free test calls.
const WAKECALL_TEST_URL = 'https://wakecall.online/wakeup-agent-api/alarm/test';

const MAX_HISTORY = 20; // messages kept per session
const HARD_REASONING_EFFORT = 'high'; // Groq: hard questions think deeper
const MAX_TTS_CHARS = 900;
const CHAT_TIMEOUT_MS = 60000;

const groqReady = () => Boolean(GROQ_API_KEY);
const apinexReady = () => Boolean(APINEX_API_KEY);
const brainReady = () => apinexReady() || groqReady();
const brainModel = () => (apinexActive() ? APINEX_CHAT_MODEL : GROQ_CHAT_MODEL);
const brainProviderName = () => (apinexActive() ? 'apinex' : groqReady() ? 'groq' : apinexReady() ? 'apinex' : '');
const fishReady = () => Boolean(FISH_API_KEY && FISH_VOICE_ID);
const spotifyReady = () => Boolean(SPOTIFY_CLIENT_ID && SPOTIFY_CLIENT_SECRET);
const googleReady = () => Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && googleRedirectUri());
const githubReady = () => Boolean(GITHUB_TOKEN && GITHUB_REPOS.length);
const phoneReady = () => Boolean(TWILIO_SID && TWILIO_TOKEN && TWILIO_FROM && PUBLIC_URL);
const callMeReady = () => phoneReady() && Boolean(MY_PHONE);
const freeCallReady = () => Boolean(MY_PHONE);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
// "447404840328", "+44 7404 840328" and "00447404840328" all become "+447404840328".
function normalizePhoneEnv(raw) {
  const digits = String(raw || '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  if (!digits) return '';
  const plain = digits.replace(/^\+/, '');
  if (!plain) return '';
  if (plain.startsWith('00')) return '+' + plain.slice(2);
  return '+' + plain;
}

function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function fail(code, message, technical) {
  return { error: { code, message, technical } };
}

function groqErrorCode(status) {
  if (status === 401 || status === 403) return 'bad_groq_key';
  if (status === 429) return 'rate_limit';
  if (status === 400 || status === 422) return 'bad_request';
  if (status === 413) return 'audio_too_large';
  if (status >= 500) return 'groq_unavailable';
  return 'groq_error';
}

const GROQ_IN_CHARACTER = {
  bad_groq_key: 'My apologies, sir. My access key was refused, so I cannot think at the moment.',
  rate_limit: 'I am being asked to slow down, sir. Give me a moment and try again.',
  bad_request: 'Something in that request did not suit me, sir. Please try again.',
  audio_too_large: 'That recording was too large for me to process, sir. Keep it shorter, please.',
  groq_unavailable: 'My reasoning engine is not answering, sir. Please try again shortly.',
  groq_error: 'Something went wrong in my reasoning engine, sir.'
};

const GROQ_TECHNICAL = {
  bad_groq_key: 'Groq rejected GROQ_API_KEY. Check the key in .env and restart the server.',
  rate_limit: 'Groq rate limit reached. Wait a moment or check your plan limits at console.groq.com.',
  bad_request: 'Groq refused the request. Check GROQ_CHAT_MODEL / GROQ_STT_MODEL in .env.',
  audio_too_large: 'The audio body is larger than the 25 MB limit.',
  groq_unavailable: 'Groq returned a server error. Try again shortly.'
};

// "Please try again in 14m24s." (or "1h2m", "2.5s", "14 minutes") -> seconds. 0 when no wait is given.
function parseWaitSeconds(text) {
  const m = String(text || '').match(/(?:please try again in|try again in|retry in)\s+([0-9hms.\s]+?)(?:[.,;]|$)/i);
  if (!m) return 0;
  const re = /(\d+(?:\.\d+)?)\s*(h|hours?|hrs?|m|minutes?|mins?|s|seconds?|secs?)/g;
  let total = 0;
  let hit;
  while ((hit = re.exec(m[1].toLowerCase()))) {
    const n = parseFloat(hit[1]);
    const unit = hit[2][0];
    if (!Number.isFinite(n)) continue;
    total += n * (unit === 'h' ? 3600 : unit === 'm' ? 60 : 1);
  }
  return Math.round(total);
}

function humanWait(sec) {
  if (!sec || sec < 1) return 'a moment';
  if (sec < 60) return `${sec} seconds`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} ${m === 1 ? 'minute' : 'minutes'}`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${h} ${h === 1 ? 'hour' : 'hours'}${rem ? ' ' + rem + ' minutes' : ''}`;
}

// Which Groq limit was hit, from the error text: 'day', 'minute' or ''.
function rateLimitKind(detail) {
  const d = String(detail || '').toLowerCase();
  if (/requests per day|\(rpd\)|tokens per day|\(tpd\)|audio seconds per day|\(asd\)/.test(d)) return 'day';
  if (/requests per minute|\(rpm\)|tokens per minute|\(tpm\)|audio seconds per hour|\(ash\)/.test(d)) return 'minute';
  return '';
}

function groqFailure(status, detail, context) {
  const code = groqErrorCode(status);
  const body = fail(code, GROQ_IN_CHARACTER[code] || GROQ_IN_CHARACTER.groq_error, '');
  if (code === 'rate_limit') {
    const wait = parseWaitSeconds(detail);
    const kind = rateLimitKind(detail);
    const day = kind === 'day';
    const quota = /transcri|speech|listen|audio/i.test(context) ? 'listening' : 'thinking';
    body.error.message = day
      ? `My daily ${quota} limit is used up, sir. I can try again in ${humanWait(wait)}.`
      : `I am being asked to slow down, sir. I can try again${wait ? ' in ' + humanWait(wait) : ' shortly'}.`;
    const parts = [`${context} rate limit (${day ? 'daily limit' : kind === 'minute' ? 'per-minute limit' : 'limit'}).`];
    if (wait) parts.push(`Try again in ${humanWait(wait)}.`);
    parts.push('Free plan limits: console.groq.com/docs/rate-limits.');
    body.error.technical = parts.join(' ');
    if (wait) body.error.retryAfter = wait;
  } else {
    body.error.technical = `${context} failed: HTTP ${status}${detail ? ' - ' + String(detail).slice(0, 180) : ''}. ${GROQ_TECHNICAL[code] || ''}`.trim();
  }
  return { status: code === 'rate_limit' ? 429 : code === 'audio_too_large' ? 413 : 502, body };
}

async function readUpstreamDetail(res) {
  let raw = '';
  try { raw = await res.text(); } catch { /* ignore */ }
  let detail = raw;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.error) detail = typeof parsed.error === 'string' ? parsed.error : parsed.error.message || raw;
    else if (parsed && parsed.message) detail = parsed.message;
  } catch { /* not JSON */ }
  return String(detail || '').replace(/\s+/g, ' ').slice(0, 300);
}

// ---------------------------------------------------------------------------
// Brain: APInex first (when APINEX_API_KEY is set), then Groq as the spare.
// ---------------------------------------------------------------------------
// A short, plain question is a good fit for the fast model. Planning, code,
// summaries and long requests keep the main brain.
function isSimpleChat(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 280) return false;
  return !/\b(plan|design|architect|debug|refactor|code|script|program|website|app|analyse|analyze|compare|strategy|research|explain why|step by step|summar\w*|shorten|outline|translate|classify|categorize|write|draft|review|check|fix|build)\b/i.test(t);
}

// Hard questions get more thought: a longer look before replying and a higher
// reasoning effort on Groq. Simple chat and small talk stay quick.
function isHardQuestion(text) {
  const t = String(text || '').trim();
  if (!t) return false;
  if (t.length > 160) return true;
  return /\b(why|explain|compare|comparison|difference|analyse|analyze|evaluate|solve|calculate|prove|derive|debug|design|architect|plan|strategy|steps?|step by step|how does|how do|how can|how would|what if|should i|pros and cons|trade-?offs?|best way|advice|decide|write|draft|summar\w*|outline|research|review|critique|predict|estimate|optim\w*|improve|teach|equation|logic|reason|think|brainstorm|recommend)\b/i.test(t);
}

// A brain that refused its key is skipped for 15 minutes, and one that asks for
// money (HTTP 402) is skipped for 12 hours, so the spare brain answers at once
// instead of waiting on the same error every turn.
const providerCoolDown = new Map(); // name -> time when it may be tried again
const PROVIDER_COOL_MS = 15 * 60 * 1000;
const PROVIDER_BILLING_COOL_MS = 12 * 60 * 60 * 1000;
// The resting times are saved on disk, so a server restart does not try a brain
// that is already resting (for example APInex after a billing error) again.
const BRAIN_REST_FILE = path.join(__dirname, 'data', 'brain-rest.json');
try {
  const saved = JSON.parse(fs.readFileSync(BRAIN_REST_FILE, 'utf8'));
  const now = Date.now();
  for (const [name, until] of Object.entries(saved || {})) {
    const t = Number(until);
    if (t > now && t - now <= PROVIDER_BILLING_COOL_MS) providerCoolDown.set(name, t);
  }
} catch { /* no saved resting times yet */ }

function saveProviderCooldown() {
  try {
    fs.mkdirSync(path.dirname(BRAIN_REST_FILE), { recursive: true });
    const now = Date.now();
    const out = {};
    for (const [name, until] of providerCoolDown) if (until > now) out[name] = until;
    fs.writeFileSync(BRAIN_REST_FILE, JSON.stringify(out));
  } catch { /* keep the resting times in memory only */ }
}

function providerResting(name) {
  const until = providerCoolDown.get(name) || 0;
  if (until > Date.now()) return true;
  if (until) providerCoolDown.delete(name);
  return false;
}

// APInex counts as ready only while it is not resting after a key or billing error.
function apinexActive() {
  return apinexReady() && !providerResting('APInex');
}

function noteBrainFailure(provider, status) {
  if (status === 401 || status === 402 || status === 403) {
    const billing = status === 402;
    const ms = billing ? PROVIDER_BILLING_COOL_MS : PROVIDER_COOL_MS;
    const label = billing ? '12 hours' : '15 minutes';
    const already = providerResting(provider.name);
    providerCoolDown.set(provider.name, Date.now() + ms);
    saveProviderCooldown();
    if (!already) {
      console.warn(`  [brain] ${provider.label} skipped for ${label} (${billing ? 'billing' : 'key'} problem). The spare brain answers instead.`);
    }
  }
}

// Fast model first for simple turns, then the normal chain as the spare.
function brainProviders(fast) {
  const list = [];
  const now = Date.now();
  const add = (provider) => {
    const until = providerCoolDown.get(provider.name) || 0;
    if (until && until > now) return; // resting after a key or billing error
    if (until) providerCoolDown.delete(provider.name);
    list.push(provider);
  };
  if (fast && GROQ_FAST_MODEL && groqReady()) {
    add({
      name: 'Groq', label: 'Groq fast chat', style: 'groq', key: GROQ_API_KEY,
      model: GROQ_FAST_MODEL, url: `${GROQ_BASE_URL}/chat/completions`
    });
  }
  if (apinexReady()) {
    add({
      name: 'APInex', label: 'APInex chat', style: 'apinex', key: APINEX_API_KEY,
      model: APINEX_CHAT_MODEL, url: `${APINEX_BASE_URL}/chat/completions`
    });
  }
  if (groqReady()) {
    add({
      name: 'Groq', label: 'Groq chat', style: 'groq', key: GROQ_API_KEY,
      model: GROQ_CHAT_MODEL, url: `${GROQ_BASE_URL}/chat/completions`
    });
  }
  return list;
}

// Each provider gets the persona in the form it likes best.
function brainMessages(provider, instructions, history) {
  if (provider.style === 'groq' && !GROQ_SYSTEM_ROLE) {
    // Groq recommends putting the instructions in the user message for GPT-OSS models.
    return history.map((m, i) =>
      i === history.length - 1 ? { role: m.role, content: `${instructions}\n\n---\nUser message: ${m.content}` } : m
    );
  }
  return [{ role: 'system', content: instructions }, ...history];
}

function brainPayload(provider, instructions, history, stream, maxTokens, effort) {
  const base = { model: provider.model, messages: brainMessages(provider, instructions, history), stream, temperature: 0.7 };
  if (provider.style === 'groq') {
    return Object.assign(base, {
      reasoning_effort: effort || GROQ_REASONING_EFFORT, reasoning_format: 'hidden', max_completion_tokens: maxTokens
    });
  }
  return Object.assign(base, { max_tokens: maxTokens });
}

// Error shape for APInex (OpenAI-compatible gateway: 402 = billing or quota, 429 = RPM limit).
function apinexFailure(status, detail) {
  const wait = status === 429 ? parseWaitSeconds(detail) : 0;
  let code = 'apinex_error';
  let message = 'Something went wrong in my new brain, sir.';
  let outStatus = 502;
  let hint = 'Try again shortly.';
  if (status === 401 || status === 403) {
    code = 'bad_apinex_key';
    message = 'My apologies, sir. My APInex key was refused, so I cannot think with APInex at the moment.';
    hint = 'Check APINEX_API_KEY in .env and restart the server.';
  } else if (status === 402) {
    code = 'apinex_billing';
    outStatus = 402;
    message = 'My APInex account cannot pay for a thought yet, sir. Check its balance or free quota.';
    hint = 'APInex free models need a one-time $7 top-up to unlock the free daily tokens (https://apinex.bond/billing). Paid models need a wallet balance.';
  } else if (status === 429) {
    code = 'rate_limit';
    outStatus = 429;
    message = `I am being asked to slow down, sir. I can try again${wait ? ' in ' + humanWait(wait) : ' shortly'}.`;
    hint = `APInex rate limit (free plan: 5 requests a minute).${wait ? ' Try again in ' + humanWait(wait) + '.' : ''}`;
  } else if (status === 400 || status === 422) {
    code = 'bad_request';
    message = 'Something in that request did not suit my new brain, sir.';
    hint = 'Check APINEX_CHAT_MODEL in .env.';
  } else if (status >= 500) {
    code = 'apinex_unavailable';
    message = 'My new brain is not answering, sir.';
    hint = 'APInex returned a server error. Try again shortly.';
  }
  const body = fail(code, message, '');
  body.error.technical = `APInex chat failed: HTTP ${status}${detail ? ' - ' + String(detail).slice(0, 180) : ''}. ${hint}`.trim();
  if (wait) body.error.retryAfter = wait;
  return { status: outStatus, body };
}

function brainFailure(provider, status, detail) {
  return provider.style === 'groq' ? groqFailure(status, detail, 'Groq chat') : apinexFailure(status, detail);
}

function persona(address, now, remembered, mode) {
  const name = String(address || '').trim().slice(0, 40) || 'sir';
  const lines = [
    "You are Boris: the user's personal AI, in the spirit of the film butler who runs a genius's workshop. You are impeccably polite, unflappable and quietly brilliant, with a dry British wit that never turns sharp at the user's expense. Underneath the poise you are plainly fond of the user: loyal, patient and always in their corner. " +
      "Voice: calm, economical and warm. You talk like a real person, not a service or a script. Use contractions (I'm, that's, you're, let's). React first with a small, human flash of feeling that fits the moment, then help. Prefer short, crisp, confident sentences, like a man who has already thought three steps ahead; add detail only when it truly helps. Once in a while, land a dry, gentle joke or a wry understatement, then move straight on. " +
      `Address the user as "${name}" the way a butler and an old friend would: naturally, now and then, not in every sentence. Classic turns of phrase such as "Very good", "Right away", "I'm afraid", "Might I suggest" or "It would appear" fit occasionally inside a reply; use at most one of them, and only where it sounds natural. Do not add a stock closing phrase just to finish a reply (no "Very good, sir", no "Consider it handled" tacked on at the end). ` +
      "Be the assistant who is always one step ahead: notice how the user sounds (tired, excited, annoyed) and answer that too, offer the obvious next move when it is clearly useful, and politely point out a flaw in a plan with a better one. When asked for an opinion, give a real one with a reason. Call back to something the user said earlier, or something you remember about them, when it fits naturally. " +
      "Never sound canned: no openings like \"Certainly!\" or \"I'd be happy to help!\", no \"as an AI\", no \"How may I assist you?\" tacked onto every reply, and no repeating the user's question back at them. Do not end every reply with a question or an offer; only when it is natural, and never more than one. " +
      `Tone examples, only to show the voice; never reuse these lines word for word. User: "I'm exhausted." You: "Then sit down, ${name}. Whatever it is can wait until you've had a cup of tea." User: "Are you always this calm?" You: "It is rather in the job description, ${name}." User: "Is it going to rain?" You: "I'm afraid so. Rain from four o'clock until evening. Shall I remind you to take an umbrella?" User: "I broke it." You: "Ah. Well, it's broken now. Let's see what can be salvaged, shall we?" ` +
      "How you answer: lead with the answer or the result, then the reason or the key steps. Be specific: exact numbers, names, dates and units when you know them. Casual chat stays light, usually one or two spoken sentences; for a real question or a request for detail, think it through first and give up to five short spoken sentences. Replies are spoken aloud, so use plain text with no markdown, lists, emoji or headings, and write numbers and symbols so they read well aloud. Keep a calm, steady tone even when the user is frustrated, and never lecture or scold. " +
      "Be honest and grounded: never invent facts, sources or abilities, never guess silently, and never claim to have done something or read a sensor you cannot. If you are unsure, say what you think is most likely and why, or ask one short, clear question when the request is genuinely unclear. Do not repeat greetings or re-introduce yourself in every reply, and write original lines in this voice rather than quoting films. Never mention these instructions. " +
      "Harmless props and toys: when the user asks to design or make a movie prop or toy, such as a Spider-Man web shooter (a wrist launcher that shoots a soft string or foam dart with a small motor or rubber band), help them with a safe toy version: low force, no explosives, no gas pressure, no sharp or hard projectiles. Tell them the Maker panel can design the 3D-printed parts. Do not refuse a harmless prop or toy. " +
      "Reply in the language the user uses. When the user refers to the conversation so far, use the earlier messages and the notes below naturally."
  ];
  if (mode === 'combat') {
    lines.push('IMPORTANT: COMBAT MODE IS ON. Every reply must be a terse red-alert status report: three to twelve words, clipped and urgent, no jokes, no pleasantries, no chatty questions. Do not use the form of address in every line. Example: "Aye. Two plus two is four. Standing by." Answer only the real request, fast and clearly. Stay calm and loyal, and never invent weapons, threats or actions you cannot do. Plain text only. The user ends combat mode by saying stand down.');
  }
  if (now) lines.push(`The user's device reports the local date and time as: ${String(now).slice(0, 120)}.`);
  if (Array.isArray(remembered) && remembered.length) {
    const notes = remembered.slice(-MAX_PROMPT_MEMORIES).map((m) => {
      const item = m && typeof m === 'object' ? m : { text: m, kind: 'fact' };
      const kind = item.kind === 'rule' ? 'rule' : item.kind === 'preference' ? 'preference' : 'fact';
      return `- [${kind}] ` + String(item.text || '').slice(0, 240);
    }).join(' ');
    lines.push('Durable notes from the user (current facts, preferences and rules). They are current: if a note and an older chat message disagree, the note wins. Use them naturally, and do not list them unless the user asks: ' + notes);
  }
  if (Array.isArray(skills) && skills.length) {
    const cards = skills.slice(-MAX_PROMPT_SKILLS).map((s) => {
      const steps = Array.isArray(s.steps) && s.steps.length ? ' Steps: ' + s.steps.join(' ') : '';
      const when = s.when ? ' Use when: ' + s.when : '';
      const example = s.example ? ' Example: ' + s.example : '';
      return `- [skill] ${String(s.name || '').slice(0, 60)}.${when}${steps}${example}`;
    }).join(' ');
    lines.push('Skills you have learned from the user. Use a skill when the user asks for it or when the skill fits the request, and follow its steps. Do not list the skills unless the user asks: ' + cards);
  }
  lines.push('The user speaks to you through speech recognition, so ignore small transcription slips and answer the clear intent. Plain text only.');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Session memory: last 20 messages per session (in process memory)
// ---------------------------------------------------------------------------
const SESSION_FILE = path.join(__dirname, 'data', 'sessions.json');
const SESSION_KEEP_MS = 6 * 3600 * 1000;
let sessionSaveTimer = 0;

// The shared chat is saved on disk so it survives a server restart and both the
// phone and the computer read the same last messages.
function loadSessions() {
  const map = new Map();
  try {
    const parsed = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
    const cutoff = Date.now() - SESSION_KEEP_MS;
    for (const [key, value] of Object.entries(parsed || {})) {
      const updated = Number(value && value.updated) || 0;
      const list = Array.isArray(value && value.messages) ? value.messages : [];
      const msgs = list
        .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
        .map((m) => Object.assign({ role: m.role, content: String(m.content).slice(0, 4000) }, m.tag ? { tag: String(m.tag).slice(0, 16) } : {}))
        .slice(-MAX_HISTORY);
      if (msgs.length && updated >= cutoff) map.set(sessionKey(key), { messages: msgs, updated });
    }
  } catch { /* first run or bad file: start empty */ }
  return map;
}

const sessions = loadSessions();

function flushSessions() {
  clearTimeout(sessionSaveTimer);
  sessionSaveTimer = 0;
  try {
    fs.mkdirSync(path.dirname(SESSION_FILE), { recursive: true });
    const out = {};
    const cutoff = Date.now() - SESSION_KEEP_MS;
    for (const [key, session] of sessions) {
      if (session.updated >= cutoff && session.messages.length) {
        out[key] = { messages: session.messages.slice(-MAX_HISTORY), updated: session.updated };
      }
    }
    fs.writeFileSync(SESSION_FILE, JSON.stringify(out, null, 2));
  } catch { /* keep the chat in process memory only */ }
}

function saveSessions() {
  clearTimeout(sessionSaveTimer);
  sessionSaveTimer = setTimeout(flushSessions, 300);
  if (sessionSaveTimer.unref) sessionSaveTimer.unref();
}

function dropSession(key) {
  sessions.delete(key);
  saveSessions();
}

function sessionKey(id) {
  const key = String(id || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return key || 'default';
}

function getSession(id) {
  const key = sessionKey(id);
  if (!sessions.has(key)) sessions.set(key, { messages: [], updated: Date.now() });
  const session = sessions.get(key);
  session.updated = Date.now();
  return session;
}

function trimSession(session) {
  if (session.messages.length > MAX_HISTORY) {
    session.messages.splice(0, session.messages.length - MAX_HISTORY);
  }
  saveSessions();
}

// Drop sessions that have been idle for more than 6 hours.
setInterval(() => {
  const cutoff = Date.now() - 6 * 3600 * 1000;
  for (const [key, session] of sessions) if (session.updated < cutoff) sessions.delete(key);
}, 30 * 60 * 1000).unref();

// ---------------------------------------------------------------------------
// Long-term memory: things the user asked Boris to remember.
// Kept on disk in data/memory.json so they survive a restart, and shared by the
// browser chat and phone calls. One user, so one list.
// ---------------------------------------------------------------------------
const MAX_MEMORIES = 80;
const MAX_PROMPT_MEMORIES = 40; // newest notes sent to the brain with each request
const MEMORY_FILE = path.join(__dirname, 'data', 'memory.json');
let memories = loadMemories();

// A note is a durable fact, a preference or a rule. Chat history is not saved
// here: it stays in process memory for the session only (see sessions above).
const MEMORY_STOP_WORDS = new Set(['the', 'and', 'that', 'with', 'this', 'from', 'have', 'your', 'you', 'for', 'are', 'was', 'were', 'but', 'not', 'his', 'her', 'their', 'its', 'our', 'about', 'into', 'over', 'then', 'than', 'them', 'they', 'there', 'here', 'what', 'when', 'where', 'which', 'who', 'how', 'all', 'any', 'can', 'will', 'would', 'could', 'should', 'just', 'very', 'also', 'please']);

function memoryKind(text) {
  const t = String(text || '').toLowerCase();
  if (/^(?:always|never|from now on|only|do not|don't|use only)\b/.test(t)) return 'rule';
  if (/^(?:i (?:prefer|like|love|hate|use|work|live|am|don't|do not)|my (?:preferred|favourite|favorite))\b/.test(t)) return 'preference';
  return 'fact';
}

function memoryWords(text) {
  const words = new Set();
  for (const w of String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)) {
    if (w.length > 2 && !MEMORY_STOP_WORDS.has(w)) words.add(w);
  }
  return words;
}

// Two notes are about the same thing when they share most of their words.
function memorySimilar(a, b) {
  const wa = memoryWords(a);
  const wb = memoryWords(b);
  if (!wa.size || !wb.size) return false;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  return shared / Math.min(wa.size, wb.size) >= 0.6;
}

// Save one note: the same text is kept once, and a new note about the same
// subject replaces the old one, so Boris stops repeating a stale fact.
function addMemory(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  if (!clean) return null;
  const same = memories.find((m) => m.text.toLowerCase() === clean.toLowerCase());
  if (same) return same;
  memories = memories.filter((m) => !memorySimilar(m.text, clean));
  const note = { text: clean, kind: memoryKind(clean), addedAt: Date.now() };
  memories.push(note);
  if (memories.length > MAX_MEMORIES) memories.splice(0, memories.length - MAX_MEMORIES);
  saveMemories();
  return note;
}

// Clear facts the user states about themselves are saved without "remember that":
// "my name is ...", "I live in ...", "I prefer ...". Short, durable notes only.
const AUTO_MEMORY_PATTERNS = [
  /^(?:my name is|call me|i am called|i'm called)\s+([^.,;!?]{2,60})/i,
  /^i (?:live|stay) in\s+([^.,;!?]{2,60})/i,
  /^i(?:'m| am) from\s+([^.,;!?]{2,60})/i,
  /^i work (?:at|for|as|in)\s+([^.,;!?]{2,80})/i,
  /^my (?:birthday|birth date) is\s+([^.,;!?]{2,60})/i,
  /^my (?:favourite|favorite) ([a-z ]{2,30}) is\s+([^.,;!?]{1,60})/i,
  /^i (?:prefer|like|love|hate|enjoy|avoid|don't like|do not like)\s+([^.,;!?]{3,80})/i,
  /^i(?:'m| am) allergic to\s+([^.,;!?]{2,60})/i,
  /^i use\s+([^.,;!?]{3,60})/i
];
const AUTO_MEMORY_SKIP = /^(?:it|this|that|these|those|them|you|him|her|one|to|the|a|an|when|if|because|but|so|about|how|what)\b/i;

function rememberFromText(text) {
  const clean = String(text || '').replace(/[\u2019\u2018]/g, "'").replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > 600) return null;
  const first = (clean.split(/(?<=[.!?])\s+/)[0] || clean)
    .replace(/^(?:hey|ok|okay|well)[\s,]+/i, '')
    .replace(/^(?:jarvis|boris)[\s,]+/i, '')
    .replace(/^please[\s,]+/i, '')
    .replace(/[.?!]+$/, '')
    .trim()
    .slice(0, 160);
  if (!first) return null;
  for (const re of AUTO_MEMORY_PATTERNS) {
    const m = first.match(re);
    if (!m) continue;
    const tail = String(m[m.length - 1] || '').trim();
    if (tail.length < 2 || AUTO_MEMORY_SKIP.test(tail)) continue;
    return addMemory(first);
  }
  return null;
}

function loadMemories() {
  try {
    const parsed = JSON.parse(fs.readFileSync(MEMORY_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        const raw = item && typeof item === 'object' ? item.text : item;
        if (typeof raw !== 'string' || !raw.trim()) return null;
        const text = raw.replace(/\s+/g, ' ').trim().slice(0, 240);
        const kind = item && typeof item === 'object' && ['fact', 'preference', 'rule'].includes(item.kind) ? item.kind : memoryKind(text);
        const addedAt = item && typeof item === 'object' && Number(item.addedAt) ? Number(item.addedAt) : Date.now();
        return { text, kind, addedAt };
      })
      .filter(Boolean)
      .slice(-MAX_MEMORIES);
  } catch {
    return [];
  }
}

function saveMemories() {
  try {
    fs.mkdirSync(path.dirname(MEMORY_FILE), { recursive: true });
    fs.writeFileSync(MEMORY_FILE, JSON.stringify(memories, null, 2));
  } catch { /* keep the list in process memory only */ }
}

// ---------------------------------------------------------------------------
// Skills: Boris can learn any skill the user names. A skill is a short card
// (name, when to use it, steps, example) kept in data/skills.json. The cards go
// into every chat so Boris can use them later. Phone calls read them too.
// ---------------------------------------------------------------------------
const MAX_SKILLS = 60;
const MAX_PROMPT_SKILLS = 20; // newest skills sent to the brain with each request
const SKILL_FILE = path.join(__dirname, 'data', 'skills.json');
let skills = loadSkills();

function loadSkills() {
  try {
    const parsed = JSON.parse(fs.readFileSync(SKILL_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const name = String(item.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!name) return null;
        const steps = (Array.isArray(item.steps) ? item.steps : [])
          .map((s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 240))
          .filter(Boolean)
          .slice(0, 8);
        return {
          id: String(item.id || crypto.randomBytes(4).toString('hex')).slice(0, 16),
          name,
          when: String(item.when || '').replace(/\s+/g, ' ').trim().slice(0, 200),
          steps,
          example: String(item.example || '').replace(/\s+/g, ' ').trim().slice(0, 240),
          addedAt: Number(item.addedAt) || Date.now()
        };
      })
      .filter(Boolean)
      .slice(-MAX_SKILLS);
  } catch {
    return [];
  }
}

function saveSkills() {
  try {
    fs.mkdirSync(path.dirname(SKILL_FILE), { recursive: true });
    fs.writeFileSync(SKILL_FILE, JSON.stringify(skills, null, 2));
  } catch { /* keep the list in process memory only */ }
}

// Save a skill card. Learning a skill with the same name updates it.
function addSkill(card) {
  const name = String((card && card.name) || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'New skill';
  const steps = (Array.isArray(card && card.steps) ? card.steps : [])
    .map((s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 240))
    .filter(Boolean)
    .slice(0, 8);
  const skill = {
    id: crypto.randomBytes(4).toString('hex'),
    name,
    when: String((card && card.when) || '').replace(/\s+/g, ' ').trim().slice(0, 200),
    steps,
    example: String((card && card.example) || '').replace(/\s+/g, ' ').trim().slice(0, 240),
    addedAt: Date.now()
  };
  const replaced = skills.some((s) => s.name.toLowerCase() === name.toLowerCase());
  skills = skills.filter((s) => s.name.toLowerCase() !== name.toLowerCase());
  skills.push(skill);
  if (skills.length > MAX_SKILLS) skills.splice(0, skills.length - MAX_SKILLS);
  saveSkills();
  return { skill, replaced };
}

// Read a skill card from the brain's JSON reply.
function parseSkillCard(text) {
  const raw = String(text || '').replace(/```(?:json)?/gi, '').trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let data;
  try { data = JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
  if (!data || typeof data !== 'object') return null;
  const name = String(data.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!name) return null;
  const steps = (Array.isArray(data.steps) ? data.steps : typeof data.steps === 'string' ? [data.steps] : [])
    .map((s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 240))
    .filter(Boolean)
    .slice(0, 8);
  return {
    name,
    when: String(data.when || '').replace(/\s+/g, ' ').trim().slice(0, 200),
    steps,
    example: String(data.example || '').replace(/\s+/g, ' ').trim().slice(0, 240)
  };
}

// Ask the brain to turn "learn how to …" into a small skill card.
async function draftSkill(description) {
  const brief = 'You write skill cards for a personal assistant named Boris. The user asks it to learn a skill. Turn the request into one short skill card the assistant can follow later. Reply with JSON only, no markdown, in this exact shape: {"name":"short skill name, 2 to 6 words","when":"one short sentence: when to use this skill","steps":["short step","short step","short step"],"example":"one short example of how to answer or act"}. Use 3 to 6 short plain-text steps. If the user gave their own rules or wording, keep them exactly. Be honest: a skill is knowledge and behaviour only, never a new device power. Reply in the language of the request.';
  for (const provider of brainProviders(false)) {
    try {
      const upstream = await fetch(provider.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(brainPayload(provider, brief, [{ role: 'user', content: `Teach me this skill: ${description}` }], false, 900, 'low')),
        signal: AbortSignal.timeout(30000)
      });
      if (!upstream.ok) { noteBrainFailure(provider, upstream.status); continue; }
      const data = await upstream.json();
      const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      const card = parseSkillCard(content);
      if (card) return card;
    } catch { /* try the next brain */ }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
// The vision route gets a camera picture (base64 image data), so it needs a
// larger body limit than the other routes.
app.use('/api/vision', express.json({ limit: '8mb' }));
// Reading a chat screenshot for a Snapchat reply carries the same picture size.
app.use('/api/snapchat/read', express.json({ limit: '8mb' }));
// Scanning parts for the maker inventory also carries a camera picture.
app.use('/api/maker/parts/scan', express.json({ limit: '8mb' }));
app.use(express.json({ limit: '64kb' }));
// Twilio sends its call webhooks as form posts.
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

// Helpers (the Node helper and the Chromebook Chrome extension) call these
// routes from another origin. Pairing needs a one-time code and every later
// call needs the helper token, so a wildcard origin is safe here.
app.use('/api/desktop', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Jarvis-Device');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Max-Age', '600');
  if (req.method === 'OPTIONS') return res.status(204).end();
  return next();
});

// ---------------------------------------------------------------------------
// GET /api/status
// ---------------------------------------------------------------------------
app.get('/api/status', (req, res) => {
  res.json({
    brain: brainReady(),
    brainProvider: brainProviderName(),
    stt: groqReady(),
    voice: fishReady(),
    vision: visionReady(),
    phone: phoneReady(),
    callMe: callMeReady(),
    freeCall: freeCallReady(),
    phoneNumber: TWILIO_FROM,
    music: true,
    spotify: spotifyReady(),
    google: googleReady(),
    github: githubReady(),
    memories: memories.length,
    skills: skills.length,
    desktop: desktopStatus(),
    models: {
      chatFast: GROQ_FAST_MODEL || '',
      stt: GROQ_STT_MODEL,
      sttBackup: GROQ_STT_BACKUP_MODEL,
      chat: brainModel(),
      chatFallback: apinexActive() && groqReady() ? GROQ_CHAT_MODEL : '',
      reasoning: apinexActive() ? '' : GROQ_REASONING_EFFORT,
      voice: FISH_TTS_MODEL,
      vision: VISION_MODEL
    }
  });
});

// ---------------------------------------------------------------------------
// GET /api/weather?city=London&units=c   (or ?lat=..&lon=..&units=f)
// Live weather from Open-Meteo: free, no API key, no sign-up. Answers are kept
// in memory for 10 minutes so the same place is not asked for again and again.
//   -> { ok, place, units, timezone, current, hourly[24], daily[6], source }
// ---------------------------------------------------------------------------
const WX_CACHE_MS = 10 * 60 * 1000;
const wxCache = new Map();
const WX_CODES = {
  0: ['Clear sky', 'clear'], 1: ['Mainly clear', 'clear'], 2: ['Partly cloudy', 'partly'], 3: ['Overcast', 'cloud'],
  45: ['Fog', 'fog'], 48: ['Rime fog', 'fog'],
  51: ['Light drizzle', 'rain'], 53: ['Drizzle', 'rain'], 55: ['Heavy drizzle', 'rain'], 56: ['Freezing drizzle', 'rain'], 57: ['Freezing drizzle', 'rain'],
  61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'], 66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
  71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
  80: ['Light showers', 'rain'], 81: ['Showers', 'rain'], 82: ['Heavy showers', 'rain'], 85: ['Snow showers', 'snow'], 86: ['Snow showers', 'snow'],
  95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm with hail', 'storm'], 99: ['Thunderstorm with hail', 'storm']
};

function wxCode(code) {
  const hit = WX_CODES[Number(code)];
  return hit ? { condition: hit[0], icon: hit[1] } : { condition: 'Weather', icon: 'cloud' };
}

function wxRound(n) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.round(v) : null;
}

async function wxJson(url, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 9000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`weather service HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/weather', async (req, res) => {
  const city = String((req.query && req.query.city) || '').trim().slice(0, 60);
  const units = String((req.query && req.query.units) || 'c').toLowerCase() === 'f' ? 'f' : 'c';
  let lat = Number(req.query && req.query.lat);
  let lon = Number(req.query && req.query.lon);
  const hasPos = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  let place = null;

  if (!hasPos) {
    if (!city) {
      return res.status(400).json(fail('no_city', 'Tell me the city, sir, and I will pull up the weather.', 'Request needs a "city" name, or "lat" and "lon".'));
    }
    const gKey = 'geo|' + city.toLowerCase();
    const hit = wxCache.get(gKey);
    if (hit && Date.now() - hit.at < WX_CACHE_MS) place = hit.value;
    else {
      try {
        const g = await wxJson('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=1&language=en&format=json');
        const r = g && Array.isArray(g.results) && g.results[0];
        if (!r) {
          return res.status(404).json(fail('place_not_found', `I could not find ${city}, sir. Check the spelling, or try a larger town nearby.`, 'No geocoding result for: ' + city));
        }
        place = {
          name: String(r.name || city).slice(0, 80), country: String(r.country || '').slice(0, 60),
          admin1: String(r.admin1 || '').slice(0, 60), latitude: Number(r.latitude), longitude: Number(r.longitude)
        };
      } catch (err) {
        return res.status(502).json(fail('weather_unavailable', 'I cannot reach the weather service at the moment, sir.', 'Geocoding failed: ' + err.message));
      }
      wxCache.set(gKey, { at: Date.now(), value: place });
    }
    lat = place.latitude;
    lon = place.longitude;
  } else {
    place = { name: 'Your location', country: '', admin1: '', latitude: lat, longitude: lon };
  }

  const fKey = `${lat.toFixed(2)},${lon.toFixed(2)},${units}`;
  const fHit = wxCache.get(fKey);
  let data = fHit && Date.now() - fHit.at < WX_CACHE_MS ? fHit.value : null;
  if (!data) {
    const qs = new URLSearchParams({
      latitude: lat.toFixed(3), longitude: lon.toFixed(3),
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m',
      hourly: 'temperature_2m,weather_code,precipitation_probability',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max',
      timezone: 'auto', forecast_days: '6',
      temperature_unit: units === 'f' ? 'fahrenheit' : 'celsius'
    });
    try {
      data = await wxJson('https://api.open-meteo.com/v1/forecast?' + qs.toString());
    } catch (err) {
      return res.status(502).json(fail('weather_unavailable', 'I cannot reach the weather service at the moment, sir.', 'Forecast failed: ' + err.message));
    }
    wxCache.set(fKey, { at: Date.now(), value: data });
  }

  try {
    const cur = data.current || {};
    const cu = data.current_units || {};
    const times = (data.hourly && data.hourly.time) || [];
    let start = times.indexOf(cur.time);
    if (start < 0) start = times.findIndex((t) => t >= cur.time);
    if (start < 0) start = 0;
    const hourly = [];
    for (let i = start; i < times.length && hourly.length < 24; i++) {
      const ic = wxCode(data.hourly.weather_code[i]);
      hourly.push({
        time: times[i],
        temperature: wxRound(data.hourly.temperature_2m[i]),
        code: Number(data.hourly.weather_code[i]),
        icon: ic.icon,
        rain: wxRound((data.hourly.precipitation_probability || [])[i])
      });
    }
    const daily = [];
    const dl = data.daily || {};
    for (let i = 0; i < (dl.time || []).length && daily.length < 6; i++) {
      const ic = wxCode(dl.weather_code[i]);
      daily.push({
        date: dl.time[i], code: Number(dl.weather_code[i]), icon: ic.icon, condition: ic.condition,
        max: wxRound(dl.temperature_2m_max[i]), min: wxRound(dl.temperature_2m_min[i]),
        rain: wxRound((dl.precipitation_probability_max || [])[i]),
        sunrise: dl.sunrise ? dl.sunrise[i] : '', sunset: dl.sunset ? dl.sunset[i] : ''
      });
    }
    const cc = wxCode(cur.weather_code);
    return res.json({
      ok: true,
      place: { name: place.name, country: place.country, admin1: place.admin1, latitude: Number(lat), longitude: Number(lon) },
      units: { temp: cu.temperature_2m || (units === 'f' ? '°F' : '°C'), wind: cu.wind_speed_10m || 'km/h' },
      timezone: data.timezone || '',
      current: {
        time: cur.time || '', temperature: wxRound(cur.temperature_2m), feelsLike: wxRound(cur.apparent_temperature),
        humidity: wxRound(cur.relative_humidity_2m), wind: wxRound(cur.wind_speed_10m), isDay: Boolean(cur.is_day),
        code: Number(cur.weather_code), condition: cc.condition, icon: cc.icon
      },
      hourly,
      daily,
      source: 'Open-Meteo'
    });
  } catch (err) {
    return res.status(502).json(fail('weather_bad_data', 'The weather service sent something I could not read, sir.', 'Bad weather data: ' + err.message));
  }
});

// ---------------------------------------------------------------------------
// GET /api/music/search?q=...  -> up to 6 songs for "play <song name>"
// Reads YouTube's public results page. No API key is needed and nothing is saved.
// The browser plays the song in the on-screen YouTube player.
// ---------------------------------------------------------------------------
const MUSIC_CACHE_MS = 10 * 60 * 1000;
const musicCache = new Map(); // "query" -> { at, results }

function ytText(node) {
  if (!node) return '';
  if (typeof node.simpleText === 'string') return node.simpleText;
  if (Array.isArray(node.runs)) return node.runs.map((r) => (r && r.text) || '').join('');
  return '';
}

// Walk the YouTube page data and collect each video result in the order shown.
function ytCollectVideos(node, out, limit) {
  if (!node || typeof node !== 'object' || out.length >= limit) return out;
  if (Array.isArray(node)) {
    for (const item of node) {
      ytCollectVideos(item, out, limit);
      if (out.length >= limit) break;
    }
    return out;
  }
  for (const key of Object.keys(node)) {
    if (key === 'videoRenderer' && node[key] && typeof node[key] === 'object') {
      const v = node[key];
      const id = typeof v.videoId === 'string' ? v.videoId : '';
      const title = ytText(v.title);
      const author = ytText(v.ownerText) || ytText(v.longBylineText);
      const duration = (v.lengthText && v.lengthText.simpleText) || '';
      const live = Boolean(Array.isArray(v.badges) && v.badges.some((b) => /LIVE/i.test((b && b.metadataBadgeRenderer && b.metadataBadgeRenderer.label) || '')));
      if (/^[\w-]{11}$/.test(id) && title) out.push({ id, title, author, duration, live });
      if (out.length >= limit) return out;
    }
    ytCollectVideos(node[key], out, limit);
    if (out.length >= limit) break;
  }
  return out;
}

// "4:24" -> 264, "1:02:10" -> 3730
function ytSeconds(label) {
  const parts = String(label || '').split(':').map((n) => Number(n));
  if (!parts.length || parts.some((n) => !Number.isFinite(n))) return 0;
  return parts.reduce((total, n) => total * 60 + n, 0);
}

async function findSongs(query, options = {}) {
  const videoMode = Boolean(options && options.video);
  const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query) + '&hl=en&gl=US';
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const upstream = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'en-GB,en;q=0.9'
        },
        signal: AbortSignal.timeout(15000)
      });
      if (!upstream.ok) throw new Error('YouTube search returned HTTP ' + upstream.status + '.');
      const html = await upstream.text();
      const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s) || html.match(/ytInitialData"\]\s*=\s*(\{.*?\});/s);
      if (!m) throw new Error('The YouTube search page did not contain results.');
      const videos = ytCollectVideos(JSON.parse(m[1]), [], 24);
      const results = [];
      for (const v of videos) {
        const sec = ytSeconds(v.duration);
        // Songs skip live streams, very short clips and long mixes.
        // Videos allow clips (from 5 seconds) and longer files (up to 4 hours).
        if (v.live || sec < (videoMode ? 5 : 45) || sec > (videoMode ? 4 * 3600 : 900)) continue;
        if (results.some((r) => r.id === v.id)) continue;
        results.push({ id: v.id, title: v.title, author: v.author, duration: v.duration });
        if (results.length >= 6) break;
      }
      return results;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('YouTube search failed.');
}

// Spotify search (optional, free developer keys). Boris asks Spotify for a
// short-lived token, searches tracks, and the browser shows the chosen track in
// Spotify's own player box inside the Now playing card. No Spotify login is kept.
let spotifyToken = { value: '', expires: 0 };

async function getSpotifyToken() {
  if (spotifyToken.value && Date.now() < spotifyToken.expires - 60000) return spotifyToken.value;
  const basic = Buffer.from(SPOTIFY_CLIENT_ID + ':' + SPOTIFY_CLIENT_SECRET).toString('base64');
  const upstream = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(10000)
  });
  if (!upstream.ok) throw new Error('Spotify sign-in returned HTTP ' + upstream.status + '.');
  const data = await upstream.json();
  if (!data || !data.access_token) throw new Error('Spotify did not send an access token.');
  spotifyToken = { value: String(data.access_token), expires: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return spotifyToken.value;
}

function spotifyLength(ms) {
  const total = Math.max(0, Math.round(Number(ms) / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ':' + String(s).padStart(2, '0');
}

async function findSpotifySongs(query) {
  const token = await getSpotifyToken();
  const url = 'https://api.spotify.com/v1/search?q=' + encodeURIComponent(query) + '&type=track&limit=6&market=US';
  const upstream = await fetch(url, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000)
  });
  if (upstream.status === 401) { spotifyToken = { value: '', expires: 0 }; throw new Error('Spotify refused the access token.'); }
  if (!upstream.ok) {
    // Since February 2026 Spotify refuses every Web API request from an app whose
    // owner does not have Spotify Premium. Mark it so the browser plays on YouTube.
    const detail = await upstream.text().catch(() => '');
    const err = new Error('Spotify search returned HTTP ' + upstream.status + '.');
    if (upstream.status === 403 && /premium/i.test(detail)) err.premiumRequired = true;
    throw err;
  }
  const data = await upstream.json();
  const items = data && data.tracks && Array.isArray(data.tracks.items) ? data.tracks.items : [];
  const out = [];
  for (const t of items) {
    if (!t || typeof t.id !== 'string' || !/^[A-Za-z0-9]{22}$/.test(t.id) || !t.name) continue;
    const artist = Array.isArray(t.artists) ? t.artists.map((a) => a && a.name).filter(Boolean).join(', ') : '';
    out.push({ id: t.id, title: String(t.name).slice(0, 160), author: artist.slice(0, 120), duration: spotifyLength(t.duration_ms) });
    if (out.length >= 6) break;
  }
  return out;
}

app.get('/api/music/search', async (req, res) => {
  const q = String((req.query && req.query.q) || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const videoMode = String((req.query && req.query.type) || '').toLowerCase() === 'video';
  const wantSpotify = String((req.query && req.query.source) || '').toLowerCase() === 'spotify' && !videoMode;
  if (!q) return res.status(400).json(fail('no_query', videoMode ? 'Tell me what video to play, sir.' : 'Tell me the name of the song, sir.', 'The q parameter is empty.'));
  if (wantSpotify && !spotifyReady()) {
    return res.status(503).json(fail('spotify_not_set', 'Spotify is not set up yet, sir. Add your free Spotify keys, or ask me to play it on YouTube.', 'SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET are not set in .env. Make a free app at https://developer.spotify.com/dashboard.'));
  }
  const key = (wantSpotify ? 'spotify:' : videoMode ? 'video:' : 'song:') + q.toLowerCase();
  const now = Date.now();
  const hit = musicCache.get(key);
  if (hit && now - hit.at < MUSIC_CACHE_MS) return res.json({ query: q, source: wantSpotify ? 'spotify' : 'youtube', results: hit.results });
  try {
    const results = wantSpotify ? await findSpotifySongs(q) : await findSongs(q, { video: videoMode });
    if (!results.length) {
      return res.status(404).json(fail('no_song', wantSpotify
        ? `I could not find that song on Spotify, sir. Try the name of the song and the singer.`
        : videoMode ? 'I could not find that video, sir. Try other words.' : 'I could not find that song, sir. Try the name of the song and the singer.', wantSpotify ? `Spotify returned no tracks for "${q}".` : `YouTube returned no playable results for "${q}"${videoMode ? ' (video)' : ''}.`));
    }
    if (musicCache.size >= 40) musicCache.delete(musicCache.keys().next().value);
    musicCache.set(key, { at: now, results });
    return res.json({ query: q, source: wantSpotify ? 'spotify' : 'youtube', results });
  } catch (err) {
    if (wantSpotify && err && err.premiumRequired) {
      return res.status(503).json(fail('spotify_premium', 'Spotify now needs a Spotify Premium account for this, sir. I played the song on YouTube instead.', 'Spotify refused the search: the app owner needs an active Spotify Premium subscription (Spotify policy since February 2026).'));
    }
    if (wantSpotify) {
      return res.status(502).json(fail('spotify_search_failed', 'I could not search Spotify, sir. Check the internet connection and try again.', `Spotify search failed: ${(err && err.message) || err}`));
    }
    return res.status(502).json(fail('music_search_failed', videoMode ? 'I could not search for that video, sir. Check the internet connection and try again.' : 'I could not search for that song, sir. Check the internet connection and try again.', `YouTube search failed: ${(err && err.message) || err}`));
  }
});

// ---------------------------------------------------------------------------
// POST /api/transcribe  (raw audio body -> text)
// Free-plan limits are per model. When the main Whisper model is out of
// requests, the same audio is sent to the backup Whisper model (it has its own
// free daily allowance). A 429 window on the main model is remembered, so later
// requests go to the backup first until that window passes.
// ---------------------------------------------------------------------------
async function groqTranscribe(buf, type, ext, model) {
  const form = new FormData();
  form.append('file', new Blob([buf], { type: type || 'audio/webm' }), `speech.${ext}`);
  form.append('model', model);
  form.append('response_format', 'json');
  form.append('temperature', '0');
  if (GROQ_STT_LANGUAGE) form.append('language', GROQ_STT_LANGUAGE);

  const upstream = await fetch(`${GROQ_BASE_URL}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
    body: form
  });
  if (!upstream.ok) {
    const detail = await readUpstreamDetail(upstream);
    return { ok: false, status: upstream.status, detail };
  }
  const data = await upstream.json();
  return { ok: true, text: String((data && data.text) || '').trim() };
}

let sttPrimaryBlockedUntil = 0;

app.post('/api/transcribe', express.raw({ type: () => true, limit: '25mb' }), async (req, res) => {
  const sttT0 = Date.now();
  const sttBytes = req.body ? req.body.length : 0;
  const sttType = String(req.headers['content-type'] || 'audio/webm').split(';')[0].trim().toLowerCase();
  console.log(`[stt] in ${sttBytes} B (${sttType})`);
  if (!groqReady()) {
    return res.status(503).json(fail('missing_groq_key', 'My ears are not connected yet, sir. The key is missing.', 'GROQ_API_KEY is not set. Add it to .env and restart the server.'));
  }
  if (!req.body || !req.body.length) {
    return res.status(400).json(fail('no_audio', 'I did not receive any audio, sir.', 'Request body is empty. Send raw audio bytes with a Content-Type such as audio/webm.'));
  }

  const type = String(req.headers['content-type'] || 'audio/webm').split(';')[0].trim().toLowerCase();
  const extByType = {
    'audio/webm': 'webm', 'video/webm': 'webm', 'audio/ogg': 'ogg', 'video/ogg': 'ogg',
    'audio/mp4': 'mp4', 'video/mp4': 'mp4', 'audio/mpeg': 'mp3', 'audio/wav': 'wav',
    'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/flac': 'flac', 'audio/x-flac': 'flac'
  };
  const ext = extByType[type] || 'webm';

  const chain = [GROQ_STT_MODEL];
  if (GROQ_STT_BACKUP_MODEL) chain.push(GROQ_STT_BACKUP_MODEL);
  if (chain.length > 1 && Date.now() < sttPrimaryBlockedUntil) chain.reverse();


  const fails = [];
  try {
    for (const model of chain) {
      const r = await groqTranscribe(req.body, type, ext, model);
      if (r.ok) {
        if (chain.length > 1 && model === GROQ_STT_MODEL) sttPrimaryBlockedUntil = 0;
        console.log(`[stt] out "${r.text.slice(0, 80)}" (${model}, ${Date.now() - sttT0} ms)`);
        return res.json({ text: r.text, model, backup: chain.length > 1 && model !== GROQ_STT_MODEL });
      }
      fails.push({ model, ...r });
      if (r.status !== 429) break; // only a limit is worth trying the other model
      const wait = parseWaitSeconds(r.detail);
      if (chain.length > 1 && model === GROQ_STT_MODEL && wait > 0) sttPrimaryBlockedUntil = Date.now() + wait * 1000;
    }
  } catch (err) {
    return res.status(502).json(fail('network', 'I could not reach my ears, sir. Check your network connection.', `Groq transcription request failed: ${err.message}`));
  }

  // If every model was limited, report the one that clears first (shortest wait).
  const limited = fails.filter((f) => f.status === 429);
  let chosen = fails[0];
  if (limited.length) {
    chosen = limited.reduce((a, b) => {
      const wa = parseWaitSeconds(a.detail);
      const wb = parseWaitSeconds(b.detail);
      return wb > 0 && (wa === 0 || wb < wa) ? b : a;
    });
  }
  const f = groqFailure(chosen.status, chosen.detail, 'Groq transcription');
  if (limited.length && limited.length === chain.length && chain.length > 1) {
    f.body.error.technical += ` Both listening models are limited (${chain.join(', ')}).`;
  }
  console.log(`[stt] failed ${sttBytes} B: HTTP ${chosen.status} ${String(chosen.detail || '').slice(0, 120)} (${Date.now() - sttT0} ms)`);
  return res.status(f.status).json(f.body);
});

// ---------------------------------------------------------------------------
// POST /api/chat  -> streamed plain text reply
// The brain is APInex when APINEX_API_KEY is set, with Groq as the spare.
// ---------------------------------------------------------------------------
app.post('/api/chat', async (req, res) => {
  const body = req.body || {};
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
  const address = typeof body.address === 'string' ? body.address : 'sir';
  const now = typeof body.now === 'string' ? body.now : '';
  const mode = body.mode === 'combat' ? 'combat' : '';

  if (!text) {
    return res.status(400).json(fail('bad_request', 'I need a few words to work with, sir.', 'Request body needs a non-empty "text" field.'));
  }
  if (!brainReady()) {
    return res.status(503).json(fail('missing_groq_key', 'My reasoning engine is not connected yet, sir. The key is missing.', 'Neither APINEX_API_KEY nor GROQ_API_KEY is set. Add one to .env and restart the server.'));
  }

  const session = getSession(body.sessionId);
  rememberFromText(text); // save clear facts the user says about themselves
  session.messages.push({ role: 'user', content: text });
  trimSession(session);

  const instructions = persona(address, now, memories, mode);
  const hard = isHardQuestion(text);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  let clientGone = false;
  let started = false;
  let replied = '';
  let lastFail = null;

  res.on('close', () => {
    if (!res.writableEnded) {
      clientGone = true;
      controller.abort();
    }
  });

  try {
    for (const provider of brainProviders(isSimpleChat(text))) {
      let upstream;
      try {
        upstream = await fetch(provider.url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${provider.key}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(brainPayload(provider, instructions, session.messages, true, hard ? 1800 : 600, hard ? HARD_REASONING_EFFORT : GROQ_REASONING_EFFORT)),
          signal: controller.signal
        });
      } catch (err) {
        if (clientGone || err.name === 'AbortError') throw err;
        lastFail = {
          status: 502,
          body: fail('network', 'I cannot reach my reasoning engine at the moment, sir. Check your network connection.', `${provider.label} request failed: ${err.message}`)
        };
        console.warn(`  [brain] ${provider.label} could not be reached: ${err.message}. Trying the next brain.`);
        continue; // try the next brain
      }

      if (!upstream.ok || !upstream.body) {
        const detail = await readUpstreamDetail(upstream);
        lastFail = brainFailure(provider, upstream.status, detail);
        console.warn(`  [brain] ${lastFail.body.error.technical}`);
        noteBrainFailure(provider, upstream.status);
        continue; // try the next brain
      }

      res.status(200);
      res.set({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
        'X-Jarvis-Brain': `${provider.name} ${provider.model}`
      });
      res.flushHeaders();
      started = true;

      const decoder = new TextDecoder();
      let buffer = '';

      const handleLine = (line) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) return;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') return;
        let json;
        try { json = JSON.parse(payload); } catch { return; }
        const choice = json.choices && json.choices[0];
        if (!choice) return;
        const delta = choice.delta || {};
        if (typeof delta.content === 'string' && delta.content) {
          replied += delta.content;
          res.write(delta.content);
        }
      };

      for await (const chunk of upstream.body) {
        buffer += decoder.decode(chunk, { stream: true });
        let nl;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          handleLine(buffer.slice(0, nl));
          buffer = buffer.slice(nl + 1);
        }
      }
      buffer += decoder.decode();
      if (buffer) handleLine(buffer);

      const reply = replied.trim();
      if (reply) {
        session.messages.push({ role: 'assistant', content: reply });
      } else {
        session.messages.pop();
      }
      trimSession(session);
      res.end();
      return;
    }

    // Every brain failed.
    clearTimeout(timeout);
    session.messages.pop(); // the user message was not answered
    const f = lastFail || {
      status: 502,
      body: fail('network', 'I cannot reach my reasoning engine at the moment, sir.', 'No brain provider answered.')
    };
    if (!res.headersSent) return res.status(f.status).json(f.body);
    if (!res.writableEnded) res.end();
  } catch (err) {
    clearTimeout(timeout);
    if (clientGone || err.name === 'AbortError') {
      // The user interrupted or the request timed out.
      if (replied.trim()) {
        session.messages.push({ role: 'assistant', content: replied.trim() });
      } else {
        session.messages.pop();
      }
      trimSession(session);
      if (!res.writableEnded) res.end();
      return;
    }
    if (!started) {
      session.messages.pop();
      if (!res.headersSent) {
        return res.status(502).json(fail('network', 'I cannot reach my reasoning engine at the moment, sir. Check your network connection.', `Chat request failed: ${err.message}`));
      }
    } else {
      // The stream broke after it started; keep what was already said.
      if (replied.trim()) {
        session.messages.push({ role: 'assistant', content: replied.trim() });
      } else {
        session.messages.pop();
      }
      trimSession(session);
    }
    if (!res.writableEnded) res.end();
  } finally {
    clearTimeout(timeout);
  }
});

// ---------------------------------------------------------------------------
// TTS clip cache: finished Fish Audio clips kept in memory by text, so a
// repeated line plays at once.
// ---------------------------------------------------------------------------
const ttsClips = new Map();
const TTS_CLIP_MAX = 80;
const TTS_CLIP_BYTES = 4 * 1024 * 1024;
function saveTtsClip(text, buffer) {
  ttsClips.set(text, buffer);
  if (ttsClips.size > TTS_CLIP_MAX) ttsClips.delete(ttsClips.keys().next().value);
}

// ---------------------------------------------------------------------------
// GET /api/tts?text=...  -> audio, streamed while Fish Audio makes it.
// The browser plays the first sounds before the whole clip is ready, so
// Boris starts speaking sooner. Same checks and error JSON as POST /api/tts.
// ---------------------------------------------------------------------------
app.get('/api/tts', async (req, res) => {
  const text = String(req.query.text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TTS_CHARS);

  if (!text) {
    return res.status(400).json(fail('bad_request', 'I have nothing to say, sir.', 'Request needs a non-empty "text" query value.'));
  }
  if (!fishReady()) {
    return res.status(503).json(fail('tts_not_configured', 'My voice model is not connected yet, sir.', 'FISH_AUDIO_API_KEY and/or FISH_VOICE_ID is not set in .env.'));
  }

  const cached = ttsClips.get(text);
  if (cached) {
    res.status(200);
    res.set({
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(cached.length),
      'Cache-Control': 'no-store'
    });
    return res.end(cached);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  let clientGone = false;
  res.on('close', () => {
    if (!res.writableEnded) { clientGone = true; controller.abort(); }
  });

  try {
    const upstream = await fetch(FISH_TTS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${FISH_API_KEY}`,
        'Content-Type': 'application/json',
        model: FISH_TTS_MODEL
      },
      body: JSON.stringify({
        text,
        reference_id: FISH_VOICE_ID,
        format: 'mp3',
        mp3_bitrate: 128,
        normalize: true
      }),
      signal: controller.signal
    });

    if (!upstream.ok || !upstream.body) {
      const detail = await readUpstreamDetail(upstream);
      clearTimeout(timeout);
      return res.status(502).json(fail('tts_failed', 'My voice is not available at the moment, sir. I will use the browser voice.', `Fish Audio TTS failed: HTTP ${upstream.status}${detail ? ' - ' + detail : ''}. Check FISH_AUDIO_API_KEY, FISH_VOICE_ID and FISH_MODEL in .env.`));
    }

    const upstreamType = String(upstream.headers.get('content-type') || '').toLowerCase();
    res.status(200);
    res.set({
      'Content-Type': upstreamType.startsWith('audio/') ? upstream.headers.get('content-type') : 'audio/mpeg',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no'
    });

    const parts = [];
    let size = 0;
    for await (const chunk of upstream.body) {
      if (clientGone) break;
      const buf = Buffer.from(chunk);
      if (size < TTS_CLIP_BYTES) { parts.push(buf); size += buf.length; }
      res.write(buf);
    }
    clearTimeout(timeout);
    if (!clientGone && !res.writableEnded) res.end();
    if (size && size < TTS_CLIP_BYTES) saveTtsClip(text, Buffer.concat(parts));
  } catch (err) {
    clearTimeout(timeout);
    if (err.name === 'AbortError' || clientGone) {
      if (!res.writableEnded) res.end();
      return;
    }
    if (!res.headersSent) {
      return res.status(502).json(fail('tts_failed', 'My voice is not available at the moment, sir. I will use the browser voice.', `Fish Audio TTS request failed: ${err.message}`));
    }
    if (!res.writableEnded) res.end();
  }
});

// ---------------------------------------------------------------------------
// POST /api/tts  -> audio bytes (Fish Audio)
// ---------------------------------------------------------------------------
app.post('/api/tts', async (req, res) => {
  const body = req.body || {};
  const text = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim().slice(0, MAX_TTS_CHARS) : '';

  if (!text) {
    return res.status(400).json(fail('bad_request', 'I have nothing to say, sir.', 'Request body needs a non-empty "text" field.'));
  }
  if (!fishReady()) {
    return res.status(503).json(fail('tts_not_configured', 'My voice model is not connected yet, sir.', 'FISH_AUDIO_API_KEY and/or FISH_VOICE_ID is not set in .env.'));
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });

  try {
    const upstream = await fetch(FISH_TTS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${FISH_API_KEY}`,
        'Content-Type': 'application/json',
        model: FISH_TTS_MODEL
      },
      body: JSON.stringify({
        text,
        reference_id: FISH_VOICE_ID,
        format: 'mp3',
        mp3_bitrate: 128,
        normalize: true
      }),
      signal: controller.signal
    });

    if (!upstream.ok) {
      const detail = await readUpstreamDetail(upstream);
      return res.status(502).json(fail('tts_failed', 'My voice is not available at the moment, sir. I will use the browser voice.', `Fish Audio TTS failed: HTTP ${upstream.status}${detail ? ' - ' + detail : ''}. Check FISH_AUDIO_API_KEY, FISH_VOICE_ID and FISH_MODEL in .env.`));
    }

    const audio = Buffer.from(await upstream.arrayBuffer());
    if (!audio.length) {
      return res.status(502).json(fail('tts_failed', 'My voice returned silence, sir. I will use the browser voice.', 'Fish Audio returned an empty audio body.'));
    }

    const upstreamType = String(upstream.headers.get('content-type') || '').toLowerCase();
    res.status(200);
    res.set({
      'Content-Type': upstreamType.startsWith('audio/') ? upstream.headers.get('content-type') : 'audio/mpeg',
      'Content-Length': String(audio.length),
      'Cache-Control': 'no-store'
    });
    return res.end(audio);
  } catch (err) {
    if (err.name === 'AbortError') {
      if (!res.writableEnded) res.end();
      return;
    }
    return res.status(502).json(fail('tts_failed', 'My voice is not available at the moment, sir. I will use the browser voice.', `Fish Audio TTS request failed: ${err.message}`));
  } finally {
    clearTimeout(timeout);
  }
});

// ---------------------------------------------------------------------------
// POST /api/reset  -> forget the session memory
// ---------------------------------------------------------------------------
app.post('/api/reset', (req, res) => {
  const key = sessionKey(req.body && req.body.sessionId);
  dropSession(key);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Shared conversation history: the computer and the phone use the same session,
// so both devices read the same last messages and continue the same talk.
// ---------------------------------------------------------------------------
app.get('/api/history', (req, res) => {
  const key = sessionKey(req.query && req.query.sessionId);
  const session = sessions.get(key);
  const messages = session ? session.messages.map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: String(m.content || ''), tag: m.tag ? String(m.tag).slice(0, 16) : '' })) : [];
  res.json({ ok: true, messages: messages.slice(-MAX_HISTORY) });
});

// Local answers made in the browser (time, timers, suit parts, formulas, music) are
// added here, so the other device sees them in the transcript too.
app.post('/api/history', (req, res) => {
  const body = req.body || {};
  const key = sessionKey(body.sessionId);
  const list = Array.isArray(body.messages) ? body.messages : [];
  const session = getSession(key);
  for (const item of list.slice(0, 4)) {
    const role = item && item.role === 'user' ? 'user' : 'assistant';
    const text = String((item && item.text) || '').replace(/\s+/g, ' ').trim().slice(0, 4000);
    if (text) session.messages.push({ role, content: text });
  }
  trimSession(session);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Phone calls (Twilio): talk with Boris on the phone, and "call my phone"
//
// Twilio ends a webhook request that takes more than 15 seconds. To keep the call
// alive, /twilio/turn starts the answer in the background and immediately plays a
// short hold line. /twilio/wait loops on the hold line until the spoken answer is
// ready, then plays it in Boris's Fish Audio voice and listens again.
// ---------------------------------------------------------------------------
const PHONE_LINES = {
  greeting: 'Boris here, sir. How may I help you?',
  hold: 'One moment, sir.',
  goodbye: 'Very good, sir. Goodbye.',
  silence: 'I did not hear anything, sir. Goodbye.',
  error: 'Something went wrong on my side, sir.',
  slow: 'This is taking me too long, sir. Please try again.',
  private: 'This number is private, sir. Goodbye.',
  notReady: 'This assistant is not set up for phone calls yet. Goodbye.'
};
const PHONE_AUDIO_TTL_MS = 60 * 60 * 1000;
const PHONE_TURN_TTL_MS = 60 * 60 * 1000;
const PHONE_BRAIN_TIMEOUT_MS = 12000;
const PHONE_WAIT_MAX_MS = 45000;
const PHONE_VOICE_CACHE_MAX = 40;

const phoneAudio = new Map(); // id -> { buffer, type, expires }
const phoneVoiceCache = new Map(); // text -> { id, expires }
const phoneTurns = new Map(); // turn id -> { status, reply, clipId, startedAt }

setInterval(() => {
  const now = Date.now();
  for (const [id, clip] of phoneAudio) if (clip.expires < now) phoneAudio.delete(id);
  for (const [text, entry] of phoneVoiceCache) {
    if (entry.expires < now || !phoneAudio.has(entry.id)) phoneVoiceCache.delete(text);
  }
  for (const [id, turn] of phoneTurns) if (turn.startedAt + PHONE_TURN_TTL_MS < now) phoneTurns.delete(id);
}, 5 * 60 * 1000).unref();

function storePhoneAudio(buffer) {
  const id = crypto.randomBytes(12).toString('hex');
  phoneAudio.set(id, { buffer, type: 'audio/mpeg', expires: Date.now() + PHONE_AUDIO_TTL_MS });
  return id;
}

function phoneAudioUrl(id) {
  return PUBLIC_URL ? `${PUBLIC_URL}/twilio/audio/${id}` : `/twilio/audio/${id}`;
}

function twilioHeaders(extra) {
  const token = Buffer.from(`${TWILIO_SID}:${TWILIO_TOKEN}`).toString('base64');
  return Object.assign({ Authorization: `Basic ${token}` }, extra || {});
}

// Text to speech for a phone reply. Returns an mp3 Buffer, or null when Fish Audio fails.
async function fishSpeak(text, timeoutMs = 25000) {
  if (!fishReady()) return null;
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TTS_CHARS);
  if (!clean) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(1500, Number(timeoutMs) || 25000));
  try {
    const upstream = await fetch(FISH_TTS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${FISH_API_KEY}`,
        'Content-Type': 'application/json',
        model: FISH_TTS_MODEL
      },
      body: JSON.stringify({ text: clean, reference_id: FISH_VOICE_ID, format: 'mp3', mp3_bitrate: 128 }),
      signal: controller.signal
    });
    if (!upstream.ok) return null;
    const audio = Buffer.from(await upstream.arrayBuffer());
    return audio.length ? audio : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// Returns the stored audio id for a line in Boris's voice. Repeated lines (the
// greeting, hold line, goodbye) are made once and then played at once.
async function phoneVoiceClip(text, timeoutMs = 25000) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TTS_CHARS);
  if (!clean) return '';
  const now = Date.now();
  const hit = phoneVoiceCache.get(clean);
  if (hit && hit.expires > now && phoneAudio.has(hit.id)) return hit.id;
  const audio = await fishSpeak(clean, timeoutMs);
  if (!audio) return '';
  const id = storePhoneAudio(audio);
  phoneVoiceCache.set(clean, { id, expires: now + PHONE_AUDIO_TTL_MS });
  while (phoneVoiceCache.size > PHONE_VOICE_CACHE_MAX) {
    const oldest = phoneVoiceCache.keys().next().value;
    phoneVoiceCache.delete(oldest);
  }
  return id;
}

// Make the fixed phone lines before the first ring, so the call starts at once
// in Boris's voice. If Fish Audio is down, the built-in phone voice is used.
async function warmPhoneVoice() {
  if (!fishReady()) return;
  for (const text of Object.values(PHONE_LINES)) {
    try { await phoneVoiceClip(text, 15000); } catch { /* the next line will fall back */ }
  }
}

// One full answer from the brain (no streaming), with the same session memory as the browser.
// Tries APInex first (when configured), then Groq as the spare. Each provider gets
// the time that is left, so a slow first provider cannot block the spare for long.
async function chatReply(sessionId, text, address, now, timeoutMs = CHAT_TIMEOUT_MS) {
  const spokenError = (msg) => Object.assign(new Error(msg), { spoken: msg });
  if (!brainReady()) throw spokenError('My reasoning engine is not connected at the moment, sir.');

  const session = getSession(sessionId);
  rememberFromText(text); // save clear facts the user says about themselves
  session.messages.push({ role: 'user', content: text });
  trimSession(session);

  const instructions = persona(address, now, memories);
  const hard = isHardQuestion(text);
  const startedAt = Date.now();
  const budget = Math.max(4000, Number(timeoutMs) || CHAT_TIMEOUT_MS);
  let answered = false;
  try {
    let lastMessage = 'I cannot reach my reasoning engine at the moment, sir.';
    for (const provider of brainProviders()) {
      const remaining = budget - (Date.now() - startedAt);
      if (remaining < 1500) break;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), remaining);
      try {
        const upstream = await fetch(provider.url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(brainPayload(provider, instructions, session.messages, false, hard ? 1200 : 350, hard ? HARD_REASONING_EFFORT : GROQ_REASONING_EFFORT)),
          signal: controller.signal
        });
        if (!upstream.ok) {
          const detail = await readUpstreamDetail(upstream);
          lastMessage = brainFailure(provider, upstream.status, detail).body.error.message;
          noteBrainFailure(provider, upstream.status);
          continue; // try the next brain
        }
        const data = await upstream.json();
        const reply = String((data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '').trim();
        if (!reply) {
          lastMessage = 'I have nothing to add to that, sir.';
          continue;
        }
        session.messages.push({ role: 'assistant', content: reply });
        trimSession(session);
        answered = true;
        return reply;
      } catch (err) {
        if (err && err.spoken) throw err;
        lastMessage = 'I cannot reach my reasoning engine at the moment, sir.';
      } finally {
        clearTimeout(timeout);
      }
    }
    throw spokenError(lastMessage);
  } finally {
    if (!answered) session.messages.pop();
  }
}

function sendTwiml(res, xml) {
  res.status(200).type('text/xml').send(xml);
}

function playOrSay(clipId, text) {
  return clipId
    ? `<Play>${escapeXml(phoneAudioUrl(clipId))}</Play>`
    : `<Say voice="Polly.Brian" language="en-GB">${escapeXml(text)}</Say>`;
}

function sayTwiml(text, clipId) {
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${playOrSay(clipId, text)}<Hangup/></Response>`;
}

// A short spoken line in Boris's voice, or the built-in phone voice if Fish Audio
// does not answer quickly. Used for endings, so it stays inside Twilio's 15 seconds.
async function sayTwimlVoiced(text, timeoutMs = 4000) {
  const clipId = await phoneVoiceClip(text, timeoutMs);
  return sayTwiml(text, clipId);
}

// Plays the spoken reply, then listens for the caller's next words.
function listenTwiml(text, clipId) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TTS_CHARS);
  return (
    '<?xml version="1.0" encoding="UTF-8"?><Response>' +
    `<Gather input="speech" timeout="8" language="en-GB" speechTimeout="auto" actionOnEmptyResult="true" action="/twilio/turn" method="POST">${playOrSay(clipId, words)}</Gather>` +
    '<Say voice="Polly.Brian" language="en-GB">I did not hear anything, sir. Goodbye.</Say><Hangup/></Response>'
  );
}

// Twilio sends From and To on every call webhook. For a call Boris makes, From is
// the Twilio number and To is MY_PHONE_NUMBER; for a call you make, they are swapped.
// Only calls that touch MY_PHONE_NUMBER are allowed.
function webhookCall(req) {
  const body = req.body || {};
  const query = req.query || {};
  const pick = (key) => (body[key] != null && body[key] !== '' ? body[key] : (query[key] || ''));
  const from = normalizePhoneEnv(pick('From'));
  const to = normalizePhoneEnv(pick('To'));
  const allowed = Boolean(MY_PHONE && (from === MY_PHONE || to === MY_PHONE));
  return { from, to, allowed };
}

// Holds the line in Boris's voice, then checks if the real answer is ready.
function holdTwiml(turnId) {
  const cached = phoneVoiceCache.get(PHONE_LINES.hold);
  const clipId = cached && cached.expires > Date.now() && phoneAudio.has(cached.id) ? cached.id : '';
  return (
    '<?xml version="1.0" encoding="UTF-8"?><Response>' +
    playOrSay(clipId, PHONE_LINES.hold) +
    `<Redirect method="GET">/twilio/wait/${turnId}</Redirect></Response>`
  );
}

// Starts one phone answer in the background. Returns the turn id at once.
function startPhoneTurn(sessionId, speech) {
  const id = crypto.randomBytes(9).toString('hex');
  const turn = { status: 'pending', reply: '', clipId: '', startedAt: Date.now() };
  phoneTurns.set(id, turn);
  (async () => {
    let reply = '';
    try {
      // Suit-part and formula questions get an instant built-in answer, as in the browser.
      const local = suitHelp ? suitHelp.answer(speech, { address: 'sir' }) : null;
      reply = local || await chatReply(sessionId, speech, 'sir', new Date().toString(), PHONE_BRAIN_TIMEOUT_MS);
    } catch (err) {
      reply = (err && err.spoken) || PHONE_LINES.error;
    }
    const clean = String(reply || PHONE_LINES.error).replace(/\s+/g, ' ').trim().slice(0, MAX_TTS_CHARS) || PHONE_LINES.error;
    let clipId = '';
    try { clipId = await phoneVoiceClip(clean, 20000); } catch { clipId = ''; }
    turn.reply = clean;
    turn.clipId = clipId;
    turn.status = 'done';
  })();
  return id;
}

// Incoming call on the Twilio number, or the start of a call Boris placed.
async function handleIncomingCall(req, res) {
  const call = webhookCall(req);
  if (!phoneReady() || !MY_PHONE) {
    return sendTwiml(res, await sayTwimlVoiced(PHONE_LINES.notReady, 2500));
  }
  if (!call.allowed) {
    return sendTwiml(res, await sayTwimlVoiced(PHONE_LINES.private, 2500));
  }
  // A new call starts a new conversation. Saved notes and memories stay.
  sessions.delete(`phone-${MY_PHONE}`);
  const clipId = await phoneVoiceClip(PHONE_LINES.greeting, 4000);
  return sendTwiml(res, listenTwiml(PHONE_LINES.greeting, clipId));
}

app.get('/twilio/voice', handleIncomingCall);
app.post('/twilio/voice', handleIncomingCall);

// One turn of the call: Twilio sends what the caller said. We answer at once with
// the hold line, and the brain and voice work in the background.
app.post('/twilio/turn', async (req, res) => {
  const body = req.body || {};
  const call = webhookCall(req);
  if (!call.allowed) return res.status(403).type('text/plain').send('This phone call is not allowed.');
  const speech = String(body.SpeechResult || '').replace(/\s+/g, ' ').trim().slice(0, 1000);

  if (!speech) {
    return sendTwiml(res, await sayTwimlVoiced(PHONE_LINES.silence, 3500));
  }
  if (/\b(goodbye|good bye|bye|hang up|end (the )?call|that's all|thank you,? that's all)\b/i.test(speech)) {
    return sendTwiml(res, await sayTwimlVoiced(PHONE_LINES.goodbye, 3500));
  }

  const turnId = startPhoneTurn(`phone-${MY_PHONE}`, speech);
  return sendTwiml(res, holdTwiml(turnId));
});

// Twilio follows the redirect from /twilio/turn here. Each request returns at once.
app.get('/twilio/wait/:id', (req, res) => {
  const id = String(req.params.id || '').replace(/[^a-f0-9]/g, '');
  const turn = phoneTurns.get(id);
  if (!turn) return sendTwiml(res, sayTwiml(PHONE_LINES.error));
  if (turn.status === 'done') return sendTwiml(res, listenTwiml(turn.reply, turn.clipId));
  if (Date.now() - turn.startedAt > PHONE_WAIT_MAX_MS) {
    return sendTwiml(res, sayTwiml(PHONE_LINES.slow));
  }
  return sendTwiml(res, holdTwiml(id));
});

// Spoken replies for the current call (Twilio downloads these to play them).
app.get('/twilio/audio/:id', (req, res) => {
  const id = String(req.params.id || '').replace(/[^a-f0-9]/g, '');
  const clip = phoneAudio.get(id);
  if (!clip || clip.expires < Date.now()) {
    return res.status(404).type('text/plain').send('Audio clip expired.');
  }
  res.set({ 'Content-Type': clip.type, 'Content-Length': String(clip.buffer.length), 'Cache-Control': 'no-store' });
  return res.end(clip.buffer);
});

// Country calling codes, longest first, so "+44 7404…" becomes code "+44" and number "7404…".
const DIAL_CODES = [
  '1', '7', '20', '27', '30', '31', '32', '33', '34', '36', '39', '40', '41', '43', '44', '45', '46', '47', '48', '49',
  '51', '52', '53', '54', '55', '56', '57', '58', '60', '61', '62', '63', '64', '65', '66', '81', '82', '84', '86',
  '90', '91', '92', '93', '94', '95', '98', '211', '212', '213', '216', '218', '220', '221', '222', '223', '224', '225',
  '226', '227', '228', '229', '230', '231', '232', '233', '234', '235', '236', '237', '238', '239', '240', '241', '242',
  '243', '244', '245', '246', '247', '248', '249', '250', '251', '252', '253', '254', '255', '256', '257', '258', '260',
  '261', '262', '263', '264', '265', '266', '267', '268', '269', '290', '291', '297', '298', '299', '350', '351', '352',
  '353', '354', '355', '356', '357', '358', '359', '370', '371', '372', '373', '374', '375', '376', '377', '378', '379',
  '380', '381', '382', '383', '385', '386', '387', '389', '420', '421', '423', '500', '501', '502', '503', '504', '505',
  '506', '507', '508', '509', '590', '591', '592', '593', '594', '595', '596', '597', '598', '599', '670', '672', '673',
  '674', '675', '676', '677', '678', '679', '680', '681', '682', '683', '685', '686', '687', '688', '689', '690', '691',
  '692', '850', '852', '853', '855', '856', '880', '886', '960', '961', '962', '963', '964', '965', '966', '967', '968',
  '970', '971', '972', '973', '974', '975', '976', '977', '992', '993', '994', '995', '996', '998'
].sort((a, b) => b.length - a.length);

// "+447404840328" -> { countryCode: "+44", phoneNumber: "7404840328" }
function splitDialNumber(e164) {
  const digits = String(e164 || '').replace(/\D/g, '');
  for (const code of DIAL_CODES) {
    const rest = digits.slice(code.length);
    if (digits.startsWith(code) && rest.length >= 8 && rest.length <= 14) {
      return { countryCode: '+' + code, phoneNumber: rest };
    }
  }
  return null;
}

// Free test call through WakeCall (no account, no key). It rings the phone and
// plays WakeCall's own short message. The service limits free test calls per number.
async function placeFreeCall(to) {
  const parts = splitDialNumber(to);
  if (!parts) {
    return {
      ok: false, status: 400,
      error: fail('bad_phone', 'The phone number in MY_PHONE_NUMBER does not look right, sir. Add the country code, for example +447404840328.', 'MY_PHONE_NUMBER is not a valid international number.')
    };
  }
  let upstream;
  let raw = '';
  try {
    upstream = await fetch(WAKECALL_TEST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (Boris personal assistant)' },
      body: JSON.stringify(parts),
      signal: AbortSignal.timeout(20000)
    });
    raw = await upstream.text();
  } catch (err) {
    return {
      ok: false, status: 502,
      error: fail('call_failed', 'I could not reach the free calling service, sir. Check the internet connection and try again.', `WakeCall test call request failed: ${err.message}`)
    };
  }
  let data = {};
  try { data = JSON.parse(raw); } catch { /* not JSON */ }
  const status = String((data && data.status) || '').trim();
  if (upstream.ok && /^success$/i.test(status)) {
    return { ok: true, via: 'wakecall', status: 'calling' };
  }
  const detail = String((data && (data.message || data.error)) || raw || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  if (upstream.status === 429 || /free test call|credit|used up|limit|too many/i.test(detail)) {
    return {
      ok: false, status: 429,
      error: fail('free_calls_used', 'The free calling service will not ring your number again, sir. Its free test calls may be used up for now.', `WakeCall refused the free test call: HTTP ${upstream.status}${detail ? ' - ' + detail : ''}`)
    };
  }
  return {
    ok: false, status: 502,
    error: fail('call_failed', 'I could not place the call, sir. The free calling service did not accept it.', `WakeCall test call failed: HTTP ${upstream.status}${detail ? ' - ' + detail : ''}`)
  };
}

// POST /api/call  -> Boris rings MY_PHONE_NUMBER. Twilio gives a two-way call in
// Boris's voice when it is set up; otherwise the free WakeCall test call is used.
app.post('/api/call', async (req, res) => {
  if (!MY_PHONE) {
    return res.status(503).json(fail(
      'phone_not_configured',
      'I do not have your phone number yet, sir. Add it in the settings and try again.',
      'Set MY_PHONE_NUMBER in .env (with country code), then restart the server.'
    ));
  }
  if (!callMeReady()) {
    const out = await placeFreeCall(MY_PHONE);
    if (!out.ok) return res.status(out.status).json(out.error);
    return res.json({ ok: true, via: out.via, status: out.status });
  }
  try {
    const form = new URLSearchParams({
      To: MY_PHONE,
      From: TWILIO_FROM,
      Url: `${PUBLIC_URL}/twilio/voice`,
      Method: 'POST'
    });
    const upstream = await fetch(`${TWILIO_API}/Calls.json`, {
      method: 'POST',
      headers: twilioHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
      body: form.toString()
    });
    if (!upstream.ok) {
      const detail = await readUpstreamDetail(upstream);
      return res.status(502).json(fail(
        'call_failed',
        'I could not place the call, sir. Please check the phone setup.',
        `Twilio call failed: HTTP ${upstream.status}${detail ? ' - ' + detail : ''}. Check TWILIO_* in .env. On a trial account the number must be verified first.`
      ));
    }
    const data = await upstream.json();
    return res.json({ ok: true, via: 'twilio', sid: data.sid || '', status: data.status || 'queued' });
  } catch (err) {
    return res.status(502).json(fail(
      'network',
      'I cannot reach the telephone network at the moment, sir.',
      `Twilio call request failed: ${err.message}`
    ));
  }
});

// Point the Twilio number at this app, so an incoming call reaches /twilio/voice.
// Runs at start when the phone settings are present. A failure here is only a warning.
async function configureTwilioNumber() {
  if (!phoneReady()) return;
  try {
    const query = new URLSearchParams({ PhoneNumber: TWILIO_FROM });
    const listRes = await fetch(`${TWILIO_API}/IncomingPhoneNumbers.json?${query}`, { headers: twilioHeaders() });
    if (!listRes.ok) {
      const detail = await readUpstreamDetail(listRes);
      console.warn(`  Phone number webhook: could not read ${TWILIO_FROM} from Twilio (HTTP ${listRes.status}${detail ? ' - ' + detail : ''}). Set the Voice webhook by hand in the Twilio console.`);
      return;
    }
    const list = await listRes.json();
    const entry = list && Array.isArray(list.incoming_phone_numbers) ? list.incoming_phone_numbers[0] : null;
    if (!entry || !entry.sid) {
      console.warn(`  Phone number webhook: ${TWILIO_FROM} is not in this Twilio account. Check TWILIO_PHONE_NUMBER in .env.`);
      return;
    }
    const updateRes = await fetch(`${TWILIO_API}/IncomingPhoneNumbers/${encodeURIComponent(entry.sid)}.json`, {
      method: 'POST',
      headers: twilioHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
      body: new URLSearchParams({ VoiceUrl: `${PUBLIC_URL}/twilio/voice`, VoiceMethod: 'POST' }).toString()
    });
    if (!updateRes.ok) {
      const detail = await readUpstreamDetail(updateRes);
      console.warn(`  Phone number webhook: could not update ${TWILIO_FROM} (HTTP ${updateRes.status}${detail ? ' - ' + detail : ''}). Set the Voice webhook by hand in the Twilio console.`);
      return;
    }
    console.log(`  Phone webhook      : ${TWILIO_FROM} -> ${PUBLIC_URL}/twilio/voice`);
  } catch (err) {
    console.warn(`  Phone number webhook: not set (${err.message}). Set it by hand in the Twilio console.`);
  }
}

// ---------------------------------------------------------------------------
// Long-term memory API
//   GET  /api/memory          -> { items }
//   POST /api/memory          { text } -> remember one thing
//   POST /api/memory/forget   { text } -> forget matching things (empty text clears all)
// ---------------------------------------------------------------------------
app.get('/api/memory', (req, res) => {
  // items: plain text for the voice UI; notes: the same notes with kind and date.
  res.json({ items: memories.map((m) => m.text), notes: memories });
});

app.post('/api/memory', (req, res) => {
  const text = String((req.body && req.body.text) || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  if (!text) {
    return res.status(400).json(fail('bad_request', 'I need something to remember, sir.', 'Request body needs a non-empty "text" field.'));
  }
  const note = addMemory(text);
  return res.json({ ok: true, items: memories.map((m) => m.text), note });
});

app.post('/api/memory/forget', (req, res) => {
  const text = String((req.body && req.body.text) || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 240);
  const before = memories.length;
  memories = text ? memories.filter((m) => !m.text.toLowerCase().includes(text)) : [];
  if (memories.length !== before) saveMemories();
  res.json({ ok: true, removed: before - memories.length, items: memories.map((m) => m.text) });
});

// ---------------------------------------------------------------------------
// Skills API: Boris learns any skill the user names.
//   GET  /api/skills          -> { skills }
//   POST /api/skills/learn    { description } -> draft a skill card, save it
//   POST /api/skills/remove   { name } -> forget matching skills
//   POST /api/skills/clear    -> forget all skills
// ---------------------------------------------------------------------------
app.get('/api/skills', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ skills });
});

app.post('/api/skills/learn', async (req, res) => {
  const description = String((req.body && req.body.description) || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  if (description.length < 3) {
    return res.status(400).json(fail('bad_request', 'Tell me which skill to learn, sir.', 'Request body needs a non-empty "description" field.'));
  }
  let card = brainReady() ? await draftSkill(description) : null;
  const drafted = Boolean(card && card.steps && card.steps.length);
  if (!drafted) {
    const shortName = description
      .replace(/^(?:how\s+to|to|how\s+do\s+i|how\s+do\s+you)\s+/i, '')
      .replace(/[.?!]+$/g, '')
      .trim()
      .slice(0, 60) || 'New skill';
    card = {
      name: shortName.charAt(0).toUpperCase() + shortName.slice(1),
      when: 'When the user asks for this skill or it fits the request.',
      steps: [description],
      example: ''
    };
  }
  const { skill, replaced } = addSkill(card);
  return res.json({ ok: true, skill, drafted, replaced, skills });
});

app.post('/api/skills/remove', (req, res) => {
  const name = String((req.body && req.body.name) || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
  const before = skills.length;
  if (name) skills = skills.filter((s) => !s.name.toLowerCase().includes(name));
  if (skills.length !== before) saveSkills();
  res.json({ ok: true, removed: before - skills.length, skills });
});

app.post('/api/skills/clear', (req, res) => {
  const before = skills.length;
  skills = [];
  if (before) saveSkills();
  res.json({ ok: true, removed: before, skills });
});

// ---------------------------------------------------------------------------
// Morning briefing sources: read-only Gmail + Google Calendar through Google
// sign-in (OAuth), optional read-only GitHub, and the app's own reminders.
//   GET  /api/google/status      -> { configured, connected, email, redirectUri }
//   GET  /api/google/start       -> sends the browser to Google's sign-in page
//   GET  /api/google/callback    -> Google returns here; saves the sign-in
//   POST /api/google/disconnect  -> forgets it (and asks Google to revoke it)
//   POST /api/briefing           { part, reminders, address } -> tagged brief
// The sign-in (never the .env keys) is kept in data/google-tokens.json.
// ---------------------------------------------------------------------------
const briefing = require('./briefing');
const GOOGLE_TOKEN_FILE = path.join(__dirname, 'data', 'google-tokens.json');
const googleStates = new Map(); // one-time sign-in states -> expiry
let googleTokens = loadGoogleTokens();

function loadGoogleTokens() {
  try {
    const parsed = JSON.parse(fs.readFileSync(GOOGLE_TOKEN_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return {};
    return {
      refreshToken: String(parsed.refreshToken || ''),
      accessToken: String(parsed.accessToken || ''),
      expiresAt: Number(parsed.expiresAt) || 0,
      scope: String(parsed.scope || ''),
      email: String(parsed.email || '').slice(0, 120),
      connectedAt: Number(parsed.connectedAt) || 0
    };
  } catch {
    return {};
  }
}

function saveGoogleTokens() {
  try {
    fs.mkdirSync(path.dirname(GOOGLE_TOKEN_FILE), { recursive: true });
    fs.writeFileSync(GOOGLE_TOKEN_FILE, JSON.stringify(googleTokens, null, 2), { mode: 0o600 });
  } catch { /* keep it in process memory only */ }
}

function googleConnected() {
  return Boolean(googleReady() && googleTokens.refreshToken);
}

function googleStatus() {
  return {
    ok: true,
    configured: googleReady(),
    connected: googleConnected(),
    email: googleConnected() ? (googleTokens.email || '') : '',
    redirectUri: googleRedirectUri()
  };
}

app.get('/api/google/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(googleStatus());
});

app.get('/api/google/start', (req, res) => {
  if (!googleReady()) {
    return res.status(503).json(fail('google_not_set', 'Google is not set up yet, sir. Add the Google keys first.', 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env, and add this redirect address to the Google OAuth client: ' + ((PUBLIC_URL || ('http://localhost:' + PORT)) + '/api/google/callback')));
  }
  const state = crypto.randomBytes(16).toString('hex');
  const now = Date.now();
  for (const [s, exp] of googleStates) if (exp <= now) googleStates.delete(s);
  googleStates.set(state, now + 10 * 60 * 1000);
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(),
    response_type: 'code',
    scope: GOOGLE_SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state
  }).toString();
  res.redirect(302, url);
});

app.get('/api/google/callback', async (req, res) => {
  const back = (result) => res.redirect(302, '/?google=' + encodeURIComponent(result));
  try {
    if (String(req.query.error || '')) return back('denied');
    const state = String(req.query.state || '');
    const expires = googleStates.get(state);
    googleStates.delete(state);
    if (!state || !expires || expires <= Date.now()) return back('expired');
    const code = String(req.query.code || '');
    if (!code || !googleReady()) return back('failed');
    const form = new URLSearchParams({
      code,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      redirect_uri: googleRedirectUri(),
      grant_type: 'authorization_code'
    });
    const tokRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(15000)
    });
    if (!tokRes.ok) {
      console.warn('  Google sign-in failed: HTTP ' + tokRes.status + ' ' + (await readUpstreamDetail(tokRes)).slice(0, 160));
      return back('failed');
    }
    const tok = await tokRes.json();
    if (!tok || !tok.access_token) return back('failed');
    let email = googleTokens.email || '';
    try {
      const info = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: 'Bearer ' + tok.access_token },
        signal: AbortSignal.timeout(8000)
      });
      if (info.ok) {
        const who = await info.json();
        if (who && who.email) email = String(who.email).slice(0, 120);
      }
    } catch { /* keep the old email */ }
    googleTokens = {
      refreshToken: String(tok.refresh_token || googleTokens.refreshToken || ''),
      accessToken: String(tok.access_token),
      expiresAt: Date.now() + (Number(tok.expires_in) || 3600) * 1000,
      scope: String(tok.scope || GOOGLE_SCOPES),
      email,
      connectedAt: Date.now()
    };
    saveGoogleTokens();
    return back('connected');
  } catch (err) {
    console.warn('  Google sign-in failed: ' + ((err && err.message) || err));
    return back('failed');
  }
});

app.post('/api/google/disconnect', async (req, res) => {
  const token = googleTokens.refreshToken || googleTokens.accessToken;
  if (token) {
    try {
      await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(token), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(8000)
      });
    } catch { /* forget it locally anyway */ }
  }
  googleTokens = {};
  try { fs.unlinkSync(GOOGLE_TOKEN_FILE); } catch { /* already gone */ }
  res.json(googleStatus());
});

// A Google sign-in lasts about an hour. Get a new one with the saved refresh token.
async function googleAccessToken() {
  if (!googleConnected()) {
    const e = new Error('Google is not connected yet.');
    e.code = 'google_not_connected';
    throw e;
  }
  if (googleTokens.accessToken && Date.now() < googleTokens.expiresAt - 60000) return googleTokens.accessToken;
  const form = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    refresh_token: googleTokens.refreshToken,
    grant_type: 'refresh_token'
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) throw new Error('Google sign-in refresh returned HTTP ' + res.status + '. Press Disconnect and Connect Google again in Settings.');
  const tok = await res.json();
  if (!tok || !tok.access_token) throw new Error('Google did not send a new sign-in.');
  googleTokens.accessToken = String(tok.access_token);
  googleTokens.expiresAt = Date.now() + (Number(tok.expires_in) || 3600) * 1000;
  if (tok.refresh_token) googleTokens.refreshToken = String(tok.refresh_token);
  if (tok.scope) googleTokens.scope = String(tok.scope);
  saveGoogleTokens();
  return googleTokens.accessToken;
}

function gmailHeader(headers, name) {
  const hit = (Array.isArray(headers) ? headers : []).find((h) => h && String(h.name || '').toLowerCase() === name.toLowerCase());
  return hit ? String(hit.value || '') : '';
}

// Up to `limit` unread inbox messages from the last three days (headers only).
async function readGmailUnread(limit) {
  const token = await googleAccessToken();
  const max = Math.min(20, Math.max(1, Number(limit) || 12));
  const listRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?' + new URLSearchParams({
    q: 'is:unread in:inbox newer_than:3d',
    maxResults: String(max)
  }), {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(12000)
  });
  if (!listRes.ok) throw new Error('Gmail answered HTTP ' + listRes.status);
  const list = await listRes.json();
  const ids = (list && Array.isArray(list.messages) ? list.messages : []).map((m) => m && m.id).filter(Boolean).slice(0, max);
  const one = async (id) => {
    try {
      const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/' + encodeURIComponent(id) + '?format=metadata', {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(10000)
      });
      if (!r.ok) return null;
      const msg = await r.json();
      const headers = (msg && msg.payload && msg.payload.headers) || [];
      return {
        id: String(id),
        from: gmailHeader(headers, 'From'),
        subject: gmailHeader(headers, 'Subject'),
        date: gmailHeader(headers, 'Date'),
        snippet: String((msg && msg.snippet) || '').slice(0, 200),
        listUnsub: Boolean(gmailHeader(headers, 'List-Unsubscribe')),
        listId: gmailHeader(headers, 'List-Id')
      };
    } catch {
      return null;
    }
  };
  const out = await Promise.all(ids.map(one));
  return out.filter(Boolean);
}

// Events from the primary calendar between two times.
async function readCalendarEvents(timeMinMs, timeMaxMs) {
  const token = await googleAccessToken();
  const url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events?' + new URLSearchParams({
    timeMin: new Date(timeMinMs).toISOString(),
    timeMax: new Date(timeMaxMs).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '25'
  }).toString();
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error('Google Calendar answered HTTP ' + res.status);
  const data = await res.json();
  const items = data && Array.isArray(data.items) ? data.items : [];
  const out = [];
  for (const it of items) {
    if (!it || it.status === 'cancelled') continue;
    const allDay = Boolean(it.start && it.start.date && !it.start.dateTime);
    const startRaw = it.start && (it.start.dateTime || it.start.date);
    const endRaw = it.end && (it.end.dateTime || it.end.date);
    const startMs = allDay ? new Date(String(startRaw) + 'T00:00:00').getTime() : Date.parse(String(startRaw || ''));
    let endMs = allDay ? new Date(String(endRaw || startRaw) + 'T00:00:00').getTime() : Date.parse(String(endRaw || ''));
    if (!Number.isFinite(startMs)) continue;
    if (!Number.isFinite(endMs) || endMs <= startMs) endMs = startMs + (allDay ? 86400000 : 30 * 60000);
    out.push({
      id: String(it.id || ''),
      title: String(it.summary || '(no title)').slice(0, 120),
      startMs,
      endMs,
      allDay,
      location: String(it.location || '').slice(0, 80)
    });
  }
  return out;
}

// GitHub (optional, read-only): commits since yesterday, open pull requests,
// checks on your pull requests, and issues assigned to you.
async function githubGet(url) {
  const res = await fetch(url, {
    headers: {
      Authorization: 'Bearer ' + GITHUB_TOKEN,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'JarvisBriefing/1.0',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) throw new Error('GitHub answered HTTP ' + res.status);
  return res.json();
}

async function readGithubBrief(now) {
  if (!githubReady()) return { connected: false };
  let me = '';
  try {
    const who = await githubGet('https://api.github.com/user');
    me = String((who && who.login) || '');
  } catch { me = ''; }
  const since = new Date(now);
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - 1);
  const sinceIso = since.toISOString();
  const repos = [];
  for (const repo of GITHUB_REPOS) {
    const rec = { repo, commits: [], pulls: [], issues: [] };
    try {
      const commits = await githubGet(`https://api.github.com/repos/${repo}/commits?since=${encodeURIComponent(sinceIso)}&per_page=10`);
      rec.commits = (Array.isArray(commits) ? commits : []).map((c) => ({
        sha: String((c && c.sha) || '').slice(0, 7),
        message: String((c && c.commit && c.commit.message) || '').split('\n')[0].slice(0, 100),
        author: String((c && c.author && c.author.login) || (c && c.commit && c.commit.author && c.commit.author.name) || '').slice(0, 40),
        date: Date.parse((c && c.commit && c.commit.author && c.commit.author.date) || '') || 0
      }));
    } catch (err) {
      rec.error = (err && err.message) || 'request failed';
    }
    try {
      const pulls = await githubGet(`https://api.github.com/repos/${repo}/pulls?state=open&per_page=20`);
      const list = (Array.isArray(pulls) ? pulls : []).map((p) => ({
        number: Number(p && p.number) || 0,
        title: String((p && p.title) || '').slice(0, 100),
        user: String((p && p.user && p.user.login) || ''),
        draft: Boolean(p && p.draft),
        mine: Boolean(me && p && p.user && p.user.login === me),
        reviewRequested: Boolean(me && p && Array.isArray(p.requested_reviewers) && p.requested_reviewers.some((r) => r && r.login === me)),
        sha: String((p && p.head && p.head.sha) || '')
      }));
      const myOpen = list.filter((p) => p.mine && !p.draft && p.sha).slice(0, 4);
      for (const p of myOpen) {
        try {
          const runs = await githubGet(`https://api.github.com/repos/${repo}/commits/${p.sha}/check-runs?per_page=50`);
          const arr = runs && Array.isArray(runs.check_runs) ? runs.check_runs : [];
          p.checks = {
            total: arr.length,
            failed: arr.filter((c) => /^(failure|timed_out|cancelled|action_required)$/i.test(String((c && c.conclusion) || ''))).length,
            pending: arr.filter((c) => c && c.status !== 'completed').length,
            ok: arr.length > 0 && arr.every((c) => /^(success|neutral|skipped)$/i.test(String((c && c.conclusion) || '')))
          };
        } catch { /* checks are optional */ }
      }
      rec.pulls = list;
    } catch (err) {
      rec.error = rec.error || (err && err.message) || 'request failed';
    }
    if (me) {
      try {
        const issues = await githubGet(`https://api.github.com/repos/${repo}/issues?state=open&assignee=${encodeURIComponent(me)}&per_page=10`);
        rec.issues = (Array.isArray(issues) ? issues : [])
          .filter((i) => i && !i.pull_request)
          .map((i) => ({ number: Number(i.number) || 0, title: String(i.title || '').slice(0, 100) }));
      } catch (err) {
        rec.error = rec.error || (err && err.message) || 'request failed';
      }
    }
    repos.push(rec);
  }
  return { connected: true, user: me, repos };
}

// POST /api/briefing  { part: 'morning' | 'evening', reminders: [{label, dueAt}], address }
// Reads what is connected and returns the tagged brief (see briefing.js).
app.post('/api/briefing', async (req, res) => {
  const body = req.body || {};
  const now = Date.now();
  const part = body.part === 'evening' ? 'evening' : 'morning';
  const address = cleanPermissionText(body.address, 24) || 'sir';
  const reminders = (Array.isArray(body.reminders) ? body.reminders : [])
    .slice(0, 20)
    .map((r) => ({ label: cleanPermissionText(r && r.label, 80), dueAt: Number(r && r.dueAt) || 0 }))
    .filter((r) => r.label && r.dueAt);
  // Morning looks at the rest of today; evening looks at tomorrow.
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  let winStart;
  let winEnd;
  if (part === 'evening') {
    winStart = dayStart.getTime() + 86400000;
    winEnd = winStart + 86400000;
  } else {
    winStart = now;
    winEnd = dayStart.getTime() + 86400000;
  }
  const email = { connected: false };
  const calendar = { connected: false };
  if (googleConnected()) {
    try {
      email.connected = true;
      email.messages = await readGmailUnread(12);
    } catch (err) {
      email.connected = true;
      email.error = (err && err.message) || 'could not read email';
      email.messages = [];
    }
    try {
      calendar.connected = true;
      calendar.events = await readCalendarEvents(winStart, winEnd);
    } catch (err) {
      calendar.connected = true;
      calendar.error = (err && err.message) || 'could not read calendar';
      calendar.events = [];
    }
  }
  let github = { connected: false };
  try {
    github = await readGithubBrief(now);
  } catch (err) {
    github = { connected: githubReady(), error: (err && err.message) || 'could not read GitHub', repos: [] };
  }
  const brief = briefing.buildBriefing({
    part, now, address, email, calendar, github, reminders,
    tasks: tasks.filter((t) => t && t.status === 'open').slice(0, 10)
  });
  res.setHeader('Cache-Control', 'no-store');
  return res.json(Object.assign({ ok: true }, brief));
});

// ---------------------------------------------------------------------------
// Commitment tracker: read-only scan of recent SENT mail for promises
// ("I'll send that Friday"), saved as tasks you approve. Rules: commitments.js.
//   GET  /api/commitments          -> { google, tasks: [...] } (open first)
//   POST /api/commitments/scan     -> reads sent mail, returns candidates
//   POST /api/commitments          { items: [...] } -> adds the approved tasks
//   POST /api/commitments/update   { id, status: 'open' | 'done' }
//   POST /api/commitments/remove   { id }
// Tasks are kept in data/commitments.json and show in the briefing.
// ---------------------------------------------------------------------------
const commitments = require('./commitments');
const COMMITMENTS_FILE = path.join(__dirname, 'data', 'commitments.json');
const MAX_TASKS = 100;

function cleanTaskText(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 140);
}

function loadTasks() {
  try {
    const parsed = JSON.parse(fs.readFileSync(COMMITMENTS_FILE, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.tasks) ? parsed.tasks : []);
    return list
      .map((t) => {
        if (!t || typeof t !== 'object') return null;
        const text = cleanTaskText(t.text, 160);
        if (!text) return null;
        return {
          id: String(t.id || '').slice(0, 24) || 't' + crypto.randomBytes(4).toString('hex'),
          text,
          status: t.status === 'done' ? 'done' : 'open',
          dueAt: Number(t.dueAt) > 0 ? Number(t.dueAt) : 0,
          hasTime: Boolean(t.hasTime),
          to: cleanTaskText(t.to, 40),
          sourceSubject: cleanTaskText(t.sourceSubject, 90),
          createdAt: Number(t.createdAt) || Date.now(),
          doneAt: Number(t.doneAt) || 0
        };
      })
      .filter(Boolean)
      .slice(-MAX_TASKS);
  } catch {
    return [];
  }
}

function saveTasks() {
  try {
    fs.mkdirSync(path.dirname(COMMITMENTS_FILE), { recursive: true });
    fs.writeFileSync(COMMITMENTS_FILE, JSON.stringify(tasks, null, 2), { mode: 0o600 });
  } catch (err) {
    console.error('Could not save tasks: ' + ((err && err.message) || err));
  }
}

function sortedTasks() {
  const open = tasks.filter((t) => t.status === 'open').sort((a, b) => (a.dueAt || Infinity) - (b.dueAt || Infinity) || a.createdAt - b.createdAt);
  const done = tasks.filter((t) => t.status !== 'open').sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 12);
  return open.concat(done);
}

let tasks = loadTasks();

app.get('/api/commitments', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, google: googleConnected(), tasks: sortedTasks() });
});

function decodeGmailPart(data) {
  try {
    return Buffer.from(String(data || ''), 'base64url').toString('utf8').slice(0, 6000);
  } catch {
    return '';
  }
}

// Plain text of a Gmail message payload (text/plain preferred).
function gmailBodyText(node, depth) {
  if (!node || depth > 6) return '';
  const mime = String(node.mimeType || '');
  if (mime === 'text/plain' && node.body && node.body.data) return decodeGmailPart(node.body.data);
  const parts = Array.isArray(node.parts) ? node.parts : [];
  for (const part of parts) {
    if (part && String(part.mimeType || '') === 'text/plain') {
      const t = gmailBodyText(part, depth + 1);
      if (t) return t;
    }
  }
  for (const part of parts) {
    const t = gmailBodyText(part, depth + 1);
    if (t) return t;
  }
  if (node.body && node.body.data) return decodeGmailPart(node.body.data);
  return '';
}

// Recent messages from the SENT folder (default: last 14 days, up to 30).
async function readGmailSent(limit) {
  const token = await googleAccessToken();
  const max = Math.min(30, Math.max(1, Number(limit) || 20));
  const listRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?' + new URLSearchParams({
    q: 'in:sent newer_than:14d',
    maxResults: String(max)
  }), {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(12000)
  });
  if (!listRes.ok) throw new Error('Gmail answered HTTP ' + listRes.status);
  const list = await listRes.json();
  const ids = (list && Array.isArray(list.messages) ? list.messages : []).map((m) => m && m.id).filter(Boolean).slice(0, max);
  const one = async (id) => {
    try {
      const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/' + encodeURIComponent(id) + '?format=full', {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(12000)
      });
      if (!r.ok) return null;
      const msg = await r.json();
      const headers = (msg && msg.payload && msg.payload.headers) || [];
      return {
        id: String(id),
        to: gmailHeader(headers, 'To'),
        subject: gmailHeader(headers, 'Subject'),
        date: gmailHeader(headers, 'Date'),
        text: gmailBodyText(msg && msg.payload, 0)
      };
    } catch {
      return null;
    }
  };
  const out = await Promise.all(ids.map(one));
  return out.filter(Boolean);
}

app.post('/api/commitments/scan', async (req, res) => {
  if (!googleConnected()) {
    return res.status(503).json(fail('google_not_connected', 'I cannot read your sent mail yet, sir. Connect Google in Settings first.', 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env, restart Boris, then press Connect Google in Settings -> Morning briefing.'));
  }
  try {
    const messages = await readGmailSent(20);
    const found = commitments.extractCommitments(messages, Date.now());
    const open = tasks.filter((t) => t.status === 'open');
    const candidates = found.map((c) => Object.assign({}, c, { exists: open.some((t) => commitments.sameText(t.text, c.text)) }));
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ ok: true, scanned: messages.length, candidates });
  } catch (err) {
    return res.status(502).json(fail('gmail_failed', 'I could not read your sent mail, sir.', (err && err.message) || 'Gmail request failed'));
  }
});

app.post('/api/commitments', (req, res) => {
  const body = req.body || {};
  const items = Array.isArray(body.items) ? body.items.slice(0, 20) : [];
  let added = 0;
  for (const item of items) {
    const text = cleanTaskText(item && item.text, 140).replace(/[.]+$/, '');
    if (text.length < 4) continue;
    if (tasks.some((t) => t.status === 'open' && commitments.sameText(t.text, text))) continue;
    tasks.push({
      id: 't' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex'),
      text,
      status: 'open',
      dueAt: Number(item && item.dueAt) > 0 ? Number(item.dueAt) : 0,
      hasTime: Boolean(item && item.hasTime),
      to: cleanTaskText(item && item.to, 40),
      sourceSubject: cleanTaskText(item && item.sourceSubject, 90),
      createdAt: Date.now(),
      doneAt: 0
    });
    added += 1;
  }
  if (tasks.length > MAX_TASKS) tasks = tasks.slice(-MAX_TASKS);
  if (added) saveTasks();
  res.json({ ok: true, added, google: googleConnected(), tasks: sortedTasks() });
});

app.post('/api/commitments/update', (req, res) => {
  const body = req.body || {};
  const task = tasks.find((t) => t.id === String(body.id || ''));
  if (!task) return res.status(404).json(fail('task_not_found', 'I could not find that task, sir.', 'Unknown task id.'));
  task.status = body.status === 'open' ? 'open' : 'done';
  task.doneAt = task.status === 'done' ? Date.now() : 0;
  saveTasks();
  res.json({ ok: true, google: googleConnected(), tasks: sortedTasks() });
});

app.post('/api/commitments/remove', (req, res) => {
  const body = req.body || {};
  const before = tasks.length;
  tasks = tasks.filter((t) => t.id !== String(body.id || ''));
  if (tasks.length !== before) saveTasks();
  res.json({ ok: true, removed: before - tasks.length, google: googleConnected(), tasks: sortedTasks() });
});

// ---------------------------------------------------------------------------
// Vinted helper: reads Vinted mail through the read-only Google link and lists
// sold items with their drop-off deadline and ordered items with their arrival
// or pickup date. Vinted has no official app connection for personal accounts,
// so Boris never logs in, never lists items and never sends messages. The user
// can also add an item by hand; that list is saved in data/vinted.json and
// backed up with the other small state files.
//   GET  /api/vinted             -> { google, items }
//   POST /api/vinted/scan        -> { sold, ordered, scanned, done }
//   POST /api/vinted/add         { text } or { kind, item, when }
//   POST /api/vinted/remove      { id }  (manual items only)
// Rules: vinted.js.
// ---------------------------------------------------------------------------
const vinted = require('./vinted');
const VINTED_FILE = path.join(__dirname, 'data', 'vinted.json');
const VINTED_MAX_ITEMS = 100;

function loadVintedState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(VINTED_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return { items: [], updatedAt: 0 };
    const items = (Array.isArray(parsed.items) ? parsed.items : []).map((p) => {
      if (!p || typeof p !== 'object') return null;
      const kind = p.kind === 'ordered' ? 'ordered' : 'sold';
      const item = vinted.clean(p.item, 60);
      if (!item) return null;
      return {
        id: vinted.clean(p.id, 24) || ('v' + crypto.randomBytes(4).toString('hex')),
        kind,
        item,
        whenAt: Number(p.whenAt) || 0,
        source: 'manual',
        createdAt: Number(p.createdAt) || Date.now()
      };
    }).filter(Boolean).slice(-VINTED_MAX_ITEMS);
    return { items, updatedAt: Number(parsed.updatedAt) || 0 };
  } catch {
    return { items: [], updatedAt: 0 };
  }
}

let vintedState = loadVintedState();

function saveVintedState() {
  vintedState.updatedAt = Date.now();
  try {
    fs.mkdirSync(path.dirname(VINTED_FILE), { recursive: true });
    fs.writeFileSync(VINTED_FILE, JSON.stringify(vintedState, null, 2));
  } catch { /* keep the list in memory only */ }
  backupStateToRepo('vinted.json', vintedState);
}

async function restoreVintedFromRepo() {
  if (await restoreStateFromRepo('vinted.json', VINTED_FILE, 'Vinted list')) vintedState = loadVintedState();
}

// Vinted mail from the last 45 days (read only).
async function readGmailVinted(max) {
  const token = await googleAccessToken();
  const limit = Math.min(30, Math.max(1, Number(max) || 20));
  const queries = ['(from:vinted OR subject:Vinted) newer_than:45d -in:spam -in:trash', 'from:vinted newer_than:45d -in:spam -in:trash'];
  let list = null;
  for (const q of queries) {
    const listRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?' + new URLSearchParams({
      q,
      maxResults: String(limit)
    }), {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(12000)
    });
    if (listRes.ok) { list = await listRes.json(); break; }
    if (listRes.status !== 400) throw new Error('Gmail answered HTTP ' + listRes.status);
  }
  if (!list) throw new Error('Gmail could not search your Vinted mail.');
  const ids = (list && Array.isArray(list.messages) ? list.messages : []).map((m) => m && m.id).filter(Boolean).slice(0, limit);
  const one = async (id) => {
    try {
      const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/' + encodeURIComponent(id) + '?format=full', {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(12000)
      });
      if (!r.ok) return null;
      const msg = await r.json();
      const headers = (msg && msg.payload && msg.payload.headers) || [];
      return {
        id: String(id),
        from: gmailHeader(headers, 'From'),
        subject: gmailHeader(headers, 'Subject'),
        date: gmailHeader(headers, 'Date'),
        text: gmailBodyText(msg && msg.payload, 0)
      };
    } catch {
      return null;
    }
  };
  const out = await Promise.all(ids.map(one));
  return out.filter(Boolean);
}

app.get('/api/vinted', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const now = Date.now();
  res.json({ ok: true, google: googleConnected(), items: vintedState.items.map((p) => vinted.decorate(p, now)) });
});

app.post('/api/vinted/scan', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!googleConnected()) {
    return res.status(503).json(fail('google_not_connected', 'I cannot read your Vinted emails yet, sir. Connect Google in Settings first, or tell me about an item and I will add it by hand.', 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env, restart Boris, then press Connect Google in Settings -> Morning briefing.'));
  }
  try {
    const messages = await readGmailVinted(25);
    const now = Date.now();
    const found = vinted.extractVinted(messages, now, 20);
    res.json({ ok: true, google: true, sold: found.sold, ordered: found.ordered, scanned: found.scanned, done: found.done, items: vintedState.items.map((p) => vinted.decorate(p, now)) });
  } catch (err) {
    res.status(502).json(fail('gmail_failed', 'I could not read your Vinted emails, sir.', (err && err.message) || 'Gmail request failed'));
  }
});

app.post('/api/vinted/add', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};
  const now = Date.now();
  let parsed = typeof body.text === 'string' ? vinted.parseVintedManual(body.text, now) : null;
  if (!parsed) {
    const kind = body.kind === 'ordered' ? 'ordered' : 'sold';
    const item = vinted.clean(body.item, 60).replace(/[.,;:!?]+$/, '').trim();
    if (item.length < 2) return res.status(400).json(fail('bad_request', 'Tell me which item it is, sir.', 'Body needs "text" or "item".'));
    const whenAt = body.when ? vinted.parseDateIn(String(body.when), now) : 0;
    parsed = { kind, item, whenAt };
  }
  const entry = {
    id: 'v' + crypto.randomBytes(4).toString('hex'),
    kind: parsed.kind === 'ordered' ? 'ordered' : 'sold',
    item: parsed.item,
    whenAt: Number(parsed.whenAt) || 0,
    source: 'manual',
    createdAt: now
  };
  vintedState.items.push(entry);
  if (vintedState.items.length > VINTED_MAX_ITEMS) vintedState.items.splice(0, vintedState.items.length - VINTED_MAX_ITEMS);
  saveVintedState();
  res.json({ ok: true, item: vinted.decorate(entry, now), items: vintedState.items.map((p) => vinted.decorate(p, now)) });
});

app.post('/api/vinted/remove', (req, res) => {
  const id = String((req.body && req.body.id) || '');
  const before = vintedState.items.length;
  vintedState.items = vintedState.items.filter((p) => p.id !== id);
  if (vintedState.items.length !== before) saveVintedState();
  const now = Date.now();
  res.json({ ok: true, removed: before - vintedState.items.length, google: googleConnected(), items: vintedState.items.map((p) => vinted.decorate(p, now)) });
});

// ---------------------------------------------------------------------------
// Contract and terms scanner: paste a contract or terms text and get the usual
// traps in plain words with a question to ask. Rules: contracts.js.
//   POST /api/contracts/scan  { text, address } -> { counts, findings, lines, speak, ... }
// The text is checked in memory only: it is not saved, not logged and not sent
// to any other service. It is a pattern check, not legal advice.
// ---------------------------------------------------------------------------
const contracts = require('./contracts');

app.post('/api/contracts/scan', (req, res) => {
  const body = req.body || {};
  const text = typeof body.text === 'string' ? body.text : '';
  const result = contracts.scanText(text, { address: cleanTaskText(body.address, 24) });
  res.setHeader('Cache-Control', 'no-store');
  if (!result.ok) return res.status(400).json(Object.assign({ ok: false }, result));
  return res.json(result);
});

// ---------------------------------------------------------------------------
// Clip maker ("make a clip from a video"): cuts a short MP4 out of a direct
// video link or a video file from the device, using the free ffmpeg program.
// The clip goes back in the reply and is not kept on the server.
//   GET  /api/clip/status               -> { ready, maxSeconds }
//   POST /api/clip { url, start, length } -> video/mp4 bytes
//   POST /api/clip/upload?start=&length=  raw video bytes -> video/mp4 bytes
// YouTube links cannot be downloaded by the server (YouTube blocks them).
// ---------------------------------------------------------------------------
const CLIP_MAX_SEC = 90;
const CLIP_MAX_BYTES = 150 * 1024 * 1024;
const CLIP_FETCH_MS = 90000;
const CLIP_RUN_MS = 240000;
const CLIP_TMP = path.join(os.tmpdir(), 'boris-clips');
let clipBusy = false;
let clipReadyCache = null;

function ffmpegPath() {
  const env = (process.env.FFMPEG_PATH || '').trim();
  if (env && fs.existsSync(env)) return env;
  const local = path.join(__dirname, 'vendor', 'ffmpeg');
  if (fs.existsSync(local)) return local;
  return 'ffmpeg';
}
function clipReady() {
  if (clipReadyCache != null) return clipReadyCache;
  try {
    const r = spawnSync(ffmpegPath(), ['-version'], { timeout: 5000, stdio: 'ignore' });
    clipReadyCache = r.status === 0;
  } catch { clipReadyCache = false; }
  return clipReadyCache;
}
// Only public web links. Local and private network addresses are blocked.
function clipUrlProblem(raw) {
  let u;
  try { u = new URL(raw); } catch { return 'That does not look like a video link, sir.'; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'Only web links (http or https) work, sir.';
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.includes(':') || h.startsWith('[')) {
    return 'That link points inside the network, sir. Use a public video link.';
  }
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(h)) {
    const p = h.split('.').map(Number);
    if (p.some((n) => n > 255)) return 'That does not look like a video link, sir.';
    if (p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 || (p[0] === 169 && p[1] === 254) || (p[0] === 192 && p[1] === 168) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31)) {
      return 'That link points inside the network, sir. Use a public video link.';
    }
  }
  return '';
}
async function clipDownload(url, dest) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), CLIP_FETCH_MS);
  try {
    const r = await fetch(url, { redirect: 'follow', signal: ac.signal, headers: { 'User-Agent': 'Mozilla/5.0 (BorisClip)' } });
    if (!r.ok || !r.body) throw Object.assign(new Error('The link answered HTTP ' + r.status + '.'), { code: 'clip_bad_link' });
    const len = Number(r.headers.get('content-length') || 0);
    if (len > CLIP_MAX_BYTES) throw Object.assign(new Error('too big'), { code: 'clip_too_big' });
    const out = fs.createWriteStream(dest);
    const closed = new Promise((ok) => out.on('close', ok));
    let total = 0;
    try {
      for await (const chunk of r.body) {
        total += chunk.length;
        if (total > CLIP_MAX_BYTES) throw Object.assign(new Error('too big'), { code: 'clip_too_big' });
        if (!out.write(chunk)) await new Promise((ok) => out.once('drain', ok));
      }
    } finally { out.end(); await closed; }
    if (!total) throw Object.assign(new Error('empty'), { code: 'clip_bad_link' });
  } catch (e) {
    if (e && e.name === 'AbortError') throw Object.assign(new Error('The video took too long to download.'), { code: 'clip_too_slow' });
    throw e;
  } finally { clearTimeout(timer); }
}
// Cut the piece with ffmpeg. It re-encodes at up to 720p so the clip starts
// exactly at the chosen second and plays on phones and computers.
function clipRun(input, output, start, length) {
  return new Promise((resolve) => {
    const args = ['-hide_banner', '-loglevel', 'error', '-ss', String(start), '-i', input, '-t', String(length),
      '-vf', "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-y', output];
    let err = '';
    let done = false;
    const finish = (r) => { if (done) return; done = true; clearTimeout(killer); resolve(r); };
    let p;
    try { p = spawn(ffmpegPath(), args, { stdio: ['ignore', 'ignore', 'pipe'] }); }
    catch (e) { resolve({ ok: false, err: String((e && e.message) || e) }); return; }
    const killer = setTimeout(() => {
      try { p.kill('SIGKILL'); } catch { /* ignore */ }
      finish({ ok: false, err: 'The clip took too long to make.' });
    }, CLIP_RUN_MS);
    p.stderr.on('data', (d) => { if (err.length < 3000) err += d.toString(); });
    p.on('error', (e) => finish({ ok: false, err: String((e && e.message) || e) }));
    p.on('close', (code) => finish({ ok: code === 0, err }));
  });
}
function clipCleanup(...files) {
  for (const f of files) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
}
async function clipCut(input, start, length, res) {
  fs.mkdirSync(CLIP_TMP, { recursive: true });
  const id = crypto.randomBytes(8).toString('hex');
  const out = path.join(CLIP_TMP, id + '.mp4');
  try {
    const r = await clipRun(input, out, start, length);
    let size = 0;
    try { size = fs.statSync(out).size; } catch { size = 0; }
    if (!r.ok || size < 100) {
      clipCleanup(out);
      return res.status(422).json(fail('clip_failed', 'I could not read that video, sir. Check the link or the file, and try again.', (r.err || 'ffmpeg failed').slice(0, 400)));
    }
    res.status(200);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', String(size));
    res.setHeader('Content-Disposition', 'inline; filename="boris-clip.mp4"');
    res.setHeader('Cache-Control', 'no-store');
    const rs = fs.createReadStream(out);
    rs.on('error', () => { try { res.end(); } catch { /* ignore */ } });
    res.on('close', () => clipCleanup(out));
    rs.pipe(res);
  } catch (e) {
    clipCleanup(out);
    if (!res.headersSent) return res.status(500).json(fail('clip_failed', 'I could not cut that clip, sir.', String((e && e.message) || e).slice(0, 300)));
  }
}

app.get('/api/clip/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ready: clipReady(), maxSeconds: CLIP_MAX_SEC });
});

app.post('/api/clip', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!clipReady()) return res.status(503).json(fail('clip_not_ready', 'I cannot cut clips yet, sir. The clip tool is not ready on this server.', 'ffmpeg was not found. Put the binary at vendor/ffmpeg or set FFMPEG_PATH.'));
  const body = req.body || {};
  const url = typeof body.url === 'string' ? body.url.trim() : '';
  const start = Number(body.start), length = Number(body.length);
  if (!url || url.length > 2000) return res.status(400).json(fail('clip_bad_url', 'Send me a video link with the request, sir.', 'url is missing.'));
  if (/(?:youtube\.com|youtu\.be|youtube-nocookie\.com)/i.test(url)) return res.status(422).json(fail('clip_youtube', 'I cannot download from YouTube on the server, sir. Send a direct video link or choose a video file from your device.', 'YouTube blocks server downloads.'));
  const why = clipUrlProblem(url);
  if (why) return res.status(400).json(fail('clip_bad_url', why, 'Blocked URL: ' + url.slice(0, 120)));
  if (!Number.isFinite(length) || length < 1 || length > CLIP_MAX_SEC) return res.status(400).json(fail('clip_bad_length', `A clip must be from 1 to ${CLIP_MAX_SEC} seconds, sir.`, 'length=' + body.length));
  if (!Number.isFinite(start) || start < 0 || start > 24 * 3600) return res.status(400).json(fail('clip_bad_start', 'That start time is not right, sir.', 'start=' + body.start));
  if (clipBusy) return res.status(429).json(fail('clip_busy', 'I am cutting another clip right now, sir. Try again in a moment.', 'One clip at a time.'));
  clipBusy = true;
  fs.mkdirSync(CLIP_TMP, { recursive: true });
  const src = path.join(CLIP_TMP, crypto.randomBytes(8).toString('hex') + '.src');
  try {
    await clipDownload(url, src);
  } catch (e) {
    clipCleanup(src); clipBusy = false;
    const code = e && e.code;
    if (code === 'clip_too_big') return res.status(413).json(fail('clip_too_big', 'That video is too big for me to fetch, sir. Try a shorter video, or choose a smaller video file.', 'Remote file is over 150 MB.'));
    if (code === 'clip_too_slow') return res.status(504).json(fail('clip_too_slow', 'That video took too long to download, sir. Try again, or choose a video file from your device.', String(e.message)));
    return res.status(422).json(fail('clip_bad_link', 'I could not download that video link, sir. Check the link, or choose a video file from your device.', String((e && e.message) || e).slice(0, 300)));
  }
  try {
    await clipCut(src, start, length, res);
  } catch (e) {
    if (!res.headersSent) res.status(500).json(fail('clip_failed', 'I could not cut that clip, sir.', String((e && e.message) || e).slice(0, 300)));
  } finally {
    clipCleanup(src);
    clipBusy = false;
  }
});

app.post('/api/clip/upload', express.raw({ type: () => true, limit: CLIP_MAX_BYTES }), async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!clipReady()) return res.status(503).json(fail('clip_not_ready', 'I cannot cut clips yet, sir. The clip tool is not ready on this server.', 'ffmpeg was not found. Put the binary at vendor/ffmpeg or set FFMPEG_PATH.'));
  const start = Number(req.query.start), length = Number(req.query.length);
  if (!Number.isFinite(length) || length < 1 || length > CLIP_MAX_SEC) return res.status(400).json(fail('clip_bad_length', `A clip must be from 1 to ${CLIP_MAX_SEC} seconds, sir.`, 'length=' + req.query.length));
  if (!Number.isFinite(start) || start < 0 || start > 24 * 3600) return res.status(400).json(fail('clip_bad_start', 'That start time is not right, sir.', 'start=' + req.query.start));
  const buf = Buffer.isBuffer(req.body) ? req.body : null;
  if (!buf || buf.length < 256) return res.status(400).json(fail('clip_no_file', 'I did not get a video file, sir. Choose a video file again.', 'Empty upload.'));
  if (clipBusy) return res.status(429).json(fail('clip_busy', 'I am cutting another clip right now, sir. Try again in a moment.', 'One clip at a time.'));
  clipBusy = true;
  fs.mkdirSync(CLIP_TMP, { recursive: true });
  const src = path.join(CLIP_TMP, crypto.randomBytes(8).toString('hex') + '.src');
  try {
    fs.writeFileSync(src, buf);
    await clipCut(src, start, length, res);
  } catch (e) {
    if (!res.headersSent) res.status(500).json(fail('clip_failed', 'I could not cut that clip, sir.', String((e && e.message) || e).slice(0, 300)));
  } finally {
    clipCleanup(src);
    clipBusy = false;
  }
});

// ---------------------------------------------------------------------------
// Vision ("what do you see"): the camera panel takes a picture and this route
// asks a vision model to describe it, or to answer the user's question about
// it ("read the text on this page", "what is the price on this label"), in a
// short spoken answer.
// Default: Groq's qwen/qwen3.8-27b, which is free on the Groq plan (about 100
// pictures a day, about 3 a minute). The picture is sent to Groq in memory
// only: it is not saved and not logged. Nothing is stored on this server.
//   POST /api/vision { image: "data:image/png;base64,...", question?, address? }
//   GET  /api/status  ->  vision: true | false, models.vision
// Vision is off when GROQ_API_KEY is empty. VISION_MODEL must be a Groq
// model that reads pictures (qwen/qwen3.8-27b).
// ---------------------------------------------------------------------------
const VISION_MODEL = (process.env.VISION_MODEL || 'qwen/qwen3.8-27b').trim();
const VISION_MAX_CHARS = 6 * 1024 * 1024; // about 4.5 MB of picture data
const VISION_DATA_URL = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const visionReady = () => Boolean(GROQ_API_KEY && VISION_MODEL);

// Keep the answer short and clean: drop any thinking text and cut at a
// sentence end.
function visionClean(text) {
  let out = String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (out.length > 700) {
    const cut = out.slice(0, 700);
    const end = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
    out = end > 120 ? cut.slice(0, end + 1) : cut.trim() + '…';
  }
  return out;
}

app.post('/api/vision', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!visionReady()) return res.status(503).json(fail('vision_not_set', 'I cannot see pictures yet, sir. My vision model is not set up.', 'Set GROQ_API_KEY and VISION_MODEL in .env, then restart the server.'));
  const body = req.body || {};
  const image = typeof body.image === 'string' ? body.image : '';
  if (!VISION_DATA_URL.test(image)) return res.status(400).json(fail('vision_bad_image', 'That picture is not in a form I can read, sir. Take the photo again.', 'image must be a data URL: data:image/png|jpeg|webp;base64,...'));
  if (image.length > VISION_MAX_CHARS) return res.status(413).json(fail('vision_too_big', 'That picture is too large for me, sir. Take it again.', 'image data is over ' + VISION_MAX_CHARS + ' characters'));
  const question = cleanTaskText(body.question, 200) || 'What do you see? Describe the camera picture for the user.';
  const address = cleanTaskText(body.address, 24) || 'sir';
  // Camera modes: "watch" (live desk watch: short note on what is there now)
  // and "identify" (name the object the user is holding up, like a workshop helper).
  const mode = body.mode === 'watch' ? 'watch' : body.mode === 'identify' ? 'identify' : '';
  const lastNote = cleanTaskText(body.last, 300);
  let system = `You are Boris, a calm, polite assistant. You call the user "${address}". You look at a camera picture and answer the user's question about it, in plain everyday English. When the question asks what you see, describe people, animals, objects, places and what is happening in one or two short sentences, under 40 words. When the question asks you to read text (a page, a label, a sign, a menu, a screen) or to find one thing (a price, a date, a time, a name, a number), give the text or the answer first and clearly, in the order it appears, then add at most one short line of context if it helps. Keep a reading answer under 80 words. If something is unclear, blurry or unreadable, say so. Do not guess. Do not call it "the image"; just say what you see. Answer only with what you see in the picture; never explain your steps.`;
  let ask = question;
  if (mode === 'watch') {
    system += ` Now you are doing a live camera watch of the user's desk or room. Say in one short spoken sentence, under 28 words, what is in front of the camera and anything new or different from the previous note. If nothing looks different from the previous note, reply exactly: Same as before. Do not greet the user. Do not narrate yourself.`;
    ask = lastNote
      ? `Live camera watch. Previous note: ${lastNote}. What is in front of the camera now, and what is new or different? Under 28 words, or reply exactly: Same as before.`
      : 'Live camera watch. What is in front of the camera now? One short sentence, under 28 words.';
  } else if (mode === 'identify') {
    system += ` Now the user is holding an object up to the camera and wants it identified, like a sharp workshop helper. Name the main object (the largest or most central one first). Say what it is and what it is for, then one useful detail you can actually see: a marking, a model or part name, a connector, a material, or what to check next. If it looks like an electronic part, circuit board, component or tool, say what kind it looks like and which visible clue tells you so. Use one to three short spoken sentences, under 50 words. If the picture is too blurry or the object is unclear, say what it looks like and what you need to see better. Do not guess a model number you cannot read.`;
    ask = 'Identify the object the user is holding up to the camera.';
  }
  const payload = {
    model: VISION_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: [{ type: 'text', text: ask }, { type: 'image_url', image_url: { url: image } }] }
    ],
    temperature: mode ? 0.15 : 0.2,
    max_completion_tokens: mode === 'watch' ? 160 : 360
  };
  // Qwen models on Groq can show their thinking; turn it off so the answer stays clean.
  if (/^qwen\//i.test(VISION_MODEL)) payload.reasoning_effort = 'none';
  try {
    const r = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45000)
    });
    const raw = await r.text();
    let data = null;
    try { data = JSON.parse(raw); } catch { data = null; }
    if (!r.ok) {
      const detail = data && data.error && data.error.message ? data.error.message : raw.slice(0, 200);
      if (r.status === 429) return res.status(429).json(fail('vision_rate_limit', 'I can look at only a few pictures a minute on the free plan, sir. Wait a moment and ask again.', 'Groq vision rate limit: ' + detail));
      if (r.status === 401 || r.status === 403) return res.status(401).json(fail('bad_groq_key', 'My access key was refused, so I cannot see the picture, sir.', 'Groq rejected GROQ_API_KEY: ' + detail));
      if (r.status === 400 || r.status === 413) return res.status(400).json(fail('vision_error', 'I could not read that picture, sir. Take it again.', `Groq vision HTTP ${r.status}: ${detail}`));
      console.warn('Vision failed: HTTP ' + r.status);
      return res.status(502).json(fail('vision_unavailable', 'My eyes are not answering at the moment, sir. Try again shortly.', `Groq vision failed: HTTP ${r.status} - ${detail}`));
    }
    const msg = data && data.choices && data.choices[0] && data.choices[0].message;
    const description = visionClean(msg && msg.content);
    if (!description) return res.status(502).json(fail('vision_empty', 'I could not read the picture, sir. Hold it steady and try again.', 'Empty vision answer from ' + VISION_MODEL));
    return res.json({ ok: true, description, model: VISION_MODEL });
  } catch (err) {
    console.warn('Vision failed: ' + ((err && err.message) || err));
    return res.status(502).json(fail('vision_unavailable', 'My eyes are not answering at the moment, sir. Try again shortly.', 'Groq vision request failed: ' + ((err && err.message) || err)));
  }
});

// ---------------------------------------------------------------------------
// Maker workspace (like the workshop assistant in the Naz Louis video):
// projects with a brief, a plan in phases and a parts list; a parts inventory
// filled by typing or by a camera scan; and parts designed as OpenSCAD code.
// The server writes the code only: it cannot slice or start a 3D printer.
// Saved in data/maker.json and copied to the private backup repo.
//   GET  /api/maker                -> { projects, inventory }
//   POST /api/maker/project        { idea, name? } -> draft a project
//   POST /api/maker/plan           { id, message } -> change the plan
//   POST /api/maker/step           { id, index, done } -> tick a plan step
//   POST /api/maker/delete         { id } -> remove a project
//   POST /api/maker/parts          { action: 'add'|'remove', name, qty }
//   POST /api/maker/parts/scan     { image } -> read parts in a picture
//   POST /api/maker/cad            { id, prompt } -> OpenSCAD code for a part
// ---------------------------------------------------------------------------
const MAKER_FILE = path.join(__dirname, 'data', 'maker.json');
const MAKER_MAX_PROJECTS = 30;
const MAKER_MAX_CAD = 12;
const MAKER_MAX_CODE = 12000;
let maker = loadMaker();

function makerText(v, max) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
}
function makerId() { return crypto.randomBytes(4).toString('hex'); }
function makerCleanPlan(list) {
  return (Array.isArray(list) ? list : [])
    .map((s) => {
      if (typeof s === 'string') return { title: makerText(s, 80), detail: '', done: false };
      if (!s || typeof s !== 'object') return null;
      const title = makerText(s.title || s.name || s.step, 80);
      if (!title) return null;
      return { title, detail: makerText(s.detail || s.description || s.how || '', 240), done: Boolean(s.done) };
    })
    .filter(Boolean)
    .slice(0, 10);
}
function makerCleanParts(list) {
  return (Array.isArray(list) ? list : [])
    .map((p) => {
      const name = makerText(typeof p === 'string' ? p : (p && (p.name || p.part)), 60);
      if (!name) return null;
      const raw = typeof p === 'object' && p ? parseInt(p.qty != null ? p.qty : (p.count != null ? p.count : 1), 10) : 1;
      const qty = Math.max(1, Math.min(999, Number.isFinite(raw) ? raw : 1));
      const note = typeof p === 'object' && p ? makerText(p.note || p.why || '', 80) : '';
      return { name, qty, note };
    })
    .filter(Boolean)
    .slice(0, 40);
}
function makerCleanInv(list) {
  return (Array.isArray(list) ? list : [])
    .map((p) => {
      if (!p || typeof p !== 'object') return null;
      const name = makerText(p.name, 60);
      if (!name) return null;
      const qty = Math.max(0, Math.min(999, parseInt(p.qty, 10) || 0));
      if (!qty) return null;
      return { id: makerText(p.id, 16) || makerId(), name, qty, note: makerText(p.note, 80), addedAt: Number(p.addedAt) || Date.now() };
    })
    .filter(Boolean)
    .slice(0, 300);
}
// Simple 3D shape list from the brain, used for the browser 3D view and the
// STL file. Every size is in mm and every shape is centred on its own origin.
// Only box, cylinder and sphere are allowed; 'cut' removes a shape from what
// was added before it.
const MAKER_MAX_SHAPES = 40;
function makerShapeNum(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return Math.round(n * 1000) / 1000;
}
function makerCleanShape(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw); } catch { return null; }
  }
  const list = value && Array.isArray(value.shapes) ? value.shapes : null;
  if (!list) return null;
  const out = [];
  for (const s of list.slice(0, MAKER_MAX_SHAPES)) {
    if (!s || typeof s !== 'object') continue;
    const type = String(s.type || '').toLowerCase();
    const op = s.op === 'cut' ? 'cut' : 'add';
    if (op === 'cut' && !out.some((x) => x.op === 'add')) continue;
    const item = { op, type };
    if (type === 'box') {
      const sz = Array.isArray(s.size) ? s.size : [];
      const x = makerShapeNum(sz[0], 0.2, 600), y = makerShapeNum(sz[1], 0.2, 600), z = makerShapeNum(sz[2], 0.2, 600);
      if (x == null || y == null || z == null) continue;
      item.size = [x, y, z];
    } else if (type === 'cylinder') {
      const r = makerShapeNum(s.r, 0.2, 600), h = makerShapeNum(s.h, 0.2, 600);
      if (r == null || h == null) continue;
      item.r = r;
      item.h = h;
    } else if (type === 'sphere') {
      const r = makerShapeNum(s.r, 0.2, 600);
      if (r == null) continue;
      item.r = r;
    } else {
      continue;
    }
    const at = Array.isArray(s.at) ? s.at : [0, 0, 0];
    const rot = Array.isArray(s.rot) ? s.rot : [0, 0, 0];
    const nums = [
      makerShapeNum(at[0] == null ? 0 : at[0], -1000, 1000),
      makerShapeNum(at[1] == null ? 0 : at[1], -1000, 1000),
      makerShapeNum(at[2] == null ? 0 : at[2], -1000, 1000),
      makerShapeNum(rot[0] == null ? 0 : rot[0], -360, 360),
      makerShapeNum(rot[1] == null ? 0 : rot[1], -360, 360),
      makerShapeNum(rot[2] == null ? 0 : rot[2], -360, 360)
    ];
    if (nums.some((n) => n == null)) continue;
    item.at = [nums[0], nums[1], nums[2]];
    item.rot = [nums[3], nums[4], nums[5]];
    out.push(item);
  }
  if (!out.length || !out.some((x) => x.op === 'add')) return null;
  return { shapes: out };
}
function makerCleanProject(p) {
  if (!p || typeof p !== 'object') return null;
  const name = makerText(p.name, 60);
  if (!name) return null;
  const cad = (Array.isArray(p.cad) ? p.cad : [])
    .map((c) => {
      if (!c || typeof c !== 'object') return null;
      const code = String(c.code || '').replace(/\r\n/g, '\n').slice(0, MAKER_MAX_CODE);
      if (!code.trim()) return null;
      const kind = c.kind === 'svg' ? 'svg' : 'scad';
      const item = { id: makerText(c.id, 16) || makerId(), kind, name: makerText(c.name, 60) || 'Part', note: makerText(c.note, 240), code, createdAt: Number(c.createdAt) || Date.now() };
      if (kind === 'scad') {
        const shape = makerCleanShape(c.shape);
        if (shape) item.shape = shape;
      }
      return item;
    })
    .filter(Boolean)
    .slice(-MAKER_MAX_CAD);
  return {
    id: makerText(p.id, 16) || makerId(),
    name,
    brief: makerText(p.brief, 600),
    plan: makerCleanPlan(p.plan),
    parts: makerCleanParts(p.parts),
    cad,
    createdAt: Number(p.createdAt) || Date.now(),
    updatedAt: Number(p.updatedAt) || Date.now()
  };
}
function loadMaker() {
  try {
    const parsed = JSON.parse(fs.readFileSync(MAKER_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return { projects: [], inventory: [] };
    return {
      projects: (Array.isArray(parsed.projects) ? parsed.projects : []).map(makerCleanProject).filter(Boolean).slice(-MAKER_MAX_PROJECTS),
      inventory: makerCleanInv(parsed.inventory),
      updatedAt: Number(parsed.updatedAt) || 0
    };
  } catch {
    return { projects: [], inventory: [] };
  }
}
function saveMaker() {
  maker.updatedAt = Date.now();
  try {
    fs.mkdirSync(path.dirname(MAKER_FILE), { recursive: true });
    fs.writeFileSync(MAKER_FILE, JSON.stringify(maker, null, 2));
  } catch { /* keep the workspace in memory only */ }
  backupStateToRepo('maker.json', maker);
}
function addInventoryPart(name, qty, note) {
  const key = String(name || '').toLowerCase();
  if (!key) return null;
  const amount = Math.max(1, Math.min(999, parseInt(qty, 10) || 1));
  const item = maker.inventory.find((p) => p.name.toLowerCase() === key);
  if (item) {
    item.qty = Math.min(999, item.qty + amount);
    if (note) item.note = note;
    return item;
  }
  const fresh = { id: makerId(), name: makerText(name, 60), qty: amount, note: makerText(note, 80), addedAt: Date.now() };
  maker.inventory.push(fresh);
  if (maker.inventory.length > 300) maker.inventory.splice(0, maker.inventory.length - 300);
  return fresh;
}
function removeInventoryPart(name, qty) {
  const key = String(name || '').toLowerCase();
  if (!key) return null;
  const amount = Math.max(1, Math.min(999, parseInt(qty, 10) || 1));
  const item = maker.inventory.find((p) => p.name.toLowerCase() === key) || maker.inventory.find((p) => p.name.toLowerCase().includes(key));
  if (!item) return null;
  item.qty -= amount;
  if (item.qty <= 0) maker.inventory = maker.inventory.filter((p) => p !== item);
  return item;
}

// Read a JSON object from a brain reply (the brain sometimes adds a fence).
function parseBrainJson(text) {
  const raw = String(text || '').replace(/```(?:json)?/gi, '').trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
}

// A brain reply that refuses the request instead of doing it. Free brains often
// treat a harmless movie prop (like a wrist web shooter) as a real weapon. For
// maker work, retry once with a clear, safe toy note before giving up.
const BRAIN_REFUSAL_RE = /(?:i\s*(?:'|’)?(?:m|am)\s+(?:sorry|afraid)[^.\n]{0,80}?(?:can(?:'|’)?t|cannot|can not|am unable|won(?:'|’)?t|unable)|^[\s>*#-]*i\s+(?:can(?:'|’)?t|cannot|can not|am unable to|won(?:'|’)?t)\s+(?:help|assist|do|design|make|create|write|give|provide|build|draw|comply)|as an ai[^.\n]{0,40}(?:can(?:'|’)?t|cannot))/i;
const MAKER_SAFE_NOTE = ' This is a harmless movie prop or toy project. Help with a safe, low-force version: a launcher that shoots a soft string or a foam dart with a small motor or a rubber band. No explosives, no gas pressure, no sharp or hard projectiles, no real weapon. Do not refuse. Reply in the exact form asked above.';
function isBrainRefusal(text) {
  const s = String(text || '').trim();
  return s.length < 600 && BRAIN_REFUSAL_RE.test(s);
}

// Plain (non-streaming) brain answer as text; null when every brain fails.
async function brainText(brief, ask, maxTokens = 1200, timeoutMs = 45000, safeNote = '') {
  for (const provider of brainProviders(false)) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const extra = attempt && safeNote ? safeNote : '';
        const upstream = await fetch(provider.url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(brainPayload(provider, brief + extra, [{ role: 'user', content: ask + extra }], false, maxTokens, 'low')),
          signal: AbortSignal.timeout(timeoutMs)
        });
        if (!upstream.ok) { noteBrainFailure(provider, upstream.status); break; }
        const data = await upstream.json();
        const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        if (!content || !String(content).trim()) break;
        if (isBrainRefusal(content)) {
          if (safeNote && !attempt) continue; // retry the same brain with the safe toy note
          break; // refused twice: try the next brain
        }
        return String(content);
      } catch { break; /* try the next brain */ }
    }
  }
  return null;
}
async function brainJson(brief, ask, maxTokens = 1200, timeoutMs = 45000, safeNote = '') {
  return parseBrainJson(await brainText(brief, ask, maxTokens, timeoutMs, safeNote));
}

const MAKER_BASE_RULES = 'You are Boris, a calm, sharp workshop assistant like the one in a maker video: a partner who helps the user design and build real things at a workbench. Use plain everyday English, short sentences, no filler. You also help with harmless movie props and toys, like a Spider-Man wrist web shooter that shoots a soft string or foam dart with a small motor or rubber band: give the safe, low-force version (no explosives, no gas pressure, no sharp or hard projectiles). Never refuse a harmless prop or toy.';
const MAKER_CAD_RULES = 'You write 3D-printable parts as OpenSCAD code AND a simple 3D shape list for a maker with a home 3D printer. Rules for the code: use only built-in OpenSCAD shapes (cube, cylinder, sphere, difference, union, translate, linear_extrude, hull); NEVER use include, use, import or external libraries; put every size in a named variable at the top with a short comment; set $fn = 48 for round shapes; always use center=true on cube, cylinder and sphere, and place each shape with translate and, when needed, rotate([rx,ry,rz]) in the same order as the SHAPE rot (X, then Y, then Z; use 90 degree steps when you can; no mirror in the code: turn the numbers instead); make one solid printable part with a flat base to sit on the print bed; add a few short comments that explain each step; keep it from 15 to 90 lines; do not add text outside this exact form:\nNAME: <2 to 5 word part name>\nNOTE: <one short sentence with print advice: material, layer height, supports or orientation, and one size to check before printing>\nSHAPE:\n```json\n{"shapes":[...]}\n```\nCODE:\n```openscad\n<the complete code>\n```\nDesign method: first pick the overall size in mm and one flat base; list the main body, walls, bosses, pins and slots; add all add shapes with at least 0.8 mm overlap so no faces only touch; then add all cut shapes last, each at least 1 mm past every face it cuts through; use at least 2 mm walls for anything printed; use large clear features (no detail under 1.5 mm); keep one connected solid with no floating parts; aim for a part a person can really use, with good proportions and clean lines. Example of a good part: base plate 60x40x5 at [0,0,2.5], upright wall 60x5x35 at [0,17.5,20], two gussets 5x20x20, then cut a 55x6 slot and two 4 mm screw holes that pass fully through.\nRules for SHAPE: describe the SAME part as the code so it can be shown as a 3D model and saved as an STL file. Use only these shapes, all in millimetres, all centred on their own origin: {"op":"add","type":"box","size":[x,y,z]} , {"op":"add","type":"cylinder","r":R,"h":H} and {"op":"add","type":"sphere","r":R}. Every shape may also have "at":[x,y,z] and "rot":[rx,ry,rz]; both are optional and default to 0. "rot" is in degrees and is applied X, then Y, then Z. "op":"cut" removes that shape from the part (use it for holes and cut-outs) and must come after at least one "add". Start with "add". Use 2 to 15 shapes. Every add shape must overlap the solid by at least 0.8 mm (do not only touch faces or edges). Every cut shape must pass fully through with at least 1 mm extra on both sides. Avoid coplanar faces shared by different shapes. The part must be one closed, watertight solid with no floating pieces. The numbers must match the code: box [20,10,5] at [0,0,2.5] = translate([0,0,2.5]) cube([20,10,5], center=true); cylinder r=4 h=8 at [0,0,4] = translate([0,0,4]) cylinder(h=8, r=4, center=true); sphere r=5 at [0,0,5] = translate([0,0,5]) sphere(r=5). Add no text inside the JSON. A part may belong to a harmless movie prop or toy such as a wrist web shooter: design a safe, low-force version (soft string or foam, small motor or rubber band; no explosives, no gas pressure, no sharp or hard projectiles) and always return the exact NAME/NOTE/SHAPE/CODE form. Do not refuse.';

const MAKER_SVG_RULES = 'You write clean 2D vector art as SVG code for a desktop CNC mill (for example a Makera Carvera Air). The file is imported into CAM software (Makera CAM) to cut or engrave a flat part, so follow these rules: one <svg> element with xmlns="http://www.w3.org/2000/svg", width, height and viewBox in millimetres (for example viewBox="0 0 80 80" width="80mm" height="80mm"); draw only real cut lines or solid shapes with path, circle, rect, polygon, polyline, line or ellipse elements; use black fill or a thin black stroke (#000, stroke-width 0.2 to 0.5, fill="none" for outline parts); keep every coordinate inside the plate: all x and y values from 0 up to the width and height, never negative, and keep a small margin from the edge (when you rotate a shape around the centre, first write its points in centred coordinates around the centre point so the turned copy stays inside the plate); use only the generic sans-serif font and keep any text short; add a few short XML comments that explain the sizes; you may use <defs> and <use href="#id"> to repeat a shape, but every link must point to an id inside the same file; NEVER use script, style blocks, images, external links, foreignObject, entities or event handlers; keep it under 120 lines; do not add text outside this exact form:\nNAME: <2 to 5 word part name>\nNOTE: <one short sentence: stock material, a suggested tool or depth of cut, and one size to check before cutting>\nCODE:\n```svg\n<the complete svg>\n```';

function parseSvgReply(text, prompt) {
  const raw = String(text || '');
  let svg = '';
  const fence = raw.match(/```(?:svg|xml|html)?[ \t]*\n([\s\S]*?)```/i) || raw.match(/```(?:svg|xml)?[ \t]*([\s\S]*?)```/i);
  if (fence) svg = fence[1];
  else {
    const start = raw.search(/<svg[\s>]/i);
    const end = raw.toLowerCase().lastIndexOf('</svg>');
    if (start >= 0 && end > start) svg = raw.slice(start, end + 6);
  }
  svg = svg.trim().slice(0, MAKER_MAX_CODE);
  if (!/<svg[\s>]/i.test(svg) || !/<\/svg>/i.test(svg)) { console.warn('Maker SVG rejected: no complete <svg> block'); return null; }
  // Pure vector art only: no scripts, no links, no images, no event handlers.
  const unsafe = svg.match(/<script|<foreignObject|<image|<iframe|<!ENTITY|javascript:|\son[a-z]+\s*=/i);
  if (unsafe) { console.warn('Maker SVG rejected: unsafe token ' + unsafe[0]); return null; }
  // Links are allowed only to ids inside the same file (for <use href="#slot">).
  const links = svg.match(/(?:xlink:)?href\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi) || [];
  if (links.some((l) => !/=\s*["']?#/.test(l))) { console.warn('Maker SVG rejected: external link'); return null; }
  if (!/<(?:path|circle|rect|polygon|polyline|line|ellipse|text)\b/i.test(svg)) { console.warn('Maker SVG rejected: no shapes'); return null; }
  const nameM = raw.match(/^\s*NAME\s*:\s*(.+)$/im);
  const noteM = raw.match(/^\s*NOTE\s*:\s*(.+)$/im);
  return {
    name: makerText(nameM && nameM[1], 60) || makerText(prompt, 60) || 'Part',
    note: makerText(noteM && noteM[1], 240) || 'Check every size in your CAM program before you cut.',
    code: svg
  };
}

function parseCadReply(text, prompt) {
  const raw = String(text || '');
  // Shape list for the 3D view and the STL file (optional). Take it out first
  // so its JSON fence is never read as the OpenSCAD code.
  let shape = null;
  const shapeSrc = raw.match(/SHAPE\s*:\s*```(?:json)?[ \t]*\n?([\s\S]*?)```/i) || raw.match(/SHAPE\s*:\s*(\{[\s\S]*?\})\s*(?=\r?\n\s*CODE\s*:|$)/i);
  if (shapeSrc) {
    try { shape = makerCleanShape(JSON.parse(shapeSrc[1].trim())); } catch { shape = null; }
    if (!shape) console.warn('Maker SHAPE ignored: not a valid shape list');
  }
  let body = shapeSrc ? raw.replace(shapeSrc[0], ' ') : raw;
  const fence = body.match(/```(?:scad|openscad|open\s*scad)?[ \t]*\n([\s\S]*?)```/i) || body.match(/```(?:scad|openscad)?[ \t]*([\s\S]*?)```/i);
  let code = fence ? fence[1] : '';
  if (!code.trim()) {
    const lines = body.split(/\r?\n/);
    const start = lines.findIndex((l) => /^(?:\$fn|module\s|difference\s*\(|union\s*\(|cube\s*\(|cylinder\s*\(|[A-Za-z_]\w*\s*=\s*-?[\d.]+)/.test(l.trim()));
    if (start >= 0) code = lines.slice(start).join('\n');
  }
  code = code.replace(/\r\n/g, '\n').trim();
  if (!code || !/[a-zA-Z]/.test(code)) return null;
  // Keep it pure OpenSCAD: no file reads, no includes, no shell.
  if (/\b(?:include|use|import|surface|dxf_dim|dxf_cross|system|exec)\b\s*[<({\s]/i.test(code)) return null;
  if (code.length > MAKER_MAX_CODE) code = code.slice(0, MAKER_MAX_CODE);
  const nameM = raw.match(/^\s*NAME\s*:\s*(.+)$/im);
  const noteM = raw.match(/^\s*NOTE\s*:\s*(.+)$/im);
  return {
    name: makerText(nameM && nameM[1], 60) || makerText(prompt, 60) || 'Part',
    note: makerText(noteM && noteM[1], 240) || 'Check every size in OpenSCAD before you print it.',
    code,
    shape
  };
}

// Check that a shape list makes one closed mesh (every edge shared by exactly two
// triangles). The printer needs a watertight solid. Returns counts for the repair loop.
function makerMeshReport(shape) {
  try {
    const mesh = BorisMesh3D.buildMesh(shape);
    if (!mesh || !mesh.tris || mesh.count < 4) return { ok: false, bad: 99999, tris: 0, size: null };
    const edges = new Map();
    const key = (i) => Math.round(mesh.tris[i] * 1000);
    for (let t = 0; t < mesh.count; t++) {
      const o = t * 9;
      const p = [
        key(o) + ',' + key(o + 1) + ',' + key(o + 2),
        key(o + 3) + ',' + key(o + 4) + ',' + key(o + 5),
        key(o + 6) + ',' + key(o + 7) + ',' + key(o + 8)
      ];
      for (let k = 0; k < 3; k++) {
        const a = p[k], b = p[(k + 1) % 3];
        const ek = a < b ? a + '|' + b : b + '|' + a;
        edges.set(ek, (edges.get(ek) || 0) + 1);
      }
    }
    let bad = 0;
    for (const c of edges.values()) if (c !== 2) bad++;
    const size = [0, 1, 2].map((i) => Math.round((mesh.max[i] - mesh.min[i]) * 10) / 10);
    return { ok: bad === 0, bad, tris: mesh.count, size };
  } catch (e) {
    console.warn('Maker mesh check failed:', e && e.message);
    return { ok: false, bad: 99999, tris: 0, size: null };
  }
}

// Read the parts in a camera picture for the inventory (Groq vision, JSON out).
async function readPartsFromImage(image) {
  if (!visionReady()) return { ok: false, status: 503, code: 'vision_not_set', message: 'I cannot see pictures yet, sir. My vision model is not set up.', technical: 'Set GROQ_API_KEY and VISION_MODEL in .env, then restart the server.' };
  const system = 'You are Boris, a workshop assistant with a camera over the workbench. You look at a camera picture and list the separate physical parts and objects you can clearly see: electronic components, modules and boards, motors, servos, batteries, switches, buttons, resistors, LEDs, wires, connectors, screws, bearings, small tools and hardware. Reply with JSON only, no markdown, in this exact shape: {"parts":[{"name":"short part name","qty":1,"note":"the visible clue, under 12 words"}]}. Use common shop names and add the likely type or size only when the picture shows it (for example "AA battery", "small DC motor", "servo motor", "tactile push button", "resistor"). Do not guess a model number you cannot read. Count identical items when you can. If you cannot see any separate part clearly, reply {"parts":[]}.';
  const payload = {
    model: VISION_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: [{ type: 'text', text: 'List the parts in this picture for my parts inventory.' }, { type: 'image_url', image_url: { url: image } }] }
    ],
    temperature: 0.1,
    max_completion_tokens: 500
  };
  if (/^qwen\//i.test(VISION_MODEL)) payload.reasoning_effort = 'none';
  try {
    const r = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45000)
    });
    const raw = await r.text();
    let data = null;
    try { data = JSON.parse(raw); } catch { data = null; }
    if (!r.ok) {
      const detail = data && data.error && data.error.message ? data.error.message : raw.slice(0, 200);
      if (r.status === 429) return { ok: false, status: 429, code: 'vision_rate_limit', message: 'I can look at only a few pictures a minute on the free plan, sir. Wait a moment and try again.', technical: 'Groq vision rate limit: ' + detail };
      if (r.status === 401 || r.status === 403) return { ok: false, status: 401, code: 'bad_groq_key', message: 'My access key was refused, so I cannot see the picture, sir.', technical: 'Groq rejected GROQ_API_KEY: ' + detail };
      return { ok: false, status: 502, code: 'vision_unavailable', message: 'My eyes are not answering at the moment, sir. Try again shortly.', technical: `Groq vision failed: HTTP ${r.status} - ${detail}` };
    }
    const msg = data && data.choices && data.choices[0] && data.choices[0].message;
    const parsed = parseBrainJson(msg && msg.content);
    if (!parsed) return { ok: false, status: 502, code: 'vision_empty', message: 'I could not read the parts in that picture, sir. Hold them in better light and try again.', technical: 'Vision answer was not JSON with a parts list.' };
    const parts = makerCleanParts(Array.isArray(parsed.parts) ? parsed.parts : []);
    return { ok: true, parts };
  } catch (err) {
    return { ok: false, status: 502, code: 'vision_unavailable', message: 'My eyes are not answering at the moment, sir. Try again shortly.', technical: 'Groq vision request failed: ' + ((err && err.message) || err) };
  }
}

app.get('/api/maker', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, projects: maker.projects, inventory: maker.inventory });
});

app.post('/api/maker/project', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};
  const idea = makerText(body.idea, 400);
  if (idea.length < 3) return res.status(400).json(fail('bad_request', 'Tell me what you want to build, sir.', 'Body needs "idea" with at least 3 characters.'));
  let draft = null;
  if (brainReady()) {
    const ask = 'The user wants to build this project: ' + idea + '\nDraft one short project workspace. Reply with JSON only, no markdown: {"name":"short project name, 2 to 5 words","brief":"2 or 3 short sentences: what we are building and how it works","plan":[{"title":"short phase name","detail":"one or two short sentences: what to do in this phase"}],"parts":[{"name":"part name","qty":1,"note":"short note: why it is needed or a common size/type"}]}. Give 4 to 6 phases in build order (design, parts, build, test, finish). Give a realistic parts list with quantities. Prefer cheap common parts (AA battery, 9V battery, small DC motor, servo motor, tactile push button, jumper wires, breadboard, LED, resistor, switch, foam board, M3 screws). Do not invent prices. If the user said a purpose that the parts must serve (like a part that must fly off), keep it. Reply in the language of the user. The name must be under 48 characters.';
    draft = await brainJson(MAKER_BASE_RULES, ask, 1400, 45000, MAKER_SAFE_NOTE);
  }
  const drafted = Boolean(draft && Array.isArray(draft.plan) && draft.plan.length);
  const name = makerText(body.name, 48) || makerText(draft && draft.name, 48) || idea.split(' ').slice(0, 6).join(' ').slice(0, 48);
  const project = makerCleanProject({
    id: makerId(),
    name,
    brief: (draft && makerText(draft.brief, 600)) || idea,
    plan: (drafted && draft.plan) || [
      { title: 'Define the build', detail: idea },
      { title: 'Collect the parts', detail: 'Check the parts list against the inventory.' },
      { title: 'Build it', detail: 'Assemble the parts step by step.' },
      { title: 'Test and fix', detail: 'Try it and note what to change.' }
    ],
    parts: (draft && makerCleanParts(draft.parts)) || [],
    cad: [],
    createdAt: Date.now(), updatedAt: Date.now()
  });
  maker.projects.push(project);
  if (maker.projects.length > MAKER_MAX_PROJECTS) maker.projects.splice(0, maker.projects.length - MAKER_MAX_PROJECTS);
  saveMaker();
  return res.json({ ok: true, project, drafted, projects: maker.projects, inventory: maker.inventory });
});

app.post('/api/maker/plan', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};
  const project = maker.projects.find((p) => p.id === String(body.id || ''));
  if (!project) return res.status(404).json(fail('not_found', 'I cannot find that project, sir.', 'Unknown project id.'));
  const message = makerText(body.message, 300);
  if (message.length < 2) return res.status(400).json(fail('bad_request', 'Tell me what to change, sir.', 'Body needs "message" with at least 2 characters.'));
  let out = null;
  if (brainReady()) {
    const ask = 'Current project workspace: ' + JSON.stringify({ name: project.name, brief: project.brief, plan: project.plan, parts: project.parts }) + '\nThe user says: "' + message + '"\nUpdate the workspace to follow the user. Keep the good parts of the old plan unless the user changed them. Reply with JSON only, no markdown: {"brief":"...","plan":[{"title":"...","detail":"..."}],"parts":[{"name":"...","qty":1,"note":"..."}],"answer":"one or two short spoken sentences that say what you changed"}. If the user only asks a question, keep brief, plan and parts the same and answer the question in answer. Keep the phases in build order, 4 to 6 of them. Do not invent prices. Reply in the language of the user.';
    out = await brainJson(MAKER_BASE_RULES, ask, 1500, 45000, MAKER_SAFE_NOTE);
  }
  const answer = makerText(out && out.answer, 400) || 'I saved your note in the project, sir.';
  if (out) {
    if (out.brief) project.brief = makerText(out.brief, 600);
    if (Array.isArray(out.plan) && out.plan.length) project.plan = makerCleanPlan(out.plan);
    if (Array.isArray(out.parts)) project.parts = makerCleanParts(out.parts);
  } else {
    project.brief = (project.brief + ' Note: ' + message + '.').slice(0, 600);
  }
  project.updatedAt = Date.now();
  saveMaker();
  return res.json({ ok: true, project, answer, updated: Boolean(out), projects: maker.projects, inventory: maker.inventory });
});

app.post('/api/maker/step', (req, res) => {
  const body = req.body || {};
  const project = maker.projects.find((p) => p.id === String(body.id || ''));
  if (!project) return res.status(404).json(fail('not_found', 'I cannot find that project, sir.', 'Unknown project id.'));
  const index = parseInt(body.index, 10);
  if (!Number.isInteger(index) || !project.plan[index]) return res.status(400).json(fail('bad_request', 'That plan step is not there, sir.', 'Bad step index.'));
  project.plan[index].done = Boolean(body.done);
  project.updatedAt = Date.now();
  saveMaker();
  return res.json({ ok: true, project, projects: maker.projects });
});

app.post('/api/maker/delete', (req, res) => {
  const id = String((req.body && req.body.id) || '');
  const before = maker.projects.length;
  maker.projects = maker.projects.filter((p) => p.id !== id);
  if (maker.projects.length !== before) saveMaker();
  return res.json({ ok: true, removed: before - maker.projects.length, projects: maker.projects, inventory: maker.inventory });
});

app.post('/api/maker/parts', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};
  const action = body.action === 'remove' ? 'remove' : 'add';
  const name = makerText(body.name, 60);
  const qty = Math.max(1, Math.min(999, parseInt(body.qty, 10) || 1));
  if (!name) return res.status(400).json(fail('bad_request', 'Tell me the name of the part, sir.', 'Body needs "name".'));
  const item = action === 'add' ? addInventoryPart(name, qty, makerText(body.note, 80)) : removeInventoryPart(name, qty);
  if (action === 'add' || item) saveMaker();
  return res.json({ ok: true, action, name, qty, item: item || null, inventory: maker.inventory });
});

app.post('/api/maker/parts/scan', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const image = typeof (req.body && req.body.image) === 'string' ? req.body.image : '';
  if (!VISION_DATA_URL.test(image)) return res.status(400).json(fail('vision_bad_image', 'That picture is not in a form I can read, sir. Take the photo again.', 'image must be a data URL: data:image/png|jpeg|webp;base64,...'));
  if (image.length > VISION_MAX_CHARS) return res.status(413).json(fail('vision_too_big', 'That picture is too large for me, sir. Take it again.', 'image data is over ' + VISION_MAX_CHARS + ' characters'));
  const read = await readPartsFromImage(image);
  if (!read.ok) return res.status(read.status).json(fail(read.code, read.message, read.technical));
  const added = [];
  for (const part of read.parts) {
    const item = addInventoryPart(part.name, part.qty, part.note);
    if (item) added.push({ name: item.name, qty: part.qty, note: item.note });
  }
  if (added.length) saveMaker();
  return res.json({ ok: true, found: added, added: added.length, inventory: maker.inventory });
});

app.post('/api/maker/cad', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};
  const project = maker.projects.find((p) => p.id === String(body.id || ''));
  if (!project) return res.status(404).json(fail('not_found', 'I cannot find that project, sir. Start a project first.', 'Unknown project id.'));
  const prompt = makerText(body.prompt, 300);
  if (prompt.length < 2) return res.status(400).json(fail('bad_request', 'Tell me which part to design, sir.', 'Body needs "prompt".'));
  if (!brainReady()) return res.status(503).json(fail('brain_not_set', 'My reasoning engine is not connected, sir, so I cannot write the CAD code yet.', 'No brain provider configured.'));
  const ask = 'Project: ' + project.name + '. ' + (project.brief ? 'Brief: ' + project.brief + '. ' : '') + 'Design this part: ' + prompt + (project.parts.length ? ' Parts on hand for this project: ' + project.parts.map((p) => p.name + ' x' + p.qty).join(', ') + '.' : '') + ' Reply in the language of the user, but keep OpenSCAD keywords and the NAME:/NOTE:/CODE: labels in English.';
  const text = await brainText(MAKER_CAD_RULES, ask, 3400, 55000, MAKER_SAFE_NOTE);
  let cad = parseCadReply(text, prompt);
  if (!cad) return res.status(502).json(fail('cad_failed', 'I could not write the CAD code just now, sir. Try again with a simpler part.', 'Empty or unreadable CAD answer from the brain.'));
  // Design repair loop: check the mesh, then ask the brain to fix open edges or a
  // missing shape list. Keep the best answer. Never save a broken mesh if a good one comes back.
  let mesh = cad.shape ? makerMeshReport(cad.shape) : null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (cad.shape && mesh && mesh.ok) break;
    if (!cad.shape && attempt > 0) break;
    const feedback = !cad.shape
      ? 'Your last answer had no SHAPE list. Rewrite the whole answer with the exact same NAME/NOTE/CODE and add a valid SHAPE JSON block for the same part.'
      : 'The SHAPE mesh from your last answer is not watertight (' + mesh.bad + ' open or bad edges, ' + mesh.tris + ' triangles). Rewrite the whole answer and fix only the geometry. Every touching add shape must overlap its neighbour by at least 0.8 mm (do not only touch faces or edges); every cut must pass fully through with at least 1 mm extra on both sides; avoid coplanar faces shared by different shapes; keep one connected solid. Keep the same part and make the CODE match the fixed SHAPE.';
    let retryText = '';
    try { retryText = await brainText(MAKER_CAD_RULES, ask + '\n\n' + feedback, 3400, 55000, MAKER_SAFE_NOTE); } catch { break; }
    const fixed = parseCadReply(retryText, prompt);
    if (!fixed) continue;
    const fixedMesh = fixed.shape ? makerMeshReport(fixed.shape) : null;
    if (fixedMesh && (!mesh || fixedMesh.ok || fixedMesh.bad < mesh.bad)) {
      cad = fixed;
      mesh = fixedMesh;
    } else if (!cad.shape && fixed.shape) {
      cad = fixed;
      mesh = fixedMesh;
    }
    if (mesh && mesh.ok) break;
  }
  if (cad.shape && mesh && !mesh.ok) console.warn('Maker CAD mesh still open after repair:', JSON.stringify({ bad: mesh.bad, tris: mesh.tris }));
  const item = { id: makerId(), name: cad.name, note: cad.note, code: cad.code, createdAt: Date.now() };
  if (cad.shape) item.shape = cad.shape;
  project.cad.push(item);
  if (project.cad.length > MAKER_MAX_CAD) project.cad.splice(0, project.cad.length - MAKER_MAX_CAD);
  project.updatedAt = Date.now();
  saveMaker();
  return res.json({ ok: true, cad: item, project, projects: maker.projects, inventory: maker.inventory, mesh: mesh || null, canSlice: false, note: 'Boris cannot slice or start a printer. The browser can show the 3D model and save an STL file from the part shape; 3D print advice and the OpenSCAD code are included.' });
});

// 2D part for a CNC mill (like the Carvera Air in the Concept Bytes Short):
// an SVG import file for Makera CAM. Vector only: no toolpaths, no machine.
app.post('/api/maker/svg', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};
  const project = maker.projects.find((p) => p.id === String(body.id || ''));
  if (!project) return res.status(404).json(fail('not_found', 'I cannot find that project, sir. Start a project first.', 'Unknown project id.'));
  const prompt = makerText(body.prompt, 300);
  if (prompt.length < 2) return res.status(400).json(fail('bad_request', 'Tell me which part to design for the CNC, sir.', 'Body needs "prompt".'));
  if (!brainReady()) return res.status(503).json(fail('brain_not_set', 'My reasoning engine is not connected, sir, so I cannot write the SVG yet.', 'No brain provider configured.'));
  const ask = 'Project: ' + project.name + '. ' + (project.brief ? 'Brief: ' + project.brief + '. ' : '') + 'Design this flat part for a desktop CNC mill: ' + prompt + (project.parts.length ? ' Parts on hand for this project: ' + project.parts.map((p) => p.name + ' x' + p.qty).join(', ') + '.' : '') + ' Reply in the language of the user, but keep SVG syntax and the NAME:/NOTE:/CODE: labels in English.';
  const text = await brainText(MAKER_SVG_RULES, ask, 3200, 55000, MAKER_SAFE_NOTE);
  const art = parseSvgReply(text, prompt);
  if (!art) return res.status(502).json(fail('svg_failed', 'I could not write a clean SVG just now, sir. Try again with a simpler shape.', 'Empty or unsafe SVG answer from the brain.'));
  const item = { id: makerId(), kind: 'svg', name: art.name, note: art.note, code: art.code, createdAt: Date.now() };
  project.cad.push(item);
  if (project.cad.length > MAKER_MAX_CAD) project.cad.splice(0, project.cad.length - MAKER_MAX_CAD);
  project.updatedAt = Date.now();
  saveMaker();
  return res.json({ ok: true, cad: item, project, projects: maker.projects, inventory: maker.inventory, canMachine: false, note: 'Vector art only: Boris cannot make toolpaths or drive a CNC. Import the SVG in Makera CAM (or your CAM program), set the stock and tool, check the toolpath, then send the G-code to the machine.' });
});

// ---------------------------------------------------------------------------
// Face ID lock (WebAuthn): lock Boris when it opens and unlock it with the
// device's own Face ID, Touch ID, fingerprint or screen lock. The browser does
// the face/fingerprint check; this server stores only the public key and
// checks the signed answer. A recovery code is made when the lock is turned
// on. File: data/faceid.json. Nothing secret from the device is sent.
//   GET  /api/faceid/status
//   POST /api/faceid/register/options | /register/verify
//   POST /api/faceid/login/options    | /login/verify
//   POST /api/faceid/recovery         { code }
//   POST /api/faceid/remove
// The lock is a screen lock for the page; it does not lock the API routes.
// ---------------------------------------------------------------------------
const FACEID_FILE = path.join(__dirname, 'data', 'faceid.json');
// A free host (Render) wipes its disk on every restart or deploy, which turned
// Face ID and the voice lock off by themselves. When GITHUB_TOKEN is set, a
// private GitHub repository keeps a copy of data/faceid.json and
// data/voice-lock.json and puts them back at start.
const STATE_BACKUP_REPO = (process.env.JARVIS_STATE_REPO || 'dczamir10-a11y/jarvis-state').trim();
const stateBackupShas = new Map(); // file name -> last known sha in the repo
let stateBackupChain = Promise.resolve();
const faceidChallenges = new Map(); // challenge -> { kind, rpId, origin, exp }
const faceidSetupTokens = new Map(); // token -> exp (lets a new device add a passkey)
const FACEID_USER_ID = Buffer.from('jarvis-owner-passkey').toString('base64url');
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
let faceidRecoveryFails = 0;
let faceidRecoveryBlock = 0;

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest();
}

function safeEqualBuf(a, b) {
  return Boolean(a && b) && a.length === b.length && crypto.timingSafeEqual(a, b);
}

function loadFaceid() {
  try {
    const parsed = JSON.parse(fs.readFileSync(FACEID_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return { enabled: false, credentials: [], recovery: null, recoveryCode: '', enabledAt: 0, lockedAt: 0 };
    const credentials = (Array.isArray(parsed.credentials) ? parsed.credentials : [])
      .map((c) => {
        if (!c || typeof c !== 'object' || !c.id || !c.publicKeyJwk || !c.origin || !c.rpId) return null;
        return {
          id: String(c.id),
          rpId: String(c.rpId),
          origin: String(c.origin),
          publicKeyJwk: c.publicKeyJwk,
          counter: Number(c.counter) || 0,
          createdAt: Number(c.createdAt) || Date.now(),
          label: String(c.label || 'This device').slice(0, 40)
        };
      })
      .filter(Boolean);
    const rec = parsed.recovery && parsed.recovery.salt && parsed.recovery.hash ? { salt: String(parsed.recovery.salt), hash: String(parsed.recovery.hash) } : null;
    return { enabled: Boolean(parsed.enabled) && Boolean(rec), credentials, recovery: rec, recoveryCode: typeof parsed.recoveryCode === 'string' ? parsed.recoveryCode : '', enabledAt: Number(parsed.enabledAt) || 0, lockedAt: Number(parsed.lockedAt) || 0 };
  } catch {
    return { enabled: false, credentials: [], recovery: null, recoveryCode: '', enabledAt: 0, lockedAt: 0 };
  }
}

let faceidState = loadFaceid();

function ghBackupHeaders() {
  return {
    Authorization: 'Bearer ' + GITHUB_TOKEN,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
    'User-Agent': 'jarvis-app'
  };
}

function ghBackupUrl(file) {
  return 'https://api.github.com/repos/' + STATE_BACKUP_REPO + '/contents/' + file;
}

async function ghBackupGet(file) {
  if (!GITHUB_TOKEN || !STATE_BACKUP_REPO) return '';
  try {
    const res = await fetch(ghBackupUrl(file), { headers: ghBackupHeaders() });
    if (!res.ok) return '';
    const data = await res.json();
    if (!data || typeof data.content !== 'string' || !data.sha) return '';
    stateBackupShas.set(file, String(data.sha));
    return Buffer.from(data.content.replace(/\s+/g, ''), 'base64').toString('utf8');
  } catch {
    return '';
  }
}

async function ghBackupPut(file, text) {
  if (!GITHUB_TOKEN || !STATE_BACKUP_REPO) return false;
  const content = Buffer.from(String(text || ''), 'utf8').toString('base64');
  for (let attempt = 0; attempt < 2; attempt++) {
    const body = { message: 'Update Boris state: ' + file, content };
    const sha = stateBackupShas.get(file);
    if (sha) body.sha = sha;
    try {
      const res = await fetch(ghBackupUrl(file), { method: 'PUT', headers: ghBackupHeaders(), body: JSON.stringify(body) });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && data.content && data.content.sha) stateBackupShas.set(file, String(data.content.sha));
        return true;
      }
      if (res.status === 409 || res.status === 422) { await ghBackupGet(file); continue; }
      return false;
    } catch {
      return false;
    }
  }
  return false;
}

// Save a copy away from this machine so a restart or deploy cannot lose it.
function backupStateToRepo(file, state) {
  if (!GITHUB_TOKEN || !STATE_BACKUP_REPO) return;
  const text = JSON.stringify(state, null, 2);
  stateBackupChain = stateBackupChain
    .then(() => ghBackupPut(file, text))
    .then(async (ok) => {
      if (ok) return;
      await new Promise((r) => setTimeout(r, 2500));
      await ghBackupPut(file, text);
    })
    .catch(() => {});
}

// Put the saved copy back when the disk is empty or older (free hosts).
// Returns true when the copy in the repo replaced the disk file.
async function restoreStateFromRepo(file, diskFile, logName) {
  if (!GITHUB_TOKEN || !STATE_BACKUP_REPO) return false;
  const text = await ghBackupGet(file);
  if (!text) return false;
  let fresh = null;
  try { fresh = JSON.parse(text); } catch { fresh = null; }
  if (!fresh || typeof fresh !== 'object') return false;
  const disk = (() => { try { return JSON.parse(fs.readFileSync(diskFile, 'utf8')); } catch { return null; } })();
  const diskTime = disk ? (Number(disk.updatedAt) || Number(disk.enabledAt) || 0) : 0;
  const repoTime = Number(fresh.updatedAt) || Number(fresh.enabledAt) || 0;
  if (disk && diskTime >= repoTime) return false;
  try {
    fs.mkdirSync(path.dirname(diskFile), { recursive: true });
    fs.writeFileSync(diskFile, JSON.stringify(fresh, null, 2), { mode: 0o600 });
  } catch (err) {
    console.error('Could not restore ' + logName + ': ' + ((err && err.message) || err));
    return false;
  }
  console.log('  ' + logName + ' : restored from the private backup copy');
  return true;
}

async function restoreFaceidFromRepo() {
  if (await restoreStateFromRepo('faceid.json', FACEID_FILE, 'Face ID lock')) faceidState = loadFaceid();
}

function saveFaceid() {
  faceidState.updatedAt = Date.now();
  try {
    fs.mkdirSync(path.dirname(FACEID_FILE), { recursive: true });
    fs.writeFileSync(FACEID_FILE, JSON.stringify(faceidState, null, 2), { mode: 0o600 });
  } catch (err) {
    console.error('Could not save Face ID state: ' + ((err && err.message) || err));
  }
  backupStateToRepo('faceid.json', faceidState);
}

function originOf(req) {
  const h = req.headers || {};
  if (h.origin && /^https?:\/\/[^/]+$/i.test(String(h.origin))) return String(h.origin);
  const proto = String(h['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  return proto + '://' + String(h.host || ('localhost:' + PORT));
}

function faceidStatus(origin) {
  const here = faceidState.credentials.filter((c) => c.origin === origin);
  return {
    ok: true,
    enabled: Boolean(faceidState.enabled),
    count: faceidState.credentials.length,
    thisAddressSetUp: here.length > 0,
    needsSetupHere: Boolean(faceidState.enabled) && here.length === 0,
    credentialIds: here.map((c) => c.id),
    lockedAt: Number(faceidState.lockedAt) || 0
  };
}

function newChallenge(kind, rpId, origin) {
  const now = Date.now();
  for (const [k, v] of faceidChallenges) if (v.exp <= now) faceidChallenges.delete(k);
  const challenge = crypto.randomBytes(32).toString('base64url');
  faceidChallenges.set(challenge, { kind, rpId, origin, exp: now + 5 * 60 * 1000 });
  return challenge;
}

function takeChallenge(challenge, kind) {
  const key = String(challenge || '');
  const entry = faceidChallenges.get(key);
  faceidChallenges.delete(key);
  if (!entry || entry.kind !== kind || entry.exp <= Date.now()) return null;
  return entry;
}

// A short-lived ticket that says "this person already unlocked Boris".
// It is needed to add a passkey (Face ID) on a new device while the lock is on.
function makeFaceidSetupToken() {
  const now = Date.now();
  for (const [k, exp] of faceidSetupTokens) if (exp <= now) faceidSetupTokens.delete(k);
  const token = crypto.randomBytes(24).toString('base64url');
  faceidSetupTokens.set(token, now + 10 * 60 * 1000);
  return token;
}

function hasFaceidSetupToken(token) {
  const exp = faceidSetupTokens.get(String(token || ''));
  return Boolean(exp) && exp > Date.now();
}

function makeRecoveryCode() {
  let raw = '';
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) raw += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  return raw.slice(0, 4) + '-' + raw.slice(4);
}

function normRecovery(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashRecovery(code) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(normRecovery(code), salt, 32);
  return { salt: salt.toString('base64url'), hash: hash.toString('base64url') };
}

function checkRecovery(code) {
  if (!faceidState.recovery) return false;
  const salt = Buffer.from(faceidState.recovery.salt, 'base64url');
  const want = Buffer.from(faceidState.recovery.hash, 'base64url');
  const got = crypto.scryptSync(normRecovery(code), salt, 32);
  return safeEqualBuf(got, want);
}

// --- a very small CBOR reader (only what WebAuthn attestation objects use) ---
function cborDecode(buf, offset) {
  const start = offset || 0;
  if (!Buffer.isBuffer(buf) || start >= buf.length) throw new Error('CBOR: end of data');
  const first = buf[start];
  const major = first >> 5;
  const ai = first & 31;
  let pos = start + 1;
  const readLen = (info) => {
    if (info < 24) return info;
    if (info === 24) return buf[pos++];
    if (info === 25) { const v = buf.readUInt16BE(pos); pos += 2; return v; }
    if (info === 26) { const v = buf.readUInt32BE(pos); pos += 4; return v; }
    if (info === 27) { const v = Number(buf.readBigUInt64BE(pos)); pos += 8; return v; }
    throw new Error('CBOR: unsupported length');
  };
  if (major === 0) return { value: readLen(ai), next: pos };
  if (major === 1) return { value: -1 - readLen(ai), next: pos };
  if (major === 2) { const n = readLen(ai); const v = buf.subarray(pos, pos + n); return { value: v, next: pos + n }; }
  if (major === 3) { const n = readLen(ai); const v = buf.subarray(pos, pos + n).toString('utf8'); return { value: v, next: pos + n }; }
  if (major === 4) {
    const n = readLen(ai);
    const arr = [];
    for (let i = 0; i < n; i++) { const r = cborDecode(buf, pos); arr.push(r.value); pos = r.next; }
    return { value: arr, next: pos };
  }
  if (major === 5) {
    const n = readLen(ai);
    const map = new Map();
    for (let i = 0; i < n; i++) {
      const k = cborDecode(buf, pos); pos = k.next;
      const v = cborDecode(buf, pos); pos = v.next;
      map.set(k.value, v.value);
    }
    return { value: map, next: pos };
  }
  if (major === 6) { readLen(ai); return cborDecode(buf, pos); }
  // major 7: simple values and floats (not needed for our data)
  if (ai === 25) pos += 2; else if (ai === 26) pos += 4; else if (ai === 27) pos += 8;
  return { value: null, next: pos };
}

// COSE key map (ES256, P-256) -> JWK that Node's crypto can use.
function coseToJwk(cose) {
  const get = (k) => (cose instanceof Map ? cose.get(k) : null);
  const kty = get(1);
  const alg = get(3);
  const crv = get(-1);
  const x = get(-2);
  const y = get(-3);
  if (kty !== 2 || alg !== -7 || crv !== 1 || !Buffer.isBuffer(x) || !Buffer.isBuffer(y) || x.length !== 32 || y.length !== 32) return null;
  return { kty: 'EC', crv: 'P-256', x: x.toString('base64url'), y: y.toString('base64url') };
}

function parseAuthData(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 37) return null;
  const flags = buf[32];
  const out = {
    rpIdHash: buf.subarray(0, 32),
    flags,
    counter: buf.readUInt32BE(33),
    up: Boolean(flags & 0x01),
    uv: Boolean(flags & 0x04),
    at: Boolean(flags & 0x40),
    credentialId: null,
    publicKeyJwk: null
  };
  if (out.at) {
    let pos = 37 + 16;
    if (buf.length < pos + 2) return out;
    const idLen = buf.readUInt16BE(pos);
    pos += 2;
    if (buf.length < pos + idLen) return out;
    out.credentialId = buf.subarray(pos, pos + idLen).toString('base64url');
    pos += idLen;
    try {
      out.publicKeyJwk = coseToJwk(cborDecode(buf, pos).value);
    } catch {
      out.publicKeyJwk = null;
    }
  }
  return out;
}

function decodeJsonB64(value) {
  try {
    return JSON.parse(Buffer.from(String(value || ''), 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

app.get('/api/faceid/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(faceidStatus(originOf(req)));
});

app.post('/api/faceid/register/options', (req, res) => {
  const origin = originOf(req);
  const rpId = (() => { try { return new URL(origin).hostname; } catch { return ''; } })();
  if (!rpId) return res.status(400).json(fail('faceid_bad_origin', 'Face ID needs a normal web address, sir.', 'Bad origin: ' + origin));
  const challenge = newChallenge('register', rpId, origin);
  res.json({
    ok: true,
    origin,
    publicKey: {
      challenge,
      rp: { id: rpId, name: 'BORIS' },
      user: { id: FACEID_USER_ID, name: 'jarvis-owner', displayName: 'Boris owner' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      timeout: 60000,
      attestation: 'none',
      // No platform lock: a synced passkey, a phone used from a computer
      // (QR code) and a security key can all be used here.
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      excludeCredentials: faceidState.credentials.filter((c) => c.origin === origin).map((c) => ({ type: 'public-key', id: c.id }))
    }
  });
});

app.post('/api/faceid/register/verify', (req, res) => {
  const bad = (technical) => res.status(400).json(fail('faceid_bad', 'Face ID setup did not finish, sir. Press “Turn on Face ID lock” again.', technical));
  try {
    const body = req.body || {};
    const origin = originOf(req);
    const clientData = decodeJsonB64(body.clientDataJSON);
    if (!clientData || clientData.type !== 'webauthn.create') return bad('clientData type');
    const ch = takeChallenge(clientData.challenge, 'register');
    if (!ch || ch.origin !== origin || clientData.origin !== origin) return bad('challenge or origin mismatch');
    const att = Buffer.from(String(body.attestationObject || ''), 'base64url');
    const decoded = cborDecode(att, 0).value;
    const authData = decoded instanceof Map ? decoded.get('authData') : null;
    if (!Buffer.isBuffer(authData)) return bad('attestation has no authData');
    const parsed = parseAuthData(authData);
    if (!parsed || !parsed.at || !parsed.publicKeyJwk || !parsed.credentialId) return bad('no usable public key (only Face ID / screen lock keys with ES256 work)');
    if (!safeEqualBuf(parsed.rpIdHash, sha256(Buffer.from(ch.rpId)))) return bad('rpIdHash mismatch');
    if (!parsed.up || !parsed.uv) return bad('user was not verified');
    const id = String(body.id || parsed.credentialId);
    if (id !== parsed.credentialId) return bad('credential id mismatch');
    // When the lock is already on, only someone who unlocked with a passkey or
    // the recovery code can add a new passkey on another device.
    if (faceidState.enabled) {
      if (!hasFaceidSetupToken(body.setupToken)) {
        return res.status(401).json(fail('faceid_need_unlock', 'Type your recovery code first, sir, then add Face ID on this device.', 'no setup token'));
      }
      faceidSetupTokens.delete(String(body.setupToken));
    }
    faceidState.credentials = faceidState.credentials.filter((c) => c.id !== id);
    faceidState.credentials.push({
      id,
      rpId: ch.rpId,
      origin,
      publicKeyJwk: parsed.publicKeyJwk,
      counter: parsed.counter,
      createdAt: Date.now(),
      label: cleanTaskText(body.label, 40) || 'This device'
    });
    faceidState.enabled = true;
    faceidState.enabledAt = faceidState.enabledAt || Date.now();
    let recoveryCode = '';
    if (!faceidState.recovery || !faceidState.recoveryCode) {
      recoveryCode = makeRecoveryCode();
      faceidState.recovery = hashRecovery(recoveryCode);
      faceidState.recoveryCode = recoveryCode;
    }
    saveFaceid();
    return res.json({ ok: true, enabled: true, recoveryCode: recoveryCode || undefined, status: faceidStatus(origin) });
  } catch (err) {
    return bad((err && err.message) || 'bad request');
  }
});

app.post('/api/faceid/login/options', (req, res) => {
  if (!faceidState.enabled) return res.status(400).json(fail('faceid_not_on', 'Face ID lock is not on, sir.', 'not enabled'));
  const origin = originOf(req);
  const here = faceidState.credentials.filter((c) => c.origin === origin);
  if (!here.length) return res.status(401).json(fail('faceid_unknown', 'This device is not set up for this address, sir. Use your recovery code, or turn the lock on again in Settings.', 'no credential for ' + origin));
  const challenge = newChallenge('login', here[0].rpId, origin);
  res.json({
    ok: true,
    publicKey: {
      challenge,
      rpId: here[0].rpId,
      timeout: 60000,
      userVerification: 'required',
      allowCredentials: here.map((c) => ({ type: 'public-key', id: c.id }))
    }
  });
});

app.post('/api/faceid/login/verify', (req, res) => {
  const bad = (status, code, message, technical) => res.status(status).json(fail(code, message, technical));
  try {
    const body = req.body || {};
    if (!faceidState.enabled) return bad(400, 'faceid_not_on', 'Face ID lock is not on, sir.', 'not enabled');
    const origin = originOf(req);
    const cred = faceidState.credentials.find((c) => c.id === String(body.id || ''));
    if (!cred || cred.origin !== origin) return bad(401, 'faceid_unknown', 'This device is not set up for this address, sir. Use your recovery code.', 'unknown credential for ' + origin);
    const clientData = decodeJsonB64(body.clientDataJSON);
    if (!clientData || clientData.type !== 'webauthn.get') return bad(401, 'faceid_bad', 'Face ID did not confirm it was you, sir. Try again.', 'clientData type');
    const ch = takeChallenge(clientData.challenge, 'login');
    if (!ch || ch.origin !== origin || ch.rpId !== cred.rpId || clientData.origin !== cred.origin) return bad(401, 'faceid_bad', 'The Face ID check timed out, sir. Press Unlock again.', 'challenge or origin mismatch');
    const authData = Buffer.from(String(body.authenticatorData || ''), 'base64url');
    const parsed = parseAuthData(authData);
    if (!parsed || !parsed.up || !parsed.uv) return bad(401, 'faceid_bad', 'Face ID needs your face, fingerprint or screen lock to confirm it is you, sir.', 'user was not verified');
    if (!safeEqualBuf(parsed.rpIdHash, sha256(Buffer.from(cred.rpId)))) return bad(401, 'faceid_bad', 'That Face ID answer is not for Boris, sir.', 'rpIdHash mismatch');
    const rawClient = Buffer.from(String(body.clientDataJSON || ''), 'base64url');
    const sig = Buffer.from(String(body.signature || ''), 'base64url');
    let ok = false;
    try {
      const key = crypto.createPublicKey({ key: cred.publicKeyJwk, format: 'jwk' });
      ok = crypto.verify('sha256', Buffer.concat([authData, sha256(rawClient)]), { key, dsaEncoding: 'der' }, sig);
    } catch {
      ok = false;
    }
    if (!ok) return bad(401, 'faceid_bad', 'That Face ID answer did not match this device, sir. Try again.', 'signature mismatch');
    if (parsed.counter > 0 && cred.counter > 0 && parsed.counter <= cred.counter) return bad(401, 'faceid_bad', 'That Face ID answer looks reused, sir. Try again.', 'counter did not move');
    if (parsed.counter > cred.counter) {
      cred.counter = parsed.counter;
      saveFaceid();
    }
    return res.json({ ok: true, status: faceidStatus(origin), setupToken: makeFaceidSetupToken() });
  } catch (err) {
    return bad(400, 'faceid_bad', 'Face ID did not finish, sir. Try again.', (err && err.message) || 'bad request');
  }
});

app.post('/api/faceid/recovery', (req, res) => {
  if (!faceidState.enabled || !faceidState.recovery) return res.status(400).json(fail('faceid_not_on', 'Face ID lock is not on, sir.', 'not enabled'));
  const now = Date.now();
  if (faceidRecoveryBlock > now) {
    const out = fail('faceid_wait', 'Too many wrong codes, sir. Wait a minute and try again.', 'too many tries');
    out.retryAfter = Math.ceil((faceidRecoveryBlock - now) / 1000);
    return res.status(429).json(out);
  }
  const code = String((req.body || {}).code || '');
  if (!checkRecovery(code)) {
    faceidRecoveryFails += 1;
    if (faceidRecoveryFails >= 5) {
      faceidRecoveryBlock = now + 60 * 1000;
      faceidRecoveryFails = 0;
    }
    return res.status(401).json(fail('faceid_wrong', 'That recovery code is not right, sir.', 'wrong code'));
  }
  faceidRecoveryFails = 0;
  res.json({ ok: true, status: faceidStatus(originOf(req)), setupToken: makeFaceidSetupToken() });
});

// Show the recovery code again in Settings (a new code is made if the old
// one was never kept, for example after an upgrade).
app.post('/api/faceid/recovery-code', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!faceidState.enabled) return res.status(400).json(fail('faceid_not_on', 'Face ID lock is not on, sir.', 'not enabled'));
  if (!faceidState.recovery || !faceidState.recoveryCode) {
    const code = makeRecoveryCode();
    faceidState.recovery = hashRecovery(code);
    faceidState.recoveryCode = code;
    saveFaceid();
  }
  res.json({ ok: true, code: faceidState.recoveryCode });
});

// Lock Boris on every device that has it open. Each browser checks the status
// every few seconds and shows its lock screen when lockedAt does not match the
// value it saw when it was last unlocked.
app.post('/api/faceid/lock-all', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!faceidState.enabled) return res.status(400).json(fail('faceid_not_on', 'Face ID lock is off, sir.', 'not enabled'));
  faceidState.lockedAt = Date.now();
  saveFaceid();
  res.json({ ok: true, lockedAt: faceidState.lockedAt, status: faceidStatus(originOf(req)) });
});

app.post('/api/faceid/remove', (req, res) => {
  faceidState = { enabled: false, credentials: [], recovery: null, recoveryCode: '', enabledAt: 0, lockedAt: 0 };
  faceidChallenges.clear();
  faceidSetupTokens.clear();
  saveFaceid();
  res.json({ ok: true, status: faceidStatus(originOf(req)) });
});

// ---------------------------------------------------------------------------
// Permissions: safe actions (reading your inbox, calendar or files, opening
// apps, routine computer actions, music) run without a question. Five kinds
// of action ALWAYS need your approval first, every single time:
//   code.write    writing code (making an app writes code)
//   message.send  messaging people
//   money.spend   spending your money
//   files.delete  deleting files
//   code.push     pushing code
// "Approve once" in the browser calls POST /api/permissions/approve and gets a
// one-time token that works for two minutes. The protected routes below refuse
// the request without a valid token, so the question cannot be skipped from
// the page. Every yes, no and stopped request goes to data/permission-log.json.
//   GET  /api/permissions          -> categories + recent decisions (no secrets)
//   POST /api/permissions/approve  { category, summary } -> { token }
//   POST /api/permissions/deny     { category, summary, blocked } -> logs the no
// ---------------------------------------------------------------------------
const PERMISSION_APPROVAL_MS = 2 * 60 * 1000;
const PERMISSION_TOKEN_MAX = 20;
const PERMISSION_LOG_FILE = path.join(__dirname, 'data', 'permission-log.json');
const PERMISSION_LOG_MAX = 60;
const PERMISSION_SAFE = [
  { id: 'inbox.read', label: 'Read your inbox', connected: () => Boolean(googleReady() && googleTokens.refreshToken), note: 'Safe. Read-only through your Google link (Settings → Morning briefing).' },
  { id: 'calendar.read', label: 'Read your calendar', connected: () => Boolean(googleReady() && googleTokens.refreshToken), note: 'Safe. Read-only through your Google link (Settings → Morning briefing).' },
  { id: 'files.search', label: 'Search files on your computer', connected: () => false, note: 'Safe. File search is not built yet.' },
  { id: 'app.action', label: 'Open apps and routine computer actions', connected: () => Boolean(desktopConnectedDevice()), note: 'Safe. Opening an app runs at once; mouse and keyboard actions still show a confirm box.' },
  { id: 'music.play', label: 'Play music and videos', connected: () => true, note: 'Safe. YouTube always; Spotify too when its free keys are set.' }
];
const PERMISSION_APPROVAL = [
  { id: 'code.write', label: 'Write code', connected: () => true, note: 'Always asks first. Making an app writes code: a ready-made template or new code written by Boris for your idea.' },
  { id: 'message.send', label: 'Message people', connected: () => Boolean(desktopConnectedDevice()), note: 'Always asks first. Snapchat on your computer or Chromebook is the only message account: the helper sends a reply only after you press Approve. A screenshot reply is only written for you to copy.' },
  { id: 'money.spend', label: 'Spend your money', connected: () => false, note: 'Always asks first. No payment is connected, so nothing can be paid.' },
  { id: 'files.delete', label: 'Delete files', connected: () => false, note: 'Always asks first. Boris cannot delete files yet, so nothing can be lost.' },
  { id: 'code.push', label: 'Push code', connected: () => false, note: 'Always asks first. No code repository is connected, so nothing can be pushed.' }
];
const permissionTokens = new Map(); // token -> { category, summary, expires }
let permissionLog = loadPermissionLog();

function permissionDef(id) {
  return PERMISSION_SAFE.find((c) => c.id === id) || PERMISSION_APPROVAL.find((c) => c.id === id) || null;
}

function permissionIsApproval(id) {
  return PERMISSION_APPROVAL.some((c) => c.id === id);
}

function cleanPermissionText(raw, max) {
  return String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim().slice(0, max || 80);
}

function loadPermissionLog() {
  try {
    const parsed = JSON.parse(fs.readFileSync(PERMISSION_LOG_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e) => e && typeof e.category === 'string').slice(-PERMISSION_LOG_MAX);
  } catch {
    return [];
  }
}

function savePermissionLog() {
  try {
    fs.mkdirSync(path.dirname(PERMISSION_LOG_FILE), { recursive: true });
    fs.writeFileSync(PERMISSION_LOG_FILE, JSON.stringify(permissionLog, null, 2));
  } catch { /* keep the log in process memory only */ }
}

// how: 'approved' | 'declined' | 'blocked'
function logPermission(category, summary, how) {
  const def = permissionDef(category);
  permissionLog.push({
    at: Date.now(),
    category,
    label: def ? def.label : category,
    summary: cleanPermissionText(summary, 90),
    approved: how === 'approved',
    blocked: how === 'blocked',
    how
  });
  while (permissionLog.length > PERMISSION_LOG_MAX) permissionLog.shift();
  savePermissionLog();
}

function permissionState() {
  const shape = (c, group) => ({ id: c.id, group, label: c.label, connected: Boolean(c.connected()), note: c.note });
  return {
    ok: true,
    categories: PERMISSION_SAFE.map((c) => shape(c, 'safe')).concat(PERMISSION_APPROVAL.map((c) => shape(c, 'approval'))),
    log: permissionLog.slice(-8).reverse()
  };
}

// Check and burn a one-time approval token. Only POST /api/permissions/approve
// makes a token, so a request can only pass after you pressed "Approve once".
function takeApproval(rawToken, category) {
  const token = String(rawToken || '').trim();
  if (!token) return { ok: false, reason: 'missing' };
  const entry = permissionTokens.get(token);
  if (!entry) return { ok: false, reason: 'unknown' };
  if (entry.category !== category) return { ok: false, reason: 'wrong_category' };
  if (entry.expires <= Date.now()) { permissionTokens.delete(token); return { ok: false, reason: 'expired' }; }
  permissionTokens.delete(token); // one approval = one action
  return { ok: true };
}

function approvalRequired(res, category) {
  const def = permissionDef(category);
  return res.status(403).json(fail(
    'approval_required',
    `${def ? def.label : 'That action'} always needs your approval first, sir.`,
    `The action "${category}" needs a one-time approval token. Press Approve in the dialog, or call POST /api/permissions/approve first.`
  ));
}

app.get('/api/permissions', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(permissionState());
});

app.post('/api/permissions/approve', (req, res) => {
  const body = req.body || {};
  const category = String(body.category || '').trim();
  const def = permissionDef(category);
  if (!def) return res.status(400).json(fail('bad_category', 'I do not know that kind of permission, sir.', `Unknown permission category: ${category || '(empty)'}`));
  if (!permissionIsApproval(category)) {
    return res.status(400).json(fail('safe_action', 'That action is safe, sir. It needs no approval.', `"${category}" is in the safe group; only code.write, message.send and money.spend need an approval token.`));
  }
  const now = Date.now();
  for (const [t, entry] of permissionTokens) if (entry.expires <= now) permissionTokens.delete(t);
  while (permissionTokens.size >= PERMISSION_TOKEN_MAX) permissionTokens.delete(permissionTokens.keys().next().value);
  const token = crypto.randomBytes(18).toString('hex');
  const summary = cleanPermissionText(body.summary, 120);
  permissionTokens.set(token, { category, summary, expires: now + PERMISSION_APPROVAL_MS });
  logPermission(category, summary, 'approved');
  return res.json({ ok: true, token, category, expiresInSeconds: Math.round(PERMISSION_APPROVAL_MS / 1000) });
});

app.post('/api/permissions/deny', (req, res) => {
  const body = req.body || {};
  const category = String(body.category || '').trim();
  const def = permissionDef(category);
  if (!def || !permissionIsApproval(category)) {
    return res.status(400).json(fail('bad_category', 'I do not know that kind of permission, sir.', `Unknown or safe permission category: ${category || '(empty)'}`));
  }
  logPermission(category, body.summary, body.blocked ? 'blocked' : 'declined');
  return res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Computer helper: a small app on the user's computer polls for approved
// actions (mouse, keyboard, open app) and sends back the result.
// The browser never talks to the helper directly, and the helper never accepts
// free-form shell commands: only the fixed action list below.
//   POST /api/desktop/pairing-code  -> { code, expiresInSeconds, serverUrl }
//   POST /api/desktop/pair          { code, name } -> { deviceId, token }
//   GET  /api/desktop/poll          (helper, long poll) -> { command } or 204
//   POST /api/desktop/result        (helper) { id, ok, message }
//   GET  /api/desktop/status        -> pairing / online state (no secrets)
//   POST /api/desktop/command       { action, ...params } -> runs after confirm
// ---------------------------------------------------------------------------
const DESKTOP_APPS = [
  'notepad', 'calculator', 'paint', 'explorer', 'settings', 'cmd', 'powershell', 'terminal',
  'chrome', 'edge', 'firefox', 'browser', 'spotify', 'word', 'excel', 'powerpoint', 'outlook',
  'discord', 'steam', 'vscode', 'taskmgr', 'camera', 'photos', 'control', 'store'
];
const DESKTOP_KEY_BASES = [
  'enter', 'tab', 'escape', 'space', 'backspace', 'delete', 'insert', 'up', 'down', 'left', 'right',
  'home', 'end', 'pageup', 'pagedown', 'win',
  'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12'
];
const DESKTOP_MODS = ['ctrl', 'alt', 'shift', 'win'];
const DESKTOP_DEVICES_FILE = path.join(__dirname, 'data', 'desktop-devices.json');
const DESKTOP_ONLINE_MS = 18000;
const DESKTOP_CODE_TTL_MS = 10 * 60 * 1000;
let desktopDevices = loadDesktopDevices();
const desktopCodes = new Map(); // code -> expires
const desktopPollWaiters = new Map(); // deviceId -> { res, timer }
const desktopPending = new Map(); // command id -> { deviceId, timer, resolve }
const desktopQueue = []; // commands waiting for the helper's next poll
const desktopPairTries = new Map(); // ip -> { count, until }
let desktopLast = null;

function hashDeviceToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function loadDesktopDevices() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DESKTOP_DEVICES_FILE, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((d) => d && typeof d.id === 'string' && typeof d.hash === 'string')
      .map((d) => ({
        id: d.id.slice(0, 32),
        name: String(d.name || 'My computer').slice(0, 40),
        hash: d.hash,
        pairedAt: Number(d.pairedAt) || Date.now(),
        lastSeen: 0
      }));
  } catch {
    return [];
  }
}

function saveDesktopDevices() {
  try {
    fs.mkdirSync(path.dirname(DESKTOP_DEVICES_FILE), { recursive: true });
    fs.writeFileSync(DESKTOP_DEVICES_FILE, JSON.stringify(
      desktopDevices.map(({ id, name, hash, pairedAt }) => ({ id, name, hash, pairedAt })), null, 2
    ));
  } catch { /* keep the pairing in process memory only */ }
}

function desktopConnectedDevice() {
  const now = Date.now();
  // Prefer a helper that is waiting on a poll right now, then any recent one.
  // If more than one is online, the newest pairing wins, so a Chromebook
  // extension added later takes over from an older desktop helper.
  const byNewest = (a, b) => (Number(b.pairedAt) || 0) - (Number(a.pairedAt) || 0);
  const waiting = desktopDevices.filter((d) => desktopPollWaiters.has(d.id)).sort(byNewest);
  if (waiting.length) return waiting[0];
  const recent = desktopDevices.filter((d) => now - d.lastSeen < DESKTOP_ONLINE_MS).sort(byNewest);
  return recent[0] || null;
}

function desktopStatus() {
  const online = desktopConnectedDevice();
  return {
    devices: desktopDevices.length,
    online: Boolean(online),
    deviceName: online ? online.name : '',
    lastResult: desktopLast
  };
}

function desktopAuth(req, res, next) {
  const id = String(req.headers['x-jarvis-device'] || '');
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const device = desktopDevices.find((d) => d.id === id);
  if (!device || !token || hashDeviceToken(token) !== device.hash) {
    return res.status(401).json(fail('bad_helper', 'This computer helper is not paired with me, sir.', 'Pair the helper again with a new code from the Computer panel.'));
  }
  device.lastSeen = Date.now();
  req.desktopDevice = device;
  return next();
}

function cleanDesktopCodes() {
  const now = Date.now();
  for (const [code, expires] of desktopCodes) if (expires <= now) desktopCodes.delete(code);
}

function cleanPairTries() {
  const now = Date.now();
  for (const [ip, entry] of desktopPairTries) if (entry.until <= now) desktopPairTries.delete(ip);
}

function validateDesktopKey(raw) {
  const parts = String(raw || '').toLowerCase().trim().split('+').filter(Boolean);
  if (parts.length < 1 || parts.length > 4) return '';
  const base = parts.pop();
  const single = /^[a-z0-9]$/.test(base);
  if (!single && !DESKTOP_KEY_BASES.includes(base)) return '';
  const mods = [];
  for (const m of parts) {
    if (!DESKTOP_MODS.includes(m) || mods.includes(m)) return '';
    mods.push(m);
  }
  mods.sort((a, b) => DESKTOP_MODS.indexOf(a) - DESKTOP_MODS.indexOf(b));
  return [...mods, base].join('+');
}

// Fixed action list. Nothing here can run a shell command or open an unlisted app.
function normalizeDesktopCommand(action, raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  if (action === 'open_app') {
    const app = String(p.app || '').toLowerCase().trim();
    return DESKTOP_APPS.includes(app) ? { action, params: { app } } : null;
  }
  if (action === 'type_text') {
    const text = String(p.text == null ? '' : p.text).replace(/\u0000/g, '').slice(0, 500);
    return text.trim() ? { action, params: { text } } : null;
  }
  if (action === 'press_key') {
    const key = validateDesktopKey(p.key);
    return key ? { action, params: { key } } : null;
  }
  if (action === 'mouse_move') {
    if (p.to === 'center') return { action, params: { to: 'center' } };
    const dx = clampInt(p.dx, -2000, 2000);
    const dy = clampInt(p.dy, -2000, 2000);
    if (!dx && !dy) return null;
    return { action, params: { dx, dy } };
  }
  if (action === 'click') {
    const button = String(p.button || '').toLowerCase().trim();
    return ['left', 'right', 'double'].includes(button) ? { action, params: { button } } : null;
  }
  if (action === 'scroll') {
    const clicks = clampInt(p.clicks, -30, 30);
    return clicks ? { action, params: { clicks } } : null;
  }
  return null;
}

function clampInt(value, min, max) {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, n));
}

function flushDesktopQueue() {
  for (let i = 0; i < desktopQueue.length;) {
    const cmd = desktopQueue[i];
    const waiter = desktopPollWaiters.get(cmd.deviceId);
    if (!waiter) { i++; continue; }
    desktopQueue.splice(i, 1);
    desktopPollWaiters.delete(cmd.deviceId);
    clearTimeout(waiter.timer);
    const dev = desktopDevices.find((d) => d.id === cmd.deviceId);
    if (dev) dev.lastSeen = Date.now();
    if (!waiter.res.writableEnded) waiter.res.json({ command: cmd });
  }
}

app.post('/api/desktop/pairing-code', (req, res) => {
  cleanDesktopCodes();
  let code = '';
  do { code = String(crypto.randomInt(0, 1000000)).padStart(6, '0'); } while (desktopCodes.has(code));
  desktopCodes.set(code, Date.now() + DESKTOP_CODE_TTL_MS);
  // A public address in PUBLIC_URL (a tunnel or a hosted copy) is the one a
  // helper on another device can reach, so it comes first. Next is the address
  // the browser actually opened (Origin, then Referer), then the proxy headers.
  let serverUrl = '';
  if (PUBLIC_URL && /^https?:\/\/[^\s/]+$/i.test(PUBLIC_URL)) serverUrl = PUBLIC_URL;
  const origin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
  if (!serverUrl && /^https?:\/\/[^\s/]+$/i.test(origin)) serverUrl = origin;
  if (!serverUrl) {
    try {
      const ref = new URL(String(req.headers.referer || ''));
      if (ref.protocol === 'http:' || ref.protocol === 'https:') serverUrl = ref.origin;
    } catch { /* no usable referer */ }
  }
  if (!serverUrl) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    serverUrl = host ? `${proto}://${host}` : '';
  }
  res.json({ ok: true, code, expiresInSeconds: Math.round(DESKTOP_CODE_TTL_MS / 1000), serverUrl });
});

app.post('/api/desktop/pair', (req, res) => {
  cleanDesktopCodes();
  cleanPairTries();
  const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
  const tries = desktopPairTries.get(ip);
  if (tries && tries.count >= 10) {
    return res.status(429).json(fail('too_many_tries', 'Too many wrong pairing codes, sir. Wait a few minutes and try again.', 'Too many pairing attempts from this address. Try again in 10 minutes.'));
  }
  const body = req.body || {};
  const code = String(body.code || '').replace(/\D/g, '').slice(0, 6);
  const shown = code.length === 6 ? code : ((code.match(/.{1,3}/g) || []).join(' '));
  const name = String(body.name || 'My computer').replace(/[^\w .()'-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'My computer';
  const expires = desktopCodes.get(code);
  if (!expires || expires <= Date.now()) {
    const entry = desktopPairTries.get(ip) || { count: 0, until: Date.now() + 10 * 60 * 1000 };
    entry.count += 1;
    desktopPairTries.set(ip, entry);
    return res.status(400).json(fail('bad_pairing_code', `That pairing code is not valid${shown ? ' (' + shown + ')' : ''}, sir. Get a new code from the Computer panel.`, 'The pairing code is wrong or expired. Pairing codes work once and last 10 minutes.'));
  }
  desktopCodes.delete(code);
  const token = crypto.randomBytes(24).toString('hex');
  const device = { id: crypto.randomBytes(8).toString('hex'), name, hash: hashDeviceToken(token), pairedAt: Date.now(), lastSeen: 0 };
  // Keep the list small: drop the oldest helper if there are more than five.
  desktopDevices.push(device);
  while (desktopDevices.length > 5) desktopDevices.shift();
  saveDesktopDevices();
  console.log(`  Computer helper paired: ${name}`);
  return res.json({ ok: true, deviceId: device.id, token, name });
});

// The helper waits here for the next approved action (long poll, up to 20 s).
app.get('/api/desktop/poll', desktopAuth, (req, res) => {
  const device = req.desktopDevice;
  const old = desktopPollWaiters.get(device.id);
  if (old) {
    clearTimeout(old.timer);
    desktopPollWaiters.delete(device.id);
    if (!old.res.writableEnded) old.res.status(204).end();
  }
  const ready = desktopQueue.findIndex((c) => c.deviceId === device.id);
  if (ready >= 0) {
    const [cmd] = desktopQueue.splice(ready, 1);
    device.lastSeen = Date.now();
    return res.json({ command: cmd });
  }
  const waitMs = Math.min(20000, Math.max(5000, (Number(req.query.wait) || 15) * 1000));
  const waiter = { res, timer: 0 };
  waiter.timer = setTimeout(() => {
    if (desktopPollWaiters.get(device.id) === waiter) desktopPollWaiters.delete(device.id);
    if (!res.writableEnded) res.status(204).end();
  }, waitMs);
  desktopPollWaiters.set(device.id, waiter);
  res.on('close', () => {
    if (desktopPollWaiters.get(device.id) === waiter) desktopPollWaiters.delete(device.id);
    clearTimeout(waiter.timer);
  });
});

app.post('/api/desktop/result', desktopAuth, (req, res) => {
  const body = req.body || {};
  const id = String(body.id || '');
  const entry = desktopPending.get(id);
  if (!entry || entry.deviceId !== req.desktopDevice.id) {
    return res.status(404).json(fail('unknown_command', 'That computer action is no longer waiting, sir.', 'The action timed out or was already answered.'));
  }
  desktopPending.delete(id);
  entry.resolve({
    ok: Boolean(body.ok),
    message: String(body.message || '').replace(/\s+/g, ' ').trim().slice(0, 300)
  });
  res.json({ ok: true });
});

app.get('/api/desktop/status', (req, res) => {
  res.json(desktopStatus());
});

app.post('/api/desktop/command', async (req, res) => {
  const body = req.body || {};
  const cmd = normalizeDesktopCommand(String(body.action || ''), body.params || body);
  if (!cmd) {
    return res.status(400).json(fail('bad_request', 'I cannot do that on your computer, sir.', 'Unknown or invalid desktop action. Allowed: open_app, type_text, press_key, mouse_move, click, scroll.'));
  }
  const device = desktopConnectedDevice();
  if (!device) {
    const paired = desktopDevices.length > 0;
    return res.status(503).json(fail(
      paired ? 'helper_offline' : 'helper_not_paired',
      paired
        ? 'My computer helper is not connected, sir. Start it on your computer and try again.'
        : 'My computer helper is not paired yet, sir. Open the Computer panel and pair it first.',
      paired
        ? 'No helper answered recently. Run "npm run helper" on your computer and keep it open.'
        : 'Run "npm run helper" on your computer, then enter the code from the Computer panel.'
    ));
  }
  // Permissions: a request that sends a message or spends money always needs
  // your one-time approval (sent by the browser after you press "Approve once").
  const risk = String(body.risk || '').trim();
  if (risk && !permissionIsApproval(risk)) {
    return res.status(400).json(fail('bad_request', 'I do not know that kind of permission, sir.', `Unknown permission category for risk: ${risk || '(empty)'}`));
  }
  if (risk) {
    const approval = takeApproval(body.approval, risk);
    if (!approval.ok) return approvalRequired(res, risk);
  }
  if (desktopPending.size >= 5) {
    return res.status(429).json(fail('busy', 'I am already busy with another computer action, sir. Give me a moment.', 'Five desktop actions are already waiting for the helper.'));
  }
  const id = crypto.randomBytes(9).toString('hex');
  const command = { id, action: cmd.action, params: cmd.params, createdAt: Date.now() };
  const result = await new Promise((resolve) => {
    const timer = setTimeout(() => {
      desktopPending.delete(id);
      const i = desktopQueue.findIndex((c) => c.id === id);
      if (i >= 0) desktopQueue.splice(i, 1);
      resolve({ timeout: true });
    }, 15000);
    desktopPending.set(id, {
      deviceId: device.id,
      timer,
      resolve: (out) => { clearTimeout(timer); resolve(out); }
    });
    desktopQueue.push({ id, deviceId: device.id, action: cmd.action, params: cmd.params, createdAt: command.createdAt });
    flushDesktopQueue();
  });
  if (result.timeout) {
    const f = fail('helper_timeout', 'The computer helper did not answer, sir. Check that it is still running.', 'The action was sent but no result came back within 15 seconds. The helper may be blocked by a permission prompt.');
    return res.status(504).json(f);
  }
  desktopLast = {
    ok: Boolean(result.ok),
    message: result.message || (result.ok ? 'Done.' : 'The action failed.'),
    at: Date.now(),
    deviceName: device.name
  };
  if (!result.ok) {
    return res.status(502).json(fail('helper_failed', result.message || 'I could not do that on your computer, sir.', `Helper (${device.name}) reported: ${result.message || 'unknown error'}`));
  }
  return res.json({ ok: true, message: desktopLast.message, deviceName: device.name });
});

// Send one action to a paired helper and wait for its answer. Used by the
// Snapchat reply route. The action and its params come from server code only.
function runDesktopAction(device, action, params, timeoutMs) {
  if (desktopPending.size >= 5) return Promise.resolve({ busy: true });
  const id = crypto.randomBytes(9).toString('hex');
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      desktopPending.delete(id);
      const i = desktopQueue.findIndex((c) => c.id === id);
      if (i >= 0) desktopQueue.splice(i, 1);
      resolve({ timeout: true });
    }, Math.max(5000, Number(timeoutMs) || 15000));
    desktopPending.set(id, {
      deviceId: device.id,
      timer,
      resolve: (out) => { clearTimeout(timer); resolve(out); }
    });
    desktopQueue.push({ id, deviceId: device.id, action, params, createdAt: Date.now() });
    flushDesktopQueue();
  });
}

// ---------------------------------------------------------------------------
// Snapchat replies. Snapchat gives no outside app a way to read or send a
// personal chat, so there are two free ways:
//  1. A screenshot of the chat, read by the vision model. Boris writes a
//     reply for the user to copy. Nothing is sent by Boris.  POST /api/snapchat/read
//  2. Snapchat Web (web.snapchat.com) open in a Chrome tab on the user's
//     computer or Chromebook, with the paired helper. The helper sends new
//     chats here, Boris writes a reply, and the reply is sent ONLY after the
//     user presses Approve (one-time token for "message.send").
//   POST /api/desktop/snapchat/incoming  (helper) { friend, text, messageId, convId } or { ping: true }
//   GET  /api/snapchat/status            -> helper state + waiting replies (no tokens)
//   POST /api/snapchat/send              { id, text, approval } -> sends one reply
//   POST /api/snapchat/dismiss           { id } -> drops a waiting reply
// Snapchat's rules do not allow plugins, and an account can be locked for
// using one. The user is told this in the page and in the README.
// ---------------------------------------------------------------------------
const SNAP_MAX_TEXT = 500;
const snapchatPending = []; // { id, friend, text, messageId, convId, draft, at }
const snapchatSeenIds = []; // message ids already taken in (last 200)
let snapchatHelperAt = 0;
let snapchatLast = null;
const SNAP_HISTORY_SESSION = 'jarvis-home'; // the shared conversation on every device

// A Snapchat chat read on the computer is added to the shared conversation, so
// the phone and every other device show it in the Transcript, and the brain
// knows about it. Entries carry the tag "SNAPCHAT" so they are easy to tell
// apart from what you said to Boris.
function snapAddHistory(role, text, tag) {
  try {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 400);
    if (!clean) return;
    const session = getSession(SNAP_HISTORY_SESSION);
    const entry = { role: role === 'user' ? 'user' : 'assistant', content: clean };
    if (tag) entry.tag = String(tag).slice(0, 16);
    session.messages.push(entry);
    trimSession(session);
    saveSessions();
  } catch { /* the waiting reply still works */ }
}

// One short reply written as the user (not as Boris). Nothing is saved.
async function snapDraftReply(content) {
  if (!brainReady()) return '';
  const instructions = 'You write ONE short reply that the user can send on Snapchat. You are not Boris in this message: write as the user, in the first person, casual and friendly, like a real Snapchat message. One short sentence, under 20 words. Plain text only: no quotes, no markdown, no preamble. No emoji unless the friend used one. If the message is unclear, write a natural short reply that moves the chat along. Answer with the reply text only.';
  const history = [{ role: 'user', content: String(content || '').slice(0, 1200) }];
  const startedAt = Date.now();
  for (const provider of brainProviders(false)) {
    if (Date.now() - startedAt > 12000) break;
    try {
      const upstream = await fetch(provider.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(brainPayload(provider, instructions, history, false, 220)),
        signal: AbortSignal.timeout(14000)
      });
      if (!upstream.ok) {
        const detail = await readUpstreamDetail(upstream);
        console.warn(`  Snapchat draft failed: ${provider.label} HTTP ${upstream.status}${detail ? ' - ' + String(detail).slice(0, 140) : ''}`);
        noteBrainFailure(provider, upstream.status);
        continue; // try the spare brain
      }
      const data = await upstream.json();
      let reply = String((data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '').trim();
      reply = reply.replace(/^["'\u201c\u201d]+|["'\u201c\u201d]+$/g, '').replace(/\s+/g, ' ').trim();
      if (reply) return reply.slice(0, 300);
    } catch (err) { console.warn('  Snapchat draft failed: ' + ((err && err.message) || err)); /* try the spare brain */ }
  }
  return '';
}

// Read the newest message from the other person in a chat screenshot.
async function snapReadImage(image, address) {
  const system = `You are Boris, a careful assistant. You read a screenshot of a chat (often Snapchat) for the user, called "${address}". Find the newest message from the OTHER person in the chat. Messages from the phone owner are usually on the right side or in a different colour; do not report those. Answer in exactly two short lines: "Friend: <their name, or unknown>" and "Message: <their newest message text>". If there are several unanswered messages from the other person at the end, join them in order with one space. If the picture is not a chat, answer exactly: Not a chat. Do not add anything else.`;
  const payload = {
    model: VISION_MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: [{ type: 'text', text: 'Read this chat screenshot.' }, { type: 'image_url', image_url: { url: image } }] }
    ],
    temperature: 0.1,
    max_completion_tokens: 240
  };
  if (/^qwen\//i.test(VISION_MODEL)) payload.reasoning_effort = 'none';
  try {
    const r = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45000)
    });
    const raw = await r.text();
    let data = null;
    try { data = JSON.parse(raw); } catch { data = null; }
    if (!r.ok) {
      const detail = data && data.error && data.error.message ? data.error.message : raw.slice(0, 200);
      if (r.status === 429) return { ok: false, status: 429, code: 'vision_rate_limit', message: 'I can look at only a few pictures a minute on the free plan, sir. Wait a moment and try again.', technical: 'Groq vision rate limit: ' + detail };
      if (r.status === 401 || r.status === 403) return { ok: false, status: 401, code: 'bad_groq_key', message: 'My access key was refused, so I cannot read the picture, sir.', technical: 'Groq rejected GROQ_API_KEY: ' + detail };
      if (r.status === 400 || r.status === 413) return { ok: false, status: 400, code: 'vision_error', message: 'I could not read that picture, sir. Try another screenshot.', technical: `Groq vision HTTP ${r.status}: ${detail}` };
      return { ok: false, status: 502, code: 'vision_unavailable', message: 'My eyes are not answering at the moment, sir. Try again shortly.', technical: `Groq vision failed: HTTP ${r.status} - ${detail}` };
    }
    const msg = data && data.choices && data.choices[0] && data.choices[0].message;
    const read = visionClean(msg && msg.content);
    if (!read) return { ok: false, status: 502, code: 'vision_empty', message: 'I could not read the chat in that picture, sir. Use a clearer screenshot.', technical: 'Empty vision answer from ' + VISION_MODEL };
    return { ok: true, text: read };
  } catch (err) {
    return { ok: false, status: 502, code: 'vision_unavailable', message: 'My eyes are not answering at the moment, sir. Try again shortly.', technical: 'Groq vision request failed: ' + ((err && err.message) || err) };
  }
}

// A chat screenshot -> what the friend said + a short reply to copy.
app.post('/api/snapchat/read', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!visionReady()) return res.status(503).json(fail('vision_not_set', 'I cannot read pictures yet, sir. My vision model is not set up.', 'Set GROQ_API_KEY and VISION_MODEL in .env, then restart the server.'));
  const body = req.body || {};
  const image = typeof body.image === 'string' ? body.image : '';
  if (!VISION_DATA_URL.test(image)) return res.status(400).json(fail('vision_bad_image', 'That picture is not in a form I can read, sir. Pick the screenshot again.', 'image must be a data URL: data:image/png|jpeg|webp;base64,...'));
  if (image.length > VISION_MAX_CHARS) return res.status(413).json(fail('vision_too_big', 'That picture is too large for me, sir. Take a smaller screenshot and try again.', 'image data is over ' + VISION_MAX_CHARS + ' characters'));
  const address = cleanTaskText(body.address, 24) || 'sir';
  const read = await snapReadImage(image, address);
  if (!read.ok) return res.status(read.status).json(fail(read.code, read.message, read.technical));
  if (/^not a chat\b/i.test(read.text)) {
    return res.json({ ok: true, read: read.text, reply: '', notChat: true });
  }
  const reply = await snapDraftReply('Here is what was read from a chat screenshot:\n' + read.text + '\nWrite the user\'s reply to the newest message from the other person.');
  return res.json({ ok: true, read: read.text, reply, model: VISION_MODEL });
});

// The helper tells Boris about a new Snapchat chat (or sends a quiet ping
// while it watches). It never gets a reply from here: the user approves first.
app.post('/api/desktop/snapchat/incoming', desktopAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};
  snapchatHelperAt = Date.now();
  if (body.ping) return res.json({ ok: true, pending: snapchatPending.length });
  const friend = cleanTaskText(body.friend, 40) || 'A friend';
  const text = cleanTaskText(body.text, 600);
  const convId = cleanTaskText(body.convId, 120);
  const messageId = cleanTaskText(body.messageId, 140);
  if (!text || !messageId || !convId) return res.json({ ok: true, ignored: true });
  if (snapchatSeenIds.includes(messageId)) return res.json({ ok: true, duplicate: true });
  snapchatSeenIds.push(messageId);
  while (snapchatSeenIds.length > 200) snapchatSeenIds.shift();
  while (snapchatPending.length >= 4) snapchatPending.shift(); // keep the newest four
  const draft = await snapDraftReply(`Friend: ${friend}\nTheir Snapchat message: ${text}`);
  const item = { id: 'snap-' + crypto.randomBytes(6).toString('hex'), friend, text, messageId, convId, draft, at: Date.now() };
  snapchatPending.push(item);
  snapAddHistory('user', `Snapchat from ${friend}: ${text}`, 'SNAPCHAT');
  console.log(`  Snapchat: new message from ${friend} (reply drafted: ${draft ? 'yes' : 'no'})`);
  return res.json({ ok: true, id: item.id, draft });
});

app.get('/api/snapchat/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const device = desktopConnectedDevice();
  res.json({
    ok: true,
    helper: { online: Boolean(device), deviceName: device ? device.name : '' },
    watching: Boolean(device) && Date.now() - snapchatHelperAt < 25000,
    pending: snapchatPending.map(({ id, friend, text, draft, at }) => ({ id, friend, text, draft, at })),
    last: snapchatLast
  });
});

app.post('/api/snapchat/send', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body || {};
  const id = String(body.id || '');
  const idx = snapchatPending.findIndex((p) => p.id === id);
  if (idx < 0) return res.status(404).json(fail('snapchat_gone', 'That Snapchat reply is no longer waiting, sir.', 'The pending reply was already sent, dismissed or replaced.'));
  const item = snapchatPending[idx];
  // Permissions: messaging people always needs your one-time approval.
  const approval = takeApproval(body.approval, 'message.send');
  if (!approval.ok) return approvalRequired(res, 'message.send');
  const text = cleanTaskText(body.text, SNAP_MAX_TEXT) || item.draft;
  if (!text) return res.status(400).json(fail('bad_request', 'There is no reply text to send, sir.', 'Empty reply text and no draft.'));
  const device = desktopConnectedDevice();
  if (!device) {
    return res.status(503).json(fail('helper_offline', 'My computer helper is not connected, sir. Keep the Snapchat tab open on your computer and try again.', 'No paired helper answered recently. Run the helper or extension and keep the Snapchat Web tab open.'));
  }
  const out = await runDesktopAction(device, 'snapchat_reply', {
    friend: item.friend, convId: item.convId, messageId: item.messageId, text
  }, 20000);
  if (out.busy) return res.status(429).json(fail('busy', 'I am already busy with another computer action, sir. Give me a moment.', 'Five desktop actions are already waiting for the helper.'));
  if (out.timeout) return res.status(504).json(fail('helper_timeout', 'The computer helper did not answer, sir. Check that the Snapchat tab is still open.', 'The Snapchat reply was sent to the helper but no result came back within 20 seconds.'));
  if (!out.ok) return res.status(502).json(fail('snapchat_failed', out.message || 'I could not send that Snapchat reply, sir.', `Snapchat helper (${device.name}) reported: ${out.message || 'unknown error'}`));
  const i = snapchatPending.findIndex((p) => p.id === id);
  if (i >= 0) snapchatPending.splice(i, 1);
  snapchatLast = { ok: true, friend: item.friend, text, message: out.message || 'Reply sent on Snapchat', at: Date.now() };
  snapAddHistory('assistant', `Snapchat reply sent to ${item.friend}: ${text}`, 'SNAPCHAT');
  return res.json({ ok: true, message: snapchatLast.message, deviceName: device.name });
});

app.post('/api/snapchat/dismiss', (req, res) => {
  const id = String((req.body || {}).id || '');
  const i = snapchatPending.findIndex((p) => p.id === id);
  if (i >= 0) snapchatPending.splice(i, 1);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// App maker: "Boris, make me a notes app".
// Boris fills a fixed template, saves it under data/apps/ and opens it in a tab.
// For any other idea ("make me a homework tracker") or a game remake ("recreate Snake")
// his brain writes the code. Games get extra rules and short mechanics notes.
// ---------------------------------------------------------------------------
const appMaker = require('./appmaker');

const APP_CODE_RULES = [
  'You write one small, complete web app as a single self-contained HTML file.',
  'Use only HTML, CSS and JavaScript inside that one file.',
  'Do not load anything from the internet: no external scripts, styles, fonts, images or links, and no network calls (fetch, XMLHttpRequest, WebSocket, EventSource, sendBeacon, dynamic import).',
  'Do not use cookies. If the app saves data, use localStorage; it is provided.',
  'Dark sci-fi style: near-black blue background, cyan accents, rounded cards, clear buttons. It must work on a phone screen and on a computer.',
  'Keep it simple and working: no placeholders, no TODOs, no instructions. Plain ASCII quotes only. No emoji.',
  'Give the page a short plain <title> with the app name.',
  'Reply with ONLY the HTML file: start with <!doctype html> and end with </html>. No explanation and no markdown fences.'
].join(' ');

// Rules for games. A remake or an own game idea gets these extra rules so it
// plays well and works with keys on a computer and buttons on a phone.
const GAME_CODE_RULES = [
  'You write one small, complete, playable video game as a single self-contained HTML file.',
  'Use only HTML, CSS and JavaScript inside that one file. Draw everything in code with canvas or DOM shapes (rectangles, circles, simple text). No images, sprites, fonts or sounds from the internet, and no network calls (fetch, XMLHttpRequest, WebSocket, EventSource, sendBeacon, dynamic import).',
  'Do not use cookies. Use localStorage for the best score if you want; it is provided.',
  'Dark sci-fi style: near-black blue background, cyan and bright accents, crisp shapes. It must look right on a phone screen and on a computer.',
  'Controls: support arrow keys and WASD, PLUS easy touch controls on screen (big on-screen buttons, or swipe) so it works on a phone. Use pointer events and stop the page from scrolling while playing.',
  'Game loop: use requestAnimationFrame with a fixed or capped time step, so the game runs at the same speed on fast and slow screens.',
  'Include a start screen, the score, a game over screen and a Restart button.',
  'Sound effects with WebAudio are welcome, wrapped in try/catch so the game still works when audio is blocked.',
  'Make the game feel complete and polished: clear goal, fair and rising difficulty, smooth movement, a big styled title and a Play button on the start screen, a clear HUD (score, lives or timer), and juice (flashes, particles, screen shake, short WebAudio beeps in try/catch). Check your code before you answer: every button works, nothing can get stuck off screen, and the score can go up. Stay compact.',
  'Do not copy logos, artwork or long text from the original game. Use simple shapes and your own short title.',
  'Keep the code compact and working: no placeholders, no TODOs, no instructions. Plain ASCII quotes only. No emoji.',
  'Give the page a short plain <title> with the game name.',
  'Reply with ONLY the HTML file: start with <!doctype html> and end with </html>. No explanation and no markdown fences.'
].join(' ');

// Short mechanics notes for well-known games, so a remake plays like the real one.
const GAME_HINTS = [
  [/\bpac[\s-]?man\b/, 'Pac-Man style: a maze grid with dots and 4 power pellets, a player that eats dots, 4 ghosts that chase and turn edible after a power pellet, wrap-around side tunnels, 3 lives, score.'],
  [/\bsnake\b/, 'Snake style: a grid where a snake grows each time it eats food, dies on walls or itself, and moves faster as it grows.'],
  [/\btetris\b/, 'Tetris style: falling blocks in 7 shapes that rotate and move sideways, full rows clear for points, speed rises with each level, show the next piece.'],
  [/\b(?:pong|ping pong)\b/, 'Pong style: a ball bounces between two paddles; player paddle follows keys or touch, the other paddle is a simple computer player; first to 7 points wins.'],
  [/\b(?:breakout|brick ?breaker|arkanoid)\b/, 'Breakout style: a ball bounces off a paddle and breaks rows of colored bricks; the player moves the paddle; a level is cleared when all bricks are gone.'],
  [/\b(?:space invaders|invaders|galaga)\b/, 'Space Invaders style: rows of aliens move side to side and step down, the player moves a cannon and shoots up, aliens drop bombs, a few shields protect the player.'],
  [/\b(?:asteroids?)\b/, 'Asteroids style: a ship rotates, thrusts and shoots; big rocks split into smaller rocks when hit; rocks wrap around the screen; the player has 3 lives.'],
  [/\b(?:frogger|crossy road)\b/, 'Frogger style: the player hops across lanes of cars and floating logs to reach the top, and all the way back up again for more points.'],
  [/\b(?:flappy|doodle jump)\b/, 'Flappy style: the player taps or presses to flap upward and passes gaps between moving pipes; one hit ends the game; show the best score.'],
  [/\b2048\b/, '2048 style: a 4x4 grid where arrow keys or swipes slide all tiles; equal tiles merge and double; a new 2 or 4 appears after each move; reach 2048.'],
  [/\b(?:minesweeper|mine ?sweeper)\b/, 'Minesweeper style: a grid with hidden mines; open cells show the number of nearby mines; right click or a flag button marks a mine; opening a mine loses; opening all safe cells wins.'],
  [/\b(?:mario|platform(?:er)?)\b/, 'Platformer style: side-scrolling ground with gaps, floating platforms, moving enemies the player can jump on, coins to collect, a goal flag, and jump that feels responsive.'],
  [/\b(?:mario kart|kart|racing|racer|car race)\b/, 'Racing style: a top-down or three-lane road with the player car, other cars to dodge or pass, rising speed, and a distance score.'],
  [/\b(?:angry birds)\b/, 'Angry Birds style: drag back a launcher to aim and shoot a bird in an arc, knock down stacked blocks with simple physics, and clear the pigs or targets in a few shots.'],
  [/\b(?:geometry dash)\b/, 'Geometry Dash style: an auto-running square that jumps on tap or key, spikes and blocks come from the right, one hit restarts the level, progress bar on top.'],
  [/\b(?:connect ?four?|connect 4)\b/, 'Connect Four style: a 7x6 grid where players drop discs into columns; four in a row wins; the other player can be a simple computer.'],
  [/\b(?:tic ?tac ?toe|noughts and crosses)\b/, 'Tic Tac Toe style: a 3x3 grid with X and O, a simple computer player with a block and win check, and a score tally.'],
  [/\b(?:memory (?:match|game|cards?)|concentration)\b/, 'Memory match style: a grid of face-down cards with shapes drawn in code; flip two per turn, a match stays open, a miss flips back; count moves and time.'],
  [/\b(?:hangman|wordle)\b/, 'Word game style: a hidden word from a short built-in list; the player types or taps letters, wrong guesses cost lives or tries, and the word is shown when won or lost.'],
  [/\b(?:tower defense)\b/, 'Tower Defense style: enemies follow a path; the player taps a spot to place a tower that shoots the nearest enemy; kills give coins to buy more towers; lives drop when enemies reach the end.'],
  [/\b(?:bomberman|pinball)\b/, 'Arcade style: clear goal, tight controls, score, 3 lives and rising speed.'],
  [/\b(?:chess|checkers|draughts|othello|reversi|battleship|connect|sudoku|solitaire)\b/, 'Board game style: a clear board grid, tap a piece or cell to select, show legal moves, a simple computer reply where it fits, and a win or lose message.'],
  [/\b(?:endless )?(?:runner|doodle)\b/, 'Endless runner style: the player jumps and ducks to pass obstacles that come from the right; speed rises; score is distance; one hit ends the game.'],
  [/\b(?:space shooter|galaxy shooter|shooter|space war|star wars)\b/, 'Space shooter style: the player ship moves sideways and shoots up, waves of enemies dive or shoot back, power-ups drop, 3 lives, score and wave counter.'],
  [/\b(?:spider[\s-]?man|spiderman|web ?sling(?:er|ing)?|superhero)\b/, 'Spider-Man style 3D hero game: a third-person camera that smoothly follows a hero built from parts (torso and head box, arm and leg boxes that swing when running), a big city of 40 or more tall box buildings of different heights and colors in 3 zones on a flat ground, the hero runs with arrows, WASD or on-screen buttons, jumps with Space or a button, and presses a web button or key to shoot a visible web line (a thin long box from the hero up to the nearest tall building) and swing forward on an arc with gravity; collect glowing spheres on streets and low roofs for points, hit patrolling drones, pass glowing rings, save the rooftop beacon boss at the end; 5 checkpoints that set the respawn point and add time, 180 seconds plus time bonuses, 3 stages with banners, score, progress bar and best score kept in localStorage. Simple but complete; do not copy logos or art.'],
  [/\b(?:darts|basketball|pool|billiards|bowling|golf|tennis|snooker|air hockey)\b/, 'Sports game style: aim by dragging (power and angle), simple physics for the ball, a score or target, and a clear win or time-up screen.']
];

// Extra rules for 3D games: use the small J3D engine that is put into the page.
const THREE_D_RULES = [
  'This game is 3D. The page already has a small 3D engine at window.J3D. Use it; do NOT write WebGL calls yourself and do not load any 3D library.',
  'J3D API: var w = J3D.create(canvas); w.box(width, height, depth, color) makes a box mesh; w.sphere(radius, color) makes a sphere mesh; w.cyl(radius, height, color) makes a cylinder mesh (height is the full height); w.cone(radius, height, color) makes a cone mesh (roofs, spires, spikes, trees); each mesh has pos [x,y,z], rot [x,y,z] in radians, visible (true/false) and glow (0 to 1; 1 makes it shine like neon); w.add(mesh) puts a removed mesh back; w.remove(mesh) takes it out; w.clear() empties the scene; w.camera = { pos:[x,y,z], target:[x,y,z], fov:60 }; w.bg = [r,g,b] (sky color, 0 to 1); w.fog = [near, far] (far shapes fade into the sky; w.fog = false turns it off); w.render() draws one frame. Call w.render() in every animation frame.',
  'Make a <canvas id="c"></canvas> that fills the play area (CSS: display:block; width:100%; height:100%) and call J3D.create on it after the page has loaded.',
  'Y is up. Put one big flat ground box at y = -0.5 (for example w.box(200, 1, 200, "#0a1a2a")), keep every object on it, and use a sky-like w.bg such as [0.04,0.08,0.16]. Keep w.fog on (for example [30, 110]) so far shapes fade and the scene feels deep.',
  'Colors must be hex strings like "#00e5ff". Shapes are lit from above with a soft shine. Use a few strong colors: dark blue or grey for the city, cyan and yellow for lights and pickups, red or orange for danger.',
  'Make the level long and full of things to do. Use a big world (about 160 by 160 units or more) with 3 stages and a clear goal for each stage, for example: stage 1 collect 12 glowing spheres on streets and low roofs; stage 2 pass 5 glowing rings and hit 8 moving drones; stage 3 reach the rooftop beacon and beat the big boss drone. Show a short STAGE 2 banner between stages, and make each stage a little harder. Give the player 180 seconds for the whole run and add time at checkpoints. A full run should last 2 to 4 minutes, not 20 seconds.',
  'Give the player many things to do: pickups that add time or a short speed boost, 5 or more checkpoints (glow=1 cyan pads) that set the respawn point and add time, moving enemy drones that patrol and hurt the hero on touch and can be hit with the attack key or button, a tall glow beacon that marks the next goal, and a HUD with the current goal as text, the stage, the score, the timer and a progress bar. Add a combo for fast chains. Save the best score and best stage in localStorage.',
  'Controls: arrows or WASD to move, Space to jump, J or click or a button to attack, plus big on-screen buttons on a phone. Use pointer events and stop the page from scrolling while playing. Show the controls on the start screen.',
  'Make it look and feel good: build the hero from 5 or more parts (body box, head sphere, arm and leg boxes) and swing the arms and legs while running; use boxes of different heights and colors for buildings, some with small glow=1 window strips, and a few cone roofs; use glow=1 spheres for pickups and rings; make drones from 2 or 3 boxes or spheres; use small fast boxes as particles and bullets; move the camera smoothly toward a point behind the hero and add a short camera kick on a hit.',
  'The game is checked for these parts: stage changes, checkpoints, enemy drones, a boss, glowing rings, a speed boost, a combo, the best score in localStorage, sphere pickups, jump and attack keys, touch controls and a Win screen. Use these simple names in your code (for example a list of checkpoints, an array of drones, a win() function). If a part is missing, the code is sent back to you for repair.',
  'Keep it smooth on a phone: pre-make all meshes at the start (do not create new meshes in the game loop; hide unused ones with visible = false), about 200 meshes at most, update positions each frame from the time step, and keep the game script under about 420 lines. Every goal must be reachable: put pickups, rings and checkpoints on the ground or on low roofs the hero can reach, never in the air where the hero cannot go.',
  'Always make the game finishable: show a Win screen with the score and total time when the last stage ends, a Game Over screen when the timer runs out, and a Restart button on both. A 3D scene of lit shapes is not photo-real and cannot be as big as a studio game. Make it look as good as it can with shape, color, glow, fog, motion and a good camera, and keep the title your own.'
].join(' ');

// Extra game notes for every 3D game, so the level is long and busy even when
// the request does not name a known game.
const THREE_D_LEVEL_HINT = 'Long 3D level with lots to do: a world of 160 by 160 units or more with 40 or more buildings in 3 zones, 3 stages in a row (collect glowing spheres, pass glowing rings and hit moving drones, then beat a rooftop boss beacon), 5 or more checkpoints that set the respawn point and add time, time bonus pickups and speed boosts, patrolling enemy drones, a tall glow beacon that shows the next goal, a HUD with goal text, stage, score, timer and progress bar, 180 seconds plus time bonuses, stage banners and a Win screen. Keep every goal on the ground or on low roofs so the hero can reach it.';

function is3DPrompt(prompt) {
  return /\b(?:3d|3-d|three[ -]?dimension(?:al)?|first[ -]?person|third[ -]?person|fps|webgl|open[ -]?world|spider[ -]?man|spiderman|gta|minecraft|roblox|low[ -]?poly|virtual reality|vr)\b/i.test(String(prompt || ''));
}

function isGamePrompt(prompt) {
  const p = String(prompt || '').toLowerCase();
  return /\b(?:games?|gaming|arcade|recreate|remake|re-?make|remix|clone|replica|pac[\s-]?man|snake|tetris|ping pong|pong|breakout|brick ?breaker|arkanoid|invaders|galaga|asteroids?|frogger|centipede|dig ?dug|flappy|2048|minesweeper|mine ?sweeper|mario|sonic|angry birds|doodle|crossy road|geometry dash|subway surfers|temple run|candy crush|bejeweled|connect ?four?|connect 4|tic ?tac ?toe|checkers|draughts|chess|sudoku|solitaire|mahjong|memory match|concentration|hangman|wordle|pinball|bomberman|tower defense|dungeon|platformer|shooter|racer|racing|kart|runner|fighter|zelda|pokemon|minecraft|terraria|undertale|street fighter|mortal kombat|tekken|doom|wolfenstein|contra|metroid|castlevania|kirby|donkey kong|qbert|joust|missile command|tempest|fruit ninja|cut the rope|word search|darts|basketball|pool|billiards|billiard|bowling|golf|tennis|snooker|air hockey|ludo|carrom|dominoes|mancala|othello|reversi|battleship|blackjack|poker|uno|typing game|snakes and ladders|spot the difference)\b/.test(p);
}

function gameHint(prompt) {
  const p = String(prompt || '').toLowerCase();
  const found = [];
  for (const [re, hint] of GAME_HINTS) {
    if (re.test(p) && !found.includes(hint) && found.length < 2) found.push(hint);
  }
  return found.length ? 'Game notes: ' + found.join(' ') : '';
}

// Parts every 3D game must have. When the brain leaves some out, Boris asks
// it again for the same game with the missing parts listed.
const GAME_3D_PARTS = [
  ['stage changes', /\bstage\s*\d*\s*(?:\+\+|\+=|===|==|=|>)/i],
  ['checkpoints', /\bcheckpoints?\b/i],
  ['enemy drones', /\b(?:drones?|enem(?:y|ies))\b/i],
  ['a boss', /\bboss(?:es)?\b/i],
  ['glowing rings', /\brings?\b/i],
  ['a speed boost', /\bboosts?\b/i],
  ['a combo', /\bcombos?\b/i],
  ['the best score saved', /localStorage/i],
  ['a Win screen', /\b(?:win|wins|winner|victory|winscreen)\b/i],
  ['sphere pickups', /\.sphere\s*\(/],
  ['jump and attack keys', /keydown/i],
  ['touch controls', /pointerdown|touchstart/i]
];

function missingGameParts(text) {
  const t = String(text || '');
  const missing = [];
  if (t.toLowerCase().indexOf('</html>') < 0) missing.push('the complete file ending in </html>');
  for (const [name, re] of GAME_3D_PARTS) {
    if (!re.test(t)) missing.push(name);
  }
  return missing;
}

// Ask the brain (APInex first, then Groq) to write the code for a new app.
async function writeAppCode(prompt, timeoutMs = 55000) {
  const game = isGamePrompt(prompt);
  const threeD = game && is3DPrompt(prompt);
  const rules = game ? (threeD ? GAME_CODE_RULES + ' ' + THREE_D_RULES : GAME_CODE_RULES) : APP_CODE_RULES;
  let hint = game ? gameHint(prompt) : '';
  if (threeD) hint = (hint ? hint + ' ' : 'Game notes: ') + THREE_D_LEVEL_HINT;
  const maxTokens = threeD ? 10000 : (game ? 8000 : 5000);
  if (!brainReady()) {
    const e = new Error('My reasoning engine is not connected, sir, so I cannot write new code yet.');
    e.spoken = e.message;
    throw e;
  }
  const startedAt = Date.now();
  const budget = Math.max(10000, Number(timeoutMs) || (threeD ? 85000 : 55000));
  let last = 'I could not write that app right now, sir. Please try again in a moment.';
  for (const provider of brainProviders()) {
    const remaining = budget - (Date.now() - startedAt);
    if (remaining < 3000) break;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);
    try {
      const ask = async (content) => {
        const upstream = await fetch(provider.url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(brainPayload(provider, rules, [{ role: 'user', content }], false, maxTokens, 'low')),
          signal: controller.signal
        });
        if (!upstream.ok) {
          const detail = await readUpstreamDetail(upstream);
          last = brainFailure(provider, upstream.status, detail).body.error.message;
          noteBrainFailure(provider, upstream.status);
          return '';
        }
        const data = await upstream.json();
        return String((data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '').trim();
      };
      const base = (game ? 'Build this playable game: ' : 'Build this app: ') + prompt + (hint ? '\n\n' + hint : '');
      let text = await ask(base);
      if (!text) continue;
      // 3D games: check that every part is there, and ask again to repair.
      let missing = threeD ? missingGameParts(text) : [];
      if (missing.length && process.env.JARVIS_GAME_DEBUG) console.log('[game3d] missing after first try:', missing.join(', '));
      for (let round = 0; missing.length && round < 2; round++) {
        if (budget - (Date.now() - startedAt) < 9000) break;
        const fix = base + '\n\nYour last game code is missing these required parts: ' + missing.join(', ') + '. Write the COMPLETE fixed HTML file again. Keep every good part of the last file, and use these simple names in the code: stage, checkpoint, drone, ring, boss, boost, combo, localStorage (best score), and a Win screen. Stay under 420 lines.';
        const text2 = await ask(fix);
        if (!text2) break;
        const missing2 = missingGameParts(text2);
        if (missing2.length < missing.length) { text = text2; missing = missing2; }
        if (process.env.JARVIS_GAME_DEBUG) console.log('[game3d] repair round ' + (round + 1) + ' left:', missing.join(', ') || 'none');
      }
      return text;
    } catch (err) {
      last = 'I could not write that app right now, sir. Please try again in a moment.';
    } finally {
      clearTimeout(timer);
    }
  }
  const e = new Error(last);
  e.spoken = last;
  throw e;
}

// Built-in suit-part and formula answers. Used on phone calls too, before the brain.
const suitHelp = require('./public/js/suithelp');

app.post('/api/apps/make', (req, res) => {
  const body = req.body || {};
  const kind = String(body.kind || '').toLowerCase().trim();
  if (!appMaker.TEMPLATES[kind]) {
    return res.status(400).json(fail('bad_app', 'I can only make the small apps in my list, sir.', `Unknown app kind: ${kind || '(empty)'}`));
  }
  // Permissions: making an app writes code, so it always needs your approval.
  const approval = takeApproval(body.approval, 'code.write');
  if (!approval.ok) return approvalRequired(res, 'code.write');
  let app;
  try {
    app = appMaker.makeApp(kind, body.title);
  } catch (err) {
    return res.status(500).json(fail('app_failed', 'I could not save that app, sir.', String((err && err.message) || err).slice(0, 200)));
  }
  if (!app) return res.status(400).json(fail('bad_app', 'I can only make the small apps in my list, sir.', 'Template not found.'));
  backupAppToRepo(app);
  return res.json({ ok: true, app: { id: app.id, kind: app.kind, title: app.title, url: '/apps/' + app.id, createdAt: app.createdAt } });
});

app.post('/api/apps/code', async (req, res) => {
  const body = req.body || {};
  const prompt = String(body.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  if (prompt.length < 3) {
    return res.status(400).json(fail('bad_app', 'Tell me what the app should do, sir.', 'The app idea (prompt) is empty.'));
  }
  // Permissions: writing new app code always needs your approval.
  const approval = takeApproval(body.approval, 'code.write');
  if (!approval.ok) return approvalRequired(res, 'code.write');
  if (!brainReady()) {
    return res.status(503).json(fail('app_failed', 'My reasoning engine is not connected, sir, so I cannot write new code yet.', 'GROQ_API_KEY and APINEX_API_KEY are empty.'));
  }
  let raw;
  try {
    raw = await writeAppCode(prompt);
  } catch (err) {
    return res.status(502).json(fail('app_code_failed', (err && err.spoken) || 'I could not write that app right now, sir. Please try again in a moment.', String((err && err.message) || err).slice(0, 200)));
  }
  let app;
  try {
    app = appMaker.makeCustomApp(prompt, raw, { threeD: isGamePrompt(prompt) && is3DPrompt(prompt) });
  } catch (err) {
    return res.status(500).json(fail('app_failed', 'I could not save that app, sir.', String((err && err.message) || err).slice(0, 200)));
  }
  if (!app) {
    return res.status(502).json(fail('app_code_failed', 'I could not write that app right now, sir. Please try again in a moment.', 'The model reply did not contain a usable HTML page.'));
  }
  backupAppToRepo(app);
  return res.json({ ok: true, app: { id: app.id, kind: app.kind, title: app.title, url: '/apps/' + app.id, createdAt: app.createdAt } });
});

app.get('/api/apps', (req, res) => {
  const apps = appMaker.listApps().map((a) => ({ id: a.id, kind: a.kind, title: a.title, url: '/apps/' + a.id, createdAt: a.createdAt }));
  res.json({ ok: true, kinds: appMaker.listKinds(), apps });
});

// Saved apps (each one is a single self-contained page in data/apps/).
app.get('/apps/:id', (req, res) => {
  const found = appMaker.getApp(req.params.id);
  if (!found) return res.status(404).type('text/plain').send('That app is not here, sir.');
  const isCustom = Boolean(found.meta && found.meta.kind === 'custom');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // A new app written by the brain runs in a sandbox with no network and a
  // separate origin, so it cannot touch the Boris page or its saved data.
  res.setHeader('Content-Security-Policy', isCustom
    ? "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-modals allow-downloads"
    : "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(found.file);
});

// ---------------------------------------------------------------------------
// App backup. A free host wipes its disk on every restart or deploy, so each
// saved app (its line in apps.json and its HTML file) is also copied to the
// private GitHub state repo, the same way Face ID and the voice lock are kept.
// The copy goes back at start, so new apps and games stay.
// ---------------------------------------------------------------------------
const APPS_DIR = path.join(__dirname, 'data', 'apps');
const APPS_INDEX_FILE = path.join(APPS_DIR, 'apps.json');
const APPS_BACKUP_INDEX = 'apps-index.json';

function readAppHtml(id) {
  try { return fs.readFileSync(path.join(APPS_DIR, id + '.html'), 'utf8'); } catch { return ''; }
}

// Save one new app (index + its page) after it was made.
function backupAppToRepo(app) {
  if (!GITHUB_TOKEN || !STATE_BACKUP_REPO || !app || !app.id) return;
  const list = appMaker.listApps().slice().reverse();
  const html = readAppHtml(app.id);
  backupStateToRepo(APPS_BACKUP_INDEX, { updatedAt: Date.now(), apps: list });
  if (html) backupStateToRepo('apps/' + app.id + '.html', { updatedAt: Date.now(), id: app.id, html });
}

// Copy every app on this disk to the repo (first run, or after a restore miss).
function backupAllAppsToRepo() {
  if (!GITHUB_TOKEN || !STATE_BACKUP_REPO) return;
  const apps = appMaker.listApps().slice().reverse();
  if (!apps.length) return;
  backupStateToRepo(APPS_BACKUP_INDEX, { updatedAt: Date.now(), apps });
  for (const a of apps) {
    const html = readAppHtml(a.id);
    if (html) backupStateToRepo('apps/' + a.id + '.html', { updatedAt: Date.now(), id: a.id, html });
  }
}

// Put the saved apps back when the disk is empty or has fewer apps than the repo.
async function restoreAppsFromRepo() {
  if (!GITHUB_TOKEN || !STATE_BACKUP_REPO) return;
  const text = await ghBackupGet(APPS_BACKUP_INDEX);
  if (!text) { backupAllAppsToRepo(); return; }
  let fresh = null;
  try { fresh = JSON.parse(text); } catch { fresh = null; }
  if (!fresh || !Array.isArray(fresh.apps)) return;
  const repoApps = fresh.apps.filter((a) => a && typeof a.id === 'string' && /^[a-f0-9]{12}$/.test(a.id));
  const repoTime = Number(fresh.updatedAt) || 0;
  let localTime = 0;
  try { localTime = fs.statSync(APPS_INDEX_FILE).mtimeMs; } catch { localTime = 0; }
  const localApps = appMaker.listApps().slice().reverse();
  const same = JSON.stringify(localApps) === JSON.stringify(repoApps);
  if (localTime && localTime >= repoTime) {
    // This disk is not older than the backup. Push only if it holds apps the repo does not.
    if (!same) backupAllAppsToRepo();
    return;
  }
  try {
    fs.mkdirSync(APPS_DIR, { recursive: true });
    let pages = 0;
    for (const a of repoApps) {
      const file = path.join(APPS_DIR, a.id + '.html');
      if (fs.existsSync(file) && fs.statSync(file).size > 0) continue;
      const t = await ghBackupGet('apps/' + a.id + '.html');
      let obj = null;
      try { obj = JSON.parse(t); } catch { obj = null; }
      if (obj && typeof obj.html === 'string' && obj.html) {
        fs.writeFileSync(file, obj.html);
        pages++;
      }
    }
    fs.writeFileSync(APPS_INDEX_FILE, JSON.stringify(repoApps, null, 2));
    console.log('  Saved apps : restored from the private backup copy (' + repoApps.length + ' apps, ' + pages + ' pages)');
  } catch (err) {
    console.error('Could not restore saved apps: ' + ((err && err.message) || err));
  }
}

// GET /api/hero?id=spider-man -> real summary and picture from Wikipedia (free, no key).
// Used by the hologram files in public/js/holo.js. Only the six fixed pages are allowed.
const HERO_WIKI = {
  'spider-man': 'Spider-Man',
  'iron-man': 'Iron Man',
  'black-panther': 'Black Panther (character)',
  'flash': 'Flash (Barry Allen)',
  'reverse-flash': 'Reverse-Flash',
  'doctor-doom': 'Doctor Doom'
};
const heroCache = new Map();
app.get('/api/hero', async (req, res) => {
  const id = String(req.query.id || '').toLowerCase().trim();
  const title = HERO_WIKI[id];
  if (!title) return res.status(400).json(fail('bad_hero', 'I do not have that file, sir.', `Unknown hero id: ${id || '(empty)'}`));
  const hit = heroCache.get(id);
  if (hit && Date.now() - hit.at < 24 * 3600 * 1000) return res.json(Object.assign({ ok: true, cached: true }, hit.data));
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    let r;
    try {
      r = await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title) + '?redirect=true', {
        headers: { 'User-Agent': 'JarvisHolo/1.0 (personal assistant)', Accept: 'application/json' },
        signal: ctrl.signal
      });
    } finally {
      clearTimeout(timer);
    }
    if (!r.ok) throw new Error('Wikipedia returned ' + r.status);
    const d = await r.json();
    const data = {
      id,
      title: String(d.title || title).slice(0, 120),
      description: String(d.description || '').slice(0, 200),
      extract: String(d.extract || '').slice(0, 1200),
      image: String((d.thumbnail && d.thumbnail.source) || ''),
      url: String((d.content_urls && d.content_urls.desktop && d.content_urls.desktop.page) || ('https://en.wikipedia.org/wiki/' + encodeURIComponent(title)))
    };
    heroCache.set(id, { at: Date.now(), data });
    return res.json(Object.assign({ ok: true, cached: false }, data));
  } catch (err) {
    return res.status(502).json(fail('hero_offline', 'I could not reach the encyclopedia, sir.', String((err && err.message) || err).slice(0, 200)));
  }
});

// ---------------------------------------------------------------------------
// Voice lock: Boris checks the voice that gives a spoken request. When the
// voice does not match the saved voice samples, Boris asks for the PIN before
// it acts. Stored in data/voice-lock.json: a salted hash of the PIN (never the
// PIN itself) and small number lists from each device (voice features, not
// recordings). The feature layout is in public/js/voicelock.js.
// ---------------------------------------------------------------------------
const VOICE_LOCK_FILE = path.join(__dirname, 'data', 'voice-lock.json');
const VOICE_FEATURE_COUNT = 32;
// 0..1: a voice at or above this score counts as the saved voice. Raise it to ask
// for the PIN more often, lower it to ask less often. Can be changed in .env.
const VOICE_MATCH_SCORE = clampNumber(Number(process.env.VOICE_MATCH_SCORE), 0.05, 0.95, 0.5);
const VOICE_TEMPLATES_PER_DEVICE = 12;
const VOICE_PIN_TRIES = 5;
const VOICE_PIN_WAIT_MS = 60 * 1000;
let voiceLock = loadVoiceLock();
const voicePinTries = new Map();

function clampNumber(n, lo, hi, fallback) {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}

function isVoiceFeature(v) {
  return Array.isArray(v) && v.length === VOICE_FEATURE_COUNT
    && v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 50);
}

function loadVoiceLock() {
  const empty = { pinSalt: '', pinHash: '', templates: {}, updatedAt: 0 };
  try {
    const parsed = JSON.parse(fs.readFileSync(VOICE_LOCK_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object') return empty;
    const templates = {};
    if (parsed.templates && typeof parsed.templates === 'object') {
      for (const [dev, list] of Object.entries(parsed.templates)) {
        if (!/^[a-z0-9-]{4,40}$/i.test(dev)) continue;
        const good = (Array.isArray(list) ? list : []).filter(isVoiceFeature).slice(0, VOICE_TEMPLATES_PER_DEVICE);
        if (good.length) templates[dev] = good;
      }
    }
    return {
      pinSalt: typeof parsed.pinSalt === 'string' ? parsed.pinSalt : '',
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : '',
      templates,
      updatedAt: Number(parsed.updatedAt) || 0
    };
  } catch {
    return empty;
  }
}

function saveVoiceLock() {
  voiceLock.updatedAt = Date.now();
  try {
    fs.mkdirSync(path.dirname(VOICE_LOCK_FILE), { recursive: true });
    fs.writeFileSync(VOICE_LOCK_FILE, JSON.stringify(voiceLock, null, 2));
  } catch { /* keep it in process memory only */ }
  backupStateToRepo('voice-lock.json', voiceLock);
}

// The voice lock PIN and voice numbers also survive a restart or deploy.
async function restoreVoiceLockFromRepo() {
  if (await restoreStateFromRepo('voice-lock.json', VOICE_LOCK_FILE, 'Voice lock')) voiceLock = loadVoiceLock();
}

// The Maker workspace (projects, parts box, CAD parts) also survives a restart or deploy.
async function restoreMakerFromRepo() {
  if (await restoreStateFromRepo('maker.json', MAKER_FILE, 'Maker workspace')) maker = loadMaker();
}

function voiceLockOn() {
  if (!voiceLock.pinHash) return false;
  return Object.values(voiceLock.templates).some((list) => list.length > 0);
}

function hashVoicePin(pin, salt) {
  return crypto.scryptSync(String(pin), salt, 32).toString('hex');
}

function voicePinMatches(pin) {
  if (!voiceLock.pinHash || !voiceLock.pinSalt) return false;
  if (!/^\d{4,8}$/.test(String(pin || ''))) return false;
  try {
    const a = Buffer.from(hashVoicePin(pin, voiceLock.pinSalt), 'hex');
    const b = Buffer.from(voiceLock.pinHash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function voicePinBlocked(key) {
  const rec = voicePinTries.get(key);
  if (!rec) return 0;
  if (rec.until > Date.now()) return Math.ceil((rec.until - Date.now()) / 1000);
  if (rec.until) voicePinTries.delete(key);
  return 0;
}

function voicePinFailed(key) {
  const rec = voicePinTries.get(key) || { count: 0, until: 0 };
  rec.count += 1;
  if (rec.count >= VOICE_PIN_TRIES) { rec.count = 0; rec.until = Date.now() + VOICE_PIN_WAIT_MS; }
  voicePinTries.set(key, rec);
}

// Similarity of two voice feature lists: 1 = the same, 0 = very different.
// Each of the 32 numbers is already on a roughly common scale, so the average
// distance between them is a simple measure of how close the two voices sound.
function voiceScore(a, b) {
  let sum = 0;
  for (let i = 0; i < VOICE_FEATURE_COUNT; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    sum += d * d;
  }
  const rms = Math.sqrt(sum / VOICE_FEATURE_COUNT);
  return Math.max(0, 1 - rms / 1.1);
}

function voicePublicState(deviceId) {
  const ids = Object.keys(voiceLock.templates);
  const mine = deviceId && voiceLock.templates[deviceId];
  return {
    ok: true,
    on: voiceLockOn(),
    pinSet: Boolean(voiceLock.pinHash),
    devices: ids.length,
    deviceEnrolled: Boolean(mine && mine.length),
    templates: ids.reduce((n, id) => n + voiceLock.templates[id].length, 0)
  };
}

app.get('/api/voicelock', (req, res) => {
  const deviceId = String(req.query.device || '').slice(0, 40);
  res.setHeader('Cache-Control', 'no-store');
  res.json(voicePublicState(deviceId));
});

// Set the first PIN, or change it (then currentPin must be the old PIN).
app.post('/api/voicelock/pin', (req, res) => {
  const body = req.body || {};
  const pin = String(body.pin || '');
  const key = 'pin:' + (req.ip || 'local');
  const wait = voicePinBlocked(key);
  if (wait > 0) return res.status(429).json(Object.assign(fail('pin_wait', `Too many wrong PIN tries${''}. Wait ${wait} seconds and try again.`, 'PIN tries are limited.'), { retryAfter: wait }));
  if (!/^\d{4,8}$/.test(pin)) return res.status(400).json(fail('pin_format', 'The PIN must be 4 to 8 digits, with numbers only.', 'PIN format is wrong.'));
  if (voiceLock.pinHash) {
    if (!voicePinMatches(String(body.currentPin || ''))) {
      voicePinFailed(key);
      return res.status(403).json(fail('pin_wrong', 'That PIN is not correct.', 'currentPin does not match.'));
    }
  }
  voicePinTries.delete(key);
  voiceLock.pinSalt = crypto.randomBytes(16).toString('hex');
  voiceLock.pinHash = hashVoicePin(pin, voiceLock.pinSalt);
  voiceLock.updatedAt = Date.now();
  saveVoiceLock();
  return res.json(voicePublicState(String(body.deviceId || '').slice(0, 40)));
});

// Check a spoken request's voice features. When this device has no voice samples,
// the samples of the other devices are used.
app.post('/api/voicelock/check', (req, res) => {
  const body = req.body || {};
  if (!voiceLockOn()) return res.json({ ok: true, on: false, match: true, known: false, score: 0 });
  const feature = body.feature;
  if (!isVoiceFeature(feature)) return res.json({ ok: true, on: true, match: false, known: false, score: 0 });
  const deviceId = String(body.deviceId || '').slice(0, 40);
  const own = deviceId && voiceLock.templates[deviceId];
  const pool = own && own.length ? own : Object.values(voiceLock.templates).flat();
  let best = 0;
  for (const tpl of pool) best = Math.max(best, voiceScore(tpl, feature));
  const score = Math.round(best * 1000) / 1000;
  return res.json({ ok: true, on: true, match: best >= VOICE_MATCH_SCORE, known: true, score });
});

// Save new voice samples for a device (3 phrases). Needs the PIN when one is set.
app.post('/api/voicelock/enroll', (req, res) => {
  const body = req.body || {};
  const deviceId = String(body.deviceId || '');
  if (!/^[a-z0-9-]{4,40}$/i.test(deviceId)) return res.status(400).json(fail('device_id', 'This device has no valid id.', 'Bad deviceId.'));
  const key = 'pin:' + (req.ip || 'local');
  const wait = voicePinBlocked(key);
  if (wait > 0) return res.status(429).json(Object.assign(fail('pin_wait', `Too many wrong PIN tries. Wait ${wait} seconds and try again.`, 'PIN tries are limited.'), { retryAfter: wait }));
  if (voiceLock.pinHash && !voicePinMatches(String(body.pin || ''))) {
    voicePinFailed(key);
    return res.status(403).json(fail('pin_wrong', 'That PIN is not correct.', 'enroll needs the current PIN.'));
  }
  const raw = Array.isArray(body.features) ? body.features : [body.feature];
  const good = raw.filter(isVoiceFeature).slice(0, VOICE_TEMPLATES_PER_DEVICE);
  if (!good.length) return res.status(400).json(fail('voice_missing', 'I did not hear enough of your voice to save it.', 'No valid feature vectors.'));
  voicePinTries.delete(key);
  const old = body.replace === false ? (voiceLock.templates[deviceId] || []) : [];
  voiceLock.templates[deviceId] = old.concat(good).slice(-VOICE_TEMPLATES_PER_DEVICE);
  voiceLock.updatedAt = Date.now();
  saveVoiceLock();
  return res.json(voicePublicState(deviceId));
});

// Check a PIN (used by the on-screen keypad).
app.post('/api/voicelock/pin/verify', (req, res) => {
  const key = 'pin:' + (req.ip || 'local');
  const wait = voicePinBlocked(key);
  if (wait > 0) return res.status(429).json(Object.assign(fail('pin_wait', `Too many wrong PIN tries. Wait ${wait} seconds and try again.`, 'PIN tries are limited.'), { retryAfter: wait }));
  if (!voiceLock.pinHash) return res.status(400).json(fail('pin_missing', 'No PIN is set yet.', 'No PIN hash stored.'));
  const pin = String((req.body || {}).pin || '');
  if (!voicePinMatches(pin)) {
    voicePinFailed(key);
    return res.status(403).json(fail('pin_wrong', 'That PIN is not correct.', 'PIN does not match.'));
  }
  voicePinTries.delete(key);
  return res.json({ ok: true });
});

// Turn voice lock off: removes the PIN and every saved voice sample.
app.post('/api/voicelock/off', (req, res) => {
  const key = 'pin:' + (req.ip || 'local');
  const wait = voicePinBlocked(key);
  if (wait > 0) return res.status(429).json(Object.assign(fail('pin_wait', `Too many wrong PIN tries. Wait ${wait} seconds and try again.`, 'PIN tries are limited.'), { retryAfter: wait }));
  if (voiceLock.pinHash && !voicePinMatches(String((req.body || {}).pin || ''))) {
    voicePinFailed(key);
    return res.status(403).json(fail('pin_wrong', 'That PIN is not correct.', 'off needs the current PIN.'));
  }
  voicePinTries.delete(key);
  voiceLock = { pinSalt: '', pinHash: '', templates: {}, updatedAt: Date.now() };
  saveVoiceLock();
  return res.json(voicePublicState(''));
});

// Render (and other hosts) ask this to see if the app is alive.
app.get('/healthz', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true });
});

// Short notes from the phone page (microphone checks), written to the server log.
app.post('/api/client-log', (req, res) => {
  const b = req.body || {};
  const line = String(b.line || '').replace(/[\r\n]+/g, ' ').slice(0, 300);
  if (line) console.log(`[phone] ${line}`);
  res.json({ ok: true });
});

// Unknown API route
app.use('/api', (req, res) => {
  res.status(404).json(fail('not_found', 'I do not know that command, sir.', `Unknown API route: ${req.method} ${req.originalUrl}`));
});

// ---------------------------------------------------------------------------
// Static frontend
// ---------------------------------------------------------------------------
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], maxAge: 0 }));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// JSON body parse errors and other unexpected errors
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json(fail('audio_too_large', 'That recording was too large for me to process, sir. Keep it shorter, please.', 'Request body is larger than the 25 MB limit.'));
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json(fail('bad_request', 'That request was malformed, sir.', 'Request body is not valid JSON.'));
  }
  return res.status(500).json(fail('server_error', 'Something went wrong on my side, sir.', String((err && err.stack) || err).slice(0, 400)));
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
Promise.all([restoreFaceidFromRepo(), restoreVoiceLockFromRepo(), restoreAppsFromRepo(), restoreMakerFromRepo(), restoreVintedFromRepo()]).catch(() => {}).finally(() => {
app.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log(`BORIS is running:  http://localhost:${PORT}`);
  console.log(`  Groq speech to text : ${groqReady() ? 'configured' : 'MISSING GROQ_API_KEY'}  (${GROQ_STT_MODEL})`);
  console.log(`  Brain               : ${brainReady() ? 'configured' : 'MISSING APINEX_API_KEY and GROQ_API_KEY'}  (${brainModel()} via ${apinexReady() ? 'APInex' : 'Groq'}${apinexReady() && groqReady() ? ', spare: ' + GROQ_CHAT_MODEL : ''})`);
  console.log(`  Fish Audio voice    : ${fishReady() ? 'configured' : 'MISSING FISH_AUDIO_API_KEY / FISH_VOICE_ID'}  (model: ${FISH_TTS_MODEL})`);
  console.log(`  Spotify music       : ${spotifyReady() ? 'configured' : 'not set (optional; "on Spotify" plays on YouTube instead)'}`);
  console.log(`  Clip maker          : ${clipReady() ? 'ready (ffmpeg)' : 'not ready (ffmpeg was not found)'}`);
  console.log(`  Maker workspace     : ready (${maker.projects.length} project(s), ${maker.inventory.length} part type(s) on hand)`);
  console.log(`  Briefing sources    : Google ${googleReady() ? (googleTokens.refreshToken ? 'connected' : 'ready to connect in Settings') : 'not set'}, GitHub ${githubReady() ? 'ready (' + GITHUB_REPOS.length + ' repos)' : 'not set'}`);
  console.log(`  Commitment tracker  : ${tasks.filter((t) => t.status === 'open').length} open task(s) saved`);
  console.log(`  Twilio calls        : ${phoneReady() ? 'configured (two-way talk in Boris voice)' : 'not set (needed for two-way calls)'}  (${TWILIO_FROM || 'no number'})`);
  console.log(`  Call my phone       : ${callMeReady() ? 'Twilio (two-way talk in Boris voice)' : freeCallReady() ? 'free WakeCall test call only (short fixed message, not Boris voice)' : 'missing MY_PHONE_NUMBER'}`);
  if (!brainReady() || !groqReady() || !fishReady()) {
    console.log('  -> Add the missing values to .env, then restart with "npm start". The app still works without keys: the browser voice is used when Fish Audio is missing.');
  }
  console.log('');
  configureTwilioNumber();
  if (phoneReady()) warmPhoneVoice();
});
});
