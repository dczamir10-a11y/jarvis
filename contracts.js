'use strict';

/**
 * Contract and terms scanner.
 *
 * Pure functions only: server.js hands over the pasted text, this file splits
 * it into clauses, looks for common traps with fixed patterns, and explains
 * each one in plain words with a question to ask. Nothing is saved and nothing
 * is sent to another service. It is a pattern check, not legal advice.
 *
 * Rules are described in README.md, section "Contract and terms scanner".
 */

const MAX_CHARS = 20000;
const LEVEL_WORD = { high: 'High', medium: 'Medium', low: 'Low' };

const CATEGORIES = [
  {
    id: 'auto-renew',
    title: 'Automatic renewal and auto-billing',
    level: 'high',
    re: /\b(?:automatic(?:ally)?\s+renew\w*|auto-?renew\w*|renew(?:s|ed)?\s+automatically|renews?\s+for\s+(?:successive|another|additional|further)\s+(?:term|period)|evergreen|free\s+trial[^.]{0,90}(?:convert\w*|roll\w*\s+over|billed|charged|automatically)|will\s+automatically\s+(?:be\s+)?(?:charged|billed|renewed)|automatically\s+(?:charge|bill)\w*)/i,
    why: 'The contract renews by itself, or charging starts by itself after a trial.',
    ask: 'How many days before the end date must I tell you to stop, and how exactly do I cancel (email, link, letter)?'
  },
  {
    id: 'liability',
    title: 'Liability limits and indemnity',
    level: 'high',
    re: /\b(?:limitation\s+of\s+liability|limit(?:s|ed)?\s+(?:our\s+|its\s+|their\s+|the\s+)?liability|total\s+liability|liability\s+(?:is|shall\s+be|will\s+be)\s+(?:limited|excluded|capped)|not\s+(?:be\s+)?liable\s+for\s+any|no\s+liability\s+(?:for|arising)|exclude(?:s)?\s+(?:all\s+)?liability|(?:shall|will)\s+(?:not|in\s+no\s+event)\s+(?:be\s+)?liable|indemnif\w+|hold\s+harmless|defend\s+and\s+hold|waive\w*\s+(?:any\s+|all\s+)?(?:claims?|rights?))/i,
    why: 'They limit what they must pay if something goes wrong, or you must cover their losses.',
    ask: 'What is the most you would pay if the service fails and causes me loss? Can the cap be raised or removed?'
  },
  {
    id: 'disputes',
    title: 'Arbitration and court limits',
    level: 'high',
    re: /\b(?:binding\s+arbitration|arbitrat\w+|waive\w*\s+(?:your\s+|the\s+|any\s+|all\s+)?(?:right\s+to\s+(?:a\s+)?)?(?:jury|class[- ]action|class\s+action)|class[- ]action\s+(?:waiver|rights?\s+waiv\w*|bar\w*)|exclusive\s+(?:jurisdiction|venue)|courts?\s+of\s+the\s+state\s+of)/i,
    why: 'Disagreements go to arbitration or to far-away courts, often without a jury or a class action.',
    ask: 'Where will a dispute be settled, can I still use the small claims court, and can the arbitration clause be removed?'
  },
  {
    id: 'data-sharing',
    title: 'Sharing your personal data',
    level: 'high',
    re: /\b(?:(?:share|sell|transfer|disclose|provide|pass)\w*\s+(?:your\s+|the\s+)?(?:personal\s+)?(?:data|information|details)\s+(?:with|to)\s+[^.]{0,70}(?:third\s+parties|partners|affiliates|advertis|marketers|other\s+(?:companies|users|businesses))|sell\s+(?:your\s+)?(?:personal\s+)?(?:data|information)|third[- ]party\s+(?:advertising|marketing|trackers?|analytics\s+partners)|(?:transfer|store|process)\s+(?:your\s+)?(?:data|information|personal\s+data)\s+(?:outside|to\s+(?:other\s+)?countries|overseas)|may\s+(?:share|disclose|sell)\s+(?:your\s+)?(?:information|data)\s+(?:with|to)\s+[^.]{0,50}(?:partners|affiliates|advertisers|others))/i,
    why: 'Your personal data may be shared with or sold to other companies, often for marketing.',
    ask: 'Who exactly gets my data, for what purpose, and can I say no and still use the service?'
  },
  {
    id: 'ip-rights',
    title: 'Rights to your content or work',
    level: 'high',
    re: /\b(?:(?:perpetual|irrevocable|worldwide|royalty[- ]free|transferable|sub-?licensable)[^.]{0,70}licen[cs]e|licen[cs]e[^.]{0,70}(?:perpetual|irrevocable|worldwide|royalty[- ]free|exclusive)|assign\w*\s+(?:all\s+)?(?:rights?|ownership|intellectual\s+property)|grants?\s+(?:us|the\s+company|them|provider|we)[^.]{0,50}(?:rights?|licen[cs]e|ownership)|(?:becomes?|is|are)\s+(?:our|the\s+company['’]?s|their)\s+(?:sole\s+|exclusive\s+)?property|derivative\s+works|you\s+(?:hereby\s+)?(?:assign|grant|transfer)|waive\w*\s+(?:your\s+|all\s+)?moral\s+rights|work\s+product|intellectual\s+property\s+(?:shall|will)\s+(?:vest|belong))/i,
    why: 'You give them broad rights to your content or work, possibly for free and forever.',
    ask: 'What rights do you take in my content or work, and can they be limited to what you need to run the service?'
  },
  {
    id: 'unilateral-change',
    title: 'Changes made by them alone',
    level: 'high',
    re: /\b(?:may\s+(?:modify|change|update|amend|vary|revise)\s+(?:these\s+|the\s+|this\s+|its\s+)?(?:terms|agreement|contract|terms\s+of\s+service|policy|pricing|fees?|prices?|rates?|charges?)[^.]{0,50}(?:at\s+any\s+time|without\s+(?:prior\s+|any\s+)?notice|from\s+time\s+to\s+time|sole\s+discretion|for\s+any\s+reason)|(?:at\s+)?(?:any\s+time|its|our|their)\s+sole\s+discretion|at\s+its\s+sole\s+(?:option|judgment|discretion)|without\s+(?:prior\s+|any\s+)?notice\s+to\s+you)/i,
    why: 'They can change the terms, prices or rules at any time, sometimes without telling you.',
    ask: 'How much notice do I get before a change, and can I cancel without a fee if I do not accept it?'
  },
  {
    id: 'termination',
    title: 'Closing or suspending your account',
    level: 'medium',
    re: /\b(?:(?:suspend|terminate|disable|close|delete|remove)\w*\s+(?:or\s+(?:suspend|terminate|disable|close|delete|remove)\s+)?(?:your\s+|the\s+)?(?:account|access|service|services|use|content)[^.]{0,70}(?:at\s+any\s+time|without\s+(?:notice|cause|reason|liability)|for\s+any\s+reason|immediately)|(?:delete|erase|remove)\s+(?:your\s+)?(?:data|content|files)[^.]{0,50}(?:without|immediately|at\s+any\s+time|upon\s+termination))/i,
    why: 'They can suspend or close your account at any time, sometimes without notice.',
    ask: 'In which cases can you close my account, how much notice do I get, and how do I export my data first?'
  },
  {
    id: 'fees',
    title: 'Fees, refunds and price rises',
    level: 'medium',
    re: /\b(?:non-?refundable|no\s+refunds?|fees?\s+(?:are\s+|is\s+)?non-?refundable|late\s+(?:fee|charge|interest|payment)|price[s]?\s+(?:may|can|will)\s+(?:increase|change|vary|go\s+up)|(?:increase|raise)\s+(?:the\s+|its\s+)?(?:price|prices|fees|rates)|interest\s+(?:will\s+)?(?:accrue|be\s+charged)\s+at\s+\d|penalt(?:y|ies)|liquidated\s+damages|administrative\s+fee|restocking\s+fee|service\s+charge|annual\s+(?:fee|charge)\s+(?:is\s+)?(?:payable|due)\s+(?:in\s+advance|up\s+front))/i,
    why: 'You may pay fees you did not expect: no refunds, late charges, price rises or penalties.',
    ask: 'Which fees are fixed, which can go up, and when do refunds apply?'
  },
  {
    id: 'restrictive',
    title: 'Exclusivity, non-compete and secrecy',
    level: 'medium',
    re: /\b(?:exclusiv(?:e|ity)\s+(?:rights?|supplier|provider|arrangement|basis)|exclusivity|non[- ]compet\w*|not\s+(?:to\s+)?compet\w*|shall\s+not\s+compete|non[- ]solicit\w*|non[- ]disparag\w*|confidentiality[^.]{0,50}(?:survive|survives|indefinite|perpetual|continues?\s+after)|(?:survive|survives)\s+(?:the\s+)?(?:termination|expiry|expiration))/i,
    why: 'You agree not to work with others, not to compete, or to keep things secret after the contract ends.',
    ask: 'How long do these limits last after the contract ends, and which customers, areas or topics do they cover?'
  },
  {
    id: 'data-retention',
    title: 'Keeping your data after you leave',
    level: 'medium',
    re: /\b(?:retain\w*[^.]{0,70}(?:indefinitely|forever|even\s+after|for\s+(?:a\s+period\s+of\s+)?(?:\w+\s+)?(?:years?|months?)\s+(?:after|following)|as\s+long\s+as)|(?:keep|store|hold)\s+(?:your\s+)?(?:personal\s+)?(?:data|information|records)[^.]{0,60}(?:indefinitely|forever|after\s+(?:you\s+)?(?:close|leave|cancel|terminate)|even\s+after))/i,
    why: 'They keep your data after you leave, possibly for years.',
    ask: 'How long do you keep my data after I close the account, and how do I ask for it to be deleted?'
  },
  {
    id: 'warranty',
    title: 'No promises about quality (as is)',
    level: 'low',
    re: /\b(?:as\s+is\b|as\s+available\b|without\s+(?:any\s+)?warrant(?:y|ies)|no\s+warrant(?:y|ies)|disclaim\w*\s+(?:all\s+)?(?:implied\s+)?warranties|provided\s+["“]?as\s+is)/i,
    why: 'The service or goods come with no promise about quality or fitness for your purpose.',
    ask: 'What do you promise about quality and availability, and what happens if the service is down for days?'
  }
];

const LEVEL_ORDER = { high: 0, medium: 1, low: 2 };

function clean(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 300);
}

// Split text into clause-sized pieces: paragraphs, lines and sentences.
function splitClauses(text) {
  const raw = String(text || '').replace(/\r/g, '').slice(0, MAX_CHARS);
  const out = [];
  for (const para of raw.split(/\n\s*\n+/)) {
    const p = para.replace(/[ \t]+/g, ' ').trim();
    if (!p) continue;
    for (const piece of p.split(/\n|(?<=[.!?;])\s+(?=[A-Z0-9"“(])/)) {
      let s = piece.replace(/^(?:[-–—•*]\s+|\d{1,2}[.)]\s+)/, '').replace(/\s+/g, ' ').trim();
      if (s.length < 12) continue;
      if (s.length > 700) s = s.slice(0, 700).trimEnd();
      out.push(s);
    }
  }
  return out;
}

function quoteOf(clause) {
  const c = clean(clause, 260);
  return c.length > 200 ? c.slice(0, 198).trimEnd() + '…' : c;
}

function buildSpeak(findings, counts, clauseCount, address) {
  const name = clean(address, 24) || 'sir';
  const bits = [`I checked ${clauseCount} clause${clauseCount === 1 ? '' : 's'}${', ' + name}.`];
  if (!findings.length) {
    bits.push('I found no common red flags.');
  } else {
    const head = [];
    if (counts.high) head.push(`${counts.high} high`);
    if (counts.medium) head.push(`${counts.medium} medium`);
    if (counts.low) head.push(`${counts.low} low`);
    bits.push(`${head.join(', ')}.`);
    for (const f of findings.slice(0, 3)) bits.push(`${f.title}: ${f.why}`);
    if (findings.length > 3) bits.push(`And ${findings.length - 3} more on your screen.`);
  }
  bits.push('This is a pattern check, not legal advice.');
  let speak = bits.join(' ');
  if (speak.length > 820) speak = speak.slice(0, 790).replace(/\s+\S*$/, '') + '. The rest is on your screen.';
  return speak;
}

/**
 * rawText: the contract or terms text.
 * opts:    { address } for the spoken line.
 * Returns { ok: true, chars, clauses, truncated, counts, findings, clean, lines, speak, disclaimer }
 * or { ok: false, error: { code, message } } when the text is too short.
 */
function scanText(rawText, opts) {
  const o = opts || {};
  const text = String(rawText || '').replace(/\r/g, '').trim();
  if (text.length < 40) {
    return { ok: false, error: { code: 'too_short', message: 'I need more text to check, sir. Paste the contract in the scanner, or say “check this clause: …”.' } };
  }
  const full = text.slice(0, MAX_CHARS);
  const clauses = splitClauses(full);
  const findings = [];
  const cleanCats = [];
  for (const cat of CATEGORIES) {
    const quotes = [];
    let hits = 0;
    for (const clause of clauses) {
      if (!cat.re.test(clause)) continue;
      hits += 1;
      if (quotes.length < 2) quotes.push(quoteOf(clause));
    }
    if (hits) findings.push({ id: cat.id, title: cat.title, level: cat.level, hits, quotes, why: cat.why, ask: cat.ask });
    else cleanCats.push(cat.title);
  }
  findings.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  const counts = { high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.level] += 1;
  const lines = findings.map((f) => `[${LEVEL_WORD[f.level]}] ${f.title}: “${f.quotes[0]}”`);
  if (!findings.length) lines.push('No common red flags found. The text may still contain unusual terms, so read it fully.');
  const speak = buildSpeak(findings, counts, clauses.length, o.address);
  return {
    ok: true,
    chars: full.length,
    clauses: clauses.length,
    truncated: text.length > MAX_CHARS,
    counts,
    findings,
    clean: cleanCats,
    lines,
    speak,
    disclaimer: 'This is a pattern check, not legal advice. It can miss clauses and can flag normal ones. Read the whole contract, and ask a lawyer about anything important.'
  };
}

module.exports = { scanText, splitClauses, CATEGORIES, LEVEL_WORD, MAX_CHARS };
