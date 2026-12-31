/*
 * BORIS built-in answers for suit parts and formulas.
 * No network, no model and no keys: fixed facts and simple maths.
 * Used by app.js for questions such as "what battery do I need for a 12 volt motor".
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JarvisSuitHelp = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const NUM_WORDS = Object.keys(ONES).concat(Object.keys(TENS), ['hundred', 'thousand']);
  const WORD_RE = NUM_WORDS.join('|');
  const WORD_SEQ = new RegExp('\\b(?:' + WORD_RE + ')(?:\\s+(?:and\\s+)?(?:' + WORD_RE + '))*\\b', 'g');
  const UNIT_AFTER = /^\s*(?:volts?\b|v\b|amps?\b|amperes?\b|a\b|watts?\b|w\b|ohms?\b|Ω|hours?\b|hrs?\b|h\b|minutes?\b|mins?\b|seconds?\b|secs?\b|s\b|kilograms?\b|kg\b|kilos?\b|grams?\b|g\b|met(?:er|re)s?\b|m\b|newtons?\b|n\b|joules?\b|j\b|milliamps?\b|ma\b|mah\b|ah\b|percent\b|%|leds?\b|motors?\b|servos?\b|steps?\b|cells?\b|resistors?\b|acceleration\b|mass\b|force\b|voltage\b|current\b|resistance\b|power\b|energy\b|speed\b|height\b|distance\b|time\b)/;
  const CUE_BEFORE = /\b(?:is|are|of|at|draws?|uses?|using|with|and|for|about|needs?|rated|equals?|to)\s+$/;

  function wordsToNumber(text) {
    let total = 0;
    let current = 0;
    for (const w of text.split(/\s+/)) {
      if (w === 'and' || !w) continue;
      if (w === 'hundred') current = (current || 1) * 100;
      else if (w === 'thousand') { total += (current || 1) * 1000; current = 0; }
      else if (TENS[w] != null) current += TENS[w];
      else if (ONES[w] != null) current += ONES[w];
    }
    return total + current;
  }

  function normalizeNumbers(s) {
    return s.replace(WORD_SEQ, (m, offset, whole) => {
      const after = whole.slice(offset + m.length, offset + m.length + 32);
      const before = whole.slice(Math.max(0, offset - 24), offset);
      const afterEnd = /^\s*(?:$|[.?!,;])/.test(after) || /^\s+(?:and|for|in|on|to|with|at|of|hours?|minutes?|seconds?|acceleration|mass|force|voltage|current|resistance|power|energy|speed|height|distance|time)\b/.test(after);
      if (!UNIT_AFTER.test(after) && !(CUE_BEFORE.test(before) && afterEnd)) return m;
      const n = wordsToNumber(m);
      return Number.isFinite(n) ? String(n) : m;
    });
  }

  function clean(text) {
    let s = String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/[–—]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    s = s.replace(/^(?:(?:hey|hi|ok|okay)[ ,]+)?(?:(?:jarvis|boris)[ ,]+)?(?:please )?/, '');
    s = s.replace(/[ ,]+please$/, '').replace(/[.?!]+$/g, '').trim();
    return normalizeNumbers(s);
  }

  const N = '(\\d+(?:\\.\\d+)?)';
  const num = (re, s) => { const m = s.match(re); return m ? parseFloat(m[1]) : null; };
  const getVolts = (s) => num(new RegExp(N + '\\s*(?:volts?|v\\b)'), s);
  const getAmps = (s) => num(new RegExp(N + '\\s*(?:amps?|amperes?|a\\b)(?!\\s*(?:hours?|hrs?|h\\b))'), s);
  const getWatts = (s) => num(new RegExp(N + '\\s*(?:watts?|w\\b)(?!\\s*(?:hours?|hrs?|h\\b))'), s);
  const getWh = (s) => num(new RegExp(N + '\\s*(?:wh\\b|watt\\s*(?:hours?|hrs?))'), s);
  const getJoules = (s) => num(new RegExp(N + '\\s*(?:joules?|j\\b)'), s);
  const getForce = (s) => num(new RegExp(N + '\\s*(?:newtons?|n\\b)'), s);
  const getLeds = (s) => num(new RegExp(N + '\\s*(?:leds?|light emitting diodes?|neopixels?|ws2812b?)'), s);
  const getMillis = (s) => num(new RegExp(N + '\\s*(?:milliamps?|ma\\b)'), s);
  const getSeconds = (s) => num(new RegExp(N + '\\s*(?:seconds?|secs?|s\\b)'), s);
  const getAreaM2 = (s) => num(new RegExp(N + '\\s*(?:m²|m\\^?2|square met(?:er|re)s?|sq m)'), s);
  const getAreaMM2 = (s) => num(new RegExp(N + '\\s*(?:mm²|mm\\^?2|square millimet(?:er|re)s?)'), s);
  const getVolumeM3 = (s) => num(new RegExp(N + '\\s*(?:m³|m\\^?3|cubic met(?:er|re)s?)'), s);

  function getAh(s) {
    const ma = num(new RegExp(N + '\\s*(?:mah\\b|milliamps?\\s*(?:hours?|hrs?))'), s);
    if (ma != null) return ma / 1000;
    return num(new RegExp(N + '\\s*(?:ah\\b|amp\\s*(?:hours?|hrs?))'), s);
  }

  function getHours(s) {
    let m = s.match(new RegExp('(?:for|in|over|about|after)\\s+' + N + '\\s*(hours?|hrs?|h\\b|minutes?|mins?)\\b'));
    if (!m) m = s.match(new RegExp(N + '\\s*(hours?|hrs?|minutes?|mins?)\\s+(?:of\\s+)?(?:run(?:ning)?|runtime|run time|use|operation)\\b'));
    if (!m) m = s.match(new RegExp(N + '\\s*(hours?|hrs?|minutes?|mins?)\\b'));
    if (!m) return null;
    const n = parseFloat(m[1]);
    return /^m/i.test(m[2]) ? n / 60 : n;
  }

  function getMassKg(s) {
    let m = s.match(new RegExp(N + '\\s*(?:kg|kilograms?|kilos?)\\b'));
    if (m) return parseFloat(m[1]);
    m = s.match(new RegExp(N + '\\s*(?:g|grams?)\\b'));
    return m ? parseFloat(m[1]) / 1000 : null;
  }

  function getSpeedMps(s) {
    let m = s.match(new RegExp(N + '\\s*(?:m\\/s|met(?:er|re)s?\\s+per\\s+second)(?!\\s*(?:²|\\^?2|squared))'));
    if (m) return parseFloat(m[1]);
    m = s.match(new RegExp(N + '\\s*(?:km\\/h|kilomet(?:er|re)s?\\s+per\\s+hour)'));
    return m ? parseFloat(m[1]) / 3.6 : null;
  }

  function getAccel(s) {
    const u = num(new RegExp(N + '\\s*(?:m\\/s(?:²|\\^?2|\\s+squared)|met(?:er|re)s?\\s+per\\s+second\\s+squared)'), s);
    if (u != null) return u;
    const m = s.match(new RegExp('\\bacceleration\\s*(?:is|of|=)?\\s*' + N + '\\b'));
    return m ? parseFloat(m[1]) : null;
  }
  const getMetres = (s) => num(new RegExp(N + '\\s*(?:met(?:er|re)s?|m\\b)(?!\\s*(?:\\/|per\\s+second|²|\\^?2|squared|cubed|³|\\^?3))'), s);

  function parseResistors(s) {
    const out = [];
    let m;
    const re = new RegExp(N + '\\s*(k)?\\s*(?:ohms?\\b|Ω)', 'g');
    while ((m = re.exec(s))) out.push(parseFloat(m[1]) * (m[2] ? 1000 : 1));
    if (out.length) return out;
    const re2 = new RegExp(N + '\\s*k\\b', 'g');
    while ((m = re2.exec(s))) out.push(parseFloat(m[1]) * 1000);
    return out;
  }

  function extract(s) {
    return {
      volts: getVolts(s), amps: getAmps(s), watts: getWatts(s), ah: getAh(s), wh: getWh(s), ohms: parseResistors(s)[0] || null,
      hours: getHours(s), seconds: getSeconds(s), mass: getMassKg(s), accel: getAccel(s), speed: getSpeedMps(s),
      metres: getMetres(s), force: getForce(s), joules: getJoules(s), areaM2: getAreaM2(s), areaMM2: getAreaMM2(s),
      volume: getVolumeM3(s), leds: getLeds(s), milliamps: getMillis(s)
    };
  }

  function fmt(n, places) {
    if (!Number.isFinite(n)) return '0';
    const p = places == null ? 2 : places;
    return String(Number(n.toFixed(p)));
  }
  function ceilHalf(n) { return Math.ceil(n * 2 - 1e-9) / 2; }
  function hoursText(h) {
    if (h < 1) return Math.round(h * 60) + ' minutes';
    const r = Number(h.toFixed(1));
    return fmt(r, 1) + (r === 1 ? ' hour' : ' hours');
  }
  function withAddress(text, address) {
    if (!address) return text;
    const a = /^[ ,]/.test(address) ? address : ', ' + address;
    return /[.!?]$/.test(text) ? text.replace(/([.!?])$/, a + '$1') : text + a + '.';
  }

  function targets(s) {
    return {
      current: /\bhow many (?:amps?|amperes?)\b|\bwhat(?:'s| is) the (?:current|amp(?:ere)?(?: draw)?)\b|\bhow much current\b|\bwhat current\b|\bcurrent (?:draw|does|will|would)\b/.test(s),
      power: /\bhow many watts?\b|\bhow much power\b|\bwhat(?:'s| is) the (?:power|wattage)\b|\bwhat power\b|\bpower (?:does|will|would|use)\b/.test(s),
      voltage: /\bhow many volts?\b|\bwhat(?:'s| is) the voltage\b|\bwhat voltage\b|\bvoltage (?:drop|needed|required)\b/.test(s),
      resistance: /\bhow many ohms?\b|\bwhat(?:'s| is) the resistance\b|\bwhat resistance\b|\bwhat (?:size )?resistor\b|\bresistance (?:do i need|is needed|required)\b/.test(s),
      energy: /\bhow (?:much|many) (?:energy|watt hours?|wh|joules?)\b|\bwhat(?:'s| is) the energy\b|\benergy (?:does|will|use|is)\b/.test(s),
      force: /\bhow (?:much|many) (?:force|newtons?)\b|\bwhat(?:'s| is) the force\b|\bwhat force\b|\bforce (?:is|needed|required|does)\b/.test(s),
      acceleration: /\bhow much acceleration\b|\bwhat(?:'s| is) the acceleration\b|\bwhat acceleration\b/.test(s),
      speed: /\bhow fast\b|\bwhat(?:'s| is) the speed\b|\bwhat speed\b/.test(s),
      distance: /\bhow far\b|\bwhat(?:'s| is) the distance\b|\bwhat distance\b/.test(s),
      weight: /\bwhat(?:'s| is) the weight\b|\bhow much (?:does .* weigh|is the weight|weight)\b|\bwhat weight\b|\bweight of\b/.test(s),
      kinetic: /\bkinetic energy\b/.test(s),
      potential: /\b(?:potential energy|gravitational energy|stored energy)\b/.test(s),
      work: /\bhow much work\b|\bwhat(?:'s| is) the work\b|\bwork done\b/.test(s),
      torque: /\bhow much torque\b|\bwhat(?:'s| is) the torque\b|\btorque (?:is|needed|required|does)\b/.test(s),
      pressure: /\bhow much pressure\b|\bwhat(?:'s| is) the pressure\b|\bpressure (?:is|does|exerted)\b/.test(s),
      density: /\bhow much density\b|\bwhat(?:'s| is) the density\b|\bdensity of\b/.test(s),
      stress: /\bstress\b/.test(s),
      momentum: /\bmomentum\b/.test(s)
    };
  }

  function calcElectrical(x, t) {
    const v = x.volts, a = x.amps, r = x.ohms, w = x.watts, ah = x.ah, wh = x.wh, h = x.hours, sec = x.seconds;
    const isElec = v != null || a != null || r != null || w != null || wh != null || ah != null;
    if (!isElec) return null;

    if (t.power && x.joules != null && sec != null && sec > 0 && v == null && a == null && r == null && w == null) {
      return `A power of ${fmt(x.joules)} joules over ${fmt(sec)} seconds is ${fmt(x.joules / sec)} watts. The formula is P equals W divided by t.`;
    }
    if (t.power) {
      if (v != null && a != null) return `${fmt(v)} volts at ${fmt(a)} amps gives ${fmt(v * a)} watts. P equals V times I.`;
      if (v != null && r != null && r > 0) return `${fmt(v)} volts across ${fmt(r)} ohms gives ${fmt((v * v) / r)} watts. P equals V squared divided by R.`;
      if (a != null && r != null) return `${fmt(a)} amps through ${fmt(r)} ohms gives ${fmt(a * a * r)} watts. P equals I squared times R.`;
      if (wh != null && h != null && h > 0) return `${fmt(wh)} watt-hours in ${hoursText(h)} is ${fmt(wh / h)} watts. P equals E divided by t.`;
      return null;
    }
    if (t.current) {
      if (v != null && r != null && r > 0) return `${fmt(v)} volts across ${fmt(r)} ohms gives ${fmt(v / r)} amps. I equals V divided by R.`;
      if (w != null && v != null && v > 0) return `A ${fmt(v)} volt device using ${fmt(w)} watts draws ${fmt(w / v)} amps. I equals P divided by V.`;
      if (w != null && r != null && r > 0) return `${fmt(w)} watts through ${fmt(r)} ohms draws ${fmt(Math.sqrt(w / r))} amps. I equals the square root of P divided by R.`;
      if (wh != null && v != null && h != null && h > 0) return `${fmt(wh)} watt-hours at ${fmt(v)} volts over ${hoursText(h)} is about ${fmt(wh / (v * h))} amps. I equals E divided by V times t.`;
      return null;
    }
    if (t.voltage) {
      if (a != null && r != null) return `${fmt(a)} amps through ${fmt(r)} ohms needs ${fmt(a * r)} volts. V equals I times R.`;
      if (w != null && a != null && a > 0) return `${fmt(w)} watts at ${fmt(a)} amps needs ${fmt(w / a)} volts. V equals P divided by I.`;
      if (w != null && r != null) return `${fmt(w)} watts across ${fmt(r)} ohms needs ${fmt(Math.sqrt(w * r))} volts. V equals the square root of P times R.`;
      if (wh != null && ah != null && ah > 0) return `${fmt(wh)} watt-hours in a ${fmt(ah)} amp-hour battery is ${fmt(wh / ah)} volts. V equals Wh divided by Ah.`;
      return null;
    }
    if (t.resistance) {
      if (v != null && a != null && a > 0) return `${fmt(v)} volts at ${fmt(a)} amps gives ${fmt(v / a)} ohms. R equals V divided by I.`;
      if (w != null && a != null && a > 0) return `${fmt(w)} watts at ${fmt(a)} amps gives ${fmt(w / (a * a))} ohms. R equals P divided by I squared.`;
      if (w != null && v != null && w > 0) return `${fmt(w)} watts at ${fmt(v)} volts gives ${fmt((v * v) / w)} ohms. R equals V squared divided by P.`;
      return null;
    }
    if (t.energy) {
      if (w != null && h != null) return `${fmt(w)} watts for ${hoursText(h)} uses ${fmt(w * h)} watt-hours of energy. E equals P times t.`;
      if (v != null && ah != null) return `A ${fmt(v)} volt ${fmt(ah)} amp-hour battery stores ${fmt(v * ah)} watt-hours. E equals V times Ah.`;
      if (v != null && a != null && h != null) return `${fmt(v)} volts at ${fmt(a)} amps for ${hoursText(h)} uses ${fmt(v * a * h)} watt-hours. E equals V times I times t.`;
      if (w != null && sec != null) return `${fmt(w)} watts for ${fmt(sec)} seconds is ${fmt(w * sec)} joules. E equals P times t.`;
      return null;
    }
    return null;
  }

  function calcPhysics(x, t, s) {
    const m = x.mass, a = x.accel, v = x.speed, d = x.metres, f = x.force, sec = x.seconds, h = x.hours;
    if ((t.power || /\bpower\b/.test(s)) && x.joules != null && sec != null && sec > 0 && x.volts == null && x.amps == null && x.ohms == null && x.watts == null) {
      return `A power of ${fmt(x.joules)} joules over ${fmt(sec)} seconds is ${fmt(x.joules / sec)} watts. P equals W divided by t.`;
    }
    if ((t.force || /\bforce\b/.test(s)) && m != null && a != null && !t.kinetic && !t.potential) {
      return `A mass of ${fmt(m)} kg at ${fmt(a)} metres per second squared needs a force of ${fmt(m * a)} newtons. F equals m times a.`;
    }
    if ((t.weight || /\bweigh/.test(s)) && m != null) {
      return `A mass of ${fmt(m)} kg weighs about ${fmt(m * 9.81)} newtons on Earth. W equals m times g, with g about 9.81.`;
    }
    if (t.acceleration && f != null && m != null && m > 0) {
      return `${fmt(f)} newtons on ${fmt(m)} kg gives ${fmt(f / m)} metres per second squared. a equals F divided by m.`;
    }
    if (t.speed && d != null && sec != null && sec > 0) {
      return `${fmt(d)} metres in ${fmt(sec)} seconds is ${fmt(d / sec)} metres per second. v equals d divided by t.`;
    }
    if (t.distance && v != null && sec != null) {
      return `At ${fmt(v)} metres per second for ${fmt(sec)} seconds, the distance is ${fmt(v * sec)} metres. d equals v times t.`;
    }
    if ((t.kinetic || /\bke\b/.test(s)) && m != null && v != null) {
      return `The kinetic energy is ${fmt(0.5 * m * v * v)} joules. KE equals one half times m times v squared.`;
    }
    if (t.potential && m != null && d != null) {
      return `The potential energy is ${fmt(m * 9.81 * d)} joules. PE equals m times g times h, with g about 9.81.`;
    }
    if (t.work && f != null && d != null) {
      return `The work is ${fmt(f * d)} joules. W equals F times d.`;
    }
    if (t.torque && f != null && d != null) {
      return `The torque is ${fmt(f * d)} newton metres. Torque equals F times r.`;
    }
    if (t.pressure && f != null && x.areaM2 != null && x.areaM2 > 0) {
      return `The pressure is ${fmt(f / x.areaM2)} pascals. P equals F divided by A.`;
    }
    if (t.stress && f != null && x.areaMM2 != null && x.areaMM2 > 0) {
      return `The stress is ${fmt(f / x.areaMM2)} newtons per square millimetre. Stress equals F divided by A.`;
    }
    if (t.density && m != null && x.volume != null && x.volume > 0) {
      return `The density is ${fmt(m / x.volume)} kilograms per cubic metre. Density equals m divided by V.`;
    }
    if (t.momentum && m != null && v != null) {
      return `The momentum is ${fmt(m * v)} kilogram metres per second. p equals m times v.`;
    }
    return null;
  }

  function calcAnswer(s) {
    if (!/\d/.test(s)) return null;
    const x = extract(s);
    const t = targets(s);
    return calcElectrical(x, t) || calcPhysics(x, t, s);
  }

  function isLifetimeQuestion(s) {
    if (!/\bhow long\b|\bhow many hours\b|\blast\b|\brun ?time\b|\bhours of (?:run|use|life)\b/.test(s)) return false;
    return /\bbatter(?:y|ies)\b|\bwatt hours?\b|\bamp hours?\b|\bah\b|\bwh\b/.test(s);
  }

  function answerLifetime(s) {
    if (!isLifetimeQuestion(s)) return null;
    const x = extract(s);
    let wh = x.wh;
    if (wh == null && x.ah != null && x.volts != null) wh = x.ah * x.volts;
    let w = x.watts;
    if (w == null && x.volts != null && x.amps != null) w = x.volts * x.amps;
    let hours = null;
    let what = '';
    if (wh != null && w != null && w > 0) {
      hours = wh / w;
      what = `A ${fmt(wh)} watt-hour battery with a ${fmt(w)} watt load`;
    } else if (x.ah != null && x.amps != null && x.amps > 0) {
      hours = x.ah / x.amps;
      what = `A ${fmt(x.ah)} amp-hour battery with a ${fmt(x.amps)} amp load`;
    }
    if (hours == null) {
      return 'To work out battery life, tell me the battery amp-hours or watt-hours and the load in amps or watts. The formula is hours equals watt-hours divided by watts.';
    }
    return `${what} should last about ${hoursText(hours)}. In practice, plan for about ${hoursText(hours * 0.8)} so the battery is not drained flat.`;
  }

  function ledResistorAnswer(s) {
    if (!/\bleds?\b/.test(s) || !/\bresistors?\b|\bohms?\b/.test(s)) return null;
    const formula = 'For an LED resistor, R equals supply voltage minus LED forward voltage, divided by LED current in amps. For example, 5 volts minus 2 volts, divided by 0.02 amps, gives 150 ohms.';
    const color = [[/\bred\b/, 2.0], [/\byellow\b|\bamber\b/, 2.0], [/\bgreen\b/, 2.1], [/\bblue\b/, 3.0], [/\bwhite\b/, 3.0]];
    let vf = null;
    let name = '';
    for (const [re, v] of color) { if (re.test(s)) { vf = v; name = re.source.replace(/\\b/g, '').split('|')[0]; break; } }
    const volts = [];
    const vre = new RegExp(N + '\\s*(?:volts?|v\\b)', 'g');
    let vm;
    while ((vm = vre.exec(s))) volts.push(parseFloat(vm[1]));
    let vs = volts.length ? volts[volts.length - 1] : null;
    const explicitLed = s.match(new RegExp(N + '\\s*volts?\\s+(?:led|diode)\\b'));
    if (explicitLed) {
      vf = parseFloat(explicitLed[1]);
      const others = volts.filter((v) => v !== vf);
      if (others.length) vs = others[others.length - 1];
    }
    if (vs == null) return formula;
    if (vf == null) { vf = 2.0; name = 'red'; }
    const ma = getMillis(s);
    const amps = ma != null ? ma / 1000 : 0.02;
    if (amps <= 0) return formula;
    const r = (vs - vf) / amps;
    if (r <= 0) return `A ${fmt(vs)} volt supply is too low for that LED, which needs about ${fmt(vf)} volts. Use a higher supply voltage.`;
    const standard = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82, 100, 120, 150, 180, 220, 270, 330, 390, 470, 560, 680, 820, 1000, 1200, 1500, 1800, 2200, 2700, 3300, 3900, 4700];
    const pick = standard.find((v) => v >= r - 1e-9);
    const pickText = pick ? `Use the next standard value up, ${pick} ohms.` : `Use a resistor of ${Math.ceil(r / 100) * 100} ohms or more.`;
    const ledName = name && name !== 'red' ? `a ${name} LED` : 'a red LED';
    return `For ${ledName} on a ${fmt(vs)} volt supply, you need about ${fmt(r)} ohms: ${fmt(vs)} minus ${fmt(vf)}, divided by ${fmt(amps, 3)} amps. ${pickText}`;
  }

  function resistorNetworkAnswer(s) {
    const divider = /\bvoltage divider\b/.test(s);
    const net = divider || ((/\bresistors?\b|\bresistance\b/.test(s)) && (/\bseries\b|\bparallel\b/.test(s)));
    if (!net) return null;
    const vals = parseResistors(s);
    if (divider) {
      const def = 'The output voltage equals the input voltage times R2, divided by R1 plus R2: Vout equals Vin times R2, divided by R1 plus R2.';
      const vin = getVolts(s);
      if (vals.length >= 2 && vin != null) {
        const r1 = vals[0], r2 = vals[1];
        const vout = vin * r2 / (r1 + r2);
        return `With ${fmt(vin)} volts in, R1 at ${fmt(r1)} ohms and R2 at ${fmt(r2)} ohms, the output is ${fmt(vout)} volts. ${def}`;
      }
      return def;
    }
    let rs = vals.slice();
    if (rs.length === 1 && /\b(?:two|2|pair)\b/.test(s) && /\bresistors\b/.test(s)) rs = [rs[0], rs[0]];
    const parallel = /\bparallel\b/.test(s);
    if (rs.length >= 2) {
      let total;
      if (parallel) total = rs.length === 2 ? (rs[0] * rs[1]) / (rs[0] + rs[1]) : 1 / rs.reduce((sum, r) => sum + 1 / r, 0);
      else total = rs.reduce((sum, r) => sum + r, 0);
      const formula = parallel ? 'For two resistors in parallel, R equals R1 times R2, divided by R1 plus R2.' : 'Resistors in series add together: R equals R1 plus R2.';
      return `The total resistance is ${fmt(total)} ohms. ${formula}`;
    }
    return parallel ? 'For two resistors in parallel, R equals R1 times R2, divided by R1 plus R2.' : 'Resistors in series add together: R equals R1 plus R2.';
  }

  function asksTargetFormula(s, words) {
    const w = '(?:' + words + ')';
    return new RegExp('(?:formulas?|equations?)\\s+(?:for|of|to\\s+(?:find|calculate|work out))\\s+(?:calculating\\s+|finding\\s+|working out\\s+)?(?:the\\s+)?' + w + '\\b').test(s)
      || new RegExp('\\b(?:calculate|find|work out)\\s+(?:the\\s+)?' + w + '\\b').test(s);
  }

  function formulaDefinition(s) {
    const wantsList = /\b(?:what|which) formulas?\b.*\b(?:know|can you|do you|available|have)\b/.test(s) || /^(?:list|show)(?: me)?(?: the| all)? formulas?$/.test(s);
    if (wantsList) {
      return 'I can work out force, weight, speed, acceleration, kinetic and potential energy, work, power, torque, pressure, density, stress, momentum, Ohm\'s law, electrical power, battery life, battery size, resistors in series and parallel, voltage dividers and LED resistors. Ask me one by name.';
    }
    const asks = /\b(?:formulas?|equations?|laws?|calculate|calculation|work out|find)\b/.test(s);
    if (!asks) return null;
    if (/\bleds?\b/.test(s) && /\bresistors?\b/.test(s)) {
      return 'For an LED resistor, R equals supply voltage minus LED forward voltage, divided by LED current in amps. For example, 5 volts minus 2 volts, divided by 0.02 amps, gives 150 ohms.';
    }
    if (/\bvoltage divider\b/.test(s)) return 'The output voltage equals the input voltage times R2, divided by R1 plus R2: Vout equals Vin times R2, divided by R1 plus R2.';
    if (/\bparallel\b/.test(s) && /\bresistors?\b|\bresistance\b/.test(s)) return 'For two resistors in parallel, R equals R1 times R2, divided by R1 plus R2.';
    if (/\bseries\b/.test(s) && /\bresistors?\b|\bresistance\b/.test(s)) return 'Resistors in series add together: R equals R1 plus R2.';
    if (/\bbatter(?:y|ies)\b|\bamp hours?\b|\bwatt hours?\b/.test(s)) {
      const life = /\b(?:life|last|runtime|run time|how long|hours)\b/.test(s);
      const size = /\b(?:size|capacity|amp hours?|ah|choose|pick|need)\b/.test(s);
      if (life && !size) return 'Battery life in hours equals battery energy in watt-hours divided by the load in watts: hours equals watt-hours divided by watts. If you know amp-hours, hours equals amp-hours divided by amps.';
      if (size && !life) return 'Battery capacity in amp-hours equals current in amps times hours of run time. Add about 25 percent so the battery is not drained flat.';
      return 'Battery life in hours equals watt-hours divided by watts. Battery size in amp-hours equals amps times hours of run time, plus about 25 percent so the battery is not drained flat.';
    }
    if (/\bkinetic energy\b/.test(s)) return 'Kinetic energy equals one half times mass times speed squared: KE equals one half times m times v squared.';
    if (/\b(?:potential energy|gravitational energy|stored energy)\b/.test(s)) return 'Potential energy equals mass times gravity times height: PE equals m times g times h, with g about 9.81.';

    const ohmLaw = /\b(?:ohm'?s?|oms?)\s+law\b/.test(s);
    if (ohmLaw) {
      if (asksTargetFormula(s, 'current|amps?')) return 'Current equals voltage divided by resistance: I equals V divided by R. That is Ohm\'s law.';
      if (asksTargetFormula(s, 'resistance|ohms?')) return 'Resistance equals voltage divided by current: R equals V divided by I. That is Ohm\'s law.';
      if (asksTargetFormula(s, 'voltage|volts?')) return 'Voltage equals current times resistance: V equals I times R. That is Ohm\'s law.';
      return 'Ohm\'s law says voltage equals current times resistance: V equals I times R. You can also find current as V divided by R, or resistance as V divided by I.';
    }
    if (asksTargetFormula(s, 'voltage|volts?')) return 'Voltage equals current times resistance: V equals I times R. That is Ohm\'s law.';
    if (asksTargetFormula(s, 'current|amps?')) return 'Current equals voltage divided by resistance: I equals V divided by R. That is Ohm\'s law.';
    if (asksTargetFormula(s, 'resistance|ohms?')) return 'Resistance equals voltage divided by current: R equals V divided by I. That is Ohm\'s law.';

    if (asksTargetFormula(s, 'power|wattage')) {
      const elec = /\b(?:volt|volts|voltage|amp|amps|current|electric|electrical)\b/.test(s);
      const mech = /\b(?:mechanical|work|joule|joules|second|distance)\b/.test(s);
      if (elec && !mech) return 'Electrical power equals voltage times current: P equals V times I.';
      if (mech && !elec) return 'Power equals work divided by time: P equals W divided by t.';
      return 'For electricity, power equals voltage times current: P equals V times I. For mechanics, power equals work divided by time: P equals W divided by t.';
    }
    if (asksTargetFormula(s, 'energy')) return 'Energy equals power times time: E equals P times t. If power is in watts and time is in hours, the answer is in watt-hours.';
    if (asksTargetFormula(s, 'weight')) return 'Weight equals mass times gravity: W equals m times g, with g about 9.81.';
    if (asksTargetFormula(s, 'mass')) return 'Mass equals force divided by acceleration: m equals F divided by a.';
    if (asksTargetFormula(s, 'force')) return 'Force equals mass times acceleration: F equals m times a.';
    if (asksTargetFormula(s, 'acceleration')) return 'Acceleration equals the change in speed divided by time: a equals v minus u, divided by t.';
    if (asksTargetFormula(s, 'speed|velocity')) return 'Speed equals distance divided by time: v equals d divided by t.';
    if (asksTargetFormula(s, 'distance')) return 'Distance equals speed times time: d equals v times t.';
    if (asksTargetFormula(s, 'work')) return 'Work equals force times distance: W equals F times d.';
    if (asksTargetFormula(s, 'torque')) return 'Torque equals force times lever arm: torque equals F times r.';
    if (asksTargetFormula(s, 'pressure')) return 'Pressure equals force divided by area: P equals F divided by A.';
    if (asksTargetFormula(s, 'density')) return 'Density equals mass divided by volume: density equals m divided by V.';
    if (asksTargetFormula(s, 'stress')) return 'Stress equals force divided by area: stress equals F divided by A. When force is in newtons and area is in square millimetres, the answer is in newtons per square millimetre.';
    if (asksTargetFormula(s, 'momentum')) return 'Momentum equals mass times speed: p equals m times v.';
    return null;
  }

  function batteryChem(v) {
    if (Math.abs(v - 5) < 0.6) return '5 volt USB power bank';
    if (v >= 9 && v <= 14.5) return `${fmt(v)} volt LiFePO4 pack or sealed lead-acid battery`;
    return `${fmt(v)} volt battery pack`;
  }

  function batteryAnswer(s) {
    const isBat = /\b(?:batter(?:y|ies)|power bank|power pack|power source|power supply|amp hours?|watt hours?)\b/.test(s);
    if (!isBat) return null;
    if (!/\b(?:what|which|how|need|should|use|choose|size|recommend|do i|can i)\b/.test(s)) return null;
    const x = extract(s);
    const device = /\b(?:suit|armor|armour|exosuit|costume|motors?|fans?|pumps?|leds?|lights?|arduino|esp32|raspberry pi|robot|project|servos?|visor|helmet|board|prop)\b/.test(s);
    if (!device && x.volts == null && x.watts == null && x.amps == null && x.ah == null && x.wh == null) return null;

    const leds = x.leds;
    let v = x.volts;
    let a = x.amps;
    const w = x.watts;
    const h = x.hours;
    const motor = /\b(?:motors?|pumps?|fans?)\b/.test(s);
    let derivedFromWatts = false;
    if (leds != null && a == null && w == null) { v = v == null ? 5 : v; a = leds * 0.06; }
    if (a == null && w != null && v != null && v > 0) { a = w / v; derivedFromWatts = true; }

    if (v == null && a == null) {
      if (leds != null) return 'For suit lights, use a 5 volt USB power bank or a 5 volt supply rated above the total current of your LEDs. Each addressable LED can draw up to 60 milliamps at full white. Add a fuse and keep the voltage low.';
      if (/\b(?:arduino|esp32|microcontroller|controller)\b/.test(s)) return 'For an Arduino or ESP32, use a 5 volt USB power bank rated at least 1 amp, or 2 amps if you also power LEDs or servos. Keep motors on their own battery through a driver.';
      return 'For a suit, use a low voltage battery pack: a 5 volt USB power bank for lights and boards, or a 12 volt LiFePO4 or sealed lead-acid battery for motors. Choose one rated above the current your parts draw, and add a fuse and a switch. Tell me the voltage and the amps or watts of your parts and I will size it.';
    }
    if (v != null && a == null) {
      if (motor) {
        return `For a ${fmt(v)} volt motor, use a ${batteryChem(v)}. Pick one rated for at least the motor's current, with some headroom for start-up, and add a fuse. Tell me the motor's amps or watts and how long it must run, and I will give you the amp-hour size.`;
      }
      if (/\b(?:arduino|esp32|microcontroller|controller)\b/.test(s) && !/\b(?:leds?|lights?)\b/.test(s)) {
        return 'For an Arduino or ESP32, use a 5 volt USB power bank rated at least 1 amp, or 2 amps if you also power LEDs or servos. Keep motors on their own battery through a driver.';
      }
      return `For a ${fmt(v)} volt device, use a ${batteryChem(v)} rated above the current your parts draw. Tell me the amps or watts it needs and how long it must run, and I will give you the size. Add a fuse and keep the voltage low.`;
    }
    if (v == null && a != null) {
      if (h != null) return `For a ${fmt(a)} amp load for ${hoursText(h)}, choose a battery with at least ${fmt(ceilHalf(a * h / 0.8))} amp-hours at the voltage your device needs. Tell me the voltage and I will name the battery type.`;
      return 'Tell me the voltage your device needs, and the amps or watts it draws, so I can name the right battery.';
    }

    const chem = batteryChem(v);
    const cont = ceilHalf(a * 1.25);
    const peak = motor ? ceilHalf(a * 2) : cont;
    let text = '';
    if (x.amps == null && (derivedFromWatts || w != null)) text += `A ${fmt(v)} volt device using ${fmt(w)} watts draws about ${fmt(a)} amps. `;
    else if (motor) text += `A ${fmt(v)} volt motor drawing ${fmt(a)} amps uses about ${fmt(v * a)} watts. `;
    text += `Use a ${chem} rated at least ${fmt(cont)} amps continuous`;
    if (motor) text += `, with about ${fmt(peak)} amps available for start-up`;
    text += '. ';
    if (h != null) text += `For ${hoursText(h)} of run time, choose at least ${fmt(ceilHalf(a * h / 0.8))} amp-hours. `;
    else text += `For about one hour of run time, choose at least ${fmt(ceilHalf(a / 0.8))} amp-hours, and scale that up for longer runs. `;
    text += 'Add a fuse and a switch in the positive wire.';
    return text;
  }

  function ledAnswer(s) {
    if (!/\b(?:leds?|neopixel|neopixels|ws2812b?|light strip|led strip)\b/.test(s)) return null;
    const x = extract(s);
    const t = targets(s);
    const suit = /\b(?:suit|armor|armour|costume|helmet|visor|exosuit)\b/.test(s);
    const asksCount = /\bhow many (?:leds?|neopixels?|ws2812b?|leds can)\b|\bhow many .* leds? (?:can|will|do)\b/.test(s);
    if (x.leds != null && (t.current || t.power)) {
      const a = x.leds * 0.06;
      const w = a * 5;
      const detail = t.power ? `up to ${fmt(w)} watts at 5 volts, which is ${fmt(a)} amps` : `up to ${fmt(a)} amps at 5 volts, which is ${fmt(w)} watts`;
      return `${fmt(x.leds)} addressable LEDs can draw ${detail} at full white. Plan your power pack, wires and fuse for that current, and keep the voltage at 5 volts.`;
    }
    if (asksCount) {
      let a = x.amps;
      if (a == null && x.watts != null && x.volts != null && x.volts > 0) a = x.watts / x.volts;
      if (a != null && a > 0) {
        const safe = Math.floor((a * 0.8) / 0.06);
        const max = Math.floor(a / 0.06);
        return `At 5 volts, each addressable LED can draw up to 60 milliamps at full white. A ${fmt(a)} amp supply can run about ${safe} LEDs safely, or ${max} at the absolute limit. Keep to about ${safe} so you have headroom.`;
      }
      return 'Each addressable LED can draw up to 60 milliamps at full white. Tell me how many LEDs and I will work out the total current.';
    }
    if (suit || /\b(?:what|which)\b/.test(s)) {
      const count = x.leds != null ? ` ${fmt(x.leds)} LEDs need up to ${fmt(x.leds * 0.06)} amps at 5 volts, or ${fmt(x.leds * 0.06 * 5)} watts.` : ' As a guide, 100 LEDs need up to 6 amps at 5 volts, or 30 watts.';
      return `For suit lights, use a 5 volt addressable LED strip, such as WS2812B, with a 5 volt power bank or supply rated above the total current. Each addressable LED can draw up to 60 milliamps at full white.${count} Add a fuse and keep the voltage low.`;
    }
    return null;
  }

  function wireAnswer(s) {
    const isWire = /\b(?:wire|wiring|wire gauge|gauge|awg|cable)\b/.test(s);
    if (!isWire) return null;
    if (!/\b(?:what|which|how|need|should|use|size|recommend)\b/.test(s)) return null;
    const a = getAmps(s);
    const table = [[1, '24 AWG', '22 AWG'], [2, '22 AWG', '20 AWG'], [3.5, '20 AWG', '18 AWG'], [5, '18 AWG', '16 AWG'], [8, '16 AWG', '14 AWG'], [12, '14 AWG', '12 AWG'], [15, '12 AWG', '10 AWG'], [20, '10 AWG', '8 AWG'], [30, '8 AWG', '6 AWG']];
    if (a != null) {
      const row = table.find((r) => a <= r[0]);
      if (!row) return 'For more than 30 amps, use very thick wire such as 6 AWG or thicker and ask a trained person to check the circuit. Fuse it close to the battery.';
      return `For ${fmt(a)} amps, use ${row[1]} wire or thicker, and keep the run short. Using ${row[2]} gives more margin. Fuse the circuit near the battery.`;
    }
    return 'Tell me the current in amps and I will give a wire size. For short runs, 22 AWG is good up to 2 amps, 18 AWG up to 5 amps, 16 AWG up to 8 amps, and 14 AWG up to 12 amps. Use thicker wire for longer runs.';
  }

  function fuseAnswer(s) {
    if (!/\bfuses?\b|\bcircuit breaker\b/.test(s)) return null;
    if (!/\b(?:what|which|how|need|should|use|size|recommend)\b/.test(s)) return null;
    const a = getAmps(s);
    if (a == null) return 'Pick a fuse about 25 percent above the normal current, and never above the wire rating. Tell me the current in amps and I will name a size.';
    const sizes = [0.5, 1, 2, 3, 4, 5, 7.5, 10, 15, 20, 25, 30, 40];
    const fuse = sizes.find((f) => f >= a * 1.25 - 1e-9);
    if (fuse == null) return 'For more than 40 amps, use a fuse rated for your wire and ask a trained person to check the circuit.';
    return `For a ${fmt(a)} amp circuit, use a ${fmt(fuse)} amp fuse. Put it in the positive wire close to the battery. The wire and battery must both be rated above the fuse.`;
  }

  function suitPartsAnswer(s) {
    const suit = /\b(?:suit|armor|armour|exosuit|costume|helmet|visor|chest piece|arc reactor|exo)\b/.test(s);
    if (!suit) return null;
    if (!/\b(?:what|which|how|where|can|should|need|use|make|build|start|begin|tell|give|list)\b/.test(s)) return null;

    if (/\b(?:parts|pieces|materials|shopping list|parts list)\b/.test(s) && /\b(?:what|which|list|need|buy|get)\b/.test(s)) {
      return 'For a suit, start with a helmet and visor, a chest and back piece, arm and hand pieces, leg and boot pieces, straps, foam, glue, primer and paint. Add a 5 volt LED strip with a battery pack for lights, and a small speaker for sound. Keep to low voltage and ask a trained person about cutting tools, batteries and mains power.';
    }
    if (/\bvisor\b/.test(s)) return 'For a visor, use tinted polycarbonate or acrylic that you can see through clearly. Leave gaps or a small fan for air, and do not seal the helmet shut. Check your sight and breathing before you wear it.';
    if (/\bhelmet\b/.test(s)) return 'Make the helmet from EVA foam or a 3D printed shell, and fit a clear tinted visor. Leave vent holes and make sure you can see, hear and breathe easily.';
    if (/\b(?:chest piece|arc reactor|reactor)\b/.test(s)) return 'Build the chest piece from EVA foam or a 3D printed shell. For a glowing arc reactor, use a 5 volt LED ring with a small battery pack. Keep it low voltage and never use mains power.';
    if (/\b(?:motor driver|motor controller|mosfet|relay)\b/.test(s) || (/\bmotors?\b/.test(s) && /\b(?:control|drive|run|controller)\b/.test(s))) {
      return 'Use a motor driver or relay rated above the motor voltage and stall current. For a 12 volt motor, pick a driver rated at 12 volts or more and at least the motor stall current. Power the motor straight from the battery, share the ground with the controller, and add a flyback diode if you use a relay.';
    }
    if (/\bservos?\b/.test(s)) return 'Choose a servo whose torque is above the force you need, and power it from its own 5 to 6 volt supply rated for its stall current. Connect the servo ground to the controller ground so the signal works.';
    if (/\b(?:microcontroller|controller|arduino|esp32|raspberry pi|board)\b/.test(s)) {
      return 'For lights and simple controls in a suit, an Arduino Nano or ESP32 is a good choice. Use a motor driver or relay board to switch motors, and keep the electronics on 5 volts or 12 volts. Never connect the suit to mains power.';
    }
    if (/\b(?:sound|speaker|voice lines|mp3|dfplayer)\b/.test(s)) return 'For sound, use a small Bluetooth speaker, or an MP3 module such as a DFPlayer Mini with a small speaker, powered from a 5 volt pack. Keep the volume low enough to hear what is around you.';
    if (/\b(?:foam|materials?|glue|paint|primer|straps?|velcro|eva)\b/.test(s)) return 'Use EVA foam for most armor pieces, contact cement to glue it, and primer plus acrylic paint to finish it. Hold the suit on with nylon straps or velcro, and leave room to move and breathe.';
    if (/\b(?:how|start|begin|first|plan)\b/.test(s) && /\b(?:make|build|start|begin|plan)\b/.test(s)) {
      return 'Start with a plan and a parts list, then build the helmet, chest, arms, legs and boots from EVA foam. Add low voltage lights and a small battery pack, then test the fit and movement. Keep everything low voltage and ask a trained person about cutting tools, batteries and mains power.';
    }
    return 'For a suit, plan the helmet, chest, arms, legs and boots, and add low voltage lights with a battery pack. Ask me about the visor, the battery, the controller, the wiring, the LEDs or the fuse, and I will help.';
  }

  function answer(text, opts) {
    const s = clean(text);
    if (!s) return null;
    const address = (opts && opts.address) || '';
    const out = (r) => withAddress(r, address);

    if (isLifetimeQuestion(s)) return out(answerLifetime(s));
    const ledR = ledResistorAnswer(s);
    if (ledR) return out(ledR);
    const res = resistorNetworkAnswer(s);
    if (res) return out(res);
    const calc = calcAnswer(s);
    if (calc) return out(calc);
    const form = formulaDefinition(s);
    if (form) return out(form);
    const led = ledAnswer(s);
    if (led) return out(led);
    const batt = batteryAnswer(s);
    if (batt) return out(batt);
    const wire = wireAnswer(s);
    if (wire) return out(wire);
    const fuse = fuseAnswer(s);
    if (fuse) return out(fuse);
    const suit = suitPartsAnswer(s);
    if (suit) return out(suit);
    return null;
  }

  return { answer, clean };
});
