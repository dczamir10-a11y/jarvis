/*
 * BORIS hologram viewer.
 * Say "Boris, pull up everything you have on Spider-Man" (or Iron Man, Black Panther,
 * Flash, Reverse Flash, Doctor Doom).
 * A 3D hologram of the character is drawn with canvas 2D.
 * Drag to turn it, pinch or scroll to zoom, tap a part to look at it.
 * The REAL RECORD panel shows built-in facts and live text and a picture from Wikipedia
 * (/api/hero). "Download ... .stl" saves a simple stand-in 3D-print file for that part.
 */
(function () {
  'use strict';

  // Real facts per character. Built in, so every file works with no internet.
  // The live Wikipedia text and picture come from /api/hero when online.
  const HEROES = [
    {
      id: 'spider-man', name: 'Spider-Man', file: 'spider-man', subject: 'PETER PARKER', wiki: 'Spider-Man',
      fact: 'Peter Parker first appeared in Amazing Fantasy #15 in 1962, made by Stan Lee and Steve Ditko.',
      brief: 'Spider-Man is Peter Parker, a New York science student who got spider powers from a radioactive spider bite.',
      records: [
        ['Real name', 'Peter Parker'],
        ['First appearance', 'Amazing Fantasy #15 (August 1962)'],
        ['Created by', 'Stan Lee (writer) and Steve Ditko (artist)'],
        ['Publisher', 'Marvel Comics'],
        ['Home', 'Queens, New York City'],
        ['Powers', 'Climbs walls, spider-sense warns him of danger, strong and fast with quick reflexes'],
        ['Suit', 'Brand New Day suit: bright red and blue, raised black webbing, long-legged black spider on the chest, red belt'],
        ['Gear', 'Mechanical web-shooters on the outside of the forearms, web fluid that dissolves after about an hour, belt with spare cartridges'],
        ['Team', 'Avengers']
      ],
      parts: [
        { id: 'mask', name: 'Mask', file: 'mask', note: 'Red mask with raised web lines and large white eye lenses in dark frames.' },
        { id: 'suit', name: 'Suit', file: 'suit', note: 'Brand New Day suit: red chest, shoulders, gloves and boots, blue sides, arms and legs, and the long-legged spider emblem.' },
        { id: 'shooter', name: 'Web shooters', file: 'web-shooter', note: 'Silver web-shooters on the outside of the forearms.' },
        { id: 'belt', name: 'Red belt', file: 'belt', note: 'Red belt at the waist, like the Brand New Day suit.' }
      ],
      colors: {
        dim: '#c23a46', mid: '#ff5563', hot: '#ffd6da', glow: '#ff5663', floor: '#ff6b78', pool: [255, 90, 108],
        tones: {
          red: { dim: '#c23a46', mid: '#ff5563', hot: '#ffd6da' },
          blue: { dim: '#2b76c9', mid: '#48a9ff', hot: '#cfeaff' },
          web: { dim: '#ff9aa3', mid: '#ffc4c9', hot: '#fff2f3' },
          back: { dim: '#b23a44', mid: '#ff7f88', hot: '#ffe0e3' },
          belt: { dim: '#a82431', mid: '#ff3344', hot: '#ff4050' },
          lens: { dim: '#b8c8d8', mid: '#eaf3ff', hot: '#ffffff' },
          ink: { dim: '#c4d2df', mid: '#f2f8ff', hot: '#ffffff' },
          metal: { dim: '#aebdca', mid: '#e2ecf5', hot: '#ffffff' }
        }
      },
      build: buildSpiderMan
    },
    {
      id: 'iron-man', name: 'Iron Man', file: 'iron-man', subject: 'TONY STARK', wiki: 'Iron Man',
      fact: 'Tony Stark built his first armor in Tales of Suspense #39 in 1963, made by Stan Lee, Larry Lieber, Don Heck and Jack Kirby.',
      brief: 'Iron Man is Tony Stark, a weapons inventor who built a powered armor suit to escape a prison camp and then used it to fight crime.',
      records: [
        ['Real name', 'Anthony "Tony" Stark'],
        ['First appearance', 'Tales of Suspense #39 (March 1963)'],
        ['Created by', 'Stan Lee, Larry Lieber, Don Heck and Jack Kirby'],
        ['Publisher', 'Marvel Comics'],
        ['Powers', 'None of his own. His powered armor gives him strength, flight and weapons'],
        ['Gear', 'Powered armor: repulsor rays in the palms, a chest beam, boot jets and a magnetic chest plate (the "arc reactor" in the films)'],
        ['Company', 'Stark Industries'],
        ['Team', 'Avengers (founding member)']
      ],
      parts: [
        { id: 'helmet', name: 'Helmet', file: 'helmet', note: 'Red and gold helmet with a faceplate, eye slits and a mouth slot.' },
        { id: 'armor', name: 'Armor', file: 'armor', note: 'Powered suit: chest plate, shoulder plates, arms and legs.' },
        { id: 'reactor', name: 'Arc reactor', file: 'arc-reactor', note: 'The round power source in the chest plate. It powers the armor.' },
        { id: 'repulsors', name: 'Repulsors', file: 'repulsors', note: 'Repulsor rays in the palms of the gauntlets.' },
        { id: 'thrusters', name: 'Boot thrusters', file: 'boot-thrusters', note: 'Boot jets that let the armor fly.' }
      ],
      colors: { dim: '#e08a63', mid: '#ffb07a', hot: '#fff0c8', glow: '#ff8a4a', floor: '#ff9a5a' },
      build: buildIronMan
    },
    {
      id: 'black-panther', name: 'Black Panther', file: 'black-panther', subject: "T'CHALLA", wiki: 'Black Panther (character)',
      fact: "T'Challa first appeared in Fantastic Four #52 in 1966, made by Stan Lee and Jack Kirby. He was the first Black superhero in mainstream American comics.",
      brief: "Black Panther is T'Challa, the king of Wakanda. He protects his country with a vibranium suit and the powers of the heart-shaped herb.",
      records: [
        ['Real name', "T'Challa"],
        ['First appearance', 'Fantastic Four #52 (July 1966)'],
        ['Created by', 'Stan Lee and Jack Kirby'],
        ['Publisher', 'Marvel Comics'],
        ['Home', 'Wakanda'],
        ['Powers', 'The heart-shaped herb gives him sharp senses, speed, strength and agility'],
        ['Gear', 'Vibranium suit and vibranium claws. In the comics the claws are a necklace; in the films the claws come out of the gloves'],
        ['Role', 'King of Wakanda. Team: Avengers']
      ],
      parts: [
        { id: 'mask', name: 'Mask', file: 'mask', note: 'Mask with the two pointed cat ears and silver eye lenses.' },
        { id: 'suit', name: 'Suit', file: 'suit', note: 'Vibranium suit. In the films it stores the force of each hit.' },
        { id: 'claws', name: 'Vibranium claws', file: 'claws', note: 'A necklace of vibranium claws in the comics; claws in the gloves in the films.' }
      ],
      colors: { dim: '#8a7bd8', mid: '#b79cff', hot: '#ede4ff', glow: '#a07bff', floor: '#b08cff' },
      build: buildBlackPanther
    },
    {
      id: 'flash', name: 'Flash', file: 'flash', subject: 'BARRY ALLEN', wiki: 'Flash (Barry Allen)',
      fact: 'Barry Allen first ran as the Flash in Showcase #4 in 1956, made by Robert Kanigher, John Broome and Carmine Infantino.',
      brief: 'The Flash is Barry Allen, a police scientist in Central City who got super speed from the Speed Force.',
      records: [
        ['Real name', 'Bartholomew Henry "Barry" Allen'],
        ['First appearance', 'Showcase #4 (October 1956)'],
        ['Created by', 'Robert Kanigher, John Broome and Carmine Infantino'],
        ['Publisher', 'DC Comics'],
        ['Job', 'Police scientist in Central City'],
        ['Powers', 'Super speed from the Speed Force, fast healing, can pass through walls and travel in time'],
        ['Gear', 'Red suit with a gold lightning-bolt emblem, and a ring that held his costume in the Silver Age comics'],
        ['Team', 'Justice League'],
        ['Note', 'Jay Garrick was the first Flash (Flash Comics #1, 1940). Barry Allen is the second']
      ],
      parts: [
        { id: 'cowl', name: 'Cowl', file: 'cowl', note: 'Red cowl with the gold lightning bolts on the ears.' },
        { id: 'suit', name: 'Suit', file: 'suit', note: 'Red suit with gold belt lines and boot rings.' },
        { id: 'emblem', name: 'Emblem', file: 'emblem', note: 'Gold lightning bolt inside a white disc on the chest.' },
        { id: 'ring', name: 'Ring', file: 'ring', note: 'Small ring on the hand. In the Silver Age comics it held his costume.' }
      ],
      colors: { dim: '#e0786a', mid: '#ff9a88', hot: '#ffe6de', glow: '#ff5a45', floor: '#ff7a66' },
      build: function () { buildSpeedster({ reverse: false }); }
    },
    {
      id: 'reverse-flash', name: 'Reverse Flash', file: 'reverse-flash', subject: 'EOBARD THAWNE', wiki: 'Reverse-Flash',
      fact: 'Eobard Thawne first appeared in The Flash #139 in 1963, made by John Broome and Carmine Infantino. He is the Reverse-Flash, also called Professor Zoom.',
      brief: 'The Reverse-Flash is Eobard Thawne, a speedster from the future and the enemy of Barry Allen, the Flash.',
      records: [
        ['Real name', 'Eobard Thawne (also called Professor Zoom)'],
        ['First appearance', 'The Flash #139 (September 1963)'],
        ['Created by', 'John Broome and Carmine Infantino'],
        ['Publisher', 'DC Comics'],
        ['Home', 'The 25th century (in the Silver Age stories)'],
        ['Powers', 'Super speed like the Flash, time travel, fast healing'],
        ['Gear', 'A yellow copy of the Flash suit with a red lightning-bolt emblem'],
        ['Enemy of', 'Barry Allen (the Flash)']
      ],
      parts: [
        { id: 'cowl', name: 'Cowl', file: 'cowl', note: 'Yellow cowl with swept-back lightning bolts on the ears.' },
        { id: 'suit', name: 'Suit', file: 'suit', note: 'Yellow suit with belt lines and boot rings.' },
        { id: 'emblem', name: 'Emblem', file: 'emblem', note: 'Red lightning bolt on the chest, the mirror of the Flash emblem.' },
        { id: 'ring', name: 'Ring', file: 'ring', note: 'Small ring on the hand.' }
      ],
      colors: { dim: '#d9b24a', mid: '#ffe07a', hot: '#fff7d2', glow: '#ffd23a', floor: '#ffdd66' },
      build: function () { buildSpeedster({ reverse: true }); }
    },
    {
      id: 'doctor-doom', name: 'Doctor Doom', file: 'doctor-doom', subject: 'VICTOR VON DOOM', wiki: 'Doctor Doom',
      fact: 'Victor von Doom first appeared in Fantastic Four #5 in 1962, made by Stan Lee and Jack Kirby. He rules the country of Latveria.',
      brief: 'Doctor Doom is Victor von Doom, a genius inventor and sorcerer who rules Latveria and wears a metal mask, armor and a green cloak.',
      records: [
        ['Real name', 'Victor von Doom'],
        ['First appearance', 'Fantastic Four #5 (July 1962)'],
        ['Created by', 'Stan Lee and Jack Kirby'],
        ['Publisher', 'Marvel Comics'],
        ['Home', 'Latveria (he rules it)'],
        ['Powers', 'Genius inventor and sorcerer, with powered armor and a metal mask'],
        ['Gear', 'Metal mask, green hood and cloak, titanium armor, gauntlets that fire energy blasts'],
        ['Enemy of', 'Reed Richards and the Fantastic Four']
      ],
      parts: [
        { id: 'mask', name: 'Mask', file: 'mask', note: 'Metal mask with eye holes, a mouth grille and rivets.' },
        { id: 'hood', name: 'Hood', file: 'hood', note: 'Green cloth hood with a pointed top.' },
        { id: 'cloak', name: 'Cloak', file: 'cloak', note: 'Long green cloak over the armor.' },
        { id: 'armor', name: 'Armor', file: 'armor', note: 'Metal armor with shoulder plates, tunic skirt and belt.' },
        { id: 'gauntlets', name: 'Gauntlets', file: 'gauntlets', note: 'Metal gauntlets (bracers) on the forearms.' }
      ],
      colors: { dim: '#5fbf86', mid: '#8df0a8', hot: '#e0ffe8', glow: '#5cff9a', floor: '#68ffa0' },
      build: buildDoom
    }
  ];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function findHero(id) {
    return HEROES.find((h) => h.id === id) || DESIGNS.find((d) => d.id === id) || HEROES[0];
  }

  // ---------------------------------------------------------------------------
  // Wireframe geometry. Units: about 1.86 tall (head to foot).
  // Each segment is a polyline of 3D points that belongs to one part.
  // ---------------------------------------------------------------------------
  let SEGS = null;
  let TONE = null;
  const OUT = [];
  const MODELS = {};

  function addSeg(part, pts, closed, bright, tone) {
    OUT.push({ part: part, pts: pts, closed: Boolean(closed), bright: Boolean(bright), tone: tone || TONE || null });
  }

  // Run fn with a default colour tone (red, blue, web, ink, metal) for its segments.
  function inTone(tone, fn) {
    const prev = TONE;
    TONE = tone;
    try { fn(); } finally { TONE = prev; }
  }

  function addEllipsoid(part, c, r, latN, lonN, tone) {
    for (let i = 0; i <= latN; i++) {
      const lat = -Math.PI / 2 + (Math.PI * i) / latN;
      const ring = [];
      for (let j = 0; j < lonN; j++) {
        const lon = (Math.PI * 2 * j) / lonN;
        ring.push([c[0] + r[0] * Math.cos(lat) * Math.cos(lon), c[1] + r[1] * Math.sin(lat), c[2] + r[2] * Math.cos(lat) * Math.sin(lon)]);
      }
      addSeg(part, ring, true, false, tone);
    }
    for (let j = 0; j < lonN; j += 2) {
      const line = [];
      for (let i = 0; i <= latN; i++) {
        const lat = -Math.PI / 2 + (Math.PI * i) / latN;
        const lon = (Math.PI * 2 * j) / lonN;
        line.push([c[0] + r[0] * Math.cos(lat) * Math.cos(lon), c[1] + r[1] * Math.sin(lat), c[2] + r[2] * Math.cos(lat) * Math.sin(lon)]);
      }
      addSeg(part, line, false, false, tone);
    }
  }

  // Stack of horizontal ellipses joined by meridian lines (torso, hips, skirt).
  function addLoft(part, sections, meridians) {
    for (const s of sections) {
      const ring = [];
      for (let j = 0; j < 28; j++) {
        const a = (Math.PI * 2 * j) / 28;
        ring.push([(s.x || 0) + s.rx * Math.cos(a), s.y, (s.z || 0) + s.rz * Math.sin(a)]);
      }
      addSeg(part, ring, true, false);
    }
    for (let m = 0; m < meridians; m++) {
      const a = (Math.PI * 2 * m) / meridians;
      const line = sections.map((s) => [(s.x || 0) + s.rx * Math.cos(a), s.y, (s.z || 0) + s.rz * Math.sin(a)]);
      addSeg(part, line, false, false);
    }
  }

  // Tube along a chain of points ({ x, y, z, r }), used for arms, legs, bands, ears.
  function addTube(part, nodes, radial, bright, tone) {
    const rings = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const prev = nodes[Math.max(0, i - 1)];
      const next = nodes[Math.min(nodes.length - 1, i + 1)];
      let tx = next.x - prev.x, ty = next.y - prev.y, tz = next.z - prev.z;
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let hx = 0, hy = 1, hz = 0;
      if (Math.abs(ty) > 0.9) { hx = 1; hy = 0; }
      let ux = ty * hz - tz * hy, uy = tz * hx - tx * hz, uz = tx * hy - ty * hx;
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
      const ring = [];
      const rr = Math.max(0.004, n.r);
      for (let j = 0; j < radial; j++) {
        const a = (Math.PI * 2 * j) / radial;
        const ca = Math.cos(a) * rr, sa = Math.sin(a) * rr;
        ring.push([n.x + ux * ca + vx * sa, n.y + uy * ca + vy * sa, n.z + uz * ca + vz * sa]);
      }
      rings.push(ring);
      addSeg(part, ring, true, bright, tone);
    }
    for (let j = 0; j < radial; j += 2) {
      addSeg(part, rings.map((r) => r[j]), false, bright, tone);
    }
  }

  // Flat ellipse in the X-Y plane (facing +z), used for lenses, rims and plates.
  function addFlatEllipse(part, cx, cy, cz, ax, ay, bx, by, n, bright) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      pts.push([cx + ax * Math.cos(a) + bx * Math.sin(a), cy + ay * Math.cos(a) + by * Math.sin(a), cz]);
    }
    addSeg(part, pts, true, bright);
  }

  // Circle in the X-Y plane ('z'), the X-Z plane ('xz', flat on the floor) or Y-Z ('yz').
  function addCircle(part, cx, cy, cz, r, n, bright, plane) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      if (plane === 'xz') pts.push([cx + r * Math.cos(a), cy, cz + r * Math.sin(a)]);
      else if (plane === 'yz') pts.push([cx, cy + r * Math.cos(a), cz + r * Math.sin(a)]);
      else pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a), cz]);
    }
    addSeg(part, pts, true, bright);
  }

  // Lightning-bolt outline (a = across, b = up), used for the speedster emblems and ear bolts.
  const BOLT = [[0.28, 1.0], [-0.45, 0.08], [-0.04, 0.08], [-0.28, -1.0], [0.45, -0.12], [0.04, -0.12]];
  function addBolt(part, x0, y0, z0, s, bright, flip) {
    const d = flip ? -1 : 1;
    addSeg(part, BOLT.map((p) => [x0 + p[0] * s * d, y0 + p[1] * s, z0]), true, bright);
  }
  function addBoltSide(part, x0, y0, z0, s, bright, side) {
    addSeg(part, BOLT.map((p) => [x0, y0 + p[1] * s, z0 + p[0] * s * (side || 1)]), true, bright);
  }

  // Grid of 3D points (rows of equal length): used for the cloak.
  function addGrid(part, rows, bright) {
    for (const row of rows) addSeg(part, row, false, bright);
    for (let c = 0; c < rows[0].length; c++) addSeg(part, rows.map((r) => r[c]), false, bright);
  }

  // Open-fronted hood: longitude runs from 55 to 305 degrees so the face stays open.
  function addHood(part, c, r, latN, lonN) {
    const lon0 = (55 * Math.PI) / 180, lon1 = (305 * Math.PI) / 180;
    const lat0 = -0.75, lat1 = Math.PI / 2;
    const P = (lat, lon) => [
      c[0] + r[0] * Math.cos(lat) * Math.sin(lon),
      c[1] + r[1] * Math.sin(lat),
      c[2] + r[2] * Math.cos(lat) * Math.cos(lon)
    ];
    for (let i = 0; i <= latN; i++) {
      const lat = lat0 + (lat1 - lat0) * (i / latN);
      const ring = [];
      for (let j = 0; j <= lonN; j++) ring.push(P(lat, lon0 + (lon1 - lon0) * (j / lonN)));
      addSeg(part, ring, false, false);
    }
    for (let j = 0; j <= lonN; j += 2) {
      const lon = lon0 + (lon1 - lon0) * (j / lonN);
      const line = [];
      for (let i = 0; i <= latN; i++) line.push(P(lat0 + (lat1 - lat0) * (i / latN), lon));
      addSeg(part, line, false, false);
    }
    // Pointed top.
    addSeg(part, [[c[0], c[1] + r[1] - 0.02, c[2] - 0.02], [c[0], c[1] + r[1] + 0.05, c[2] - 0.10]], false, true);
  }

  function mirrorX(nodes) { return nodes.map((n) => ({ x: -n.x, y: n.y, z: n.z, r: n.r })); }

  function ringPts(rx, y, rz) {
    const pts = [];
    for (let j = 0; j < 32; j++) {
      const a = (Math.PI * 2 * j) / 32;
      pts.push([rx * Math.cos(a), y, rz * Math.sin(a)]);
    }
    return pts;
  }

  // Shared body parts.
  const ARM_R = [
    { x: -0.30, y: 1.37, z: 0, r: 0.085 },
    { x: -0.375, y: 1.245, z: 0, r: 0.075 },
    { x: -0.425, y: 1.09, z: 0.005, r: 0.067 },
    { x: -0.465, y: 0.935, z: 0.02, r: 0.057 },
    { x: -0.495, y: 0.80, z: 0.045, r: 0.049 }
  ];
  const LEG_R = [
    { x: -0.10, y: 0.82, z: 0, r: 0.105 },
    { x: -0.115, y: 0.62, z: 0.02, r: 0.09 },
    { x: -0.125, y: 0.44, z: 0.02, r: 0.078 },
    { x: -0.135, y: 0.24, z: 0, r: 0.062 },
    { x: -0.14, y: 0.09, z: 0, r: 0.055 }
  ];
  const TORSO = [
    { y: 1.41, rx: 0.16, rz: 0.10 },
    { y: 1.35, rx: 0.265, rz: 0.15 },
    { y: 1.22, rx: 0.24, rz: 0.15 },
    { y: 1.05, rx: 0.195, rz: 0.128 },
    { y: 0.90, rx: 0.168, rz: 0.118 },
    { y: 0.80, rx: 0.192, rz: 0.128 }
  ];

  function addTorso(part, torso) {
    addTube(part, [{ x: 0, y: 1.41, z: 0, r: 0.078 }, { x: 0, y: 1.50, z: 0, r: 0.070 }], 12, false);
    addLoft(part, torso || TORSO, 16);
  }

  function addArms(part, k) {
    const kk = k || 1;
    const armR = ARM_R.map((n) => ({ x: n.x, y: n.y, z: n.z, r: n.r * kk }));
    for (const arm of [armR, mirrorX(armR)]) {
      addTube(part, arm, 12, false);
      addEllipsoid(part, [arm[4].x * 1.045, 0.715, 0.06], [0.048 * kk, 0.072 * kk, 0.042 * kk], 5, 12);
    }
  }

  function addLegs(part, k) {
    const kk = k || 1;
    const legR = LEG_R.map((n) => ({ x: n.x, y: n.y, z: n.z, r: n.r * kk }));
    for (const leg of [legR, mirrorX(legR)]) {
      addTube(part, leg, 12, false);
      addEllipsoid(part, [leg[4].x, 0.04, 0.065], [0.070 * kk, 0.045 * kk, 0.14 * kk], 4, 12);
    }
  }

  // ----- Spider-Man (Brand New Day suit) -------------------------------------
  // Bright red mask, chest, shoulders, gloves and boots. Deep blue sides, arms and legs.
  // Raised pale web lines on the red parts, a big long-legged spider on the chest, a red belt
  // and silver web-shooters on the outside of the forearms.
  function torsoAt(y) {
    for (let i = 0; i < TORSO.length - 1; i++) {
      const a = TORSO[i], b = TORSO[i + 1];
      if (y <= a.y && y >= b.y) {
        const t = (a.y - y) / (a.y - b.y || 1);
        return { rx: a.rx + (b.rx - a.rx) * t, rz: a.rz + (b.rz - a.rz) * t };
      }
    }
    const e = y > TORSO[0].y ? TORSO[0] : TORSO[TORSO.length - 1];
    return { rx: e.rx, rz: e.rz };
  }
  function torsoZ(x, y, front, pad) {
    const s = torsoAt(y);
    const k = Math.max(0, 1 - Math.pow(x / s.rx, 2));
    return (front ? 1 : -1) * (s.rz * Math.sqrt(k) + (pad || 0));
  }
  // Half-width of the blue side panel (as an angle from the side of the torso).
  function blueSpan(y) {
    if (y >= 1.325) return 0;
    if (y <= 1.25) return 0.80;
    return (0.80 * (1.325 - y)) / 0.075;
  }
  function sideDist(a) { return Math.acos(Math.min(1, Math.abs(Math.cos(a)))); }

  // Split one polyline into runs of the same tone, so each run is one stroke.
  function addSplitLine(part, pts, toneAt, closed, bright) {
    const n = pts.length, lim = closed ? n : n - 1;
    let cur = null, line = [];
    for (let i = 0; i < lim; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const tone = toneAt(i, a, b);
      if (tone !== cur) {
        if (line.length > 1) addSeg(part, line, false, Boolean(bright), cur);
        line = [a]; cur = tone;
      }
      line.push(b);
    }
    if (line.length > 1) addSeg(part, line, false, Boolean(bright), cur);
  }

  function headPt(u, v, front, pad) {
    return [
      0.155 * Math.cos(v) * Math.sin(u),
      1.62 + 0.20 * Math.sin(v),
      (front ? 1 : -1) * (0.175 * Math.cos(v) * Math.cos(u) + (pad || 0))
    ];
  }
  function headZ(x, y, pad) {
    const k = Math.max(0.02, 1 - Math.pow(x / 0.155, 2) - Math.pow((y - 1.62) / 0.20, 2));
    return 0.175 * Math.sqrt(k) + (pad || 0);
  }

  // Big white eye lens with a pointed outer corner, wrapped on the front of the mask.
  function lensLoop(side, scale, pad) {
    const cx = 0.068, cy = 1.638, hw = 0.055, h = 0.040, tilt = 0.022, N = 14, pts = [];
    for (let i = 0; i <= N; i++) {
      const t = -1 + (2 * i) / N, x = side * (cx + t * hw * scale);
      const y = cy + (h * Math.pow(Math.max(0, 1 - t * t), 0.62) + tilt * t) * scale;
      pts.push([x, y, headZ(x, y, pad)]);
    }
    for (let i = N - 1; i >= 1; i--) {
      const t = -1 + (2 * i) / N, x = side * (cx + t * hw * scale);
      const y = cy + (-h * Math.pow(Math.max(0, 1 - t * t), 0.62) + tilt * t) * scale;
      pts.push([x, y, headZ(x, y, pad)]);
    }
    return pts;
  }

  function addSpiderEyes() {
    for (const side of [-1, 1]) {
      addSeg('mask', lensLoop(side, 1.16, 0.012), true, true, 'ink');
      addSeg('mask', lensLoop(side, 0.96, 0.011), true, true, 'lens');
      for (const t of [-0.55, -0.2, 0.2, 0.55]) {
        const half = 0.040 * Math.pow(1 - t * t, 0.62);
        const x = side * (0.068 + t * 0.055);
        const y0 = 1.638 - half + 0.022 * t, y1 = 1.638 + half + 0.022 * t;
        addSeg('mask', [[x, y0, headZ(x, y0, 0.010)], [x, y1, headZ(x, y1, 0.010)]], false, false, 'lens');
      }
    }
  }

  function addSpiderMask() {
    addEllipsoid('mask', [0, 1.62, 0], [0.155, 0.20, 0.175], 6, 16, 'red');
    // Web arcs across the front of the mask.
    for (const deg of [66, 46, 26, -12, -36, -56]) {
      const v = (deg * Math.PI) / 180, pts = [];
      for (let i = 0; i <= 10; i++) pts.push(headPt(-1.05 + (2.1 * i) / 10, v, true, 0.006));
      addSeg('mask', pts, false, false, 'web');
    }
    // Web spokes that fan out from the bridge of the nose.
    const ends = [[-62, 74], [-30, 84], [0, 88], [30, 84], [62, 74], [-68, 34], [68, 34], [-60, -48], [-32, -64], [0, -70], [32, -64], [60, -48]];
    for (const e of ends) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, u = (-4 + (e[0] + 4) * t) * Math.PI / 180, v = (-3 + (e[1] + 3) * t) * Math.PI / 180;
        pts.push(headPt(u, v, true, 0.006));
      }
      addSeg('mask', pts, false, false, 'web');
    }
    // Web on the back of the mask, seen when the figure turns.
    for (const deg of [56, 26, -8, -38]) {
      const v = (deg * Math.PI) / 180, pts = [];
      for (let i = 0; i <= 8; i++) pts.push(headPt(-1.0 + (2.0 * i) / 8, v, false, 0.006));
      addSeg('mask', pts, false, false, 'web');
    }
    for (const e of [[-52, 66], [-20, 80], [20, 80], [52, 66], [-48, -50], [0, -66], [48, -50]]) {
      const pts = [];
      for (let i = 0; i <= 7; i++) { const t = i / 7; pts.push(headPt((e[0] * t * Math.PI) / 180, (e[1] * t * Math.PI) / 180, false, 0.006)); }
      addSeg('mask', pts, false, false, 'web');
    }
    addSpiderEyes();
  }

  // The long-legged chest spider. The back gets the same shape in soft red.
  function addSpiderEmblem(front) {
    const P = (x, y) => [x, y, torsoZ(x, y, front, front ? 0.014 : 0.010)];
    const tone = front ? 'ink' : 'back';
    const line = (pts, closed) => addSeg('suit', pts.map((p) => P(p[0], p[1])), Boolean(closed), Boolean(front), tone);
    const body = [[0, 1.318], [0.017, 1.297], [0.015, 1.262], [0.008, 1.238], [0, 1.226], [-0.008, 1.238], [-0.015, 1.262], [-0.017, 1.297]];
    line(body, true);
    addSeg('suit', [P(0, 1.318), P(0, 1.226)], false, Boolean(front), tone);
    const legs = [
      [[0.010, 1.306], [0.050, 1.338], [0.086, 1.350], [0.122, 1.344], [0.146, 1.322]],
      [[0.015, 1.291], [0.058, 1.306], [0.099, 1.300], [0.132, 1.278], [0.150, 1.250]],
      [[0.015, 1.267], [0.056, 1.251], [0.096, 1.241], [0.128, 1.216], [0.143, 1.186]],
      [[0.010, 1.247], [0.044, 1.216], [0.076, 1.190], [0.098, 1.156], [0.108, 1.118]]
    ];
    for (const leg of legs) {
      line(leg, false);
      line(leg.map((p) => [-p[0], p[1]]), false);
    }
  }

  function addSpiderTorso() {
    addTube('suit', [{ x: 0, y: 1.41, z: 0, r: 0.078 }, { x: 0, y: 1.50, z: 0, r: 0.070 }], 12, false, 'red');
    const RING_N = 28, MER = 20;
    // Rings: red front and back, blue side panels under the arms.
    for (const s of TORSO) {
      const pts = [];
      for (let j = 0; j < RING_N; j++) {
        const a = (Math.PI * 2 * j) / RING_N;
        pts.push([s.rx * Math.cos(a), s.y, s.rz * Math.sin(a)]);
      }
      addSplitLine('suit', pts, (i) => (sideDist((Math.PI * 2 * (i + 0.5)) / RING_N) < blueSpan(s.y) ? 'blue' : 'red'), true, false);
    }
    // Body seams, blue where they pass through the side panel.
    for (let m = 0; m < MER; m++) {
      const a = (Math.PI * 2 * m) / MER, pts = [];
      for (let i = 0; i <= 18; i++) {
        const y = 1.41 - (0.61 * i) / 18, s = torsoAt(y);
        pts.push([s.rx * Math.cos(a), y, s.rz * Math.sin(a)]);
      }
      addSplitLine('suit', pts, (i, p, q) => (sideDist(a) < blueSpan((p[1] + q[1]) / 2) ? 'blue' : 'red'), false, false);
    }
    // Web lines on the red chest: spokes from the collar to the belt.
    for (const xe of [-0.145, -0.08, 0, 0.08, 0.145]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12, x = xe * t, y = 1.375 - 0.53 * t;
        pts.push([x, y, torsoZ(x, y, true, 0.006)]);
      }
      addSeg('suit', pts, false, false, 'web');
    }
    // Web arcs across the chest. They stop at the blue side panels.
    for (const y0 of [1.335, 1.29, 1.225, 1.16, 1.09, 1.015, 0.94, 0.875]) {
      const s = torsoAt(y0), edge = s.rx * Math.cos(blueSpan(y0)) * 0.97, pts = [];
      for (let i = 0; i <= 12; i++) {
        const x = -edge + (2 * edge * i) / 12, y = y0 - 0.018 * (1 - Math.pow(x / edge, 2));
        pts.push([x, y, torsoZ(x, y, true, 0.006)]);
      }
      addSeg('suit', pts, false, false, 'web');
    }
    // Web on the back too.
    for (const xe of [-0.13, -0.065, 0, 0.065, 0.13]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, x = xe * t, y = 1.375 - 0.53 * t;
        pts.push([x, y, torsoZ(x, y, false, 0.006)]);
      }
      addSeg('suit', pts, false, false, 'web');
    }
    for (const y0 of [1.33, 1.25, 1.16, 1.07, 0.98, 0.895]) {
      const s = torsoAt(y0), edge = s.rx * Math.cos(blueSpan(y0)) * 0.97, pts = [];
      for (let i = 0; i <= 10; i++) {
        const x = -edge + (2 * edge * i) / 10, y = y0 - 0.014 * (1 - Math.pow(x / edge, 2));
        pts.push([x, y, torsoZ(x, y, false, 0.006)]);
      }
      addSeg('suit', pts, false, false, 'web');
    }
    addSpiderEmblem(true);
    addSpiderEmblem(false);
  }

  function addSpiderArms() {
    for (const s of [-1, 1]) {
      const M = (arr) => arr.map((n) => ({ x: s * n.x, y: n.y, z: n.z, r: n.r }));
      // Red shoulder cap.
      addEllipsoid('suit', [s * 0.293, 1.37, 0], [0.098, 0.080, 0.102], 4, 12, 'red');
      addTube('suit', M([{ x: 0.297, y: 1.365, z: 0, r: 0.088 }, { x: 0.33, y: 1.30, z: 0, r: 0.084 }, { x: 0.358, y: 1.252, z: 0, r: 0.079 }]), 12, false, 'red');
      // Blue arm from the shoulder cap to the wrist.
      addTube('suit', M([{ x: 0.357, y: 1.258, z: 0, r: 0.079 }, { x: 0.38, y: 1.235, z: 0, r: 0.074 }, { x: 0.425, y: 1.09, z: 0.005, r: 0.067 }, { x: 0.465, y: 0.935, z: 0.02, r: 0.057 }, { x: 0.482, y: 0.875, z: 0.033, r: 0.053 }]), 12, false, 'blue');
      // Short red glove.
      addTube('suit', M([{ x: 0.481, y: 0.892, z: 0.032, r: 0.055 }, { x: 0.49, y: 0.85, z: 0.038, r: 0.051 }, { x: 0.497, y: 0.80, z: 0.045, r: 0.049 }]), 12, false, 'red');
      addEllipsoid('suit', [s * 0.517, 0.715, 0.06], [0.050, 0.074, 0.043], 5, 12, 'red');
      // Web on the glove and the shoulder cap.
      addSeg('suit', [[s * 0.451, 0.862, 0.070], [s * 0.482, 0.855, 0.091], [s * 0.518, 0.862, 0.076]], false, false, 'web');
      addSeg('suit', [[s * 0.472, 0.895, 0.060], [s * 0.478, 0.80, 0.085], [s * 0.512, 0.745, 0.088]], false, false, 'web');
      addSeg('suit', [[s * 0.25, 1.39, 0.060], [s * 0.295, 1.405, 0.098], [s * 0.345, 1.385, 0.066]], false, false, 'web');
    }
  }

  function addSpiderShooters() {
    for (const s of [-1, 1]) {
      const M = (arr) => arr.map((n) => ({ x: s * n.x, y: n.y, z: n.z, r: n.r }));
      // Silver band on the outside of the forearm.
      addTube('shooter', M([{ x: 0.456, y: 0.948, z: 0.017, r: 0.064 }, { x: 0.468, y: 0.915, z: 0.025, r: 0.062 }, { x: 0.481, y: 0.882, z: 0.032, r: 0.059 }]), 12, true, 'metal');
      // Shooter box on the outer side of the arm.
      addTube('shooter', M([{ x: 0.526, y: 0.942, z: 0.028, r: 0.020 }, { x: 0.538, y: 0.912, z: 0.033, r: 0.026 }, { x: 0.549, y: 0.878, z: 0.039, r: 0.020 }]), 8, true, 'metal');
      // Short nozzle that points toward the fingers.
      addTube('shooter', M([{ x: 0.55, y: 0.878, z: 0.045, r: 0.016 }, { x: 0.553, y: 0.845, z: 0.07, r: 0.013 }, { x: 0.556, y: 0.818, z: 0.095, r: 0.017 }]), 8, true, 'metal');
    }
  }

  function addSpiderLegs() {
    for (const s of [-1, 1]) {
      const M = (arr) => arr.map((n) => ({ x: s * n.x, y: n.y, z: n.z, r: n.r }));
      // Blue pants from the belt down to the top of the boot.
      addTube('suit', M([{ x: 0.10, y: 0.82, z: 0, r: 0.106 }, { x: 0.115, y: 0.62, z: 0.02, r: 0.09 }, { x: 0.125, y: 0.46, z: 0.02, r: 0.078 }, { x: 0.133, y: 0.36, z: 0.008, r: 0.068 }, { x: 0.135, y: 0.30, z: 0.004, r: 0.062 }]), 12, false, 'blue');
      // Red boot.
      addTube('suit', M([{ x: 0.135, y: 0.31, z: 0.004, r: 0.064 }, { x: 0.136, y: 0.24, z: 0, r: 0.062 }, { x: 0.14, y: 0.15, z: 0, r: 0.057 }, { x: 0.14, y: 0.09, z: 0, r: 0.055 }]), 12, false, 'red');
      addEllipsoid('suit', [s * 0.14, 0.045, 0.065], [0.072, 0.050, 0.145], 4, 12, 'red');
      // Web lines on the red boots.
      for (const y of [0.285, 0.235, 0.18, 0.125]) {
        const r = y > 0.26 ? 0.062 : y > 0.2 ? 0.060 : 0.056, pts = [];
        for (let i = 0; i <= 8; i++) {
          const a = 0.12 * Math.PI + (0.76 * Math.PI * i) / 8;
          pts.push([s * 0.137 + r * 1.02 * Math.cos(a), y, 0.004 + r * 1.02 * Math.sin(a)]);
        }
        addSeg('suit', pts, false, false, 'web');
      }
      addSeg('suit', [[s * 0.137, 0.30, 0.069], [s * 0.137, 0.20, 0.063], [s * 0.14, 0.10, 0.068], [s * 0.14, 0.055, 0.14]], false, false, 'web');
    }
  }

  function addSpiderBelt() {
    for (const y of [0.908, 0.874, 0.842]) {
      const s = torsoAt(y);
      addSeg('belt', ringPts(s.rx + 0.006, y, s.rz + 0.006), true, true, 'belt');
    }
    // Front dip of the belt.
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const x = -0.16 + (0.32 * i) / 12, y = 0.858 - 0.018 * (1 - Math.pow(x / 0.16, 2));
      pts.push([x, y, torsoZ(x, y, true, 0.012)]);
    }
    addSeg('belt', pts, false, true, 'belt');
  }

  function buildSpiderMan() {
    addSpiderMask();
    addSpiderTorso();
    addSpiderArms();
    addSpiderShooters();
    addSpiderLegs();
    addSpiderBelt();
  }

  // ----- Iron Man ------------------------------------------------------------
  function buildIronMan() {
    const A = 'armor';
    // Helmet with a faceplate, eye slits, mouth slot and crest.
    addEllipsoid('helmet', [0, 1.62, 0], [0.152, 0.198, 0.172], 8, 20);
    addFlatEllipse('helmet', 0, 1.60, 0.150, 0.102, 0.150, 0, 0, 22, true);
    addFlatEllipse('helmet', 0, 1.60, 0.166, 0.086, 0.132, 0, 0, 20, false);
    for (const s of [-1, 1]) {
      addFlatEllipse('helmet', s * 0.055, 1.655, 0.170, s * 0.034, 0.011, 0, 0, 16, true);
      addSeg('helmet', [[s * 0.115, 1.60, 0.12], [s * 0.060, 1.47, 0.142]], false, false);
    }
    addSeg('helmet', [[-0.032, 1.525, 0.166], [0.032, 1.525, 0.166]], false, true);
    addSeg('helmet', [[-0.020, 1.505, 0.168], [0.020, 1.505, 0.168]], false, false);
    addSeg('helmet', [[0, 1.80, 0.06], [0, 1.83, -0.02], [0, 1.78, -0.10]], false, false);

    // Bulkier armor body.
    addTorso(A, [
      { y: 1.41, rx: 0.175, rz: 0.11 },
      { y: 1.35, rx: 0.29, rz: 0.165 },
      { y: 1.22, rx: 0.265, rz: 0.165 },
      { y: 1.05, rx: 0.21, rz: 0.14 },
      { y: 0.90, rx: 0.185, rz: 0.13 },
      { y: 0.80, rx: 0.205, rz: 0.14 }
    ]);
    addArms(A, 1.15);
    addLegs(A, 1.12);
    for (const s of [-1, 1]) addEllipsoid(A, [s * 0.31, 1.37, 0], [0.105, 0.078, 0.105], 4, 12);
    addFlatEllipse(A, 0, 1.26, 0.163, 0.16, 0.13, 0, 0, 22, false);
    addFlatEllipse(A, 0, 1.10, 0.142, 0.115, 0.035, 0, 0, 16, false);

    // Arc reactor in the chest plate.
    addCircle('reactor', 0, 1.26, 0.176, 0.056, 20, true);
    addCircle('reactor', 0, 1.26, 0.176, 0.032, 16, true);
    addSeg('reactor', [[-0.050, 1.26, 0.176], [0.050, 1.26, 0.176]], false, true);
    addSeg('reactor', [[0, 1.21, 0.176], [0, 1.31, 0.176]], false, true);

    // Repulsors in the palms.
    for (const s of [-1, 1]) {
      const hx = s * 0.516;
      addCircle('repulsors', hx, 0.715, 0.105, 0.030, 14, true);
      addCircle('repulsors', hx, 0.715, 0.105, 0.015, 10, true);
    }

    // Boot thrusters.
    for (const s of [-1, 1]) {
      const fx = s * 0.14;
      addCircle('thrusters', fx, 0.085, 0.01, 0.072, 16, true, 'xz');
      addSeg('thrusters', [[fx - 0.03, 0.0, 0.0], [fx, -0.07, 0.0], [fx + 0.03, 0.0, 0.0]], false, true);
      addSeg('thrusters', [[fx, 0.0, -0.02], [fx, -0.09, 0.0], [fx, 0.0, 0.02]], false, false);
    }
  }

  // ----- Black Panther -------------------------------------------------------
  function buildBlackPanther() {
    // Mask with cat ears and eye lenses.
    addEllipsoid('mask', [0, 1.62, 0], [0.150, 0.192, 0.170], 8, 20);
    for (const s of [-1, 1]) {
      addTube('mask', [
        { x: s * 0.085, y: 1.77, z: -0.01, r: 0.038 },
        { x: s * 0.112, y: 1.845, z: -0.02, r: 0.024 },
        { x: s * 0.122, y: 1.885, z: -0.03, r: 0.006 }
      ], 10, true);
      addFlatEllipse('mask', s * 0.062, 1.645, 0.160, s * 0.046, 0.014, s * 0.012, 0.020, 18, true);
    }
    addSeg('mask', [[-0.03, 1.545, 0.174], [0, 1.535, 0.178], [0.03, 1.545, 0.174]], false, true);

    // Suit.
    addTorso('suit');
    addArms('suit', 1.03);
    addLegs('suit', 1.03);

    // Vibranium claws: a necklace of claws plus claws on the gloves.
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.30;
      const x = Math.sin(a) * 0.155, z = Math.cos(a) * 0.115 + 0.012;
      const y = 1.405 - Math.abs(i) * 0.004;
      addTube('claws', [
        { x: x, y: y, z: z, r: 0.013 },
        { x: x * 1.05, y: y - 0.055, z: z + 0.02, r: 0.012 },
        { x: x * 1.08, y: y - 0.105, z: z + 0.03, r: 0.003 }
      ], 8, true);
    }
    for (const s of [-1, 1]) {
      for (let k = -1; k <= 1; k++) {
        const hx = s * 0.516 + k * 0.018;
        addSeg('claws', [[hx, 0.765, 0.085], [hx + k * 0.004, 0.70, 0.105], [hx + k * 0.004, 0.66, 0.112]], false, true);
      }
    }
  }

  // ----- Flash and Reverse Flash --------------------------------------------
  function buildSpeedster(opts) {
    const rev = Boolean(opts && opts.reverse);
    // Cowl, neck cover, ear bolts and eye lenses.
    addEllipsoid('cowl', [0, 1.62, 0], [0.148, 0.192, 0.168], 8, 20);
    addTube('cowl', [{ x: 0, y: 1.43, z: 0, r: 0.080 }, { x: 0, y: 1.51, z: 0, r: 0.072 }], 12, false);
    for (const s of [-1, 1]) {
      addFlatEllipse('cowl', s * 0.060, 1.650, 0.158, s * 0.042, 0.016, s * 0.008, 0.016, 18, true);
      addBoltSide('cowl', s * 0.150, 1.64, rev ? -0.03 : 0, rev ? 0.060 : 0.075, true, rev ? -s : s);
    }
    // Suit with belt lines and boot rings.
    addTorso('suit');
    addArms('suit');
    addLegs('suit');
    for (const y of [0.852, 0.888]) addSeg('suit', ringPts(0.205, y, 0.147), true, false);
    for (const s of [-1, 1]) addCircle('suit', s * 0.136, 0.25, 0.0, 0.070, 16, false, 'xz');
    // Chest emblem.
    if (!rev) {
      addCircle('emblem', 0, 1.255, 0.158, 0.102, 22, false);
      addBolt('emblem', 0, 1.255, 0.160, 0.082, true, false);
    } else {
      addBolt('emblem', 0, 1.255, 0.160, 0.088, true, true);
      addSeg('emblem', [[-0.17, 1.30, 0.150], [-0.085, 1.292, 0.156]], false, true);
      addSeg('emblem', [[0.085, 1.215, 0.156], [0.17, 1.205, 0.150]], false, true);
    }
    // Costume ring on the hand.
    addCircle('ring', 0.516, 0.755, 0.060, 0.026, 16, true, 'xz');
    addCircle('ring', 0.516, 0.715, 0.105, 0.016, 12, true);
  }

  // ----- Doctor Doom ---------------------------------------------------------
  function buildDoom() {
    // Metal mask with eye holes, mouth grille and rivets.
    addEllipsoid('mask', [0, 1.62, 0.01], [0.138, 0.185, 0.158], 8, 18);
    for (const s of [-1, 1]) {
      addFlatEllipse('mask', s * 0.055, 1.665, 0.148, s * 0.030, 0.014, 0, 0, 14, true);
      addFlatEllipse('mask', s * 0.055, 1.665, 0.150, s * 0.020, 0.008, 0, 0, 10, false);
    }
    for (let i = 0; i < 4; i++) {
      const y = 1.555 - i * 0.012;
      addSeg('mask', [[-0.045 + i * 0.004, y, 0.166 - i * 0.004], [0.045 - i * 0.004, y, 0.166 - i * 0.004]], false, i === 0);
    }
    addSeg('mask', [[0, 1.735, 0.155], [0, 1.70, 0.172]], false, false);
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10;
      const px = Math.cos(a) * 0.095, py = 1.62 + Math.sin(a) * 0.135;
      const pz = 0.150 - Math.abs(Math.cos(a)) * 0.060;
      addCircle('mask', px, py, pz, 0.007, 6, false);
    }

    // Hood.
    addHood('hood', [0, 1.64, -0.03], [0.205, 0.232, 0.215], 7, 16);

    // Armor: torso, arms, legs, shoulder plates, chest plate, tunic skirt, belt.
    addTorso('armor', [
      { y: 1.41, rx: 0.175, rz: 0.11 },
      { y: 1.35, rx: 0.285, rz: 0.160 },
      { y: 1.22, rx: 0.260, rz: 0.160 },
      { y: 1.05, rx: 0.208, rz: 0.138 },
      { y: 0.90, rx: 0.184, rz: 0.128 },
      { y: 0.80, rx: 0.204, rz: 0.138 }
    ]);
    addArms('armor', 1.18);
    addLegs('armor', 1.15);
    for (const s of [-1, 1]) addEllipsoid('armor', [s * 0.315, 1.38, 0], [0.115, 0.085, 0.11], 4, 12);
    addFlatEllipse('armor', 0, 1.27, 0.166, 0.150, 0.120, 0, 0, 20, false);
    addLoft('armor', [
      { y: 0.84, rx: 0.195, rz: 0.140 },
      { y: 0.70, rx: 0.245, rz: 0.172 },
      { y: 0.56, rx: 0.285, rz: 0.195 }
    ], 14);
    addSeg('armor', ringPts(0.212, 0.860, 0.152), true, false);
    addSeg('armor', ringPts(0.212, 0.895, 0.152), true, false);
    addCircle('armor', 0, 0.878, 0.158, 0.036, 14, true);

    // Long cloak: a curved grid behind the body with a wavy bottom edge.
    const prof = [
      { y: 1.455, w: 0.27, zb: -0.05, zf: 0.00 },
      { y: 1.360, w: 0.35, zb: -0.12, zf: 0.02 },
      { y: 1.150, w: 0.44, zb: -0.17, zf: 0.05 },
      { y: 0.850, w: 0.52, zb: -0.18, zf: 0.08 },
      { y: 0.520, w: 0.58, zb: -0.16, zf: 0.10 },
      { y: 0.200, w: 0.64, zb: -0.12, zf: 0.12 }
    ];
    const rows = [];
    for (const pr of prof) {
      const row = [];
      for (let j = 0; j <= 6; j++) {
        const t = (j / 6) * 2 - 1;
        row.push([t * pr.w, pr.y + (pr.y < 0.3 ? -0.02 * Math.abs(Math.sin(t * Math.PI * 2)) : 0), pr.zb + (pr.zf - pr.zb) * t * t]);
      }
      rows.push(row);
    }
    addGrid('cloak', rows, false);
    for (const s of [-1, 1]) {
      addSeg('cloak', [
        [s * 0.13, 1.50, 0.02], [s * 0.25, 1.47, 0.02], [s * 0.33, 1.40, 0.03], [s * 0.30, 1.44, -0.08]
      ], false, true);
    }

    // Gauntlets (bracers) on the forearms.
    for (const s of [-1, 1]) {
      addTube('gauntlets', [
        { x: s * 0.428, y: 1.04, z: 0.008, r: 0.084 },
        { x: s * 0.442, y: 0.98, z: 0.013, r: 0.080 },
        { x: s * 0.468, y: 0.90, z: 0.028, r: 0.074 },
        { x: s * 0.492, y: 0.815, z: 0.044, r: 0.070 }
      ], 12, true);
      addCircle('gauntlets', s * 0.428, 1.04, 0.008, 0.092, 16, true, 'xz');
    }
  }

  // ---------------------------------------------------------------------------
  // New designs made by Boris: "design a new suit", "design a new weapon".
  // Each one is a new 3D model with its own name, colours and parts. It opens
  // in the same viewer, so "Project on camera" and "project it on my hand"
  // work with it like the hero holograms. Designs live in this browser tab.
  // ---------------------------------------------------------------------------
  const DESIGN_THEMES = [
    { name: 'Crimson', primary: [178, 22, 28], secondary: [208, 146, 28], accent: [80, 220, 255] },
    { name: 'Obsidian', primary: [30, 32, 46], secondary: [92, 62, 176], accent: [176, 126, 255] },
    { name: 'Azure', primary: [22, 62, 152], secondary: [176, 198, 220], accent: [92, 220, 255] },
    { name: 'Verdant', primary: [24, 112, 60], secondary: [44, 52, 62], accent: [124, 255, 172] },
    { name: 'Solar', primary: [230, 170, 24], secondary: [32, 30, 32], accent: [255, 120, 40] },
    { name: 'Frost', primary: [206, 224, 240], secondary: [40, 110, 180], accent: [110, 230, 255] },
    { name: 'Ember', primary: [190, 70, 20], secondary: [62, 32, 24], accent: [255, 190, 80] }
  ];
  const DESIGN_PREFIX = ['Vanguard', 'Aegis', 'Talon', 'Nova', 'Titan', 'Wraith', 'Onyx', 'Halo', 'Riptide', 'Solstice', 'Ember', 'Volt', 'Sentinel', 'Tempest', 'Cipher', 'Apex'];
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const DESIGN_MATS = ['titanium', 'carbon weave', 'ceramic alloy', 'graphene', 'steel'];

  function designPick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function designRgb(rgb, k, white) {
    const r = rgb[0] * k + (255 - rgb[0] * k) * white;
    const g = rgb[1] * k + (255 - rgb[1] * k) * white;
    const b = rgb[2] * k + (255 - rgb[2] * k) * white;
    return 'rgb(' + Math.max(0, Math.min(255, Math.round(r))) + ',' + Math.max(0, Math.min(255, Math.round(g))) + ',' + Math.max(0, Math.min(255, Math.round(b))) + ')';
  }
  function designTone(rgb) {
    return { dim: designRgb(rgb, 0.58, 0), mid: designRgb(rgb, 1, 0), hot: designRgb(rgb, 1, 0.72) };
  }
  function designColors(theme) {
    const main = designTone(theme.primary), second = designTone(theme.secondary), accent = designTone(theme.accent);
    return {
      dim: main.dim, mid: main.mid, hot: main.hot,
      glow: accent.mid, floor: accent.mid, pool: theme.accent,
      tones: {
        main: main, second: second, accent: accent,
        lens: { dim: '#7fb6d8', mid: '#eaf6ff', hot: '#ffffff' },
        metal: designTone([160, 170, 184]),
        ink: { dim: '#5c6a78', mid: '#c8d6e4', hot: '#ffffff' }
      }
    };
  }

  // Star outline in the X-Y plane, used for the star chest emblem.
  function starPts(cx, cy, cz, r1, r2, points) {
    const pts = [];
    for (let i = 0; i < points * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / points;
      const r = i % 2 ? r2 : r1;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a), cz]);
    }
    return pts;
  }

  // A new full-body suit: helmet or hood, chest core, optional gauntlets,
  // boot thrusters and cloak. Colours come from the design theme.
  function buildNewSuit(f) {
    const bulk = f.bulk;
    // Helmet.
    addEllipsoid('helmet', [0, 1.62, 0], [0.150, 0.196, 0.170], 8, 20, 'main');
    if (f.helmet === 'hood') {
      inTone('second', () => addHood('helmet', [0, 1.64, -0.03], [0.205, 0.232, 0.215], 7, 16));
      inTone('lens', () => {
        for (const s of [-1, 1]) addFlatEllipse('helmet', s * 0.058, 1.645, 0.166, s * 0.036, 0.015, 0, 0.010, 16, true);
      });
    } else if (f.helmet === 'cowl') {
      inTone('accent', () => {
        for (const s of [-1, 1]) addBoltSide('helmet', s * 0.150, 1.64, 0, 0.072, true, s);
      });
      inTone('lens', () => {
        for (const s of [-1, 1]) addFlatEllipse('helmet', s * 0.060, 1.650, 0.161, s * 0.042, 0.016, s * 0.008, 0.016, 18, true);
      });
    } else {
      inTone('second', () => {
        addFlatEllipse('helmet', 0, 1.60, 0.164, 0.146, 0.100, 0, 0, 22, true);
        addFlatEllipse('helmet', 0, 1.60, 0.171, 0.090, 0.062, 0, 0, 18, false);
      });
      inTone('lens', () => {
        for (const s of [-1, 1]) addFlatEllipse('helmet', s * 0.056, 1.648, 0.173, s * 0.040, 0.014, 0.006, 0.012, 14, true);
      });
    }
    inTone('accent', () => {
      addSeg('helmet', [[0, 1.775, 0.10], [0, 1.805, 0], [0, 1.755, -0.09]], false, true);
      addSeg('helmet', [[-0.034, 1.520, 0.168], [0.034, 1.520, 0.168]], false, true);
      for (const s of [-1, 1]) addSeg('helmet', [[s * 0.122, 1.60, 0.095], [s * 0.062, 1.475, 0.136]], false, false);
    });

    // Torso, arms and legs.
    inTone('main', () => {
      addTorso('suit');
      addArms('suit', bulk);
      addLegs('suit', bulk);
    });

    // Secondary panels: shoulders, gloves, belt, boot rings and side trim.
    inTone('second', () => {
      for (const s of [-1, 1]) {
        addEllipsoid('suit', [s * 0.302, 1.378, 0], [0.108, 0.082, 0.106], 4, 12);
        addEllipsoid('suit', [s * 0.517, 0.715, 0.06], [0.048 * bulk, 0.072 * bulk, 0.042 * bulk], 5, 12);
        addCircle('suit', s * 0.133, 0.30, 0.004, 0.070 * bulk, 18, false, 'xz');
        addCircle('suit', s * 0.137, 0.20, 0.002, 0.064 * bulk, 16, false, 'xz');
        addSeg('suit', [[s * 0.155, 1.335, 0.118], [s * 0.120, 1.20, 0.145], [s * 0.085, 1.07, 0.135]], false, false);
      }
      addSeg('suit', ringPts(0.176, 1.15, 0.124), true, false);
      addSeg('suit', ringPts(0.188, 0.885, 0.132), true, true);
      addSeg('suit', ringPts(0.194, 0.860, 0.136), true, false);
    });

    // Chest core or emblem.
    if (f.core === 'emblem') {
      inTone('accent', () => addBolt('core', 0, 1.262, torsoZ(0, 1.262, true, 0.014), 0.088, true, f.flipEmblem));
    } else if (f.core === 'star') {
      inTone('accent', () => addSeg('core', starPts(0, 1.262, torsoZ(0, 1.262, true, 0.014), 0.098, 0.040, 5), true, true));
      inTone('lens', () => addCircle('core', 0, 1.262, torsoZ(0, 1.262, true, 0.016), 0.022, 12, true));
    } else {
      inTone('accent', () => {
        const z = torsoZ(0, 1.262, true, 0.014);
        addCircle('core', 0, 1.262, z, 0.062, 22, true);
        addCircle('core', 0, 1.262, z + 0.004, 0.038, 16, true);
        addSeg('core', [[-0.052, 1.262, z + 0.006], [0.052, 1.262, z + 0.006]], false, true);
        addSeg('core', [[0, 1.210, z + 0.006], [0, 1.314, z + 0.006]], false, true);
      });
    }

    // Gauntlets with a palm repulsor.
    if (f.gauntlets) {
      inTone('metal', () => {
        for (const s of [-1, 1]) {
          addTube('gauntlets', [
            { x: s * 0.428, y: 1.04, z: 0.008, r: 0.072 * bulk },
            { x: s * 0.442, y: 0.98, z: 0.013, r: 0.070 * bulk },
            { x: s * 0.468, y: 0.90, z: 0.028, r: 0.066 * bulk },
            { x: s * 0.492, y: 0.815, z: 0.044, r: 0.062 * bulk }
          ], 12, true);
          addCircle('gauntlets', s * 0.428, 1.04, 0.008, 0.082 * bulk, 16, true, 'xz');
        }
      });
      inTone('accent', () => {
        for (const s of [-1, 1]) {
          addCircle('gauntlets', s * 0.517, 0.715, 0.108, 0.032, 14, true);
          addCircle('gauntlets', s * 0.517, 0.715, 0.110, 0.016, 10, true);
        }
      });
    }

    // Boot thrusters.
    if (f.thrusters) {
      inTone('accent', () => {
        for (const s of [-1, 1]) {
          const fx = s * 0.14;
          addCircle('thrusters', fx, 0.085, 0, 0.072, 16, true, 'xz');
          addSeg('thrusters', [[fx - 0.035, 0, 0], [fx, -0.075, 0], [fx + 0.035, 0, 0]], false, true);
          addSeg('thrusters', [[fx, 0, -0.03], [fx, -0.095, 0], [fx, 0, 0.03]], false, false);
        }
      });
    }

    // Long cloak.
    if (f.cloak) {
      inTone('second', () => {
        const prof = [
          { y: 1.455, w: 0.27, zb: -0.05, zf: 0.00 },
          { y: 1.360, w: 0.35, zb: -0.12, zf: 0.02 },
          { y: 1.150, w: 0.44, zb: -0.17, zf: 0.05 },
          { y: 0.850, w: 0.52, zb: -0.18, zf: 0.08 },
          { y: 0.520, w: 0.58, zb: -0.16, zf: 0.10 },
          { y: 0.200, w: 0.64, zb: -0.12, zf: 0.12 }
        ];
        const rows = [];
        for (const pr of prof) {
          const row = [];
          for (let j = 0; j <= 6; j++) {
            const t = (j / 6) * 2 - 1;
            row.push([t * pr.w, pr.y + (pr.y < 0.3 ? -0.02 * Math.abs(Math.sin(t * Math.PI * 2)) : 0), pr.zb + (pr.zf - pr.zb) * t * t]);
          }
          rows.push(row);
        }
        addGrid('cloak', rows, false);
      });
    }
  }

  // New weapon designs. Each one fills the same space as a figure (about 1.86 tall),
  // so the viewer, the projection and the sizes work the same way.
  function buildArcBlade() {
    inTone('main', () => {
      addSeg('blade', [[0, 1.82, 0.02], [0.13, 1.30, 0.02], [0.15, 0.74, 0.02], [-0.15, 0.74, 0.02], [-0.13, 1.30, 0.02]], true, true);
    });
    inTone('accent', () => {
      addSeg('blade', [[0, 1.70, 0.055], [0.078, 1.28, 0.055], [0.090, 0.76, 0.055], [-0.090, 0.76, 0.055], [-0.078, 1.28, 0.055]], true, true);
      addSeg('blade', [[0, 1.72, 0.04], [0, 0.76, 0.045]], false, true);
    });
    inTone('second', () => {
      for (const y of [1.35, 1.15, 0.95]) addSeg('blade', [[-0.10, y, 0.03], [0.10, y, 0.03]], false, false);
    });
    // Crossguard, grip and pommel.
    inTone('metal', () => {
      addSeg('hilt', [[-0.29, 0.70, 0.02], [0.29, 0.70, 0.02], [0.24, 0.635, 0.05], [-0.24, 0.635, 0.05]], true, true);
      addSeg('hilt', [[-0.20, 0.70, -0.03], [0.20, 0.70, -0.03]], false, false);
      for (const y of [0.56, 0.48, 0.40, 0.32]) addCircle('hilt', 0, y, 0.02, 0.056, 14, false, 'xz');
      addEllipsoid('hilt', [0, 0.185, 0.02], [0.075, 0.070, 0.075], 5, 12, 'metal');
    });
    addTube('hilt', [
      { x: 0, y: 0.64, z: 0.02, r: 0.052 },
      { x: 0, y: 0.50, z: 0.02, r: 0.045 },
      { x: 0, y: 0.34, z: 0.02, r: 0.045 },
      { x: 0, y: 0.22, z: 0.02, r: 0.052 }
    ], 12, false, 'second');
    inTone('accent', () => {
      addCircle('core', 0, 0.185, 0.098, 0.044, 16, true);
      addCircle('core', 0, 0.185, 0.100, 0.022, 10, true);
      addSeg('core', [[-0.036, 0.185, 0.102], [0.036, 0.185, 0.102]], false, true);
      addSeg('core', [[0, 0.150, 0.102], [0, 0.220, 0.102]], false, true);
    });
  }

  function buildPulseGauntlet() {
    // Armoured forearm and elbow cap.
    addTube('gauntlet', [
      { x: 0, y: 1.56, z: 0, r: 0.20 },
      { x: 0, y: 1.28, z: 0, r: 0.235 },
      { x: 0, y: 1.00, z: 0.01, r: 0.185 },
      { x: 0, y: 0.84, z: 0.02, r: 0.165 }
    ], 14, false, 'main');
    inTone('second', () => {
      addEllipsoid('gauntlet', [0, 1.57, -0.02], [0.205, 0.105, 0.19], 5, 14);
      for (const y of [1.46, 1.12, 0.88]) addCircle('gauntlet', 0, y, 0.008, y > 1.4 ? 0.215 : y > 1.05 ? 0.215 : 0.176, 22, false, 'xz');
      for (const s of [-1, 1]) addSeg('gauntlet', [[s * 0.08, 1.50, 0.17], [s * 0.10, 1.20, 0.205], [s * 0.075, 0.90, 0.16]], false, false);
      for (const x of [-0.075, 0, 0.075]) addSeg('gauntlet', [[x, 0.80, 0.125], [x * 0.9, 0.62, 0.14]], false, false);
    });
    // Fist.
    addEllipsoid('gauntlet', [0, 0.68, 0.03], [0.155, 0.140, 0.130], 6, 14, 'main');
    // Palm repulsor.
    inTone('accent', () => {
      addCircle('repulsor', 0, 0.68, 0.165, 0.075, 20, true);
      addCircle('repulsor', 0, 0.68, 0.168, 0.048, 16, true);
      addCircle('repulsor', 0, 0.68, 0.170, 0.022, 12, true);
      addSeg('repulsor', [[-0.060, 0.68, 0.170], [0.060, 0.68, 0.170]], false, true);
      addSeg('repulsor', [[0, 0.62, 0.170], [0, 0.74, 0.170]], false, true);
    });
    // Side cannon.
    addTube('cannon', [
      { x: 0.20, y: 1.30, z: 0.03, r: 0.075 },
      { x: 0.245, y: 1.02, z: 0.07, r: 0.060 },
      { x: 0.255, y: 0.80, z: 0.11, r: 0.070 },
      { x: 0.255, y: 0.72, z: 0.12, r: 0.085 }
    ], 12, true, 'metal');
    inTone('accent', () => {
      addCircle('cannon', 0.255, 0.705, 0.12, 0.060, 18, true, 'xz');
      addCircle('core', 0, 1.28, 0.238, 0.062, 18, true);
      addCircle('core', 0, 1.28, 0.240, 0.034, 12, true);
    });
  }

  function buildStarCannon() {
    // Barrel with muzzle glow.
    addTube('barrel', [
      { x: 0, y: 1.82, z: 0.02, r: 0.060 },
      { x: 0, y: 1.60, z: 0.02, r: 0.052 },
      { x: 0, y: 1.30, z: 0.02, r: 0.070 },
      { x: 0, y: 1.12, z: 0.02, r: 0.095 }
    ], 12, false, 'metal');
    inTone('second', () => {
      for (const y of [1.80, 1.74, 1.56, 1.42]) addCircle('barrel', 0, y, 0.02, y > 1.7 ? 0.066 : 0.063, 18, false, 'xz');
    });
    inTone('accent', () => {
      addCircle('core', 0, 1.83, 0.02, 0.045, 16, true, 'xz');
      addSeg('core', [[0, 1.86, 0.02], [0, 1.93, 0.02]], false, true);
    });
    // Receiver body.
    addTube('body', [
      { x: 0, y: 1.14, z: 0.02, r: 0.125 },
      { x: 0, y: 0.96, z: 0.02, r: 0.150 },
      { x: 0, y: 0.80, z: 0.02, r: 0.110 }
    ], 12, false, 'main');
    // Scope.
    addTube('scope', [
      { x: 0.16, y: 1.58, z: 0.02, r: 0.045 },
      { x: 0.16, y: 1.36, z: 0.02, r: 0.045 }
    ], 10, true, 'second');
    inTone('lens', () => {
      addCircle('scope', 0.16, 1.58, 0.02, 0.036, 14, true, 'xz');
      addCircle('scope', 0.16, 1.36, 0.02, 0.028, 12, false, 'xz');
    });
    // Energy cell and vents.
    inTone('accent', () => {
      addCircle('core', 0, 0.96, 0.165, 0.080, 20, true);
      addCircle('core', 0, 0.96, 0.168, 0.050, 16, true);
      addCircle('core', 0, 0.96, 0.170, 0.020, 10, true);
      for (let i = 0; i < 4; i++) addSeg('core', [[-0.045, 1.10 + i * 0.035, 0.155], [0.045, 1.10 + i * 0.035, 0.155]], false, false);
    });
    // Stock.
    addTube('stock', [
      { x: 0, y: 0.80, z: 0.02, r: 0.090 },
      { x: 0, y: 0.56, z: 0, r: 0.062 },
      { x: 0, y: 0.30, z: -0.02, r: 0.085 },
      { x: 0, y: 0.24, z: -0.02, r: 0.060 }
    ], 12, false, 'second');
    inTone('metal', () => addSeg('stock', [[-0.10, 0.25, -0.02], [0.10, 0.25, -0.02]], false, true));
  }

  const DESIGN_WEAPONS = [
    {
      label: 'Arc Blade', build: buildArcBlade,
      brief: 'An energy sword with a glowing blade and a metal hilt that holds the power core.',
      parts: [
        { id: 'blade', name: 'Blade', file: 'blade', note: 'Glowing energy edge with a bright inner line.' },
        { id: 'hilt', name: 'Hilt', file: 'hilt', note: 'Crossguard, wrapped grip and metal pommel.' },
        { id: 'core', name: 'Power core', file: 'core', note: 'Round power core in the pommel that feeds the blade.' }
      ]
    },
    {
      label: 'Pulse Gauntlet', build: buildPulseGauntlet,
      brief: 'An armoured arm cannon with a palm repulsor, a side barrel and a power cell.',
      parts: [
        { id: 'gauntlet', name: 'Gauntlet', file: 'gauntlet', note: 'Armoured forearm and fist.' },
        { id: 'repulsor', name: 'Palm repulsor', file: 'repulsor', note: 'Glowing repulsor in the palm of the fist.' },
        { id: 'cannon', name: 'Side cannon', file: 'cannon', note: 'Short barrel on the outside of the arm with a glowing muzzle.' },
        { id: 'core', name: 'Power cell', file: 'core', note: 'Round power cell on the front of the forearm.' }
      ]
    },
    {
      label: 'Star Cannon', build: buildStarCannon,
      brief: 'A long energy cannon with a glowing core, a scope, a vented barrel and a stock.',
      parts: [
        { id: 'barrel', name: 'Barrel', file: 'barrel', note: 'Long vented barrel with a bright muzzle.' },
        { id: 'body', name: 'Body', file: 'body', note: 'Main body of the cannon.' },
        { id: 'scope', name: 'Scope', file: 'scope', note: 'Short scope on the side of the barrel.' },
        { id: 'core', name: 'Energy core', file: 'core', note: 'Round energy core on the body that powers each shot.' },
        { id: 'stock', name: 'Stock', file: 'stock', note: 'Stock at the back to hold the cannon steady.' }
      ]
    }
  ];

  const DESIGNS = [];
  let designCount = 0;

  function newSuitDesign(prefix, theme) {
    const f = {
      helmet: designPick(['visor', 'visor', 'cowl', 'hood']),
      core: designPick(['reactor', 'reactor', 'star', 'emblem']),
      gauntlets: Math.random() < 0.6,
      thrusters: Math.random() < 0.5,
      cloak: Math.random() < 0.3,
      flipEmblem: Math.random() < 0.5,
      bulk: 1.03 + Math.random() * 0.09
    };
    designCount++;
    const id = 'design-' + designCount;
    const name = prefix + ' Mark ' + ROMAN[(designCount - 1) % ROMAN.length];
    const helmetLabel = f.helmet === 'hood' ? 'Hood' : f.helmet === 'cowl' ? 'Cowl' : 'Helmet';
    const helmetNote = f.helmet === 'hood' ? 'Open hood with a pointed top and glowing eye lenses.' : f.helmet === 'cowl' ? 'Cowl with swept-back ear bolts and white eye lenses.' : 'Helmet with a faceplate, glowing eye slits and a crest line.';
    const coreNote = f.core === 'star' ? 'Five-point star emblem that glows.' : f.core === 'emblem' ? 'Lightning-bolt emblem that glows.' : 'Round power core in the chest with a bright cross.';
    const parts = [
      { id: 'helmet', name: helmetLabel, file: 'helmet', note: helmetNote },
      { id: 'suit', name: 'Suit', file: 'suit', note: 'Body of the suit: torso, arms and legs in the main colour, with shoulder caps, gloves, boots and belt in the second colour.' },
      { id: 'core', name: 'Chest core', file: 'core', note: coreNote }
    ];
    if (f.gauntlets) parts.push({ id: 'gauntlets', name: 'Gauntlets', file: 'gauntlets', note: 'Armoured gauntlets with a glowing repulsor in each palm.' });
    if (f.thrusters) parts.push({ id: 'thrusters', name: 'Boot thrusters', file: 'thrusters', note: 'Boot jets that let the suit fly.' });
    if (f.cloak) parts.push({ id: 'cloak', name: 'Cloak', file: 'cloak', note: 'Long cloak that hangs from the shoulders.' });
    const extras = [f.gauntlets ? 'gauntlets' : '', f.thrusters ? 'boot thrusters' : '', f.cloak ? 'cloak' : ''].filter(Boolean);
    return {
      id: id, name: name, file: id, subject: 'BORIS DESIGN', custom: true, kind: 'suit',
      fact: 'New suit design made by Boris on ' + new Date().toLocaleDateString('en-GB') + '.',
      brief: 'A new suit design made by Boris: ' + theme.name.toLowerCase() + ' colours, a ' + helmetLabel.toLowerCase() + ', a glowing chest core' + (extras.length ? ', and ' + extras.join(', ') : '') + '.',
      records: [
        ['Design', name],
        ['Type', 'Suit (new design by Boris)'],
        ['Colour', theme.name + ' finish'],
        ['Helmet', helmetNote],
        ['Chest', coreNote],
        ['Extras', extras.length ? extras.join(', ') : 'None'],
        ['Note', 'Made on this device. It is a drawing, not a real product.']
      ],
      parts: parts,
      colors: designColors(theme),
      build: function () { buildNewSuit(f); }
    };
  }

  function newWeaponDesign(prefix, theme) {
    const wk = designPick(DESIGN_WEAPONS);
    designCount++;
    const id = 'design-' + designCount;
    const name = prefix + ' ' + wk.label;
    return {
      id: id, name: name, file: id, subject: 'BORIS DESIGN', custom: true, kind: 'weapon',
      fact: 'New weapon design made by Boris on ' + new Date().toLocaleDateString('en-GB') + '.',
      brief: 'A new weapon design made by Boris: ' + theme.name.toLowerCase() + ' colours. ' + wk.brief,
      records: [
        ['Design', name],
        ['Type', 'Weapon (new design by Boris)'],
        ['Colour', theme.name + ' finish'],
        ['Parts', wk.parts.map((p) => p.name).join(', ')],
        ['Note', 'Made on this device. It is a drawing, not a real product.']
      ],
      parts: wk.parts,
      colors: designColors(theme),
      build: wk.build
    };
  }

  // ---------------------------------------------------------------------------
  // Solid, shaded Spider-Man (Brand New Day suit)
  // A 3D triangle mesh: every face has a real suit colour and a light shade.
  // Faces and web lines are sorted back to front, so the body hides its far side.
  // This makes the suit look like cloth and muscle, not wire.
  // ---------------------------------------------------------------------------
  const SPIDEY_MAT = {
    red:    { base: [178, 22, 32],   spec: 0.46, shin: 32, ambient: 0.36, rim: [255, 104, 100], rimK: 0.50 },
    blue:   { base: [20, 62, 156],   spec: 0.44, shin: 28, ambient: 0.36, rim: [96, 160, 255], rimK: 0.50 },
    belt:   { base: [214, 24, 34],   spec: 0.58, shin: 36, ambient: 0.36, rim: [255, 110, 110], rimK: 0.36 },
    web:    { base: [34, 10, 14],    spec: 0.50, shin: 36, ambient: 0.30, rim: [255, 140, 130], rimK: 0.40 },
    frame:  { base: [8, 9, 12],      spec: 0.40, shin: 36, ambient: 0.25, rim: [110, 125, 150], rimK: 0.40 },
    lens:   { base: [232, 240, 252], spec: 0.90, shin: 54, ambient: 0.62, rim: [160, 220, 255], rimK: 0.32 },
    silver: { base: [168, 178, 192], spec: 0.95, shin: 60, ambient: 0.38, rim: [200, 232, 255], rimK: 0.40 }
  };
  // Line widths are fractions of the figure scale (pixels = width * scale).
  const SPIDEY_LINE = {
    web:        { core: '#2a090c', hl: 'rgba(255,186,176,0.50)', w: 0.0050, hw: 0.0018 },
    backWeb:    { core: '#340a0e', hl: 'rgba(255,140,130,0.42)', w: 0.0050, hw: 0.0017 },
    emblem:     { core: '#07090e', hl: 'rgba(255,176,166,0.46)', w: 0.0096, hw: 0.0026, glow: 6, layer: 2 },
    emblemFill: { core: '#07090e', hl: 'rgba(255,176,166,0.30)', w: 0.0096, hw: 0.0014, glow: 4, fill: true, layer: 2 },
    backEmblem: { core: '#420a10', hl: 'rgba(255,120,120,0.45)', w: 0.0092, hw: 0.0030, layer: 2 },
    backEmblemFill: { core: '#420a10', hl: 'rgba(255,120,120,0.45)', w: 0.0092, hw: 0.0028, fill: true, layer: 2 },
    seam:       { core: 'rgba(22,10,14,0.8)', hl: null, w: 0.0042, hw: 0 }
  };
  let SPIDEY_MESH = null;

  function buildSpiderSolid(suit) {
    // "movie" is the red and blue film suit; "brand-new-day" keeps the red belt and black webbing.
    const movie = !suit || suit === 'movie';
    const V = [], faces = [], lines = [];

    function vert(p) { V.push(p); return V.length - 1; }

    function addFaceIdx(ia, ib, ic, mat, part, ref, bias) {
      const a = V[ia], b = V[ib], c = V[ic];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      let b2 = ib, c2 = ic;
      if (ref && nx * ref[0] + ny * ref[1] + nz * ref[2] < 0) {
        b2 = ic; c2 = ib; nx = -nx; ny = -ny; nz = -nz;
      }
      faces.push({ a: ia, b: b2, c: c2, nx: nx, ny: ny, nz: nz, mat: mat, part: part, bias: bias || 0 });
    }

    function addQuad(ia, ib, ic, id, mat, part, refAt, bias) {
      const cx = (V[ia][0] + V[ib][0] + V[ic][0] + V[id][0]) / 4;
      const cy = (V[ia][1] + V[ib][1] + V[ic][1] + V[id][1]) / 4;
      const cz = (V[ia][2] + V[ib][2] + V[ic][2] + V[id][2]) / 4;
      const ref = typeof refAt === 'function' ? refAt(cx, cy, cz) : refAt;
      addFaceIdx(ia, ib, ic, mat, part, ref, bias);
      addFaceIdx(ia, ic, id, mat, part, ref, bias);
    }

    function addLine(pts, normalSrc, mat, part, opt) {
      const normals = pts.map((p, i) => {
        const n = typeof normalSrc === 'function' ? normalSrc(p, i) : normalSrc[i];
        const l = Math.hypot(n[0], n[1], n[2]) || 1;
        return [n[0] / l, n[1] / l, n[2] / l];
      });
      lines.push({ idx: pts.map(vert), normals: normals, mat: mat, part: part, closed: Boolean(opt && opt.closed) });
    }

    function addEllipsoid(c, r, latN, lonN, mat, part) {
      const rows = [];
      for (let i = 1; i < latN; i++) {
        const lat = -Math.PI / 2 + (Math.PI * i) / latN, row = [];
        for (let j = 0; j < lonN; j++) {
          const lon = (2 * Math.PI * j) / lonN;
          row.push(vert([c[0] + r[0] * Math.cos(lat) * Math.cos(lon), c[1] + r[1] * Math.sin(lat), c[2] + r[2] * Math.cos(lat) * Math.sin(lon)]));
        }
        rows.push(row);
      }
      const bot = vert([c[0], c[1] - r[1], c[2]]), top = vert([c[0], c[1] + r[1], c[2]]);
      for (let j = 0; j < lonN; j++) {
        const j2 = (j + 1) % lonN;
        addFaceIdx(bot, rows[0][j], rows[0][j2], mat, part, [V[rows[0][j]][0] - c[0], -r[1], V[rows[0][j]][2] - c[2]]);
        addFaceIdx(top, rows[rows.length - 1][j2], rows[rows.length - 1][j], mat, part, [V[rows[rows.length - 1][j]][0] - c[0], r[1], V[rows[rows.length - 1][j]][2] - c[2]]);
      }
      for (let i = 0; i < rows.length - 1; i++) {
        for (let j = 0; j < lonN; j++) {
          const j2 = (j + 1) % lonN;
          addQuad(rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j], mat, part, (cx, cy, cz) => [cx - c[0], (cy - c[1]) * 0.6, cz - c[2]]);
        }
      }
    }

    // Tube along a chain of nodes { x, y, z, r }, with rings turned to follow the chain.
    function addTube(nodes, radial, matFn, part, opt) {
      const rings = [], centers = [], tangents = [];
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[Math.max(0, i - 1)], b = nodes[Math.min(nodes.length - 1, i + 1)];
        let tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z;
        const tl = Math.hypot(tx, ty, tz) || 1;
        tangents.push([tx / tl, ty / tl, tz / tl]);
      }
      let u = null;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i], t = tangents[i];
        if (!u) {
          let ux = t[1], uy = -t[0], uz = 0;
          const ul = Math.hypot(ux, uy, uz);
          if (ul < 0.05) { ux = 1; uy = 0; uz = 0; } else { ux /= ul; uy /= ul; }
          u = [ux, uy, uz];
        } else {
          const d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2];
          let ux = u[0] - t[0] * d, uy = u[1] - t[1] * d, uz = u[2] - t[2] * d;
          const ul = Math.hypot(ux, uy, uz) || 1;
          u = [ux / ul, uy / ul, uz / ul];
        }
        const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
        const row = [];
        for (let j = 0; j < radial; j++) {
          const a = (2 * Math.PI * j) / radial, ca = Math.cos(a) * n.r, sa = Math.sin(a) * n.r;
          row.push(vert([n.x + u[0] * ca + v[0] * sa, n.y + u[1] * ca + v[1] * sa, n.z + u[2] * ca + v[2] * sa]));
        }
        rings.push(row);
        centers.push([n.x, n.y, n.z]);
      }
      for (let i = 0; i < nodes.length - 1; i++) {
        const midY = (nodes[i].y + nodes[i + 1].y) / 2;
        const mat = typeof matFn === 'function' ? matFn(midY, i) : matFn;
        const cx = (centers[i][0] + centers[i + 1][0]) / 2, cyy = (centers[i][1] + centers[i + 1][1]) / 2, cz = (centers[i][2] + centers[i + 1][2]) / 2;
        for (let j = 0; j < radial; j++) {
          const j2 = (j + 1) % radial;
          addQuad(rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j], mat, part, (px, py, pz) => [px - cx, py - cyy, pz - cz]);
        }
      }
      if (opt && opt.capStart) {
        const c0 = vert(centers[0]), t0 = tangents[0], mat0 = typeof matFn === 'function' ? matFn(nodes[0].y, 0) : matFn;
        for (let j = 0; j < radial; j++) addFaceIdx(c0, rings[0][j], rings[0][(j + 1) % radial], mat0, part, [-t0[0], -t0[1], -t0[2]]);
      }
      if (opt && opt.capEnd) {
        const last = nodes.length - 1, c1 = vert(centers[last]), t1 = tangents[last], mat1 = typeof matFn === 'function' ? matFn(nodes[last].y, last - 1) : matFn;
        const r1 = rings[rings.length - 1];
        for (let j = 0; j < radial; j++) addFaceIdx(c1, r1[j], r1[(j + 1) % radial], mat1, part, [t1[0], t1[1], t1[2]]);
      }
    }

    // Vertical loft of ellipses (sections go from bottom to top), used for the torso and belt.
    function addLoft(sections, lonN, matFn, part) {
      const rows = sections.map((s) => {
        const row = [];
        for (let j = 0; j < lonN; j++) {
          const a = (2 * Math.PI * j) / lonN;
          row.push(vert([(s.x || 0) + s.rx * Math.cos(a), s.y, (s.z || 0) + s.rz * Math.sin(a)]));
        }
        return row;
      });
      for (let i = 0; i < sections.length - 1; i++) {
        for (let j = 0; j < lonN; j++) {
          const j2 = (j + 1) % lonN, ym = (sections[i].y + sections[i + 1].y) / 2, am = (2 * Math.PI * (j + 0.5)) / lonN;
          addQuad(rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j], matFn(ym, am), part, (cx, cy, cz) => [cx, 0, cz]);
        }
      }
      return rows;
    }

    function addRingCap(row, y, up, mat, part) {
      const c0 = vert([0, y, 0]);
      for (let j = 0; j < row.length; j++) {
        addFaceIdx(c0, row[j], row[(j + 1) % row.length], mat, part, [V[row[j]][0], up ? 1 : -1, V[row[j]][2]]);
      }
    }

    // Body profile: y, half-width (x), half-depth (z).
    const BODY = [
      { y: 0.800, rx: 0.186, rz: 0.122 },
      { y: 0.850, rx: 0.190, rz: 0.125 },
      { y: 0.900, rx: 0.178, rz: 0.118 },
      { y: 0.950, rx: 0.170, rz: 0.113 },
      { y: 1.010, rx: 0.176, rz: 0.118 },
      { y: 1.070, rx: 0.191, rz: 0.127 },
      { y: 1.130, rx: 0.211, rz: 0.137 },
      { y: 1.160, rx: 0.222, rz: 0.142 },
      { y: 1.190, rx: 0.231, rz: 0.146 },
      { y: 1.220, rx: 0.241, rz: 0.150 },
      { y: 1.250, rx: 0.250, rz: 0.154 },
      { y: 1.280, rx: 0.257, rz: 0.156 },
      { y: 1.310, rx: 0.261, rz: 0.157 },
      { y: 1.335, rx: 0.259, rz: 0.153 },
      { y: 1.355, rx: 0.255, rz: 0.149 },
      { y: 1.372, rx: 0.246, rz: 0.142 },
      { y: 1.388, rx: 0.231, rz: 0.131 },
      { y: 1.404, rx: 0.207, rz: 0.119 },
      { y: 1.422, rx: 0.171, rz: 0.104 },
      { y: 1.442, rx: 0.124, rz: 0.090 },
      { y: 1.458, rx: 0.092, rz: 0.078 }
    ];
    function bodyAt(y) {
      if (y <= BODY[0].y) return BODY[0];
      for (let i = 0; i < BODY.length - 1; i++) {
        const a = BODY[i], b = BODY[i + 1];
        if (y >= a.y && y <= b.y) {
          const t = (y - a.y) / (b.y - a.y || 1);
          return { rx: a.rx + (b.rx - a.rx) * t, rz: a.rz + (b.rz - a.rz) * t };
        }
      }
      return BODY[BODY.length - 1];
    }
    function bodyZ(x, y, front, pad) {
      const s = bodyAt(y), k = Math.max(0, 1 - Math.pow(x / s.rx, 2));
      return (front ? 1 : -1) * (s.rz * Math.sqrt(k) + (pad || 0));
    }
    // Half-width of the blue side panel, as an angle from the side of the torso.
    function bSpan(y) {
      if (y >= 1.325) return 0;
      if (y <= 1.235) return 0.86;
      return (0.86 * (1.325 - y)) / 0.09;
    }
    function sDist(a) { return Math.acos(Math.min(1, Math.abs(Math.cos(a)))); }

    // Head: egg shape, narrower at the jaw.
    const HC = [0, 1.652, 0], HRX = 0.128, HRY = 0.168, HRZ = 0.150;
    function headZ(x, y, pad) {
      const k = Math.max(0.02, 1 - Math.pow(x / HRX, 2) - Math.pow((y - HC[1]) / HRY, 2));
      return HRZ * Math.sqrt(k) + (pad || 0);
    }
    function headPt(u, v, front, pad) {
      const tj = Math.max(0, (-v - 0.22) / 1.05);
      const rx = HRX * (1 - 0.20 * tj * tj), rz = HRZ * (1 - 0.06 * tj * tj);
      return [rx * Math.cos(v) * Math.sin(u), HC[1] + HRY * Math.sin(v), (front ? 1 : -1) * (rz * Math.cos(v) * Math.cos(u) + (pad || 0))];
    }
    function headLine(pts, mat) {
      addLine(pts, (p) => [p[0] / (HRX * HRX), (p[1] - HC[1]) / (HRY * HRY), p[2] / (HRZ * HRZ)], mat, 'mask', {});
    }

    function nodeAt(nodes, y) {
      if (y >= nodes[0].y) return nodes[0];
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = nodes[i], b = nodes[i + 1];
        if (y <= a.y && y >= b.y) {
          const t = (a.y - y) / (a.y - b.y || 1);
          return { x: a.x + (b.x - a.x) * t, y: y, z: a.z + (b.z - a.z) * t, r: a.r + (b.r - a.r) * t };
        }
      }
      return nodes[nodes.length - 1];
    }
    // Web ring around an arm or leg (positive-x base nodes, side folds the x value).
    function addLimbRing(nodes, y, side, mat, part, grow, n) {
      const q = nodeAt(nodes, y), r = q.r * (grow || 1.006), N = n || 18, pts = [], normals = [];
      for (let j = 0; j < N; j++) {
        const a = (2 * Math.PI * j) / N, c = Math.cos(a), s = Math.sin(a);
        pts.push([side * q.x + r * c, y, q.z + r * s]);
        normals.push([c, 0, s]);
      }
      addLine(pts, normals, mat, part, { closed: true });
    }
    function addLimbStripe(nodes, side, ang, y0, y1, mat, part, steps) {
      const pts = [], normals = [], N = steps || 10, c = Math.cos(ang), s = Math.sin(ang);
      for (let i = 0; i <= N; i++) {
        const y = y0 + ((y1 - y0) * i) / N, q = nodeAt(nodes, y), r = q.r * 1.007;
        pts.push([side * q.x + r * c, y, q.z + r * s]);
        normals.push([c, 0, s]);
      }
      addLine(pts, normals, mat, part, {});
    }

    // ---- Torso: red chest and back, blue hips below the belt, and a blue side panel on each side ----
    const torsoRows = addLoft(BODY, 52, (y) => (y < 0.855 ? 'blue' : 'red'), 'suit');
    addRingCap(torsoRows[0], BODY[0].y, false, 'blue', 'suit');
    addRingCap(torsoRows[torsoRows.length - 1], BODY[BODY.length - 1].y, true, 'red', 'suit');
    // Blue side panels: a curved patch that hugs each side of the torso. Its top edge follows
    // bSpan(y), so the red/blue line is a smooth curve from the waist to the underarm instead
    // of a row of square tiles.
    function addSidePanel(side) {
      const aSide = side > 0 ? 0 : Math.PI, pad = 0.003, N = 12, top = 1.325, taper = 1.235;
      const ys = [0.850, 0.900, 0.950, 1.010, 1.070, 1.130, 1.160, 1.190, 1.220, taper];
      for (let k = 1; k <= 7; k++) ys.push(taper + ((top - taper) * k) / 7);
      const rows = ys.map((y) => {
        const s = bodyAt(y), hw = Math.max(0.0005, bSpan(y)), row = [];
        for (let j = 0; j < N; j++) {
          const t = -1 + (2 * j) / (N - 1), a = aSide + t * hw;
          row.push(vert([(s.rx + pad) * Math.cos(a), y, (s.rz + pad) * Math.sin(a)]));
        }
        return row;
      });
      for (let i = 0; i < rows.length - 1; i++) {
        for (let j = 0; j < N - 1; j++) {
          addQuad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j], 'blue', 'suit', (cx, cy, cz) => [cx, 0, cz], 0.012);
          faces[faces.length - 1].nc = true;
          faces[faces.length - 2].nc = true;
        }
      }
    }
    addSidePanel(1);
    addSidePanel(-1);

    // Brand New Day has a raised red belt with a soft bevel. The film suit has no belt.
    if (!movie) {
      const beltRows = addLoft([
        { y: 0.842, rx: bodyAt(0.842).rx + 0.002, rz: bodyAt(0.842).rz + 0.002 },
        { y: 0.848, rx: bodyAt(0.848).rx + 0.012, rz: bodyAt(0.848).rz + 0.012 },
        { y: 0.874, rx: bodyAt(0.874).rx + 0.012, rz: bodyAt(0.874).rz + 0.012 },
        { y: 0.902, rx: bodyAt(0.902).rx + 0.012, rz: bodyAt(0.902).rz + 0.012 },
        { y: 0.908, rx: bodyAt(0.908).rx + 0.002, rz: bodyAt(0.908).rz + 0.002 }
      ], 36, () => 'belt', 'belt');
      void beltRows;
    }

    // Neck.
    addTube([{ x: 0, y: 1.43, z: 0, r: 0.086 }, { x: 0, y: 1.50, z: 0, r: 0.078 }, { x: 0, y: 1.57, z: 0, r: 0.072 }], 20, 'red', 'suit', {});

    // ---- Head (red mask) ----
    const HLON = 48, HLAT = 22, headRows = [], latMin = (-74 * Math.PI) / 180, latMax = (87 * Math.PI) / 180;
    for (let i = 0; i <= HLAT; i++) {
      const lat = latMin + ((latMax - latMin) * i) / HLAT, cl = Math.cos(lat), sl = Math.sin(lat);
      const tj = Math.max(0, (-lat - 0.22) / 1.05);
      const rx = HRX * cl * (1 - 0.20 * tj * tj), rz = HRZ * cl * (1 - 0.06 * tj * tj), row = [];
      for (let j = 0; j < HLON; j++) {
        const a = (2 * Math.PI * j) / HLON;
        row.push(vert([rx * Math.cos(a), HC[1] + HRY * sl, rz * Math.sin(a)]));
      }
      headRows.push(row);
    }
    for (let i = 0; i < headRows.length - 1; i++) {
      for (let j = 0; j < HLON; j++) {
        const j2 = (j + 1) % HLON;
        addQuad(headRows[i][j], headRows[i][j2], headRows[i + 1][j2], headRows[i + 1][j], 'red', 'mask', (cx, cy, cz) => [cx, (cy - HC[1]) * 0.6, cz]);
      }
    }
    const hBot = vert([0, HC[1] - HRY, 0]), hTop = vert([0, HC[1] + HRY, 0]);
    for (let j = 0; j < HLON; j++) {
      const j2 = (j + 1) % HLON;
      addFaceIdx(hBot, headRows[0][j], headRows[0][j2], 'red', 'mask', [V[headRows[0][j]][0], -1, V[headRows[0][j]][2]]);
      addFaceIdx(hTop, headRows[headRows.length - 1][j2], headRows[headRows.length - 1][j], 'red', 'mask', [V[headRows[headRows.length - 1][j]][0], 1, V[headRows[headRows.length - 1][j]][2]]);
    }

    // ---- Big white eye lenses with black frames ----
    function eyeLoop(side, scale, pad) {
      const cx = 0.056, cy = 1.668, hw = 0.050, h = 0.037, tilt = 0.022, N = 16, pts = [];
      for (let i = 0; i <= N; i++) {
        const t = -1 + (2 * i) / N, ax = side * (cx + t * hw * scale);
        const y = cy + (h * Math.pow(Math.max(0, 1 - t * t), 0.62) + tilt * t) * scale;
        pts.push([ax, y, headZ(ax, y, pad)]);
      }
      for (let i = N - 1; i >= 1; i--) {
        const t = -1 + (2 * i) / N, ax = side * (cx + t * hw * scale);
        const y = cy + (-h * Math.pow(Math.max(0, 1 - t * t), 0.62) + tilt * t) * scale;
        pts.push([ax, y, headZ(ax, y, pad)]);
      }
      return pts;
    }
    function addFan(poly, mat, part) {
      let cx = 0, cy = 0, cz = 0;
      for (const p of poly) { cx += p[0]; cy += p[1]; cz += p[2]; }
      cx /= poly.length; cy /= poly.length; cz = cz / poly.length + 0.001;
      const ci = vert([cx, cy, cz]);
      const idx = poly.map(vert);
      for (let i = 0; i < idx.length; i++) addFaceIdx(ci, idx[i], idx[(i + 1) % idx.length], mat, part, [0, 0, 1], 0.05);
    }
    // The film suit has bigger, sharper white lenses in a thick black frame.
    for (const side of [-1, 1]) {
      addFan(eyeLoop(side, movie ? 1.14 : 1.0, 0.010), 'frame', 'mask');
      addFan(eyeLoop(side, movie ? 1.00 : 0.82, movie ? 0.0125 : 0.0135), 'lens', 'mask');
    }

    // ---- Arms: red shoulder cap, blue arm, short red glove, red hand ----
    const armNodes = [
      { x: 0.262, y: 1.360, z: 0.000, r: 0.064 },
      { x: 0.286, y: 1.337, z: 0.000, r: 0.075 },
      { x: 0.314, y: 1.305, z: 0.000, r: 0.076 },
      { x: 0.336, y: 1.270, z: 0.000, r: 0.072 },
      { x: 0.354, y: 1.232, z: 0.002, r: 0.080 },
      { x: 0.368, y: 1.170, z: 0.005, r: 0.078 },
      { x: 0.382, y: 1.110, z: 0.009, r: 0.073 },
      { x: 0.392, y: 1.070, z: 0.013, r: 0.067 },
      { x: 0.404, y: 1.012, z: 0.021, r: 0.070 },
      { x: 0.418, y: 0.955, z: 0.031, r: 0.065 },
      { x: 0.432, y: 0.900, z: 0.042, r: 0.058 },
      { x: 0.443, y: 0.850, z: 0.053, r: 0.051 },
      { x: 0.453, y: 0.815, z: 0.062, r: 0.047 }
    ];
    // ---- Legs: blue pants, red boots, red feet ----
    const legNodes = [
      { x: 0.096, y: 0.830, z: 0.000, r: 0.108 },
      { x: 0.102, y: 0.760, z: 0.003, r: 0.108 },
      { x: 0.108, y: 0.680, z: 0.008, r: 0.102 },
      { x: 0.113, y: 0.600, z: 0.012, r: 0.092 },
      { x: 0.117, y: 0.530, z: 0.014, r: 0.082 },
      { x: 0.120, y: 0.465, z: 0.015, r: 0.073 },
      { x: 0.122, y: 0.420, z: 0.015, r: 0.067 },
      { x: 0.125, y: 0.370, z: 0.011, r: 0.068 },
      { x: 0.128, y: 0.325, z: 0.007, r: 0.070 },
      { x: 0.131, y: 0.280, z: 0.004, r: 0.068 },
      { x: 0.132, y: 0.235, z: 0.002, r: 0.064 },
      { x: 0.133, y: 0.190, z: 0.001, r: 0.060 },
      { x: 0.134, y: 0.150, z: 0.000, r: 0.057 },
      { x: 0.134, y: 0.110, z: 0.000, r: 0.054 },
      { x: 0.135, y: 0.070, z: 0.000, r: 0.054 }
    ];
    // A shaped boot with a flat sole and a tapered toe.
    function addBoot(s) {
      const cx = s * 0.136;
      const secs = [
        { z: -0.078, hw: 0.034, yc: 0.062, hh: 0.050 }, { z: -0.052, hw: 0.056, yc: 0.055, hh: 0.058 },
        { z: 0.000, hw: 0.067, yc: 0.050, hh: 0.057 }, { z: 0.055, hw: 0.072, yc: 0.042, hh: 0.048 },
        { z: 0.115, hw: 0.074, yc: 0.034, hh: 0.040 }, { z: 0.165, hw: 0.068, yc: 0.028, hh: 0.031 },
        { z: 0.200, hw: 0.052, yc: 0.024, hh: 0.024 }, { z: 0.222, hw: 0.024, yc: 0.021, hh: 0.013 }
      ];
      const N = 22, rows = secs.map((sec) => {
        const row = [];
        for (let j = 0; j < N; j++) {
          const a = (2 * Math.PI * j) / N, ca = Math.cos(a), sa = Math.sin(a);
          let y = sec.yc + sec.hh * (sa < 0 ? -Math.pow(-sa, 0.8) : sa);
          if (y < 0.007) y = 0.007;
          const x = cx + sec.hw * (ca < 0 ? -Math.pow(-ca, 0.85) : Math.pow(ca, 0.85));
          row.push(vert([x, y, sec.z]));
        }
        return row;
      });
      for (let i = 0; i < rows.length - 1; i++) {
        const zm = (secs[i].z + secs[i + 1].z) * 0.5, cy = (secs[i].yc + secs[i + 1].yc) * 0.5;
        for (let j = 0; j < N; j++) {
          const j2 = (j + 1) % N;
          addQuad(rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j], 'red', 'suit', (qx, qy, qz) => [qx - cx, (qy - cy) * 0.7, qz - zm]);
        }
      }
      for (const e of [0, rows.length - 1]) {
        const c0 = vert([cx, secs[e].yc, secs[e].z]);
        for (let j = 0; j < N; j++) addFaceIdx(c0, rows[e][j], rows[e][(j + 1) % N], 'red', 'suit', [0, 0, e === 0 ? -1 : 1]);
      }
    }
    for (const s of [-1, 1]) {
      const arm = armNodes.map((n) => ({ x: s * n.x, y: n.y, z: n.z, r: n.r }));
      // Film suit: the whole arm is red with webbing. Brand New Day: blue sleeve between shoulder and glove.
      addTube(arm, 28, movie ? (() => 'red') : ((y) => (y > 1.272 ? 'red' : (y > 0.838 ? 'blue' : 'red'))), 'suit', {});
      // Glove: palm, four fingers and a thumb.
      addEllipsoid([s * 0.468, 0.778, 0.072], [0.040, 0.060, 0.044], 10, 22, 'red', 'suit');
      addEllipsoid([s * 0.436, 0.800, 0.094], [0.021, 0.041, 0.023], 6, 12, 'red', 'suit');
      for (let i = 0; i < 4; i++) {
        const fz = 0.072 + (-0.032 + i * 0.0215);
        const len = i === 0 || i === 3 ? 0.054 : 0.064;
        addTube([
          { x: s * 0.462, y: 0.724, z: fz, r: 0.0125 },
          { x: s * 0.458, y: 0.724 - len * 0.55, z: fz + 0.007, r: 0.012 },
          { x: s * 0.448, y: 0.724 - len, z: fz + 0.019, r: 0.010 }
        ], 10, 'red', 'suit', { capEnd: true });
      }
      const leg = legNodes.map((n) => ({ x: s * n.x, y: n.y, z: n.z, r: n.r }));
      addTube(leg, 28, (y) => (y > 0.30 ? 'blue' : 'red'), 'suit', {});
      addBoot(s);
    }

    // ---- Silver web-shooters on the outside of the forearms ----
    for (const s of [-1, 1]) {
      const M = (arr) => arr.map((n) => ({ x: s * n.x, y: n.y, z: n.z, r: n.r }));
      addTube(M([{ x: 0.416, y: 0.948, z: 0.031, r: 0.068 }, { x: 0.430, y: 0.908, z: 0.042, r: 0.062 }, { x: 0.439, y: 0.878, z: 0.049, r: 0.058 }]), 12, 'silver', 'shooter', {});
      addTube(M([{ x: 0.497, y: 0.942, z: 0.034, r: 0.016 }, { x: 0.508, y: 0.912, z: 0.040, r: 0.026 }, { x: 0.519, y: 0.879, z: 0.047, r: 0.023 }]), 10, 'silver', 'shooter', { capStart: true, capEnd: true });
      addTube(M([{ x: 0.521, y: 0.880, z: 0.052, r: 0.014 }, { x: 0.528, y: 0.855, z: 0.072, r: 0.011 }, { x: 0.534, y: 0.832, z: 0.093, r: 0.015 }]), 10, 'silver', 'shooter', { capStart: true, capEnd: true });
    }

    // ---- Black webbing on the red mask (front and back) ----
    for (const deg of [66, 48, 30, -18, -36, -54, -68]) {
      const v = (deg * Math.PI) / 180, pts = [];
      for (let i = 0; i <= 14; i++) pts.push(headPt(-1.26 + (2.52 * i) / 14, v, true, 0.004));
      headLine(pts, 'web');
    }
    const fEnds = [[-66, 72], [-34, 82], [0, 86], [34, 82], [66, 72], [-72, 40], [72, 40], [-66, -40], [-36, -56], [0, -62], [36, -56], [66, -40]];
    for (const e of fEnds) {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        pts.push(headPt(((-3 + (e[0] + 3) * t) * Math.PI) / 180, ((-2 + (e[1] + 2) * t) * Math.PI) / 180, true, 0.004));
      }
      headLine(pts, 'web');
    }
    for (const deg of [56, 28, 0, -28, -56]) {
      const v = (deg * Math.PI) / 180, pts = [];
      for (let i = 0; i <= 10; i++) pts.push(headPt(-1.05 + (2.1 * i) / 10, v, false, 0.004));
      headLine(pts, 'backWeb');
    }
    for (const e of [[-52, 62], [-20, 78], [20, 78], [52, 62], [-47, -48], [0, -62], [47, -48]]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(headPt((e[0] * t * Math.PI) / 180, (e[1] * t * Math.PI) / 180, false, 0.004)); }
      headLine(pts, 'backWeb');
    }

    // ---- Web lines on the red chest and back ----
    function chestLine(xy, front, mat, pad) {
      const pts = xy.map((p) => [p[0], p[1], bodyZ(p[0], p[1], front, pad || 0.004)]);
      addLine(pts, (p) => { const s = bodyAt(p[1]); return [p[0] / (s.rx * s.rx), 0, p[2] / (s.rz * s.rz)]; }, mat, 'suit', {});
    }
    for (const xe of [-0.110, -0.066, -0.022, 0.022, 0.066, 0.110]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([xe * t, 1.398 - 0.492 * t]); }
      chestLine(pts, true, 'web');
    }
    for (const y0 of [1.34, 1.27, 1.195, 1.12, 1.05, 0.985]) {
      const s = bodyAt(y0), edge = s.rx * Math.cos(bSpan(y0)) * 0.97, pts = [];
      for (let i = 0; i <= 14; i++) { const x = -edge + (2 * edge * i) / 14; pts.push([x, y0 - 0.018 * (1 - Math.pow(x / edge, 2))]); }
      chestLine(pts, true, 'web');
    }
    for (const xe of [-0.105, -0.063, -0.021, 0.021, 0.063, 0.105]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([xe * t, 1.398 - 0.492 * t]); }
      chestLine(pts, false, 'backWeb');
    }
    for (const y0 of [1.335, 1.25, 1.16, 1.07, 0.98, 0.915]) {
      const s = bodyAt(y0), edge = s.rx * Math.cos(bSpan(y0)) * 0.97, pts = [];
      for (let i = 0; i <= 12; i++) { const x = -edge + (2 * edge * i) / 12; pts.push([x, y0 - 0.014 * (1 - Math.pow(x / edge, 2))]); }
      chestLine(pts, false, 'backWeb');
    }

    // ---- The long-legged spider on the chest (and a soft red one on the back) ----
    const spiderBody = [[0, 1.368], [0.022, 1.340], [0.020, 1.302], [0.010, 1.268], [0, 1.250], [-0.010, 1.268], [-0.020, 1.302], [-0.022, 1.340]];
    const spiderLegs = [
      [[0.014, 1.352], [0.060, 1.390], [0.102, 1.405], [0.140, 1.398], [0.166, 1.378]],
      [[0.018, 1.326], [0.068, 1.346], [0.114, 1.340], [0.150, 1.316], [0.170, 1.284]],
      [[0.018, 1.296], [0.065, 1.278], [0.106, 1.262], [0.134, 1.238], [0.146, 1.205]],
      [[0.014, 1.272], [0.050, 1.240], [0.083, 1.208], [0.106, 1.172], [0.116, 1.128]]
    ];
    function addSpiderMark(front) {
      const mat = front ? 'emblem' : 'backEmblem', pad = front ? 0.008 : 0.006;
      // The film suit has a slightly larger spider on the chest.
      const k = movie ? 1.14 : 1.0, cy0 = 1.312;
      const sc = (p) => [p[0] * k, cy0 + (p[1] - cy0) * k];
      chestLine(spiderBody.map(sc).concat([sc(spiderBody[0])]), front, front ? 'emblemFill' : 'backEmblemFill', pad);
      for (const leg of spiderLegs) {
        const L = leg.map(sc);
        chestLine(L, front, mat, pad);
        chestLine(L.map((p) => [-p[0], p[1]]), front, mat, pad);
      }
    }
    addSpiderMark(true);
    addSpiderMark(false);

    // ---- Black webbing on the red shoulders, gloves and boots; dark seams ----
    for (const s of [-1, 1]) {
      for (const y of [1.352, 1.312]) addLimbRing(armNodes, y, s, 'web', 'suit', 1.008, 24);
      addLimbStripe(armNodes, s, 0, 1.362, 1.282, 'web', 'suit', 6);
      addLimbStripe(armNodes, s, Math.PI, 1.362, 1.282, 'web', 'suit', 6);
      if (movie) {
        // Raised webbing runs down the whole red sleeve and around the forearm.
        for (const y of [1.255, 1.190, 1.125, 1.060, 0.995, 0.930]) addLimbRing(armNodes, y, s, 'web', 'suit', 1.010, 20);
        for (const ang of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) addLimbStripe(armNodes, s, ang, 1.272, 0.842, 'web', 'suit', 12);
      }
      addLimbRing(armNodes, 0.849, s, 'seam', 'suit', 1.008, 18);
      for (const y of [0.836, 0.821]) addLimbRing(armNodes, y, s, 'web', 'suit', 1.010, 18);
      for (const y of [0.812, 0.762]) {
        const t = (y - 0.778) / 0.060, k = Math.sqrt(Math.max(0.06, 1 - t * t));
        const rx = 0.040 * k * 1.03, rz = 0.044 * k * 1.03, pts = [], normals = [];
        for (let j = 0; j < 16; j++) {
          const a = (2 * Math.PI * j) / 16, c = Math.cos(a), s2 = Math.sin(a);
          pts.push([s * 0.468 + rx * c, y, 0.072 + rz * s2]);
          normals.push([c, 0, s2]);
        }
        addLine(pts, normals, 'web', 'suit', { closed: true });
      }
      for (const dir of [1, -1]) {
        const pts = [], normals = [];
        for (let i = 0; i <= 8; i++) {
          const y = 0.834 - (0.15 * i) / 8, t = (y - 0.778) / 0.060, k = Math.sqrt(Math.max(0.05, 1 - t * t));
          pts.push([s * 0.468, y, 0.072 + dir * 0.044 * k * 1.02]);
          normals.push([0, 0, dir]);
        }
        addLine(pts, normals, 'web', 'suit', {});
      }
      // Boots.
      for (const y of [0.287, 0.238, 0.185, 0.13, 0.078]) addLimbRing(legNodes, y, s, 'web', 'suit', 1.012, 20);
      for (const ang of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) addLimbStripe(legNodes, s, ang, 0.295, 0.072, 'web', 'suit', 10);
      addLimbRing(legNodes, 0.303, s, 'seam', 'suit', 1.008, 20);
    }

    return { verts: V, faces: faces, lines: lines };
  }

  const SPIDEY_MESHES = {};
  function spiderSolid(suit) {
    const k = suit || 'movie';
    if (!SPIDEY_MESHES[k]) SPIDEY_MESHES[k] = buildSpiderSolid(k);
    return SPIDEY_MESHES[k];
  }

  // ---------------------------------------------------------------------------
  // Solid, shaded figures for Iron Man, Black Panther, Flash, Reverse Flash and
  // Doctor Doom. Same method as Spider-Man: a triangle mesh with real suit
  // colours and light, plus detail lines that sit on the surface.
  // ---------------------------------------------------------------------------
  const HERO_MAT = {
    'iron-man': {
      red:    { base: [160, 18, 24],   spec: 0.68, shin: 40, ambient: 0.30, rim: [255, 112, 96],  rimK: 0.44, metal: 0.82 },
      gold:   { base: [196, 138, 40],  spec: 0.90, shin: 48, ambient: 0.34, rim: [255, 224, 140], rimK: 0.46, metal: 1.00 },
      dark:   { base: [34, 38, 48],    spec: 0.50, shin: 32, ambient: 0.28, rim: [120, 140, 170], rimK: 0.35, metal: 0.55 },
      silver: { base: [148, 156, 170], spec: 0.85, shin: 52, ambient: 0.34, rim: [200, 230, 255], rimK: 0.40, metal: 1.00 },
      emit:   { emit: [80, 220, 255],  spec: 0, shin: 1, ambient: 1, rim: [0, 0, 0], rimK: 0 },
      emitW:  { emit: [212, 247, 255], spec: 0, shin: 1, ambient: 1, rim: [0, 0, 0], rimK: 0 },
      eye:    { emit: [190, 245, 255], spec: 0, shin: 1, ambient: 1, rim: [0, 0, 0], rimK: 0 }
    },
    'black-panther': {
      black:  { base: [22, 24, 34],    spec: 0.58, shin: 30, ambient: 0.30, rim: [104, 84, 196],  rimK: 0.46, metal: 0.72 },
      purple: { base: [62, 40, 120],   spec: 0.60, shin: 32, ambient: 0.32, rim: [160, 130, 240], rimK: 0.45, metal: 0.70 },
      silver: { base: [170, 176, 188], spec: 0.95, shin: 56, ambient: 0.34, rim: [210, 225, 255], rimK: 0.42, metal: 1.00 },
      lens:   { base: [224, 234, 248], spec: 0.85, shin: 50, ambient: 0.60, rim: [150, 200, 255], rimK: 0.30, metal: 0.20 }
    },
    'flash': {
      red:    { base: [176, 20, 26],   spec: 0.42, shin: 26, ambient: 0.34, rim: [255, 120, 100], rimK: 0.42, metal: 0.00 },
      gold:   { base: [222, 164, 28],  spec: 0.80, shin: 44, ambient: 0.38, rim: [255, 235, 160], rimK: 0.42, metal: 0.45 },
      white:  { base: [228, 224, 208], spec: 0.40, shin: 24, ambient: 0.52, rim: [255, 250, 230], rimK: 0.28, metal: 0.00 },
      lens:   { base: [232, 236, 242], spec: 0.85, shin: 50, ambient: 0.60, rim: [160, 210, 255], rimK: 0.30, metal: 0.20 },
      dark:   { base: [70, 16, 16],    spec: 0.30, shin: 24, ambient: 0.28, rim: [130, 60, 50],   rimK: 0.25, metal: 0.00 }
    },
    'reverse-flash': {
      yellow: { base: [204, 150, 22],  spec: 0.46, shin: 28, ambient: 0.36, rim: [255, 230, 130], rimK: 0.42, metal: 0.00 },
      red:    { base: [160, 18, 24],   spec: 0.48, shin: 28, ambient: 0.32, rim: [255, 104, 88],  rimK: 0.42, metal: 0.05 },
      gold:   { base: [232, 182, 44],  spec: 0.85, shin: 46, ambient: 0.40, rim: [255, 238, 170], rimK: 0.42, metal: 0.55 },
      eye:    { emit: [255, 86, 64],   spec: 0, shin: 1, ambient: 1, rim: [0, 0, 0], rimK: 0 },
      dark:   { base: [64, 12, 14],    spec: 0.30, shin: 24, ambient: 0.28, rim: [120, 50, 50],   rimK: 0.25, metal: 0.00 }
    },
    'doctor-doom': {
      green:  { base: [26, 92, 52],    spec: 0.22, shin: 16, ambient: 0.36, rim: [96, 214, 140],  rimK: 0.42, metal: 0.00 },
      greenD: { base: [13, 60, 36],    spec: 0.12, shin: 14, ambient: 0.32, rim: [70, 180, 115],  rimK: 0.40, metal: 0.00 },
      metal:  { base: [132, 140, 154], spec: 0.92, shin: 44, ambient: 0.34, rim: [206, 224, 248], rimK: 0.44, metal: 1.00 },
      metalD: { base: [74, 82, 96],    spec: 0.60, shin: 34, ambient: 0.30, rim: [150, 168, 196], rimK: 0.40, metal: 0.85 },
      mask:   { base: [162, 168, 178], spec: 0.95, shin: 48, ambient: 0.36, rim: [220, 235, 255], rimK: 0.46, metal: 1.00 },
      brass:  { base: [186, 146, 62],  spec: 0.85, shin: 44, ambient: 0.36, rim: [255, 226, 150], rimK: 0.42, metal: 0.95 },
      eye:    { base: [6, 8, 12],      spec: 0.20, shin: 20, ambient: 0.20, rim: [60, 70, 90],    rimK: 0.20, metal: 0.30 }
    }
  };
  const HERO_LINE = {
    panel:     { core: 'rgba(46,8,10,0.85)',  hl: 'rgba(255,206,180,0.52)', w: 0.0044, hw: 0.0016 },
    trim:      { core: 'rgba(38,26,76,0.90)', hl: 'rgba(196,170,255,0.62)', w: 0.0046, hw: 0.0018 },
    armorSeam: { core: 'rgba(22,28,38,0.85)', hl: 'rgba(232,240,255,0.46)', w: 0.0044, hw: 0.0016 },
    ridge:     { core: 'rgba(34,40,52,0.88)', hl: 'rgba(238,244,255,0.55)', w: 0.0052, hw: 0.0018 },
    hoodTrim:  { core: 'rgba(120,84,16,0.90)', hl: 'rgba(255,226,150,0.66)', w: 0.0066, hw: 0.0022 },
    faceEdge:  { core: 'rgba(58,10,12,0.92)',   hl: 'rgba(255,214,170,0.50)', w: 0.0054, hw: 0.0018 },
    emblemW:   { core: '#f3efe2', hl: null, w: 0, hw: 0, fill: true, layer: 2 },
    emblemG:   { core: '#e9b520', hl: null, w: 0, hw: 0, fill: true, layer: 2 },
    emblemR:   { core: '#cc1f22', hl: null, w: 0, hw: 0, fill: true, layer: 2 }
  };
  // ---- Suit variants ----
  // Each hero keeps its first suit as the default. More suits are picked with the
  // suit buttons under the hero tabs, or by voice ("Iron Man Mark 50").
  //   mat:    materials to change or add (the names the figure builder uses)
  //   line:   detail-line styles to change or add
  //   colors: glow, floor light and pool light for that suit
  const SUITS = {
    'spider-man': [
      { id: 'movie', name: 'Movie suit', note: 'The film suit: red with raised dark webbing, blue sides and legs, big white eye lenses and the black spider.' },
      { id: 'brand-new-day', name: 'Brand New Day',
        note: 'Red and blue suit with black webbing, a raised red belt and the long-legged black spider.',
        mat: {
          red:  { base: [186, 24, 34], spec: 0.38, shin: 26, ambient: 0.36, rim: [255, 96, 96],  rimK: 0.42 },
          blue: { base: [18, 56, 148], spec: 0.34, shin: 22, ambient: 0.36, rim: [86, 150, 255], rimK: 0.42 },
          web:  { base: [16, 12, 16], spec: 0.30, shin: 24, ambient: 0.30, rim: [130, 60, 70],  rimK: 0.30 }
        },
        line: {
          web:     { core: '#0a0a0d', hl: 'rgba(255,150,150,0.42)', w: 0.0062, hw: 0.0022 },
          backWeb: { core: '#340a0e', hl: 'rgba(255,120,120,0.35)', w: 0.0062, hw: 0.0020 }
        }
      }
    ],
    'iron-man': [
      { id: 'mk3', name: 'Mark III', note: 'The first film armor: red and gold plates, a gold faceplate and a round blue-white arc reactor.' },
      { id: 'mk42', name: 'Mark XLII',
        note: 'Red and gold armor that flies to Tony in pieces: gold forearms and longer gold leg plates.',
        mat: {
          red:  { base: [204, 30, 24],  spec: 0.72, shin: 44, rim: [255, 128, 96],  rimK: 0.46 },
          gold: { base: [232, 174, 40], spec: 0.94, shin: 52, rim: [255, 232, 160], rimK: 0.50 }
        },
        colors: { glow: '#ffb347', floor: '#ffb04a', pool: [255, 176, 90] }
      },
      { id: 'mk50', name: 'Mark L',
        note: 'Nanotech armor from Infinity War: red and gold plates with glowing blue nanotech lines.',
        mat: {
          red:   { base: [188, 22, 24],  spec: 0.82, shin: 54, ambient: 0.34, rim: [255, 110, 100], rimK: 0.50 },
          gold:  { base: [228, 170, 42], spec: 0.96, shin: 58, ambient: 0.42, rim: [255, 230, 160], rimK: 0.52 },
          emit:  { emit: [96, 228, 255] },
          emitW: { emit: [222, 250, 255] },
          eye:   { emit: [205, 248, 255] }
        },
        line: {
          nano: { core: 'rgba(36,166,255,0.98)', hl: 'rgba(160,232,255,0.85)', w: 0.0046, hw: 0.0016, glow: 6 }
        },
        colors: { glow: '#7fe4ff', floor: '#63d8ff', pool: [90, 200, 255] }
      },
      { id: 'war-machine', name: 'War Machine',
        note: 'Gunmetal grey armor with silver plates, a shoulder cannon and a pale blue reactor.',
        mat: {
          red:   { base: [78, 86, 100],   spec: 0.66, shin: 36, ambient: 0.34, rim: [150, 190, 240], rimK: 0.46 },
          gold:  { base: [168, 176, 190], spec: 0.92, shin: 50, ambient: 0.40, rim: [216, 232, 255], rimK: 0.46 },
          dark:  { base: [34, 38, 46],    spec: 0.50, shin: 32, ambient: 0.30, rim: [110, 130, 160], rimK: 0.35 },
          emit:  { emit: [140, 226, 255] },
          emitW: { emit: [238, 250, 255] },
          eye:   { emit: [226, 244, 255] }
        },
        line: {
          panel:    { core: 'rgba(16,22,30,0.88)', hl: 'rgba(204,224,250,0.52)', w: 0.0044, hw: 0.0016 },
          faceEdge: { core: 'rgba(20,26,34,0.90)', hl: 'rgba(226,240,255,0.48)', w: 0.0052, hw: 0.0018 }
        },
        colors: { glow: '#a8d4ff', floor: '#8fc0f0', pool: [120, 180, 240] }
      }
    ],
    'black-panther': [
      { id: 'classic', name: 'Classic', note: 'Black vibranium suit with silver claws and purple belt lines.' },
      { id: 'upgraded', name: 'Upgraded',
        note: 'Civil War style suit: the vibranium weave glows purple along every seam.',
        mat: {
          black:  { base: [26, 22, 44],    spec: 0.58, shin: 30, ambient: 0.34, rim: [140, 110, 255], rimK: 0.55, metal: 0.72 },
          purple: { base: [82, 48, 168],   spec: 0.70, shin: 36, ambient: 0.38, rim: [176, 140, 255], rimK: 0.55, metal: 0.78 },
          lens:   { base: [236, 226, 255], spec: 0.85, shin: 50, ambient: 0.60, rim: [180, 140, 255], rimK: 0.34 }
        },
        line: {
          trim: { core: 'rgba(120,70,255,0.95)', hl: 'rgba(226,196,255,0.92)', w: 0.0048, hw: 0.0018, glow: 9 }
        },
        colors: { glow: '#b98cff', floor: '#a980ff', pool: [160, 110, 255] }
      },
      { id: 'killmonger', name: 'Killmonger',
        note: 'Gold suit with a black mask, gloves, boots and belt, like the suit Erik Killmonger wears.',
        mat: {
          black:  { base: [26, 22, 20],    spec: 0.58, shin: 30, ambient: 0.32, rim: [120, 95, 60],  rimK: 0.42, metal: 0.72 },
          purple: { base: [206, 156, 40],  spec: 0.92, shin: 46, ambient: 0.42, rim: [255, 226, 150], rimK: 0.50, metal: 0.86 },
          silver: { base: [244, 196, 66],  spec: 0.96, shin: 52, ambient: 0.44, rim: [255, 236, 170], rimK: 0.50, metal: 0.95 },
          lens:   { base: [255, 232, 170], spec: 0.90, shin: 52, ambient: 0.60, rim: [255, 220, 150], rimK: 0.34 }
        },
        line: {
          trim: { core: 'rgba(96,66,10,0.9)', hl: 'rgba(255,226,150,0.7)', w: 0.0046, hw: 0.0018, glow: 5 }
        },
        colors: { glow: '#ffcf5a', floor: '#ffc04d', pool: [255, 190, 80] }
      }
    ],
    'reverse-flash': [
      { id: 'classic', name: 'Classic', note: 'Yellow suit with red boots, gloves, belt and lightning bolt.' },
      { id: 'tv', name: 'TV series',
        note: 'Yellow and deep red suit from the television series, with a red lightning bolt.',
        mat: {
          yellow: { base: [212, 160, 18], spec: 0.36, shin: 24, ambient: 0.40, rim: [255, 220, 120], rimK: 0.40 },
          red:    { base: [128, 16, 22],  spec: 0.50, shin: 30, ambient: 0.34, rim: [255, 90, 80],   rimK: 0.40 },
          dark:   { base: [34, 10, 12],   spec: 0.30, shin: 24, ambient: 0.30, rim: [120, 46, 46],   rimK: 0.25 },
          eye:    { emit: [255, 70, 46] }
        },
        colors: { glow: '#ffcc4a', floor: '#ffd24a', pool: [255, 205, 80] }
      },
      { id: 'new52', name: 'New 52',
        note: 'Black and yellow suit with a red lightning bolt and glowing red eyes.',
        mat: {
          yellow: { base: [234, 190, 24], spec: 0.48, shin: 28, ambient: 0.40, rim: [255, 232, 140], rimK: 0.44 },
          red:    { base: [20, 18, 22],   spec: 0.42, shin: 34, ambient: 0.24, rim: [80, 78, 96],   rimK: 0.22 },
          gold:   { base: [246, 202, 52], spec: 0.85, shin: 46, ambient: 0.44, rim: [255, 238, 170], rimK: 0.42 },
          dark:   { base: [14, 12, 16],   spec: 0.30, shin: 24, ambient: 0.30, rim: [90, 70, 70],   rimK: 0.25 },
          eye:    { emit: [255, 64, 44] }
        },
        line: {
          bolt: { core: 'rgba(255,52,38,0.98)', hl: 'rgba(255,220,200,0.80)', w: 0.0072, hw: 0.0026, glow: 8 }
        },
        colors: { glow: '#ff5a3c', floor: '#ff6a4a', pool: [255, 90, 60] }
      }
    ]
  };
  const heroSuit = {};
  const SUIT_MAT_CACHE = {}, SUIT_LINE_CACHE = {};
  function suitDef(heroId, sid) {
    const list = SUITS[heroId];
    if (!list) return null;
    return list.find((s) => s.id === sid) || list[0];
  }
  function currentSuitId(heroId) {
    const s = suitDef(heroId, heroSuit[heroId]);
    return s ? s.id : '';
  }
  function mergeMats(base, over) {
    if (!over) return base;
    const out = Object.assign({}, base);
    for (const k of Object.keys(over)) out[k] = Object.assign({}, base[k] || {}, over[k]);
    return out;
  }
  function matsFor(heroId, sid) {
    const key = heroId + '|' + sid;
    if (!SUIT_MAT_CACHE[key]) {
      const s = suitDef(heroId, sid);
      SUIT_MAT_CACHE[key] = mergeMats(heroId === 'spider-man' ? SPIDEY_MAT : HERO_MAT[heroId], s && s.mat);
    }
    return SUIT_MAT_CACHE[key];
  }
  function linesFor(heroId, sid) {
    const key = heroId + '|' + sid;
    if (!SUIT_LINE_CACHE[key]) {
      const s = suitDef(heroId, sid);
      SUIT_LINE_CACHE[key] = mergeMats(heroId === 'spider-man' ? SPIDEY_LINE : HERO_LINE, s && s.line);
    }
    return SUIT_LINE_CACHE[key];
  }
  const HERO_MESH = {};

  function buildHeroSolid(id, suit) {
    const V = [], faces = [], lines = [];

    function vert(p) { V.push(p); return V.length - 1; }

    function addFaceIdx(ia, ib, ic, mat, part, ref, bias) {
      const a = V[ia], b = V[ib], c = V[ic];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      let b2 = ib, c2 = ic;
      if (ref && nx * ref[0] + ny * ref[1] + nz * ref[2] < 0) {
        b2 = ic; c2 = ib; nx = -nx; ny = -ny; nz = -nz;
      }
      faces.push({ a: ia, b: b2, c: c2, nx: nx, ny: ny, nz: nz, mat: mat, part: part, bias: bias || 0 });
    }

    function addQuad(ia, ib, ic, id, mat, part, refAt, bias) {
      const cx = (V[ia][0] + V[ib][0] + V[ic][0] + V[id][0]) / 4;
      const cy = (V[ia][1] + V[ib][1] + V[ic][1] + V[id][1]) / 4;
      const cz = (V[ia][2] + V[ib][2] + V[ic][2] + V[id][2]) / 4;
      const ref = typeof refAt === 'function' ? refAt(cx, cy, cz) : refAt;
      addFaceIdx(ia, ib, ic, mat, part, ref, bias);
      addFaceIdx(ia, ic, id, mat, part, ref, bias);
    }

    function addLine(pts, normalSrc, mat, part, opt) {
      const normals = pts.map((p, i) => {
        const n = typeof normalSrc === 'function' ? normalSrc(p, i) : normalSrc[i];
        const l = Math.hypot(n[0], n[1], n[2]) || 1;
        return [n[0] / l, n[1] / l, n[2] / l];
      });
      lines.push({ idx: pts.map(vert), normals: normals, mat: mat, part: part, closed: Boolean(opt && opt.closed) });
    }

    function addEllipsoid(c, r, latN, lonN, mat, part) {
      const rows = [];
      for (let i = 1; i < latN; i++) {
        const lat = -Math.PI / 2 + (Math.PI * i) / latN, row = [];
        for (let j = 0; j < lonN; j++) {
          const lon = (2 * Math.PI * j) / lonN;
          row.push(vert([c[0] + r[0] * Math.cos(lat) * Math.cos(lon), c[1] + r[1] * Math.sin(lat), c[2] + r[2] * Math.cos(lat) * Math.sin(lon)]));
        }
        rows.push(row);
      }
      const bot = vert([c[0], c[1] - r[1], c[2]]), top = vert([c[0], c[1] + r[1], c[2]]);
      for (let j = 0; j < lonN; j++) {
        const j2 = (j + 1) % lonN;
        addFaceIdx(bot, rows[0][j], rows[0][j2], mat, part, [V[rows[0][j]][0] - c[0], -r[1], V[rows[0][j]][2] - c[2]]);
        addFaceIdx(top, rows[rows.length - 1][j2], rows[rows.length - 1][j], mat, part, [V[rows[rows.length - 1][j]][0] - c[0], r[1], V[rows[rows.length - 1][j]][2] - c[2]]);
      }
      for (let i = 0; i < rows.length - 1; i++) {
        for (let j = 0; j < lonN; j++) {
          const j2 = (j + 1) % lonN;
          addQuad(rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j], mat, part, (cx, cy, cz) => [cx - c[0], (cy - c[1]) * 0.6, cz - c[2]]);
        }
      }
    }

    // Tube along a chain of nodes { x, y, z, r }, with rings turned to follow the chain.
    function addTube(nodes, radial, matFn, part, opt) {
      const rings = [], centers = [], tangents = [];
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[Math.max(0, i - 1)], b = nodes[Math.min(nodes.length - 1, i + 1)];
        let tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z;
        const tl = Math.hypot(tx, ty, tz) || 1;
        tangents.push([tx / tl, ty / tl, tz / tl]);
      }
      let u = null;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i], t = tangents[i];
        if (!u) {
          let ux = t[1], uy = -t[0], uz = 0;
          const ul = Math.hypot(ux, uy, uz);
          if (ul < 0.05) { ux = 1; uy = 0; uz = 0; } else { ux /= ul; uy /= ul; }
          u = [ux, uy, uz];
        } else {
          const d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2];
          let ux = u[0] - t[0] * d, uy = u[1] - t[1] * d, uz = u[2] - t[2] * d;
          const ul = Math.hypot(ux, uy, uz) || 1;
          u = [ux / ul, uy / ul, uz / ul];
        }
        const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
        const row = [];
        for (let j = 0; j < radial; j++) {
          const a = (2 * Math.PI * j) / radial, ca = Math.cos(a) * n.r, sa = Math.sin(a) * n.r;
          row.push(vert([n.x + u[0] * ca + v[0] * sa, n.y + u[1] * ca + v[1] * sa, n.z + u[2] * ca + v[2] * sa]));
        }
        rings.push(row);
        centers.push([n.x, n.y, n.z]);
      }
      for (let i = 0; i < nodes.length - 1; i++) {
        const midY = (nodes[i].y + nodes[i + 1].y) / 2;
        const mat = typeof matFn === 'function' ? matFn(midY, i) : matFn;
        const cx = (centers[i][0] + centers[i + 1][0]) / 2, cyy = (centers[i][1] + centers[i + 1][1]) / 2, cz = (centers[i][2] + centers[i + 1][2]) / 2;
        for (let j = 0; j < radial; j++) {
          const j2 = (j + 1) % radial;
          addQuad(rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j], mat, part, (px, py, pz) => [px - cx, py - cyy, pz - cz]);
        }
      }
      if (opt && opt.capStart) {
        const c0 = vert(centers[0]), t0 = tangents[0], mat0 = typeof matFn === 'function' ? matFn(nodes[0].y, 0) : matFn;
        for (let j = 0; j < radial; j++) addFaceIdx(c0, rings[0][j], rings[0][(j + 1) % radial], mat0, part, [-t0[0], -t0[1], -t0[2]]);
      }
      if (opt && opt.capEnd) {
        const last = nodes.length - 1, c1 = vert(centers[last]), t1 = tangents[last], mat1 = typeof matFn === 'function' ? matFn(nodes[last].y, last - 1) : matFn;
        const r1 = rings[rings.length - 1];
        for (let j = 0; j < radial; j++) addFaceIdx(c1, r1[j], r1[(j + 1) % radial], mat1, part, [t1[0], t1[1], t1[2]]);
      }
    }

    function addLoft(sections, lonN, matFn, part) {
      const rows = sections.map((s) => {
        const row = [];
        for (let j = 0; j < lonN; j++) {
          const a = (2 * Math.PI * j) / lonN;
          row.push(vert([(s.x || 0) + s.rx * Math.cos(a), s.y, (s.z || 0) + s.rz * Math.sin(a)]));
        }
        return row;
      });
      for (let i = 0; i < sections.length - 1; i++) {
        for (let j = 0; j < lonN; j++) {
          const j2 = (j + 1) % lonN, ym = (sections[i].y + sections[i + 1].y) / 2, am = (2 * Math.PI * (j + 0.5)) / lonN;
          const mat = typeof matFn === 'function' ? matFn(ym, am) : matFn;
          addQuad(rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j], mat, part, (cx, cy, cz) => [cx, 0, cz]);
        }
      }
      return rows;
    }

    function addRingCap(row, y, up, mat, part) {
      const c0 = vert([0, y, 0]);
      for (let j = 0; j < row.length; j++) addFaceIdx(c0, row[j], row[(j + 1) % row.length], mat, part, [V[row[j]][0], up ? 1 : -1, V[row[j]][2]]);
    }

    const CFG = {
      'iron-man':      { armX: 1.10, armR: 1.10, legX: 1.06, legR: 1.09, hand: [0.050, 0.094, 0.046], thumb: [0.024, 0.045, 0.026], footS: 1.08, bulk: [1.13, 1.08], neckR: 1.08 },
      'black-panther': { armX: 1.00, armR: 1.02, legX: 1.00, legR: 1.02, hand: [0.046, 0.090, 0.038], thumb: [0.022, 0.043, 0.024], footS: 1.02, bulk: null, neckR: 1.00 },
      'flash':         { armX: 1.00, armR: 1.00, legX: 1.00, legR: 1.00, hand: [0.044, 0.088, 0.036], thumb: [0.021, 0.041, 0.023], footS: 1.00, bulk: null, neckR: 1.00 },
      'reverse-flash': { armX: 1.00, armR: 1.00, legX: 1.00, legR: 1.00, hand: [0.044, 0.088, 0.036], thumb: [0.021, 0.041, 0.023], footS: 1.00, bulk: null, neckR: 1.00 },
      'doctor-doom':   { armX: 1.10, armR: 1.10, legX: 1.07, legR: 1.09, hand: [0.050, 0.092, 0.044], thumb: [0.024, 0.044, 0.026], footS: 1.06, bulk: [1.10, 1.06], neckR: 0.96 }
    }[id];
    const HEAD = {
      'iron-man':      { c: [0, 1.660, 0],     rx: 0.140, ry: 0.176, rz: 0.160, jaw: 0.22 },
      'black-panther': { c: [0, 1.654, 0],     rx: 0.130, ry: 0.170, rz: 0.152, jaw: 0.16 },
      'flash':         { c: [0, 1.654, 0],     rx: 0.131, ry: 0.172, rz: 0.154, jaw: 0.20 },
      'reverse-flash': { c: [0, 1.654, 0],     rx: 0.131, ry: 0.172, rz: 0.154, jaw: 0.20 },
      'doctor-doom':   { c: [0, 1.652, 0.004], rx: 0.132, ry: 0.172, rz: 0.156, jaw: 0.14 }
    }[id];

    // Body profile: y, half-width (x), half-depth (z). Bulkier chest for armor.
    const BASE_BODY = [
      { y: 0.800, rx: 0.186, rz: 0.122 }, { y: 0.850, rx: 0.190, rz: 0.125 }, { y: 0.900, rx: 0.178, rz: 0.118 },
      { y: 0.950, rx: 0.170, rz: 0.113 }, { y: 1.010, rx: 0.176, rz: 0.118 }, { y: 1.070, rx: 0.191, rz: 0.127 },
      { y: 1.130, rx: 0.211, rz: 0.137 }, { y: 1.160, rx: 0.222, rz: 0.142 }, { y: 1.190, rx: 0.231, rz: 0.146 },
      { y: 1.220, rx: 0.241, rz: 0.150 }, { y: 1.250, rx: 0.250, rz: 0.154 }, { y: 1.280, rx: 0.257, rz: 0.156 },
      { y: 1.310, rx: 0.261, rz: 0.157 }, { y: 1.335, rx: 0.259, rz: 0.153 }, { y: 1.355, rx: 0.255, rz: 0.149 },
      { y: 1.372, rx: 0.246, rz: 0.142 }, { y: 1.388, rx: 0.231, rz: 0.131 }, { y: 1.404, rx: 0.207, rz: 0.119 },
      { y: 1.422, rx: 0.171, rz: 0.104 }, { y: 1.442, rx: 0.124, rz: 0.090 }, { y: 1.458, rx: 0.092, rz: 0.078 }
    ];
    const BULK = CFG.bulk;
    const BODY = BASE_BODY.map((s) => {
      if (!BULK) return { y: s.y, rx: s.rx, rz: s.rz };
      const t = Math.max(0, Math.min(1, (s.y - 0.86) / 0.38));
      const low = 1.04;
      return { y: s.y, rx: s.rx * (low + (BULK[0] - low) * t), rz: s.rz * (low + (BULK[1] - low) * t) };
    });
    function bodyAt(y) {
      if (y <= BODY[0].y) return BODY[0];
      for (let i = 0; i < BODY.length - 1; i++) {
        const a = BODY[i], b = BODY[i + 1];
        if (y >= a.y && y <= b.y) {
          const t = (y - a.y) / (b.y - a.y || 1);
          return { rx: a.rx + (b.rx - a.rx) * t, rz: a.rz + (b.rz - a.rz) * t };
        }
      }
      return BODY[BODY.length - 1];
    }
    function bodyZ(x, y, front, pad) {
      const s = bodyAt(y), k = Math.max(0, 1 - Math.pow(x / s.rx, 2));
      return (front ? 1 : -1) * (s.rz * Math.sqrt(k) + (pad || 0));
    }

    const ARM0 = [
      { x: 0.264, y: 1.360, z: 0.000, r: 0.072 }, { x: 0.288, y: 1.337, z: 0.000, r: 0.084 },
      { x: 0.316, y: 1.305, z: 0.000, r: 0.084 }, { x: 0.338, y: 1.270, z: 0.000, r: 0.077 },
      { x: 0.354, y: 1.232, z: 0.002, r: 0.077 }, { x: 0.368, y: 1.170, z: 0.005, r: 0.076 },
      { x: 0.382, y: 1.110, z: 0.009, r: 0.072 }, { x: 0.392, y: 1.070, z: 0.013, r: 0.063 },
      { x: 0.404, y: 1.012, z: 0.021, r: 0.075 }, { x: 0.418, y: 0.955, z: 0.031, r: 0.071 },
      { x: 0.432, y: 0.900, z: 0.042, r: 0.064 }, { x: 0.443, y: 0.850, z: 0.053, r: 0.056 },
      { x: 0.453, y: 0.815, z: 0.062, r: 0.051 }
    ];
    const LEG0 = [
      { x: 0.096, y: 0.830, z: 0.000, r: 0.108 }, { x: 0.102, y: 0.760, z: 0.003, r: 0.108 },
      { x: 0.108, y: 0.680, z: 0.008, r: 0.102 }, { x: 0.113, y: 0.600, z: 0.012, r: 0.092 },
      { x: 0.117, y: 0.530, z: 0.014, r: 0.082 }, { x: 0.120, y: 0.465, z: 0.015, r: 0.073 },
      { x: 0.122, y: 0.420, z: 0.015, r: 0.067 }, { x: 0.125, y: 0.370, z: 0.011, r: 0.068 },
      { x: 0.128, y: 0.325, z: 0.007, r: 0.070 }, { x: 0.131, y: 0.280, z: 0.004, r: 0.068 },
      { x: 0.132, y: 0.235, z: 0.002, r: 0.064 }, { x: 0.133, y: 0.190, z: 0.001, r: 0.060 },
      { x: 0.134, y: 0.150, z: 0.000, r: 0.057 }, { x: 0.134, y: 0.110, z: 0.000, r: 0.054 },
      { x: 0.135, y: 0.070, z: 0.000, r: 0.054 }
    ];
    const armNodes = ARM0.map((n) => ({ x: n.x * CFG.armX, y: n.y, z: n.z, r: n.r * CFG.armR }));
    const legNodes = LEG0.map((n) => ({ x: n.x * CFG.legX, y: n.y, z: n.z, r: n.r * CFG.legR }));
    // Doctor Doom's tunic covers the hips, so slim the hidden top of each leg.
    if (id === 'doctor-doom') { for (const n of legNodes) { if (n.y > 0.80) { n.r *= 0.82; n.x *= 0.95; } else if (n.y > 0.70) { n.r *= 0.90; } else if (n.y > 0.60) { n.r *= 0.96; } } }
    const HX = 0.468 * CFG.armX, HY = 0.765, HZ = 0.072;

    const headPart = id === 'iron-man' ? 'helmet' : (id === 'flash' || id === 'reverse-flash') ? 'cowl' : 'mask';
    const suitPart = (id === 'iron-man' || id === 'doctor-doom') ? 'armor' : 'suit';
    // Suit variant switches (see SUITS above).
    const S = suit || '';
    const isMk42 = id === 'iron-man' && S === 'mk42';
    const isMk50 = id === 'iron-man' && S === 'mk50';
    const isWar = id === 'iron-man' && S === 'war-machine';
    const isUpgraded = id === 'black-panther' && S === 'upgraded';
    const isKill = id === 'black-panther' && S === 'killmonger';
    const isNew52 = id === 'reverse-flash' && S === 'new52';
    const torsoMat = id === 'iron-man' ? 'red' : id === 'black-panther' ? (isKill ? 'purple' : 'black') : id === 'flash' ? 'red' : id === 'reverse-flash' ? 'yellow' : 'metal';
    const beltMat = id === 'iron-man' ? 'gold' : id === 'black-panther' ? (isKill ? 'black' : 'purple') : id === 'flash' ? 'gold' : id === 'reverse-flash' ? 'red' : 'brass';

    // ---- Torso, belt and neck ----
    const torsoRows = addLoft(BODY, 52, () => torsoMat, suitPart);
    addRingCap(torsoRows[0], BODY[0].y, false, torsoMat, suitPart);
    addRingCap(torsoRows[torsoRows.length - 1], BODY[BODY.length - 1].y, true, torsoMat, suitPart);
    addLoft([
      { y: 0.842, rx: bodyAt(0.842).rx + 0.002, rz: bodyAt(0.842).rz + 0.002 },
      { y: 0.848, rx: bodyAt(0.848).rx + 0.012, rz: bodyAt(0.848).rz + 0.012 },
      { y: 0.874, rx: bodyAt(0.874).rx + 0.012, rz: bodyAt(0.874).rz + 0.012 },
      { y: 0.902, rx: bodyAt(0.902).rx + 0.012, rz: bodyAt(0.902).rz + 0.012 },
      { y: 0.908, rx: bodyAt(0.908).rx + 0.002, rz: bodyAt(0.908).rz + 0.002 }
    ], 36, () => beltMat, suitPart);
    addTube([
      { x: 0, y: 1.43, z: 0, r: 0.086 * CFG.neckR }, { x: 0, y: 1.50, z: 0, r: 0.078 * CFG.neckR }, { x: 0, y: 1.57, z: 0, r: 0.072 * CFG.neckR }
    ], 20, torsoMat, suitPart, {});

    // ---- Head (colours chosen by character) ----
    const HC = HEAD.c, HRX = HEAD.rx, HRY = HEAD.ry, HRZ = HEAD.rz;
    // Iron Man helmet rows, from the chin up to the crown. Each row has a half
    // width, a half depth and a small shift back, so the jaw tapers and the back
    // of the helmet has a full dome.
    const HELM = [
      { y: 1.492, rx: 0.058, rz: 0.064, zc: 0.016 },
      { y: 1.508, rx: 0.078, rz: 0.088, zc: 0.012 },
      { y: 1.530, rx: 0.095, rz: 0.110, zc: 0.008 },
      { y: 1.558, rx: 0.109, rz: 0.128, zc: 0.004 },
      { y: 1.595, rx: 0.124, rz: 0.142, zc: 0.000 },
      { y: 1.635, rx: 0.135, rz: 0.152, zc: -0.004 },
      { y: 1.675, rx: 0.141, rz: 0.155, zc: -0.007 },
      { y: 1.712, rx: 0.140, rz: 0.152, zc: -0.010 },
      { y: 1.745, rx: 0.133, rz: 0.144, zc: -0.012 },
      { y: 1.778, rx: 0.119, rz: 0.130, zc: -0.014 },
      { y: 1.806, rx: 0.098, rz: 0.108, zc: -0.015 },
      { y: 1.828, rx: 0.076, rz: 0.088, zc: -0.016 },
      { y: 1.841, rx: 0.048, rz: 0.058, zc: -0.016 },
      { y: 1.848, rx: 0.022, rz: 0.030, zc: -0.016 }
    ];
    const HELM_P = 2.5;
    function helmAt(y) {
      if (y <= HELM[0].y) return HELM[0];
      for (let i = 0; i < HELM.length - 1; i++) {
        const a = HELM[i], b = HELM[i + 1];
        if (y >= a.y && y <= b.y) {
          const t = (y - a.y) / (b.y - a.y);
          return { y: y, rx: a.rx + (b.rx - a.rx) * t, rz: a.rz + (b.rz - a.rz) * t, zc: a.zc + (b.zc - a.zc) * t };
        }
      }
      return HELM[HELM.length - 1];
    }
    // A point on the helmet shell. The cross-section is a squarer ellipse, which
    // gives flat cheek planes and crisp corners instead of a round egg.
    function helmPt(a, y, grow) {
      const s = helmAt(y), ca = Math.cos(a), sa = Math.sin(a), g = grow || 0;
      const sx = (ca < 0 ? -1 : 1) * Math.pow(Math.abs(ca), 2 / HELM_P);
      const sz = (sa < 0 ? -1 : 1) * Math.pow(Math.abs(sa), 2 / HELM_P);
      // The back is a little flatter than a ball and the front is slightly flat.
      const fz = sa > 0 ? sz * (1 - 0.035 * sz * sz * sz) : -Math.pow(-sz, 0.82);
      return [(s.rx + g) * sx, y, s.zc + (s.rz + g) * fz];
    }
    function helmZ(x, y, pad) {
      const s = helmAt(y), q = Math.min(0.985, Math.abs(x) / s.rx);
      const sz = Math.pow(1 - Math.pow(q, HELM_P), 1 / HELM_P);
      return s.zc + (s.rz + (pad || 0)) * sz * (1 - 0.035 * sz * sz * sz);
    }
    function helmZBack(x, y, pad) {
      const s = helmAt(y), q = Math.min(0.985, Math.abs(x) / s.rx);
      const sz = Math.pow(1 - Math.pow(q, HELM_P), 1 / HELM_P);
      return s.zc - (s.rz + (pad || 0)) * Math.pow(sz, 0.82);
    }
    function headZ(x, y, pad) {
      if (id === 'iron-man') return helmZ(x, y, pad);
      const k = Math.max(0.02, 1 - Math.pow(x / HRX, 2) - Math.pow((y - HC[1]) / HRY, 2));
      return HC[2] + HRZ * Math.sqrt(k) + (pad || 0);
    }
    let headMatFn = () => 'black';
    // Iron Man's gold face plate is a separate curved patch below, so the helmet itself is all red.
    if (id === 'iron-man') headMatFn = () => 'red';
    else if (id === 'black-panther') headMatFn = () => 'black';
    else if (id === 'flash') headMatFn = () => 'red';
    else if (id === 'reverse-flash') headMatFn = () => 'yellow';
    else if (id === 'doctor-doom') headMatFn = () => 'mask';
    if (id === 'iron-man') {
      // Red neck guard under the helmet, so the jaw has something to sit on.
      addLoft([
        { y: 1.432, rx: 0.108, rz: 0.100, z: -0.004 },
        { y: 1.470, rx: 0.102, rz: 0.098, z: -0.006 },
        { y: 1.510, rx: 0.094, rz: 0.092, z: -0.008 },
        { y: 1.545, rx: 0.086, rz: 0.086, z: -0.010 }
      ], 30, () => 'red', headPart);
      // Helmet shell: rings of the squarer cross-section, capped at chin and crown.
      const HN = 60, rows = HELM.map((s) => {
        const row = [];
        for (let j = 0; j < HN; j++) row.push(vert(helmPt((2 * Math.PI * j) / HN, s.y, 0)));
        return row;
      });
      for (let i = 0; i < rows.length - 1; i++) {
        const ym = (HELM[i].y + HELM[i + 1].y) / 2, sm = helmAt(ym);
        for (let j = 0; j < HN; j++) {
          const j2 = (j + 1) % HN;
          addQuad(rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j], headMatFn(0, ym, 0), headPart, (px, py, pz) => [px, (py - 1.655) * 0.45, pz - sm.zc]);
        }
      }
      const hBotI = vert([0, HELM[0].y, HELM[0].zc]), topS = HELM[HELM.length - 1], hTopI = vert([0, topS.y, topS.zc]);
      const topRow = rows[rows.length - 1];
      for (let j = 0; j < HN; j++) {
        const j2 = (j + 1) % HN;
        addFaceIdx(hBotI, rows[0][j], rows[0][j2], 'red', headPart, [V[rows[0][j]][0], -1, V[rows[0][j]][2] - HELM[0].zc]);
        addFaceIdx(hTopI, topRow[j2], topRow[j], 'red', headPart, [V[topRow[j]][0], 1, V[topRow[j]][2] - topS.zc]);
      }
    } else {
      const HLON = 48, HLAT = 22, headRows = [], latMin = (-74 * Math.PI) / 180, latMax = (87 * Math.PI) / 180;
      for (let i = 0; i <= HLAT; i++) {
        const lat = latMin + ((latMax - latMin) * i) / HLAT, cl = Math.cos(lat), sl = Math.sin(lat);
        const tj = Math.max(0, (-lat - 0.22) / 1.05);
        const rrx = HRX * cl * (1 - HEAD.jaw * tj * tj), rrz = HRZ * cl * (1 - 0.06 * tj * tj), row = [];
        for (let j = 0; j < HLON; j++) {
          const a = (2 * Math.PI * j) / HLON;
          row.push(vert([rrx * Math.cos(a), HC[1] + HRY * sl, HC[2] + rrz * Math.sin(a)]));
        }
        headRows.push(row);
      }
      for (let i = 0; i < headRows.length - 1; i++) {
        for (let j = 0; j < HLON; j++) {
          const j2 = (j + 1) % HLON, a = headRows[i][j], b = headRows[i][j2], c = headRows[i + 1][j2], d = headRows[i + 1][j];
          const cx = (V[a][0] + V[b][0] + V[c][0] + V[d][0]) / 4, cy = (V[a][1] + V[b][1] + V[c][1] + V[d][1]) / 4, cz = (V[a][2] + V[b][2] + V[c][2] + V[d][2]) / 4;
          addQuad(a, b, c, d, headMatFn(cx, cy, cz), headPart, (px, py, pz) => [px, (py - HC[1]) * 0.6, pz - HC[2]]);
        }
      }
      const hBot = vert([0, HC[1] - HRY, HC[2]]), hTop = vert([0, HC[1] + HRY, HC[2]]);
      const capMat = id === 'doctor-doom' ? 'mask' : id === 'black-panther' ? 'black' : id === 'flash' ? 'red' : 'yellow';
      for (let j = 0; j < HLON; j++) {
        const j2 = (j + 1) % HLON;
        addFaceIdx(hBot, headRows[0][j], headRows[0][j2], capMat, headPart, [V[headRows[0][j]][0], -1, V[headRows[0][j]][2]]);
        addFaceIdx(hTop, headRows[headRows.length - 1][j2], headRows[headRows.length - 1][j], capMat, headPart, [V[headRows[headRows.length - 1][j]][0], 1, V[headRows[headRows.length - 1][j]][2]]);
      }
    }

    // Iron Man: sharp gold face plate with a brow peak, cheek points and a
    // squared chin, framed by a dark bevel band.
    if (id === 'iron-man') {
      const MN = 56, fcy = 1.636;
      function facePt(t, k) {
        const ct = Math.cos(t), st = Math.sin(t);
        const uy = (st < 0 ? -1 : 1) * Math.pow(Math.abs(st), 0.72);
        const ux = (ct < 0 ? -1 : 1) * Math.pow(Math.abs(ct), 0.72);
        const hw = 0.101 * (1 - 0.36 * Math.pow(Math.max(0, -uy), 1.6));
        const x = ux * hw * k;
        let y = fcy + (uy > 0 ? 0.114 : 0.126) * uy * k;
        if (uy > 0) y += 0.014 * Math.pow(uy, 3) * Math.exp(-(x / 0.042) * (x / 0.042));
        return [x, y];
      }
      const fRef = (qx, qy, qz) => [qx * 0.9, (qy - 1.655) * 0.5, qz + 0.006];
      const ring = (k, pad) => {
        const row = [];
        for (let j = 0; j < MN; j++) {
          const p = facePt((2 * Math.PI * j) / MN, k);
          row.push(vert([p[0], p[1], helmZ(p[0], p[1], pad)]));
        }
        return row;
      };
      const cIdx = vert([0, fcy, helmZ(0, fcy, 0.0065)]);
      let prev = null;
      for (const k of [0.16, 0.32, 0.48, 0.63, 0.77, 0.88, 0.94]) {
        const row = ring(k, 0.0065);
        for (let j = 0; j < MN; j++) {
          const j2 = (j + 1) % MN;
          if (!prev) addFaceIdx(cIdx, row[j], row[j2], 'gold', headPart, fRef(0, fcy, 0.16), 0.03);
          else addQuad(prev[j], prev[j2], row[j2], row[j], 'gold', headPart, fRef, 0.03);
          faces[faces.length - 1].nc = true;
          if (prev) faces[faces.length - 2].nc = true;
        }
        prev = row;
      }
      // Dark bevel band around the gold plate; the red shell shows again beyond it.
      const outer = ring(1.02, 0.0045);
      for (let j = 0; j < MN; j++) {
        const j2 = (j + 1) % MN;
        addQuad(prev[j], prev[j2], outer[j2], outer[j], 'dark', headPart, fRef, 0.028);
        faces[faces.length - 1].nc = true;
        faces[faces.length - 2].nc = true;
      }
      // Dark seam line on the outer edge of the bevel.
      const edgePts = [];
      for (let j = 0; j < MN; j++) {
        const p = facePt((2 * Math.PI * j) / MN, 1.03);
        edgePts.push([p[0], p[1], helmZ(p[0], p[1], 0.006)]);
      }
      addLine(edgePts, (p) => fRef(p[0], p[1], p[2]), 'faceEdge', headPart, { closed: true });
    }

    // ---- Small helpers for details, rings and chest marks ----
    function addFrontFan(poly, mat, part) {
      let cx = 0, cy = 0, cz = 0;
      for (const p of poly) { cx += p[0]; cy += p[1]; cz += p[2]; }
      cx /= poly.length; cy /= poly.length; cz /= poly.length;
      const ci = vert([cx, cy, cz + 0.001]);
      const idx = poly.map(vert);
      for (let i = 0; i < idx.length; i++) addFaceIdx(ci, idx[i], idx[(i + 1) % idx.length], mat, part, [0, 0, 1], 0.05);
    }
    function plateDisc(cx, cy, rx, ry, z, mat, part, N) {
      const n = N || 20, pts = [];
      for (let j = 0; j < n; j++) { const a = (2 * Math.PI * j) / n; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a), z]); }
      addFrontFan(pts, mat, part);
    }
    function ovalFront(side, cx, cy, hw, h, tilt, pad, power, N) {
      const n = N || 14, pw = power || 0.62, pts = [];
      for (let i = 0; i <= n; i++) { const t = -1 + (2 * i) / n, x = cx + t * hw; pts.push([x, cy + h * Math.pow(Math.max(0, 1 - t * t), pw) + tilt * t * side, 0]); }
      for (let i = n - 1; i >= 1; i--) { const t = -1 + (2 * i) / n, x = cx + t * hw; pts.push([x, cy - h * Math.pow(Math.max(0, 1 - t * t), pw) + tilt * t * side, 0]); }
      return pts.map((p) => [p[0], p[1], headZ(p[0], p[1], pad)]);
    }
    function headLine(pts, style) {
      addLine(pts.map((p) => [p[0], p[1], headZ(p[0], p[1], 0.004)]), (p) => [p[0] / (HRX * HRX), (p[1] - HC[1]) / (HRY * HRY), (p[2] - HC[2]) / (HRZ * HRZ)], style, headPart, {});
    }
    function headDisc(x, y, r, mat, part, pad) {
      const pts = [], n = 10;
      for (let j = 0; j < n; j++) { const a = (2 * Math.PI * j) / n, px = x + r * Math.cos(a), py = y + r * Math.sin(a); pts.push([px, py, headZ(px, py, pad)]); }
      addFrontFan(pts, mat, part);
    }
    function addTorus(cx, cy, cz, R, r, mat, part, segM, segm) {
      const rows = [];
      for (let i = 0; i < segM; i++) {
        const a = (2 * Math.PI * i) / segM, ca = Math.cos(a), sa = Math.sin(a), row = [];
        for (let j = 0; j < segm; j++) { const b = (2 * Math.PI * j) / segm, cb = Math.cos(b), sb = Math.sin(b); row.push(vert([cx + (R + r * cb) * ca, cy + (R + r * cb) * sa, cz + r * sb])); }
        rows.push(row);
      }
      for (let i = 0; i < segM; i++) {
        const i2 = (i + 1) % segM;
        for (let j = 0; j < segm; j++) { const j2 = (j + 1) % segm; addQuad(rows[i][j], rows[i][j2], rows[i2][j2], rows[i2][j], mat, part, (px, py, pz) => [px - cx, py - cy, pz - cz]); }
      }
    }
    function addPrismPoly(pts2, mapPt, thick, mat, part) {
      let cu = 0, cv = 0; pts2.forEach((p) => { cu += p[0]; cv += p[1]; }); cu /= pts2.length; cv /= pts2.length;
      const f3 = pts2.map((p) => mapPt(p[0], p[1], thick / 2)), b3 = pts2.map((p) => mapPt(p[0], p[1], -thick / 2));
      const fIdx = f3.map(vert), bIdx = b3.map(vert), fc = vert(mapPt(cu, cv, thick / 2)), bc = vert(mapPt(cu, cv, -thick / 2)), c3 = mapPt(cu, cv, 0);
      for (let i = 0; i < pts2.length; i++) {
        const j = (i + 1) % pts2.length;
        addFaceIdx(fc, fIdx[i], fIdx[j], mat, part, [0, 0, 1]);
        addFaceIdx(bc, bIdx[i], bIdx[j], mat, part, [0, 0, -1]);
        const m3 = [(f3[i][0] + f3[j][0] + b3[i][0] + b3[j][0]) / 4, (f3[i][1] + f3[j][1] + b3[i][1] + b3[j][1]) / 4, (f3[i][2] + f3[j][2] + b3[i][2] + b3[j][2]) / 4];
        addQuad(fIdx[i], fIdx[j], bIdx[j], bIdx[i], mat, part, [m3[0] - c3[0], m3[1] - c3[1], m3[2] - c3[2]]);
      }
    }
    function addEarBolt(s, rev, mat) {
      const raw = [[0, 0.012], [0.044, 0.032], [0.030, 0.042], [0.072, 0.062], [0.028, 0.062], [0.018, 0.044], [0.0, 0.036]];
      const bx = s * 0.120, by = 1.664, bz = -0.038;
      const mapPt = rev
        ? (u, v, off) => [bx + s * u * 0.92, by + v * 1.08 - u * 0.34, bz - u * 1.15 + off]
        : (u, v, off) => [bx + s * u * 1.15, by + v * 1.10, bz + off];
      addPrismPoly(raw, mapPt, 0.018, mat, 'cowl');
    }
    function nodeAt(nodes, y) {
      if (y >= nodes[0].y) return nodes[0];
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = nodes[i], b = nodes[i + 1];
        if (y <= a.y && y >= b.y) {
          const t = (a.y - y) / (a.y - b.y || 1);
          return { x: a.x + (b.x - a.x) * t, y: y, z: a.z + (b.z - a.z) * t, r: a.r + (b.r - a.r) * t };
        }
      }
      return nodes[nodes.length - 1];
    }
    function sideLimb(nodes, s) { return nodes.map((n) => ({ x: s * n.x, y: n.y, z: n.z, r: n.r })); }
    function limbRing(nodes, y, side, style, part, grow, n) {
      const q = nodeAt(nodes, y), r = q.r * (grow || 1.006), N = n || 18, pts = [], normals = [];
      for (let j = 0; j < N; j++) {
        const a = (2 * Math.PI * j) / N, c = Math.cos(a), s = Math.sin(a);
        pts.push([side * q.x + r * c, y, q.z + r * s]);
        normals.push([c, 0, s]);
      }
      addLine(pts, normals, style, part, { closed: true });
    }
    function limbStripe(nodes, side, ang, y0, y1, style, part, steps) {
      const pts = [], normals = [], N = steps || 10, c = Math.cos(ang), s = Math.sin(ang);
      for (let i = 0; i <= N; i++) {
        const y = y0 + ((y1 - y0) * i) / N, q = nodeAt(nodes, y), r = q.r * 1.007;
        pts.push([side * q.x + r * c, y, q.z + r * s]);
        normals.push([c, 0, s]);
      }
      addLine(pts, normals, style, part, {});
    }
    function torsoLine(xy, front, style, part, pad) {
      const pts = xy.map((p) => [p[0], p[1], bodyZ(p[0], p[1], front, pad || 0.004)]);
      addLine(pts, (p) => { const s = bodyAt(p[1]); return [p[0] / (s.rx * s.rx), 0, p[2] / (s.rz * s.rz)]; }, style, part, {});
    }
    function torsoRing(y, grow, style, part) {
      const s = bodyAt(y), N = 36, pts = [], normals = [];
      for (let j = 0; j < N; j++) { const a = (2 * Math.PI * j) / N; pts.push([(s.rx + grow) * Math.cos(a), y, (s.rz + grow) * Math.sin(a)]); normals.push([Math.cos(a), 0, Math.sin(a)]); }
      addLine(pts, normals, style, part, { closed: true });
    }
    function chestDisc(cy, R, mat, pad, part, rings) {
      const N = 28, center = vert([0, cy, bodyZ(0, cy, true, pad)]);
      let prev = null;
      for (let k = 1; k <= rings; k++) {
        const rr = (R * k) / rings, row = [];
        for (let j = 0; j < N; j++) { const a = (2 * Math.PI * j) / N, x = rr * Math.cos(a), y = cy + rr * Math.sin(a); row.push(vert([x, y, bodyZ(x, y, true, pad)])); }
        for (let j = 0; j < N; j++) {
          const j2 = (j + 1) % N;
          if (!prev) addFaceIdx(center, row[j], row[j2], mat, part, [0, 0, 1], 0.05);
          else addQuad(prev[j], prev[j2], row[j2], row[j], mat, part, [0, 0, 1], 0.05);
        }
        prev = row;
      }
    }
    function chestFan(pts2, mat, pad, part) {
      let gx = 0, gy = 0; pts2.forEach((p) => { gx += p[0]; gy += p[1]; }); gx /= pts2.length; gy /= pts2.length;
      const ci = vert([gx, gy, bodyZ(gx, gy, true, pad + 0.010)]);
      const idx = pts2.map((p) => vert([p[0], p[1], bodyZ(p[0], p[1], true, pad)]));
      for (let i = 0; i < idx.length; i++) addFaceIdx(ci, idx[i], idx[(i + 1) % idx.length], mat, part, [0, 0, 1], 0.05);
    }
    // A raised plate on the chest or back. It sits just above the body shell, so
    // its edge catches the light like a real armour plate.
    function torsoPatch(pts2, mat, pad, part, front, bias) {
      let gx = 0, gy = 0; pts2.forEach((p) => { gx += p[0]; gy += p[1]; }); gx /= pts2.length; gy /= pts2.length;
      const ci = vert([gx, gy, bodyZ(gx, gy, front, pad + 0.003)]);
      const idx = pts2.map((p) => vert([p[0], p[1], bodyZ(p[0], p[1], front, pad)]));
      const ref = [0, 0, front ? 1 : -1];
      for (let i = 0; i < idx.length; i++) {
        addFaceIdx(ci, idx[i], idx[(i + 1) % idx.length], mat, part, ref, bias == null ? 0.02 : bias);
        faces[faces.length - 1].nc = true;
      }
    }
    // A curved panel that hugs one side of the torso, from y0 to y1.
    function torsoFlank(side, ys, halfAng, mat, pad, part) {
      const N = 9, rows = ys.map((y) => {
        const s = bodyAt(y), row = [], a0 = side > 0 ? 0 : Math.PI;
        for (let j = 0; j < N; j++) {
          const a = a0 + (-1 + (2 * j) / (N - 1)) * halfAng;
          row.push(vert([(s.rx + pad) * Math.cos(a), y, (s.rz + pad) * Math.sin(a)]));
        }
        return row;
      });
      for (let i = 0; i < rows.length - 1; i++) {
        for (let j = 0; j < N - 1; j++) {
          addQuad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j], mat, part, (cx, cy, cz) => [cx, 0, cz], 0.02);
          faces[faces.length - 1].nc = true;
          faces[faces.length - 2].nc = true;
        }
      }
    }
    // Helpers for the Iron Man helmet: a flat patch, a front seam and a back seam.
    function helmFan(pts2, mat, part, pad, bias) {
      let gx = 0, gy = 0; pts2.forEach((p) => { gx += p[0]; gy += p[1]; }); gx /= pts2.length; gy /= pts2.length;
      const ci = vert([gx, gy, helmZ(gx, gy, pad + 0.002)]);
      const idx = pts2.map((p) => vert([p[0], p[1], helmZ(p[0], p[1], pad)]));
      for (let i = 0; i < idx.length; i++) addFaceIdx(ci, idx[i], idx[(i + 1) % idx.length], mat, part, [0, 0, 1], bias == null ? 0.05 : bias);
    }
    function helmLine(pts2, style, pad) {
      addLine(pts2.map((p) => [p[0], p[1], helmZ(p[0], p[1], pad || 0.004)]), (p) => [p[0] * 0.6, (p[1] - 1.655) * 0.4, (p[2] + 0.006) * 1.6], style, headPart, {});
    }
    function helmBackLine(pts2, style, pad) {
      addLine(pts2.map((p) => [p[0], p[1], helmZBack(p[0], p[1], pad || 0.004)]), (p) => [p[0] * 0.6, (p[1] - 1.655) * 0.4, (p[2] + 0.006) * 1.6], style, headPart, {});
    }
    // A hand: palm, four fingers and a thumb (instead of a plain mitten shape).
    function addHand(s, mat, part) {
      const hr = CFG.hand[1] / 0.094, hx = HX, hy = HY, hz = HZ;
      addEllipsoid([s * hx, hy + 0.010, hz], [0.034 * hr, 0.052 * hr, 0.046 * hr], 10, 22, mat, part);
      for (let i = 0; i < 4; i++) {
        const fz = hz + (-0.034 + i * 0.0225) * hr;
        const len = (i === 0 || i === 3 ? 0.058 : 0.068) * hr;
        const r0 = 0.0125 * hr;
        addTube([
          { x: s * (hx - 0.006), y: hy - 0.030 * hr, z: fz, r: r0 },
          { x: s * (hx - 0.009), y: hy - 0.030 * hr - len * 0.55, z: fz + 0.007, r: r0 * 0.95 },
          { x: s * (hx - 0.018), y: hy - 0.030 * hr - len, z: fz + 0.020, r: r0 * 0.80 }
        ], 10, mat, part, { capEnd: true });
      }
      addTube([
        { x: s * (hx - 0.024), y: hy + 0.020, z: hz + 0.030 * hr, r: 0.016 * hr },
        { x: s * (hx - 0.032), y: hy - 0.012 * hr, z: hz + 0.050 * hr, r: 0.014 * hr },
        { x: s * (hx - 0.036), y: hy - 0.040 * hr, z: hz + 0.058 * hr, r: 0.011 * hr }
      ], 10, mat, part, { capEnd: true });
    }
    // A shaped boot: heel, arch, flat sole and a tapered toe (instead of an egg).
    function addBoot(s, mat, part) {
      const cx = s * 0.136 * CFG.legX, k = CFG.footS;
      const secs = [
        { z: -0.078, hw: 0.034, yc: 0.062, hh: 0.050 },
        { z: -0.052, hw: 0.056, yc: 0.055, hh: 0.058 },
        { z: 0.000, hw: 0.067, yc: 0.050, hh: 0.057 },
        { z: 0.055, hw: 0.072, yc: 0.042, hh: 0.048 },
        { z: 0.115, hw: 0.074, yc: 0.034, hh: 0.040 },
        { z: 0.165, hw: 0.068, yc: 0.028, hh: 0.032 },
        { z: 0.200, hw: 0.052, yc: 0.024, hh: 0.025 },
        { z: 0.222, hw: 0.024, yc: 0.021, hh: 0.014 }
      ];
      const N = 22, rows = secs.map((sec) => {
        const row = [];
        for (let j = 0; j < N; j++) {
          const a = (2 * Math.PI * j) / N, ca = Math.cos(a), sa = Math.sin(a);
          let y = sec.yc + sec.hh * (sa < 0 ? -Math.pow(-sa, 0.8) : sa);
          if (y < 0.007) y = 0.007;
          const x = cx + sec.hw * k * (ca < 0 ? -Math.pow(-ca, 0.85) : Math.pow(ca, 0.85));
          row.push(vert([x, y, sec.z * k]));
        }
        return row;
      });
      for (let i = 0; i < rows.length - 1; i++) {
        const zm = (secs[i].z + secs[i + 1].z) * 0.5, cy = (secs[i].yc + secs[i + 1].yc) * 0.5;
        for (let j = 0; j < N; j++) {
          const j2 = (j + 1) % N;
          addQuad(rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j], mat, part, (qx, qy, qz) => [qx - cx, (qy - cy) * 0.7, qz / k - zm]);
        }
      }
      for (const e of [0, rows.length - 1]) {
        const c0 = vert([cx, secs[e].yc, secs[e].z * k]);
        for (let j = 0; j < N; j++) addFaceIdx(c0, rows[e][j], rows[e][(j + 1) % N], mat, part, [0, 0, e === 0 ? -1 : 1]);
      }
    }

    // ---- Face and head details ----
    if (id === 'iron-man') {
      for (const s of [-1, 1]) {
        // Round gold ear disc with a dark centre.
        addTube([{ x: s * 0.126, y: 1.652, z: -0.006, r: 0.044 }, { x: s * 0.150, y: 1.652, z: -0.006, r: 0.040 }, { x: s * 0.164, y: 1.652, z: -0.006, r: 0.026 }], 24, 'gold', 'helmet', { capEnd: true });
        addTube([{ x: s * 0.163, y: 1.652, z: -0.006, r: 0.015 }, { x: s * 0.168, y: 1.652, z: -0.006, r: 0.010 }], 16, 'dark', 'helmet', { capEnd: true });
        // Slanted eye slits, narrow at the nose and sharp at the outer corner.
        helmFan([[s * 0.014, 1.657], [s * 0.091, 1.675], [s * 0.093, 1.690], [s * 0.020, 1.673]], 'dark', 'helmet', 0.012, 0.05);
        helmFan([[s * 0.022, 1.661], [s * 0.087, 1.678], [s * 0.088, 1.687], [s * 0.026, 1.670]], 'eye', 'helmet', 0.014, 0.055);
      }
      // Mouth slot.
      helmFan([[-0.033, 1.547], [-0.021, 1.553], [0.021, 1.553], [0.033, 1.547], [0.021, 1.541], [-0.021, 1.541]], 'dark', 'helmet', 0.012, 0.05);
      // Seams on the gold plate, from the mouth corners down to the chin.
      for (const s of [-1, 1]) {
        helmLine([[s * 0.036, 1.546], [s * 0.046, 1.527], [s * 0.032, 1.516]], 'faceEdge', 0.0085);
      }
      // Red helmet: brow seam, temple seams and the centre crest.
      headLine([[-0.078, 1.764], [-0.044, 1.786], [0, 1.795], [0.044, 1.786], [0.078, 1.764]], 'panel');
      headLine([[0, 1.795], [0, 1.832]], 'panel');
      for (const s of [-1, 1]) {
        headLine([[s * 0.108, 1.760], [s * 0.132, 1.692], [s * 0.126, 1.612], [s * 0.100, 1.550]], 'panel');
      }
      // Back of the helmet: centre crest and two side seams.
      helmBackLine([[0, 1.840], [0, 1.795], [0, 1.730], [0, 1.650], [0, 1.575], [0, 1.510]], 'panel');
      for (const s of [-1, 1]) {
        helmBackLine([[s * 0.060, 1.806], [s * 0.098, 1.735], [s * 0.106, 1.652], [s * 0.086, 1.572], [s * 0.050, 1.512]], 'panel');
      }
    } else if (id === 'black-panther') {
      for (const s of [-1, 1]) {
        // Panther ears on the sides of the crown, swept back.
        addTube([{ x: s * 0.098, y: 1.742, z: -0.006, r: 0.040 }, { x: s * 0.126, y: 1.800, z: -0.018, r: 0.027 }, { x: s * 0.140, y: 1.848, z: -0.030, r: 0.007 }], 12, 'black', 'mask', { capEnd: true });
        addFrontFan(ovalFront(s, s * 0.058, 1.670, 0.046, 0.026, 0.016, 0.010, 0.62, 16), 'lens', 'mask');
      }
      // Silver brow and cheek lines, like the film mask.
      headLine([[-0.096, 1.706], [-0.046, 1.720], [0, 1.702], [0.046, 1.720], [0.096, 1.706]], 'ridge');
      headLine([[0, 1.702], [0, 1.654]], 'ridge');
      for (const s of [-1, 1]) headLine([[s * 0.104, 1.662], [s * 0.086, 1.610], [s * 0.054, 1.574]], 'ridge');
    } else if (id === 'flash' || id === 'reverse-flash') {
      const rev = id === 'reverse-flash';
      for (const s of [-1, 1]) {
        addFrontFan(ovalFront(s, s * 0.058, 1.670, 0.049, 0.029, 0.014, 0.007, 0.62, 16), 'dark', 'cowl');
        addFrontFan(ovalFront(s, s * 0.058, 1.670, 0.044, 0.025, 0.014, 0.011, 0.62, 16), rev ? 'eye' : 'lens', 'cowl');
        addEarBolt(s, rev, 'gold');
      }
      // Nose bridge and seams give the cowl a face, not an egg.
      addEllipsoid([0, 1.640, 0.140], [0.020, 0.034, 0.024], 8, 16, rev ? 'yellow' : 'red', 'cowl');
      headLine([[-0.094, 1.704], [-0.046, 1.718], [0, 1.700], [0.046, 1.718], [0.094, 1.704]], 'panel');
      headLine([[0, 1.700], [0, 1.676]], 'panel');
      for (const s of [-1, 1]) headLine([[s * 0.106, 1.662], [s * 0.088, 1.606], [s * 0.060, 1.570], [s * 0.022, 1.550]], 'panel');
    } else if (id === 'doctor-doom') {
      for (const s of [-1, 1]) {
        addFrontFan(ovalFront(s, s * 0.052, 1.669, 0.035, 0.019, 0.010, 0.008, 0.62, 14), 'eye', 'mask');
        headLine([[s * 0.016, 1.702], [s * 0.062, 1.697], [s * 0.094, 1.680]], 'ridge');
        headLine([[s * 0.084, 1.632], [s * 0.072, 1.586], [s * 0.050, 1.552]], 'ridge');
      }
      for (let i = 0; i < 4; i++) addFrontFan(ovalFront(1, 0, 1.562 - i * 0.013, 0.050 - i * 0.007, 0.0046, 0, 0.009, 0.5, 14), 'eye', 'mask');
      headLine([[0, 1.712], [0, 1.664], [0, 1.600]], 'ridge');
      for (const s of [-1, 1]) {
        for (const q of [[0.098, 1.735], [0.115, 1.665], [0.104, 1.590], [0.070, 1.520]]) headDisc(s * q[0], q[1], 0.0075, 'brass', 'mask', 0.005);
      }
    }

    // ---- Chest pieces that sit on the surface ----
    if (id === 'iron-man') {
      chestDisc(1.258, 0.074, 'dark', 0.010, 'reactor', 2);
      chestDisc(1.258, 0.058, 'emit', 0.014, 'reactor', 2);
      chestDisc(1.258, 0.042, 'silver', 0.018, 'reactor', 1);
      chestDisc(1.258, 0.025, 'emitW', 0.022, 'reactor', 1);
    } else if (id === 'flash' || id === 'reverse-flash') {
      const rev = id === 'reverse-flash';
      // Flat emblem decal: a crisp white disc behind a gold (or red) bolt.
      if (!rev) {
        const disc = [];
        for (let j = 0; j <= 40; j++) { const a = (2 * Math.PI * j) / 40; disc.push([Math.cos(a) * 0.098, 1.262 + Math.sin(a) * 0.098]); }
        torsoLine(disc, true, 'emblemW', 'emblem', 0.009);
      }
      const bolt = [[0.018, 0.086], [-0.048, 0.006], [-0.012, 0.006], [-0.040, -0.086], [0.050, -0.006], [0.010, -0.006]];
      const sc = rev ? 1.25 : 1.02;
      const bpts = bolt.map((p) => [p[0] * sc, 1.262 + p[1] * sc]);
      torsoLine(bpts.concat([bpts[0]]), true, rev ? 'emblemR' : 'emblemG', 'emblem', 0.012);
    } else if (id === 'doctor-doom') {
      chestDisc(0.876, 0.042, 'brass', 0.020, 'armor', 1);
    }

    // ---- Armour plates that sit on the body shell ----
    if (id === 'iron-man') {
      // Gold flank panels under the arms.
      for (const sd of [-1, 1]) {
        torsoFlank(sd, [0.912, 0.955, 1.000, 1.050, 1.100, 1.145, 1.180], 0.50, 'gold', 0.004, 'armor');
      }
      // Raised chest plates (pecs) and six abdominal plates.
      for (const s of [-1, 1]) {
        torsoPatch([[s * 0.030, 1.392], [s * 0.095, 1.408], [s * 0.170, 1.392], [s * 0.205, 1.335], [s * 0.180, 1.285], [s * 0.095, 1.268], [s * 0.040, 1.282]], 'red', 0.009, 'armor', true);
        torsoPatch([[s * 0.030, 1.392], [s * 0.095, 1.408], [s * 0.170, 1.392], [s * 0.190, 1.335], [s * 0.165, 1.290], [s * 0.095, 1.276], [s * 0.045, 1.288]], 'red', 0.008, 'armor', false);
      }
      for (const ab of [[1.130, 1.188], [1.066, 1.122], [1.004, 1.058]]) {
        const ym = (ab[0] + ab[1]) / 2;
        for (const s of [-1, 1]) {
          torsoPatch([[s * 0.012, ab[0] + 0.006], [s * 0.046, ab[0] + 0.010], [s * 0.058, ym], [s * 0.046, ab[1] - 0.010], [s * 0.012, ab[1] - 0.006], [s * 0.008, ym]], 'red', 0.007, 'armor', true);
        }
      }
      // Gold collar ring around the base of the neck.
      addLoft([
        { y: 1.448, rx: bodyAt(1.448).rx + 0.003, rz: bodyAt(1.448).rz + 0.003 },
        { y: 1.458, rx: bodyAt(1.458).rx + 0.015, rz: bodyAt(1.458).rz + 0.014 },
        { y: 1.480, rx: 0.118, rz: 0.098 },
        { y: 1.494, rx: 0.106, rz: 0.090 }
      ], 30, () => 'gold', 'armor');
    } else if (id === 'doctor-doom') {
      // Raised steel chest and belly plates, like forged armour.
      for (const s of [-1, 1]) {
        torsoPatch([[s * 0.028, 1.398], [s * 0.095, 1.414], [s * 0.172, 1.396], [s * 0.200, 1.338], [s * 0.176, 1.286], [s * 0.095, 1.270], [s * 0.038, 1.284]], 'metal', 0.006, 'armor', true);
        torsoPatch([[s * 0.030, 1.396], [s * 0.095, 1.412], [s * 0.168, 1.394], [s * 0.190, 1.338], [s * 0.166, 1.292], [s * 0.095, 1.278], [s * 0.044, 1.290]], 'metal', 0.005, 'armor', false);
      }
      for (const ab of [[1.130, 1.190], [1.062, 1.122], [0.998, 1.054]]) {
        const ym = (ab[0] + ab[1]) / 2;
        for (const s of [-1, 1]) {
          torsoPatch([[s * 0.012, ab[0] + 0.006], [s * 0.046, ab[0] + 0.010], [s * 0.058, ym], [s * 0.046, ab[1] - 0.010], [s * 0.012, ab[1] - 0.006], [s * 0.008, ym]], 'metal', 0.005, 'armor', true);
        }
      }
    } else {
      // Cloth suits: soft chest muscles and trapezius under the fabric.
      for (const s of [-1, 1]) {
        addEllipsoid([s * 0.086, 1.298, 0.100], [0.090, 0.062, 0.052], 10, 22, torsoMat, suitPart);
        addEllipsoid([s * 0.098, 1.408, 0.016], [0.104, 0.040, 0.064], 8, 18, torsoMat, suitPart);
      }
    }

    // ---- Arms, hands, legs and feet ----
    const armMat = id === 'iron-man' ? ((y) => (isMk42 ? (y > 1.135 ? 'red' : 'gold') : (y > 1.272 ? 'red' : (y > 1.135 ? 'gold' : 'red'))))
      : id === 'reverse-flash' ? ((y) => (y > 0.838 ? 'yellow' : 'red'))
      : id === 'doctor-doom' ? (() => 'metalD')
      : (id === 'black-panther' ? (isKill ? ((y) => (y > 0.875 ? 'purple' : 'black')) : (() => 'black')) : (() => 'red'));
    const legMat = id === 'iron-man' ? ((y) => (isMk42 ? (y > 0.52 && y < 0.78 ? 'gold' : 'red') : (y > 0.60 && y < 0.765 ? 'gold' : 'red')))
      : id === 'reverse-flash' ? ((y) => (y > 0.30 ? 'yellow' : 'red'))
      : id === 'doctor-doom' ? (() => 'metal')
      : (id === 'black-panther' ? (isKill ? ((y) => (y > 0.30 ? 'purple' : 'black')) : (() => 'black')) : (() => 'red'));
    const handMat = id === 'iron-man' ? 'red' : id === 'black-panther' ? 'black' : id === 'doctor-doom' ? 'metal' : 'red';

    for (const s of [-1, 1]) {
      addTube(sideLimb(armNodes, s), 28, armMat, suitPart, {});
      addHand(s, handMat, suitPart);
      addTube(sideLimb(legNodes, s), 28, legMat, suitPart, {});
      addBoot(s, handMat, suitPart);
      if (id === 'iron-man') {
        // Two-layer shoulder plate: a rounded pauldron with a smaller cap on top.
        addEllipsoid([s * 0.322, 1.348, 0.004], [0.090, 0.074, 0.100], 12, 28, 'red', 'armor');
        addEllipsoid([s * 0.338, 1.388, 0.000], [0.064, 0.044, 0.080], 10, 24, 'red', 'armor');
      } else if (id === 'doctor-doom') {
        addEllipsoid([s * 0.316, 1.364, 0], [0.084, 0.068, 0.090], 10, 26, 'metal', 'armor');
        addEllipsoid([s * 0.330, 1.400, 0], [0.056, 0.036, 0.070], 8, 22, 'metal', 'armor');
      } else {
        // Cloth suits: a soft deltoid cap under the cloth.
        addEllipsoid([s * 0.296, 1.336, 0.000], [0.058, 0.052, 0.072], 10, 24, torsoMat, suitPart);
      }
      if (id === 'flash' || id === 'reverse-flash') {
        const q1 = nodeAt(armNodes, 0.868), q2 = nodeAt(armNodes, 0.838);
        addTube([{ x: s * q1.x, y: 0.868, z: q1.z, r: q1.r + 0.007 }, { x: s * q2.x, y: 0.838, z: q2.z, r: q2.r + 0.007 }], 18, 'gold', 'suit', {});
        const g1 = nodeAt(legNodes, 0.334), g2 = nodeAt(legNodes, 0.300);
        addTube([{ x: s * g1.x, y: 0.334, z: g1.z, r: g1.r + 0.008 }, { x: s * g2.x, y: 0.300, z: g2.z, r: g2.r + 0.008 }], 18, 'gold', 'suit', {});
      }
      if (id === 'doctor-doom') {
        const gs = [[1.065, 0.016], [1.015, 0.010], [0.955, 0.012], [0.895, 0.012], [0.845, 0.014], [0.818, 0.010]];
        addTube(gs.map((g) => { const q = nodeAt(armNodes, g[0]); return { x: s * q.x, y: g[0], z: q.z, r: q.r + g[1] }; }), 18, 'metal', 'gauntlets', {});
        const b1 = nodeAt(armNodes, 0.948), b2 = nodeAt(armNodes, 0.928);
        addTube([{ x: s * b1.x, y: 0.948, z: b1.z, r: b1.r + 0.018 }, { x: s * b2.x, y: 0.928, z: b2.z, r: b2.r + 0.018 }], 18, 'brass', 'gauntlets', {});
      }
    }

    // ---- Special pieces ----
    if (isWar) {
      // Shoulder cannon on the right shoulder.
      const s = -1;
      addEllipsoid([s * 0.300, 1.436, -0.010], [0.064, 0.050, 0.062], 6, 14, 'dark', 'armor');
      addTube([
        { x: s * 0.305, y: 1.488, z: -0.005, r: 0.026 },
        { x: s * 0.305, y: 1.528, z: 0.005, r: 0.022 },
        { x: s * 0.305, y: 1.552, z: 0.060, r: 0.030 },
        { x: s * 0.305, y: 1.552, z: 0.200, r: 0.026 },
        { x: s * 0.305, y: 1.552, z: 0.265, r: 0.034 }
      ], 12, 'silver', 'armor', { capStart: true, capEnd: true });
    }
    if (id === 'black-panther') {
      // Necklace of silver fangs in a U shape along the collar: the middle one
      // hangs lowest and the outer ones point out to the sides.
      for (let i = -3; i <= 3; i++) {
        const t = i / 3, x0 = t * 0.096, tt = t * t;
        const y0 = 1.376 + 0.040 * tt, x1 = x0 * 1.09, y1 = y0 - 0.056 + 0.022 * tt;
        const xm = (x0 + x1) * 0.5, ym = (y0 + y1) / 2;
        addTube([
          { x: x0, y: y0, z: bodyZ(x0, y0, true, 0.006), r: 0.0072 },
          { x: xm, y: ym, z: bodyZ(xm, ym, true, 0.011), r: 0.0076 },
          { x: x1, y: y1, z: bodyZ(x1, y1, true, 0.012), r: 0.0020 }
        ], 10, 'silver', 'claws', { capEnd: true });
      }
      for (const s of [-1, 1]) {
        for (let k = -1; k <= 1; k++) {
          const bx = s * HX + k * 0.018, bz = HZ + 0.034;
          addTube([{ x: bx, y: 0.738, z: bz, r: 0.008 }, { x: bx + k * 0.004, y: 0.694, z: bz + 0.018, r: 0.006 }, { x: bx + k * 0.005, y: 0.654, z: bz + 0.026, r: 0.0025 }], 8, 'silver', 'claws', { capEnd: true });
        }
      }
    }
    if (id === 'flash' || id === 'reverse-flash') {
      const rev = id === 'reverse-flash';
      const rcx = HX, rcy = HY - 0.012, rcz = HZ + CFG.hand[2] - 0.012;
      addTorus(rcx, rcy, rcz, 0.024, 0.0075, 'gold', 'ring', 14, 8);
      addEllipsoid([rcx, rcy + 0.024, rcz + 0.004], [0.010, 0.010, 0.008], 4, 8, rev ? 'eye' : 'white', 'ring');
    }
    if (id === 'iron-man') {
      for (const s of [-1, 1]) {
        const zf = HZ + 0.048, cyh = HY + 0.006;
        plateDisc(s * HX, cyh, 0.038, 0.038, zf, 'dark', 'repulsors', 22);
        plateDisc(s * HX, cyh, 0.030, 0.030, zf + 0.004, 'emit', 'repulsors', 20);
        plateDisc(s * HX, cyh, 0.015, 0.015, zf + 0.008, 'emitW', 'repulsors', 14);
        const fx = s * 0.136 * CFG.legX, vz = 0.228 * CFG.footS, vy = 0.022;
        plateDisc(fx, vy, 0.022, 0.013, vz, 'dark', 'thrusters', 18);
        plateDisc(fx, vy, 0.016, 0.008, vz + 0.003, 'emit', 'thrusters', 16);
        plateDisc(fx, vy, 0.008, 0.004, vz + 0.006, 'emitW', 'thrusters', 10);
      }
    }

    // ---- Doctor Doom: green tunic skirt, long cloak and pointed hood ----
    if (id === 'doctor-doom') {
      addLoft([
        { y: 0.545, rx: 0.314, rz: 0.216 },
        { y: 0.575, rx: 0.302, rz: 0.208 },
        { y: 0.640, rx: 0.286, rz: 0.196 },
        { y: 0.710, rx: 0.266, rz: 0.182 },
        { y: 0.780, rx: 0.246, rz: 0.170 },
        { y: 0.845, rx: 0.228, rz: 0.158 }
      ], 28, (ym) => (ym < 0.576 ? 'brass' : 'green'), 'armor');

      // Cloak: two-sided curved cloth sheet behind the body.
      const prof = [
        { y: 1.470, w: 0.300, zb: -0.100, zf: 0.000 },
        { y: 1.380, w: 0.365, zb: -0.190, zf: 0.010 },
        { y: 1.240, w: 0.425, zb: -0.205, zf: 0.030 },
        { y: 1.050, w: 0.480, zb: -0.235, zf: 0.060 },
        { y: 0.820, w: 0.540, zb: -0.255, zf: 0.080 },
        { y: 0.580, w: 0.595, zb: -0.250, zf: 0.095 },
        { y: 0.360, w: 0.640, zb: -0.225, zf: 0.110 },
        { y: 0.150, w: 0.675, zb: -0.195, zf: 0.125 }
      ];
      // Smooth cloth: more rows and columns, and the inside of the cloak has its
      // own vertices a little in front of the outside, so both sides shade smoothly.
      const CN = 20, prof2 = [];
      for (let i = 0; i < prof.length; i++) {
        prof2.push(prof[i]);
        if (i < prof.length - 1) prof2.push({
          y: (prof[i].y + prof[i + 1].y) / 2, w: (prof[i].w + prof[i + 1].w) / 2, zb: (prof[i].zb + prof[i + 1].zb) / 2, zf: (prof[i].zf + prof[i + 1].zf) / 2
        });
      }
      const grid = [], gridIn = [];
      for (let i = 0; i < prof2.length; i++) {
        const pr = prof2[i], row = [], rowIn = [];
        for (let j = 0; j <= CN; j++) {
          const t = (j / CN) * 2 - 1;
          const wave = i === prof2.length - 1 ? -0.024 * Math.abs(Math.sin(t * Math.PI * 3)) : 0;
          const x = t * pr.w, z = pr.zb + (pr.zf - pr.zb) * t * t;
          row.push(vert([x, pr.y + wave, z]));
          rowIn.push(vert([x * 0.985, pr.y + wave * 0.985, z + 0.006]));
        }
        grid.push(row); gridIn.push(rowIn);
      }
      for (let i = 0; i < grid.length - 1; i++) {
        for (let j = 0; j < CN; j++) {
          addQuad(grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j], 'green', 'cloak', [0, 0, -1]);
          addQuad(gridIn[i][j], gridIn[i][j + 1], gridIn[i + 1][j + 1], gridIn[i + 1][j], 'greenD', 'cloak', [0, 0, 1]);
        }
      }

      // Hood: open at the face, pointed at the top, gold trim at the opening.
      const hcH = [0, 1.650, -0.020], hrx = 0.188, hry = 0.220, hrz = 0.194;
      const HN = 14, HM = 34, latT = (86 * Math.PI) / 180, latB = (-34 * Math.PI) / 180, hGrid = [], hGridIn = [];
      for (let i = 0; i <= HN; i++) {
        const lat = latT + ((latB - latT) * i) / HN, t = i / HN, cl = Math.cos(lat), sl = Math.sin(lat);
        const open = 0.08 + (1.04 - 0.08) * Math.pow(t, 0.85), aL = Math.PI / 2 + open, aR = Math.PI / 2 - open + 2 * Math.PI, row = [], rowIn = [];
        for (let j = 0; j <= HM; j++) {
          const a = aL + ((aR - aL) * j) / HM;
          const hx0 = hrx * cl * Math.cos(a), hy0 = hry * sl, hz0 = hrz * cl * Math.sin(a);
          row.push(vert([hx0, hcH[1] + hy0, hcH[2] + hz0]));
          // Inner lining sits just inside the outer hood and has its own vertices.
          rowIn.push(vert([hx0 * 0.955, hcH[1] + hy0 * 0.955, hcH[2] + hz0 * 0.955]));
        }
        hGrid.push(row); hGridIn.push(rowIn);
      }
      for (let i = 0; i < HN; i++) {
        for (let j = 0; j < HM; j++) {
          addQuad(hGrid[i][j], hGrid[i][j + 1], hGrid[i + 1][j + 1], hGrid[i + 1][j], 'green', 'hood', (cx, cy, cz) => [cx, (cy - hcH[1]) * 0.5, cz - hcH[2]]);
          addQuad(hGridIn[i][j], hGridIn[i][j + 1], hGridIn[i + 1][j + 1], hGridIn[i + 1][j], 'greenD', 'hood', (cx, cy, cz) => [-cx, -(cy - hcH[1]) * 0.5, -(cz - hcH[2])]);
        }
      }
      const apex = vert([0, 1.900, -0.040]), apexIn = vert([0, 1.888, -0.040]);
      for (let j = 0; j < HM; j++) {
        addFaceIdx(apex, hGrid[0][j], hGrid[0][j + 1], 'green', 'hood', [0, 1, 0]);
        addFaceIdx(apexIn, hGridIn[0][j], hGridIn[0][j + 1], 'greenD', 'hood', [0, -1, 0]);
      }
      for (const jE of [0, HM]) {
        // Start one row below the top, so the trim does not poke out above the hood tip.
        const pts = hGrid.slice(1).map((row) => V[row[jE]]);
        addLine(pts, (p) => [-p[0], 1.64 - p[1], 0.12 - p[2]], 'hoodTrim', 'hood', {});
      }
    }

    // ---- Panel lines and trim ----
    if (id === 'iron-man') {
      const xh = bodyAt(1.150).rx * 0.96;
      for (const front of [true, false]) {
        torsoLine([[-xh, 1.150], [-xh * 0.5, 1.150], [0, 1.150], [xh * 0.5, 1.150], [xh, 1.150]], front, 'panel', 'armor', 0.012);
        for (const s of [-1, 1]) {
          torsoLine([[s * 0.105, 1.365], [s * 0.105, 1.270], [s * 0.105, 1.190]], front, 'panel', 'armor', 0.013);
          torsoLine([[s * 0.072, 1.250], [s * 0.092, 1.190], [s * 0.070, 1.000]], front, 'panel', 'armor', 0.013);
        }
        torsoLine([[-0.150, 1.250], [-0.140, 1.150], [-0.105, 1.000]], front, 'panel', 'armor', 0.012);
        torsoLine([[0.150, 1.250], [0.140, 1.150], [0.105, 1.000]], front, 'panel', 'armor', 0.012);
      }
      for (const s of [-1, 1]) {
        limbRing(armNodes, 1.250, s, 'panel', 'armor', 1.008, 24);
        limbRing(armNodes, 1.075, s, 'panel', 'armor', 1.008, 24);
        limbRing(armNodes, 0.862, s, 'panel', 'armor', 1.008, 24);
        limbRing(legNodes, 0.640, s, 'panel', 'armor', 1.008, 24);
        limbRing(legNodes, 0.515, s, 'panel', 'armor', 1.008, 24);
        limbRing(legNodes, 0.440, s, 'panel', 'armor', 1.008, 24);
        limbRing(legNodes, 0.303, s, 'panel', 'armor', 1.008, 24);
      }
    } else if (id === 'black-panther') {
      torsoRing(0.845, 0.016, 'trim', 'suit');
      torsoRing(0.905, 0.016, 'trim', 'suit');
      for (const s of [-1, 1]) {
        torsoLine([[s * 0.125, 1.350], [s * 0.125, 1.240], [s * 0.125, 1.120], [s * 0.125, 1.000], [s * 0.125, 0.925]], true, 'trim', 'suit', 0.014);
        limbRing(armNodes, 0.842, s, 'trim', 'suit', 1.008, 18);
        limbRing(legNodes, 0.305, s, 'trim', 'suit', 1.008, 18);
        for (const ang of [0, Math.PI]) {
          limbStripe(armNodes, s, ang, 1.285, 0.855, 'trim', 'suit', 10);
          limbStripe(legNodes, s, ang, 0.785, 0.105, 'trim', 'suit', 12);
        }
      }
    } else if (id === 'doctor-doom') {
      const xh = bodyAt(1.155).rx * 0.95;
      for (const front of [true, false]) {
        torsoLine([[-xh, 1.155], [-xh * 0.5, 1.155], [0, 1.155], [xh * 0.5, 1.155], [xh, 1.155]], front, 'armorSeam', 'armor', 0.012);
        for (const s of [-1, 1]) {
          torsoLine([[s * 0.175, 1.340], [s * 0.155, 1.250], [s * 0.130, 1.155]], front, 'armorSeam', 'armor', 0.013);
          torsoLine([[s * 0.074, 1.250], [s * 0.092, 1.190], [s * 0.070, 1.000]], front, 'armorSeam', 'armor', 0.013);
        }
      }
      torsoLine([[0, 1.395], [0, 1.300], [0, 1.200], [0, 1.155]], true, 'armorSeam', 'armor', 0.012);
      torsoLine([[0, 1.155], [0, 1.060], [0, 0.996]], true, 'armorSeam', 'armor', 0.012);
      for (const s of [-1, 1]) {
        limbRing(armNodes, 1.075, s, 'armorSeam', 'armor', 1.008, 18);
        limbRing(legNodes, 0.515, s, 'armorSeam', 'armor', 1.008, 18);
      }
    }

    // ---- Extra glowing detail lines for some suits ----
    if (isMk50) {
      // Nanotech: glowing blue lines run over the chest, arms and legs.
      for (const front of [true, false]) {
        for (const s of [-1, 1]) {
          torsoLine([[s * 0.155, 1.395], [s * 0.175, 1.300], [s * 0.150, 1.190], [s * 0.110, 1.115]], front, 'nano', 'armor', 0.016);
          torsoLine([[s * 0.062, 1.330], [s * 0.072, 1.250], [s * 0.060, 1.160]], front, 'nano', 'armor', 0.016);
        }
      }
      for (const s of [-1, 1]) {
        limbStripe(armNodes, s, Math.PI / 2, 1.285, 1.090, 'nano', 'armor', 8);
        limbStripe(armNodes, s, -Math.PI / 2, 1.285, 1.090, 'nano', 'armor', 8);
        limbStripe(legNodes, s, Math.PI / 2, 0.800, 0.320, 'nano', 'armor', 12);
        limbStripe(legNodes, s, -Math.PI / 2, 0.800, 0.320, 'nano', 'armor', 12);
        limbRing(armNodes, 1.190, s, 'nano', 'armor', 1.010, 18);
        limbRing(legNodes, 0.560, s, 'nano', 'armor', 1.010, 18);
        limbRing(legNodes, 0.330, s, 'nano', 'armor', 1.010, 18);
      }
    }
    if (isUpgraded) {
      // Vibranium weave: extra glowing purple lines on the chest and back.
      for (const front of [true, false]) {
        torsoLine([[0, 1.400], [0, 1.280], [0, 1.150], [0, 1.050]], front, 'trim', 'suit', 0.005);
        for (const s of [-1, 1]) torsoLine([[s * 0.09, 1.390], [s * 0.13, 1.290], [s * 0.13, 1.170], [s * 0.08, 1.070]], front, 'trim', 'suit', 0.005);
      }
    }
    if (isNew52) {
      // Red lightning lines over the black and yellow suit.
      for (const s of [-1, 1]) {
        limbStripe(armNodes, s, Math.PI / 2, 1.280, 0.870, 'bolt', 'suit', 10);
        limbStripe(armNodes, s, -Math.PI / 2, 1.280, 0.870, 'bolt', 'suit', 10);
        limbStripe(legNodes, s, Math.PI / 2, 0.790, 0.320, 'bolt', 'suit', 12);
        limbStripe(legNodes, s, -Math.PI / 2, 0.790, 0.320, 'bolt', 'suit', 12);
        limbRing(armNodes, 1.190, s, 'bolt', 'suit', 1.012, 18);
        limbRing(armNodes, 1.020, s, 'bolt', 'suit', 1.012, 18);
        limbRing(legNodes, 0.620, s, 'bolt', 'suit', 1.012, 20);
        limbRing(legNodes, 0.400, s, 'bolt', 'suit', 1.012, 20);
      }
      for (const front of [true, false]) {
        for (const s of [-1, 1]) torsoLine([[s * 0.09, 1.395], [s * 0.14, 1.300], [s * 0.12, 1.180], [s * 0.06, 1.090]], front, 'bolt', 'suit', 0.005);
      }
    }

    return { verts: V, faces: faces, lines: lines };
  }

  function heroSolid(id, suit) {
    const key = id + '|' + (suit || '');
    if (!HERO_MESH[key]) HERO_MESH[key] = buildHeroSolid(id, suit);
    return HERO_MESH[key];
  }

  function modelFor(hero) {
    if (!MODELS[hero.id]) {
      OUT.length = 0;
      SEGS = OUT;
      hero.build();
      MODELS[hero.id] = OUT.slice();
      SEGS = null;
    }
    return MODELS[hero.id];
  }

  // ---------------------------------------------------------------------------
  // 3D-print files (.stl, binary). All sizes in millimetres.
  // These are simple stand-in shapes made in the browser, not exact film designs.
  // ---------------------------------------------------------------------------
  function revolve(profile, seg) {
    const tris = [];
    const P = (i, j) => {
      const r = profile[i][0], y = profile[i][1];
      const a = (Math.PI * 2 * j) / seg;
      return [r * Math.cos(a), y, r * Math.sin(a)];
    };
    for (let i = 0; i < profile.length - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const a = P(i, j), b = P(i, j + 1), c = P(i + 1, j + 1), d = P(i + 1, j);
        if (profile[i][0] > 0) tris.push([a, d, c]);
        if (profile[i][0] > 0) tris.push([a, c, b]);
        if (profile[i + 1][0] > 0 && profile[i][0] === 0) tris.push([a, c, b]);
        if (profile[i][0] > 0 && profile[i + 1][0] === 0) tris.push([a, d, c]);
      }
    }
    return tris;
  }

  // Hollow ellipsoid shell, cut at latMin (degrees). Closed at the top.
  function ellipsoidShell(rx, ry, rz, latMin, thick, nLat, nLon) {
    const tris = [];
    const lo = (latMin * Math.PI) / 180;
    const pt = (i, j, inner) => {
      const lat = lo + ((Math.PI / 2 - lo) * i) / nLat;
      const lon = (Math.PI * 2 * j) / nLon;
      const k = inner ? 1 : 0;
      return [(rx - k * thick) * Math.cos(lat) * Math.cos(lon), (ry - k * thick) * Math.sin(lat), (rz - k * thick) * Math.cos(lat) * Math.sin(lon)];
    };
    const quad = (a, b, c, d) => { tris.push([a, b, c]); tris.push([a, c, d]); };
    for (let i = 0; i < nLat; i++) {
      for (let j = 0; j < nLon; j++) {
        quad(pt(i, j, false), pt(i, j + 1, false), pt(i + 1, j + 1, false), pt(i + 1, j, false));
        quad(pt(i, j + 1, true), pt(i, j, true), pt(i + 1, j, true), pt(i + 1, j + 1, true));
      }
    }
    for (let j = 0; j < nLon; j++) {
      quad(pt(0, j, false), pt(0, j + 1, false), pt(0, j + 1, true), pt(0, j, true));
    }
    return tris;
  }

  const DISC = [[0, 0], [26, 0], [28, 6], [28, 12], [22, 15], [0, 15]];
  const CUP = [[0, 0], [30, 0], [32, 6], [32, 14], [24, 16], [18, 22], [0, 22]];
  const COLLAR = [[0, 0], [42, 0], [46, 8], [46, 20], [38, 22], [0, 22]];
  const FANG = [[0, 0], [7, 0], [7, 6], [5, 30], [2, 46], [0, 52]];
  const BAND = [[0, 0], [17, 0], [17, 6], [11, 9], [9, 28], [13, 30], [13, 36], [7, 38], [7, 46], [0, 46]];
  const CARTRIDGE = [[0, 0], [10, 0], [14, 4], [14, 46], [10, 50], [6, 50], [6, 58], [0, 58]];
  const BELT = [[0, 0], [84, 0], [98, 6], [103, 18], [98, 30], [84, 36], [0, 36]];
  const RING = [[13, 0], [22, 0], [24, 3], [24, 9], [22, 12], [13, 12], [11, 9], [11, 3], [13, 0]];
  const BRACER = [[0, 0], [34, 0], [36, 6], [34, 60], [28, 64], [0, 64]];

  function stlFor(hero, partId) {
    const key = hero.id + ':' + partId;
    if (key === 'spider-man:mask' || key === 'black-panther:mask') return ellipsoidShell(92, 108, 100, -58, 3, 24, 48);
    if (key === 'spider-man:suit') return ellipsoidShell(118, 150, 82, -40, 4, 26, 56);
    if (key === 'spider-man:shooter') return revolve(BAND, 48);
    if (key === 'spider-man:fluid') return revolve(CARTRIDGE, 44);
    if (key === 'spider-man:belt') return revolve(BELT, 56);
    if (key === 'iron-man:helmet') return ellipsoidShell(96, 112, 104, -60, 3, 24, 44);
    if (key === 'iron-man:armor' || key === 'black-panther:suit' || key === 'flash:suit' || key === 'reverse-flash:suit') {
      return ellipsoidShell(118, 150, 82, -40, 4, 26, 52);
    }
    if (key === 'iron-man:reactor') return revolve(DISC, 40);
    if (key === 'iron-man:repulsors') return revolve(CUP, 40);
    if (key === 'iron-man:thrusters') return revolve(COLLAR, 44);
    if (key === 'black-panther:claws') return revolve(FANG, 32);
    if (key === 'flash:cowl' || key === 'reverse-flash:cowl') return ellipsoidShell(92, 110, 100, -62, 3, 24, 44);
    if (key === 'flash:emblem' || key === 'reverse-flash:emblem') return revolve(DISC, 40);
    if (key === 'flash:ring' || key === 'reverse-flash:ring') return revolve(RING, 40);
    if (key === 'doctor-doom:mask') return ellipsoidShell(88, 108, 96, -55, 3, 22, 40);
    if (key === 'doctor-doom:hood') return ellipsoidShell(104, 124, 110, -40, 3, 22, 40);
    if (key === 'doctor-doom:cloak') return ellipsoidShell(130, 150, 90, -50, 3, 18, 40);
    if (key === 'doctor-doom:armor') return ellipsoidShell(122, 152, 86, -40, 4, 26, 52);
    if (key === 'doctor-doom:gauntlets') return revolve(BRACER, 40);
    return ellipsoidShell(92, 108, 100, -58, 3, 24, 48);
  }

  function trianglesToStl(tris) {
    const n = tris.length;
    const buf = new ArrayBuffer(84 + n * 50);
    const dv = new DataView(buf);
    const head = new TextEncoder().encode('BORIS hologram print file - simple stand-in shape, size in mm');
    new Uint8Array(buf, 0, 80).set(head.slice(0, 80));
    dv.setUint32(80, n, true);
    let o = 84;
    for (const t of tris) {
      const [a, b, c] = t;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true);
      o += 12;
      for (const p of [a, b, c]) {
        dv.setFloat32(o, p[0], true); dv.setFloat32(o + 4, p[1], true); dv.setFloat32(o + 8, p[2], true);
        o += 12;
      }
      dv.setUint16(o, 0, true);
      o += 2;
    }
    return buf;
  }

  function downloadPart(hero, partId) {
    const part = hero.parts.find((p) => p.id === partId) || hero.parts[0];
    const blob = new Blob([trianglesToStl(stlFor(hero, part.id))], { type: 'model/stl' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = hero.file + '-' + part.file + '.stl';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setInfo('Saved ' + hero.file + '-' + part.file + '.stl (' + hero.name + ', ' + part.name + '). Open it in your 3D printer software.');
  }

  // ---------------------------------------------------------------------------
  // Real record panel (built-in facts + live Wikipedia text and picture)
  // ---------------------------------------------------------------------------
  const WIKI = {};

  function loadWiki(heroId) {
    const rec = WIKI[heroId] || (WIKI[heroId] = { state: 'loading', data: null, at: 0 });
    if (rec.state === 'ok') return;
    if (rec.state === 'fail' && Date.now() - rec.at < 60000) return;
    rec.state = 'loading';
    rec.at = Date.now();
    const done = (ok, data) => {
      rec.state = ok ? 'ok' : 'fail';
      rec.data = ok ? data : null;
      rec.at = Date.now();
      if (current && current.id === heroId) renderFile();
    };
    fetch('/api/hero?id=' + encodeURIComponent(heroId), { headers: { 'ngrok-skip-browser-warning': '1' } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('status ' + r.status))))
      .then((d) => done(Boolean(d && d.ok), d))
      .catch(() => done(false, null));
  }

  // ---------------------------------------------------------------------------
  // Viewer
  // ---------------------------------------------------------------------------
  let root = null, canvas = null, ctx = null, infoEl = null, chipsEl = null, dlBtn = null;
  let heroEls = null, subEl = null, fileEl = null, fileBtn = null;
  let handBtn = null, handCam = null, handVideo = null, handStateEl = null, handOn = false;
  let arBtn = null, arFollowBtn = null, arVideo = null;
  let arOn = false, arStream = null, arMirror = true, arFollow = false;
  let arX = 0.5, arY = 0.56, arSize = 1;
  // Suit on my arm: the tracked hand and forearm come from the camera.
  let arArmBtn = null;
  // Suit picker under the hero tabs, and the glow colours of the suit on screen.
  let suitsEl = null;
  let suitColors = null;
  let armOn = false, armTargetPts = null, armPts = null, armAlpha = 0, armGrow = 0;
  let open = false, raf = 0, lastT = 0;
  let yaw = -0.5, pitch = 0.08, zoom = 1, autoSpin = true, selected = null;
  let current = HEROES[0];
  let w = 0, h = 0, dpr = 1;
  // Pixel budget keeps the canvas light on big or high-density screens. Quality drops if frames get slow.
  const PIXEL_BUDGET = 1500000;
  let quality = 1, slowFrames = 0, fastFrames = 0;
  // Smooth (gradient) shading turns off by itself when frames arrive slowly.
  let smoothOff = false, smoothSlow = 0, smoothFast = 0;
  let bgGrad = null, poolGrad = null, poolRad = 0, poolHero = '';
  let bgCanvas = null, haloGrad = null, haloHero = '', haloX = 0, haloY = 0, haloR = 0;
  const pointers = new Map();
  let pinchDist = 0;
  let infoReserve = 38;

  function buildDom() {
    root = document.createElement('div');
    root.id = 'holo';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'BORIS hologram viewer');
    root.innerHTML =
      '<div class="holo-head">' +
        '<div class="holo-title"><span class="holo-dot"></span>BORIS<span class="holo-sub" id="holo-sub">HOLOGRAM FILE</span></div>' +
        '<div id="holo-heroes" class="holo-heroes" role="tablist" aria-label="Characters"></div>' +
        '<div id="holo-suits" class="holo-suits" role="group" aria-label="Suits" hidden></div>' +
        '<div class="holo-head-btns">' +
          '<button id="holo-file-toggle" type="button" aria-expanded="false">Real file</button>' +
          '<button id="holo-close" type="button" aria-label="Close the hologram">Close</button>' +
        '</div>' +
      '</div>' +
      '<div class="holo-stage">' +
        '<video id="holo-ar-video" class="holo-ar-video" playsinline muted hidden></video>' +
        '<canvas id="holo-canvas" aria-label="3D hologram. Drag to turn it."></canvas>' +
        '<div id="holo-handcam" class="holo-handcam" hidden>' +
          '<video id="holo-hand-video" playsinline muted></video>' +
          '<span id="holo-hand-state" class="holo-hand-state" role="status"></span>' +
        '</div>' +
        '<p id="holo-info" class="holo-info" role="status">Drag to turn · pinch or scroll to zoom · tap a part</p>' +
        '<aside id="holo-file" class="holo-file" hidden aria-label="Real record">' +
          '<div class="holo-file-head"><span>REAL RECORD</span><span id="holo-file-src"></span></div>' +
          '<h3 id="holo-file-name"></h3>' +
          '<p id="holo-file-brief"></p>' +
          '<dl id="holo-file-rows"></dl>' +
          '<div id="holo-file-live" class="holo-file-live"></div>' +
          '<img id="holo-file-img" alt="" loading="lazy" hidden>' +
          '<p id="holo-file-extract" class="holo-file-extract" hidden></p>' +
          '<a id="holo-file-link" target="_blank" rel="noopener" hidden>Read the full page on Wikipedia</a>' +
        '</aside>' +
      '</div>' +
      '<div class="holo-foot">' +
        '<div id="holo-parts" class="holo-parts" role="group" aria-label="Character parts"></div>' +
        '<div class="holo-actions">' +
          '<button id="holo-ar" type="button" aria-pressed="false">Project on camera</button>' +
          '<button id="holo-arfollow" type="button" aria-pressed="false" hidden>Follow my hand</button>' +
          '<button id="holo-arm" type="button" aria-pressed="false">Projection</button>' +
          '<button id="holo-hand" type="button" aria-pressed="false">Hand control</button>' +
          '<button id="holo-reset" type="button">Reset view</button>' +
          '<button id="holo-dl" type="button" class="holo-primary">Download .stl</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(root);

    canvas = root.querySelector('#holo-canvas');
    ctx = canvas.getContext('2d');
    infoEl = root.querySelector('#holo-info');
    chipsEl = root.querySelector('#holo-parts');
    dlBtn = root.querySelector('#holo-dl');
    heroEls = root.querySelector('#holo-heroes');
    subEl = root.querySelector('#holo-sub');
    suitsEl = root.querySelector('#holo-suits');
    fileEl = root.querySelector('#holo-file');
    fileBtn = root.querySelector('#holo-file-toggle');
    handBtn = root.querySelector('#holo-hand');
    handCam = root.querySelector('#holo-handcam');
    handVideo = root.querySelector('#holo-hand-video');
    handStateEl = root.querySelector('#holo-hand-state');
    arBtn = root.querySelector('#holo-ar');
    arFollowBtn = root.querySelector('#holo-arfollow');
    arArmBtn = root.querySelector('#holo-arm');
    arVideo = root.querySelector('#holo-ar-video');

    for (const h of HEROES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.hero = h.id;
      b.setAttribute('role', 'tab');
      b.innerHTML = '<span class="holo-dot" style="background:' + h.colors.glow + ';box-shadow:0 0 8px ' + h.colors.glow + '"></span>' + h.name;
      heroEls.appendChild(b);
    }
    heroEls.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-hero]');
      if (!btn) return;
      setHero(btn.dataset.hero, null);
    });
    suitsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-suit]');
      if (!btn) return;
      setSuit(btn.dataset.suit);
    });

    root.querySelector('#holo-close').addEventListener('click', close);
    root.querySelector('#holo-reset').addEventListener('click', () => { yaw = -0.5; pitch = 0.08; zoom = 1; autoSpin = true; arX = 0.5; arY = 0.56; arSize = 1; });
    dlBtn.addEventListener('click', () => downloadPart(current, selected || 'all'));
    fileBtn.addEventListener('click', () => toggleFile());
    handBtn.addEventListener('click', () => toggleHand());
    if (arBtn) arBtn.addEventListener('click', () => toggleAr());
    if (arFollowBtn) arFollowBtn.addEventListener('click', () => toggleArFollow());
    if (arArmBtn) arArmBtn.addEventListener('click', () => toggleArm());
    chipsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-part]');
      if (!btn) return;
      select(btn.dataset.part === 'all' ? null : btn.dataset.part);
    });

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      autoSpin = false;
      // Touching the picture to move the hologram stops hand follow.
      if (arOn && arFollow) stopArFollow();
      if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 1) {
        if (arOn) {
          // Camera projection: slide the hologram to the place you want it.
          arX = clamp(arX + dx / Math.max(1, w), 0.04, 0.96);
          arY = clamp(arY + dy / Math.max(1, h), 0.06, 0.96);
        } else {
          yaw += dx * 0.009;
          pitch = Math.max(-0.6, Math.min(0.7, pitch + dy * 0.006));
        }
      } else if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) {
          if (arOn) arSize = clamp(arSize * (d / pinchDist), 0.2, 2.5);
          else zoom = Math.max(0.6, Math.min(2.2, zoom * (d / pinchDist)));
        }
        pinchDist = d;
      }
    });
    const endPtr = (e) => {
      pointers.delete(e.pointerId);
      pinchDist = 0;
    };
    canvas.addEventListener('pointerup', endPtr);
    canvas.addEventListener('pointercancel', endPtr);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (arOn) arSize = clamp(arSize * (e.deltaY > 0 ? 0.92 : 1.08), 0.2, 2.5);
      else zoom = Math.max(0.6, Math.min(2.2, zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && open) { e.preventDefault(); close(); }
    });
  }

  function setInfo(text) { if (infoEl) infoEl.textContent = text; }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Height of the hint / part note at the top on a phone, so the figure stays below it.
  function updateInfoReserve() {
    infoReserve = Math.max(38, infoEl ? Math.ceil(infoEl.offsetHeight) + 10 : 38);
  }

  function fileOpen() { return Boolean(fileEl && !fileEl.hidden); }

  function toggleFile(force) {
    if (!fileEl) return;
    const show = typeof force === 'boolean' ? force : !fileOpen();
    fileEl.hidden = !show;
    if (fileBtn) {
      fileBtn.setAttribute('aria-expanded', show ? 'true' : 'false');
      fileBtn.classList.toggle('on', show);
    }
  }

  // Hand control: the camera follows one hand and moves the hologram.
  // Move the hand to turn and tilt it; open fingers to grow, pinch to shrink.
  const handView = { yaw: 0, pitch: 0, zoom: 1 };

  function setHandState(text) {
    if (handStateEl && handStateEl.textContent !== text) handStateEl.textContent = text;
  }

  function stopHand() {
    handOn = false;
    if (window.JarvisHandTrack) window.JarvisHandTrack.stop();
    if (handBtn) { handBtn.classList.remove('on'); handBtn.setAttribute('aria-pressed', 'false'); }
    if (handCam) handCam.hidden = true;
    setHandState('');
  }

  async function toggleHand(force) {
    if (!root) return;
    const want = typeof force === 'boolean' ? force : !handOn;
    if (want === handOn) return;
    if (!want) { stopHand(); return; }
    if (arOn) stopAr();
    if (arFollow) stopArFollow(true);
    if (!window.JarvisHandTrack) {
      setInfo('Hand control is not loaded. Reload the page and try again.');
      updateInfoReserve();
      return;
    }
    handOn = true;
    autoSpin = false;
    handCam.hidden = false;
    handBtn.classList.add('on');
    handBtn.setAttribute('aria-pressed', 'true');
    setHandState('Starting the camera…');
    const result = await window.JarvisHandTrack.start({
      video: handVideo,
      onState: setHandState,
      onHand: (hand) => {
        if (!handOn) return;
        handView.yaw = yaw; handView.pitch = pitch; handView.zoom = zoom;
        if (window.JarvisHandTrack.step(handView, hand)) {
          yaw = handView.yaw; pitch = handView.pitch; zoom = handView.zoom;
          autoSpin = false;
        }
      }
    });
    if (result && result.ok) return;
    // Could not start (or the viewer closed while it started): show why.
    const msg = (result && result.error) || '';
    stopHand();
    if (msg && open) { setInfo(msg); updateInfoReserve(); }
  }

  // ---------------------------------------------------------------------------
  // Project on camera (AR / VR style).
  // The live camera fills the stage and the hologram is drawn over it.
  // Drag the hologram onto your hand (or any place on the picture) and pinch
  // to resize it. "Follow my hand" uses the free hand tracker to keep the
  // hologram on your palm and scale it to your hand. The camera picture stays
  // on the device: nothing is sent to the server.
  // ---------------------------------------------------------------------------
  function arIdleInfo() {
    return 'Camera on. Drag the hologram onto your hand. Pinch to resize.';
  }

  function arHint(text) {
    if (!arOn) return;
    setInfo(text);
    updateInfoReserve();
  }

  // Turn a point in the camera picture (0..1) into a point on the stage.
  // The video fills the stage like object-fit: cover, so the edges may be cropped.
  function videoPointToStage(nx, ny) {
    const vw = (arVideo && arVideo.videoWidth) || 4, vh = (arVideo && arVideo.videoHeight) || 3;
    const sw = Math.max(1, w), sh = Math.max(1, h);
    const k = Math.max(sw / vw, sh / vh);
    const dw = vw * k, dh = vh * k;
    return { x: (sw - dw) / 2 + nx * dw, y: (sh - dh) / 2 + ny * dh, w: dw, h: dh };
  }

  function setArButtons() {
    if (arBtn) {
      arBtn.setAttribute('aria-pressed', arOn ? 'true' : 'false');
      arBtn.textContent = arOn ? 'Stop camera' : 'Project on camera';
      arBtn.classList.toggle('on', arOn);
    }
    if (arFollowBtn) {
      arFollowBtn.hidden = !arOn;
      arFollowBtn.setAttribute('aria-pressed', arFollow ? 'true' : 'false');
      arFollowBtn.textContent = arFollow ? 'Stop following' : 'Follow my hand';
      arFollowBtn.classList.toggle('on', arFollow);
    }
    if (arArmBtn) {
      arArmBtn.setAttribute('aria-pressed', armOn ? 'true' : 'false');
      arArmBtn.textContent = armOn ? 'Stop projection' : 'Projection';
      arArmBtn.classList.toggle('on', armOn);
    }
    if (subEl) subEl.textContent = subLabel();
  }

  function subLabel() {
    const head = (current.custom ? 'NEW DESIGN · ' : armOn ? 'PROJECTION · ' : 'HOLOGRAM FILE · ') + current.name.toUpperCase();
    const list = SUITS[current.id];
    const s = suitDef(current.id, currentSuitId(current.id));
    // Show the suit name when the hero has more than one suit and it is not the first.
    if (s && list && list.length > 1 && s.id !== list[0].id) return head + ' · ' + s.name.toUpperCase();
    return head;
  }

  // Parts that exist on the suit on screen (the film Spider-Man suit has no belt).
  function partsNow() {
    const list = current.parts;
    if (current.id === 'spider-man' && currentSuitId('spider-man') === 'movie') {
      return list.filter((p) => p.id !== 'belt').map((p) => (p.id === 'suit'
        ? Object.assign({}, p, { note: 'Film suit: red chest, arms, gloves and boots with raised webbing, blue sides and legs, and the black spider emblem.' })
        : p));
    }
    return list;
  }

  function applySuitColors() {
    const s = suitDef(current.id, currentSuitId(current.id));
    suitColors = (s && s.colors) ? Object.assign({}, current.colors, s.colors) : null;
  }

  function rebuildSuits() {
    if (!suitsEl) return;
    suitsEl.innerHTML = '';
    const list = SUITS[current.id];
    if (!list || list.length < 2) { suitsEl.hidden = true; return; }
    suitsEl.hidden = false;
    const cur = currentSuitId(current.id);
    for (const s of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.suit = s.id;
      b.textContent = s.name;
      if (s.id === cur) { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }
      suitsEl.appendChild(b);
    }
  }

  function setSuit(suitId) {
    const list = SUITS[current.id];
    const s = suitDef(current.id, suitId);
    if (!list || !s) return false;
    heroSuit[current.id] = s.id;
    applySuitColors();
    if (subEl) subEl.textContent = subLabel();
    rebuildSuits();
    select(selected);
    return true;
  }

  function stopArFollow(silent) {
    if (arFollow && window.JarvisHandTrack) window.JarvisHandTrack.stop();
    arFollow = false;
    setArButtons();
    if (!silent && arOn) arHint(arIdleInfo());
  }

  function stopAr() {
    const was = arOn;
    stopArm(true);
    arFollow = false;
    if (window.JarvisHandTrack) window.JarvisHandTrack.stop();
    arOn = false;
    if (arStream) {
      try { arStream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    }
    arStream = null;
    if (arVideo) {
      try { arVideo.pause(); arVideo.srcObject = null; } catch { /* ignore */ }
      arVideo.hidden = true;
      arVideo.style.transform = '';
    }
    if (root) root.classList.remove('ar');
    setArButtons();
    if (was && open) select(selected);
  }

  async function startAr() {
    if (arOn) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setInfo('This browser has no camera here. Projection needs a camera and https.');
      updateInfoReserve();
      return false;
    }
    stopHand(); // the orbit hand control has its own camera; use one camera at a time
    setInfo('Starting the camera…');
    updateInfoReserve();
    const phone = window.matchMedia('(max-width: 640px)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    // Phone: use the back camera so you can point it at your hand. Computer: the webcam.
    const tries = phone
      ? [{ facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, { facingMode: 'user' }]
      : [{ facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }];
    let stream = null, err = null, front = false;
    for (const c of tries) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: c, audio: false });
        front = c.facingMode === 'user';
        break;
      } catch (e) {
        err = e;
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) break;
      }
    }
    if (!stream) {
      const name = err && err.name;
      let msg = 'The camera did not start. Check the camera permission and try again.';
      if (name === 'NotAllowedError' || name === 'SecurityError') msg = 'The browser blocked the camera. Allow camera access for this site, then press Project on camera again.';
      else if (name === 'NotFoundError' || name === 'OverconstrainedError') msg = 'No camera was found on this device.';
      else if (name === 'NotReadableError') msg = 'The camera is busy in another app. Close it, then press Project on camera again.';
      setInfo(msg);
      updateInfoReserve();
      return false;
    }
    if (!open || !arVideo) {
      try { stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
      return false;
    }
    try {
      const track = stream.getVideoTracks()[0];
      const st = track && track.getSettings ? track.getSettings() : {};
      if (st && st.facingMode) front = st.facingMode === 'user';
    } catch { /* keep the camera we asked for */ }
    arStream = stream;
    arMirror = front;
    arVideo.muted = true;
    arVideo.playsInline = true;
    arVideo.setAttribute('playsinline', '');
    // A selfie camera is shown like a mirror, so left and right feel natural.
    arVideo.style.transform = front ? 'scaleX(-1)' : 'none';
    arVideo.srcObject = stream;
    arVideo.hidden = false;
    try { await arVideo.play(); } catch { /* the first picture still arrives */ }
    if (!open || arStream !== stream) {
      try { stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
      return false;
    }
    arOn = true;
    arX = 0.5; arY = 0.56; arSize = 1;
    autoSpin = false;
    toggleFile(false);
    if (root) root.classList.add('ar');
    setArButtons();
    arHint(arIdleInfo());
    return true;
  }

  async function toggleAr(force) {
    if (!root) return false;
    const want = typeof force === 'boolean' ? force : !arOn;
    if (want === arOn) return arOn;
    if (!want) { stopAr(); return false; }
    if (arBtn) arBtn.disabled = true;
    const ok = await startAr();
    if (arBtn) arBtn.disabled = false;
    return ok;
  }

  async function toggleArFollow(force) {
    if (!arOn) return;
    const want = typeof force === 'boolean' ? force : !arFollow;
    if (want === arFollow) return;
    if (!want) { stopArFollow(); return; }
    if (armOn) stopArm(true);
    if (!window.JarvisHandTrack) {
      arHint('Hand tracking is not loaded. Reload the page and try again.');
      return;
    }
    const track = window.JarvisHandTrack;
    if (typeof track.resetStep === 'function') track.resetStep();
    arFollow = true;
    setArButtons();
    arHint('Loading the hand tracker…');
    const result = await track.start({
      video: arVideo,
      stream: arStream,
      mirror: arMirror,
      hint: 'Move your hand: the hologram follows it',
      onState: (text) => { if (arFollow && arOn) arHint(text); },
      onHand: (hand) => {
        if (!arFollow || !arOn || !hand || !hand.found) return;
        const p = videoPointToStage(hand.x, hand.y);
        const sw = Math.max(1, w), sh = Math.max(1, h);
        arX = clamp(arX + (p.x / sw - arX) * 0.3, 0.04, 0.96);
        arY = clamp(arY + (p.y / sh - arY) * 0.3, 0.06, 0.96);
        // Make the hologram about four palm lengths tall, so it rides on the hand.
        if (typeof hand.size === 'number' && hand.size > 0.01) {
          const target = clamp((4.2 * hand.size * p.h) / Math.max(1, 0.62 * sh), 0.3, 2.2);
          arSize = clamp(arSize + (target - arSize) * 0.12, 0.2, 2.5);
        }
        autoSpin = false;
      }
    });
    if (result && result.ok) return;
    const msg = (result && result.error) || '';
    stopArFollow(true);
    if (open && arOn) arHint(msg || arIdleInfo());
  }

  // ---------------------------------------------------------------------------
  // Suit on my arm: the camera follows your forearm and hand, and Boris draws
  // armor over them that moves with your arm and fingers, like the reel.
  // The camera picture stays on this device: nothing is sent to the server.
  // ---------------------------------------------------------------------------
  const ARM_COLORS = {
    'iron-man': { base: '#c4141c', dark: '#64080e', mid: '#e2362c', gold: '#f0b43a', light: '#ffe9b0', glow: '#8fe6ff' },
    'spider-man': { base: '#c61f2c', dark: '#6a0e18', mid: '#e83a48', gold: '#2f7fd0', light: '#eaf4ff', glow: '#bfe9ff' },
    'black-panther': { base: '#1c1c2a', dark: '#06060b', mid: '#36364e', gold: '#a98cff', light: '#ede4ff', glow: '#b98cff' },
    'flash': { base: '#c41e1e', dark: '#6c0b0b', mid: '#e5382f', gold: '#f5c542', light: '#ffeaa8', glow: '#ffe07a' },
    'reverse-flash': { base: '#e0b300', dark: '#725800', mid: '#ffd633', gold: '#d62828', light: '#fff2c2', glow: '#ff6a55' },
    'doctor-doom': { base: '#43564b', dark: '#1b2a22', mid: '#5d7a68', gold: '#7fe3a4', light: '#e0ffe8', glow: '#5cff9a' }
  };

  function armColors() {
    const fixed = ARM_COLORS[current.id];
    if (fixed) return fixed;
    const col = current.colors || {};
    return { base: col.mid || '#c4141c', dark: col.dim || '#64080e', mid: col.mid || '#e2362c', gold: col.hot || '#f0b43a', light: '#ffffff', glow: col.glow || '#8fe6ff' };
  }

  function armInfo() {
    return 'Projection on. Move your arm: the whole armor follows it.';
  }

  function stopArm(silent) {
    if (armOn && window.JarvisHandTrack) window.JarvisHandTrack.stop();
    armOn = false;
    armTargetPts = null;
    armAlpha = 0;
    armGrow = 0;
    setArButtons();
    if (!silent && arOn) arHint(arIdleInfo());
  }

  async function toggleArm(force) {
    if (!root) return;
    const want = typeof force === 'boolean' ? force : !armOn;
    if (want === armOn) return;
    if (!want) { stopArm(); return; }
    if (!arOn) {
      if (arBtn) arBtn.disabled = true;
      const ok = await startAr();
      if (arBtn) arBtn.disabled = false;
      if (!ok || !arOn) return;
    }
    if (arFollow) stopArFollow(true);
    if (!window.JarvisHandTrack) {
      arHint('Hand tracking is not loaded. Reload the page and try again.');
      return;
    }
    const track = window.JarvisHandTrack;
    if (typeof track.resetStep === 'function') track.resetStep();
    armOn = true;
    armTargetPts = null;
    armPts = null;
    armAlpha = 0;
    armGrow = 0;
    setArButtons();
    arHint('Show your forearm and hand to the camera.');
    const result = await track.start({
      video: arVideo,
      stream: arStream,
      mirror: arMirror,
      hint: 'Projection: the whole armor follows your arm',
      onState: (text) => { if (armOn && arOn) arHint(text); },
      onHand: (hand) => {
        if (!armOn || !arOn) return;
        if (hand && hand.found && Array.isArray(hand.pts) && hand.pts.length >= 21) armTargetPts = hand.pts;
        else armTargetPts = null;
      }
    });
    if (result && result.ok) return;
    const msg = (result && result.error) || '';
    stopArm(true);
    if (open && arOn) arHint(msg || arIdleInfo());
  }

  // Draw the armor over the tracked arm and hand. The forearm runs from the
  // wrist back toward the elbow; the hand plate and fingers sit on the real
  // finger bones, so the suit moves when the arm and fingers move.
  function drawArmSuit(t, dt) {
    const step = Math.min(0.05, Math.max(0.004, dt || 0.016));
    if (armTargetPts) {
      const map = videoPointToStage(0, 0);
      if (!armPts) armPts = armTargetPts.map(() => ({ x: 0, y: 0 }));
      const k = armAlpha <= 0.02 ? 1 : 1 - Math.exp(-step * 18);
      for (let i = 0; i < 21; i++) {
        const tx = map.x + armTargetPts[i].x * map.w;
        const ty = map.y + armTargetPts[i].y * map.h;
        armPts[i].x += (tx - armPts[i].x) * k;
        armPts[i].y += (ty - armPts[i].y) * k;
      }
    }
    const want = armTargetPts ? 1 : 0;
    armAlpha += (want - armAlpha) * Math.min(1, step * (want ? 7 : 3));
    if (armTargetPts) armGrow = Math.min(1, armGrow + step / 1.6);
    else armGrow = Math.max(0, armGrow - step * 2);
    const A = clamp(armAlpha, 0, 1);
    if (!armPts || A <= 0.01) return;

    const tt = t || 0;
    const pal = armColors();
    const wx = armPts[0].x, wy = armPts[0].y;
    let hx = armPts[9].x - wx, hy = armPts[9].y - wy;
    let hand = Math.hypot(hx, hy);
    if (hand < 6) { hx = 0; hy = -1; hand = 24; }
    const ang = Math.atan2(hy, hx);
    const L = hand * 4.2;
    const w0 = hand * 0.30, w1 = hand * 0.44;
    const grow = armGrow;
    const pulse = 0.72 + 0.28 * Math.sin(tt / 260);

    ctx.save();
    ctx.globalAlpha = A;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Forearm and back of the hand, in a space that turns with the arm:
    // +x points from the wrist toward the fingers.
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(ang);

    function armPlate(xa, xb, wa, wb) {
      const r = hand * 0.14;
      ctx.beginPath();
      ctx.moveTo(xa, -wa);
      ctx.lineTo(xb, -wb);
      ctx.quadraticCurveTo(xb + r, -wb * 0.55, xb + r, 0);
      ctx.quadraticCurveTo(xb + r, wb * 0.55, xb, wb);
      ctx.lineTo(xa, wa);
      ctx.quadraticCurveTo(xa - r, wa * 0.55, xa - r, 0);
      ctx.quadraticCurveTo(xa - r, -wa * 0.55, xa, -wa);
      ctx.closePath();
    }

    // Elbow cap, behind the forearm plate.
    const eg = ctx.createLinearGradient(0, -w1 * 1.25, 0, w1 * 1.25);
    eg.addColorStop(0, pal.dark); eg.addColorStop(0.3, pal.gold); eg.addColorStop(0.5, pal.light);
    eg.addColorStop(0.7, pal.gold); eg.addColorStop(1, pal.dark);
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.ellipse(-L, 0, hand * 0.36, w1 * 1.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1, hand * 0.018);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.stroke();
    ctx.fillStyle = pal.base;
    ctx.beginPath();
    ctx.ellipse(-L - hand * 0.04, 0, hand * 0.22, w1 * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();

    // Forearm plate: bright center stripe over the main colour, dark edges.
    const fg = ctx.createLinearGradient(0, -w1, 0, w1);
    fg.addColorStop(0, pal.dark); fg.addColorStop(0.2, pal.base); fg.addColorStop(0.4, pal.mid);
    fg.addColorStop(0.5, pal.light); fg.addColorStop(0.6, pal.mid); fg.addColorStop(0.8, pal.base);
    fg.addColorStop(1, pal.dark);
    armPlate(-L + hand * 0.06, hand * 0.04, w1 * 0.94, w0 * 0.98);
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.lineWidth = Math.max(1, hand * 0.022);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.stroke();

    // Gold armor seams across the forearm.
    for (const fr of [0.8, 0.54, 0.28]) {
      const x = -L * fr;
      const wv = w1 + (w0 - w1) * (1 - fr);
      const th = hand * 0.05;
      const sg = ctx.createLinearGradient(0, -wv, 0, wv);
      sg.addColorStop(0, pal.dark); sg.addColorStop(0.35, pal.gold); sg.addColorStop(0.5, pal.light);
      sg.addColorStop(0.65, pal.gold); sg.addColorStop(1, pal.dark);
      ctx.fillStyle = sg;
      ctx.fillRect(x - th, -wv * 0.9, th * 2, wv * 1.8);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = Math.max(0.8, hand * 0.012);
      ctx.strokeRect(x - th, -wv * 0.9, th * 2, wv * 1.8);
    }

    // Gold wrist cuff.
    const cg = ctx.createLinearGradient(0, -w0 * 1.08, 0, w0 * 1.08);
    cg.addColorStop(0, pal.dark); cg.addColorStop(0.3, pal.gold); cg.addColorStop(0.5, pal.light);
    cg.addColorStop(0.7, pal.gold); cg.addColorStop(1, pal.dark);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(0, 0, hand * 0.12, w0 * 1.04, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = Math.max(0.8, hand * 0.014);
    ctx.stroke();

    // Back-of-hand plate with a gold inlay.
    const hg = ctx.createLinearGradient(0, -w0, 0, w0);
    hg.addColorStop(0, pal.dark); hg.addColorStop(0.25, pal.base); hg.addColorStop(0.45, pal.mid);
    hg.addColorStop(0.52, pal.light); hg.addColorStop(0.62, pal.mid); hg.addColorStop(0.82, pal.base);
    hg.addColorStop(1, pal.dark);
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(hand * 0.12, -w0 * 0.96);
    ctx.lineTo(hand * 0.78, -w0 * 0.86);
    ctx.quadraticCurveTo(hand * 0.94, 0, hand * 0.78, w0 * 0.86);
    ctx.lineTo(hand * 0.12, w0 * 0.96);
    ctx.quadraticCurveTo(hand * 0.02, 0, hand * 0.12, -w0 * 0.96);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = Math.max(1, hand * 0.02);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.stroke();
    ctx.fillStyle = pal.gold;
    ctx.beginPath();
    ctx.moveTo(hand * 0.3, -w0 * 0.42);
    ctx.lineTo(hand * 0.62, -w0 * 0.34);
    ctx.lineTo(hand * 0.62, w0 * 0.34);
    ctx.lineTo(hand * 0.3, w0 * 0.42);
    ctx.closePath();
    ctx.fill();

    // Gold knuckle bar.
    const kg = ctx.createLinearGradient(hand * 0.3, 0, hand * 0.6, 0);
    kg.addColorStop(0, pal.dark); kg.addColorStop(0.4, pal.gold); kg.addColorStop(0.55, pal.light);
    kg.addColorStop(0.75, pal.gold); kg.addColorStop(1, pal.dark);
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.ellipse(hand * 0.84, 0, hand * 0.1, w0 * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = Math.max(0.8, hand * 0.014);
    ctx.stroke();

    // A bright scan line runs down the forearm while the suit forms.
    if (grow < 1) {
      const sx = hand * 0.84 - grow * (L + hand * 0.6);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = pal.glow;
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = hand * 0.5;
      ctx.lineWidth = hand * 0.05;
      ctx.beginPath();
      ctx.moveTo(sx, -w1 * 0.95);
      ctx.lineTo(sx, w1 * 0.95);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Palm repulsor: a glowing ring in the middle of the palm.
    const pxm = (armPts[0].x + armPts[5].x + armPts[9].x + armPts[13].x + armPts[17].x) / 5;
    const pym = (armPts[0].y + armPts[5].y + armPts[9].y + armPts[13].y + armPts[17].y) / 5;
    const pr = hand * 0.27;
    const rg = ctx.createRadialGradient(pxm, pym, 0, pxm, pym, pr * 1.7);
    rg.addColorStop(0, 'rgba(255,255,255,0.9)');
    rg.addColorStop(0.32, pal.glow);
    rg.addColorStop(0.62, 'rgba(80,170,255,0.35)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = A * pulse;
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(pxm, pym, pr * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.glow;
    ctx.lineWidth = Math.max(1, hand * 0.035);
    ctx.beginPath();
    ctx.arc(pxm, pym, pr * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Armored fingers on the real finger bones.
    const FING = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
    for (let fi = 0; fi < FING.length; fi++) {
      const chain = FING[fi];
      const fw = hand * (fi === 0 ? 0.13 : 0.11);
      for (let s = 0; s < 3; s++) {
        const a = armPts[chain[s]], b = armPts[chain[s + 1]];
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = fw * 1.32;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = s === 2 ? pal.gold : pal.base;
        ctx.lineWidth = fw;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        if (s < 2) {
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = fw * 0.3;
          ctx.beginPath(); ctx.moveTo(a.x, a.y - fw * 0.2); ctx.lineTo(b.x, b.y - fw * 0.2); ctx.stroke();
        }
        ctx.fillStyle = pal.gold;
        ctx.beginPath(); ctx.arc(b.x, b.y, fw * 0.62, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(b.x - fw * 0.18, b.y - fw * 0.18, fw * 0.22, 0, Math.PI * 2); ctx.fill();
      }
      const tip = armPts[chain[3]];
      ctx.fillStyle = pal.gold;
      ctx.beginPath(); ctx.arc(tip.x, tip.y, fw * 0.72, 0, Math.PI * 2); ctx.fill();
    }

    // Nano sparks fly in while the suit forms.
    if (grow < 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fade = 1 - grow;
      for (let i = 0; i < 30; i++) {
        const a = i * 2.399 + i * 0.37;
        const rad = hand * (0.5 + ((i * 7) % 10) * 0.28) * (0.4 + fade * 1.8);
        const sx = pxm + Math.cos(a) * rad + ((i % 3) - 1) * hand * 0.3;
        const sy = pym + Math.sin(a) * rad * 0.8;
        ctx.globalAlpha = A * fade * (0.4 + ((i * 5) % 7) / 12);
        ctx.fillStyle = i % 3 === 0 ? pal.gold : pal.glow;
        ctx.beginPath();
        ctx.arc(sx, sy, hand * (0.025 + ((i * 3) % 5) * 0.012), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Whole armor: the full 3D suit stands on the palm and turns with the arm, so the
    // projection shows the complete armor, not only the forearm plate.
    {
      const figH = hand * 2.4;
      const keepCy = cy, keepSy = sy, keepCp = cp, keepSp = sp, keepScale = scale, keepOx = ox, keepOy = oy;
      const turn = clamp((ang + Math.PI / 2) * 0.9, -0.8, 0.8);
      cy = Math.cos(turn); sy = Math.sin(turn); cp = 1; sp = 0;
      scale = figH;
      ox = pxm;
      oy = pym + hand * 0.16 - 0.93 * figH;
      const keepSel = selected;
      selected = null;
      ctx.save();
      drawSolid(current.id, A);
      ctx.restore();
      selected = keepSel;
      cy = keepCy; sy = keepSy; cp = keepCp; sp = keepSp; scale = keepScale; ox = keepOx; oy = keepOy;
    }
    ctx.restore();
  }

  function rebuildChips() {
    if (!chipsEl) return;
    chipsEl.innerHTML = '';
    const all = document.createElement('button');
    all.type = 'button';
    all.dataset.part = 'all';
    all.textContent = 'All parts';
    chipsEl.appendChild(all);
    for (const p of partsNow()) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.part = p.id;
      b.textContent = p.name;
      chipsEl.appendChild(b);
    }
  }

  function renderFile() {
    if (!fileEl) return;
    const h = current;
    fileEl.querySelector('#holo-file-name').textContent = h.name + ' — ' + h.subject;
    fileEl.querySelector('#holo-file-brief').textContent = h.brief;
    const rowsEl = fileEl.querySelector('#holo-file-rows');
    rowsEl.innerHTML = '';
    for (const [k, v] of h.records) {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      rowsEl.appendChild(dt);
      rowsEl.appendChild(dd);
    }
    const srcEl = fileEl.querySelector('#holo-file-src');
    const liveEl = fileEl.querySelector('#holo-file-live');
    const imgEl = fileEl.querySelector('#holo-file-img');
    const exEl = fileEl.querySelector('#holo-file-extract');
    const linkEl = fileEl.querySelector('#holo-file-link');
    const rec = WIKI[h.id];

    imgEl.hidden = true;
    imgEl.removeAttribute('src');
    exEl.hidden = true;
    linkEl.hidden = true;
    linkEl.href = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(h.wiki || h.name);

    // New designs made by Boris are not real characters: no Wikipedia lookup.
    if (h.custom) {
      srcEl.textContent = 'made by Boris on this device';
      liveEl.textContent = 'New ' + (h.kind === 'weapon' ? 'weapon' : 'suit') + ' design made in your browser. It is a drawing, not a real product.';
      return;
    }

    if (!rec || rec.state === 'loading') {
      srcEl.textContent = 'built-in facts';
      liveEl.textContent = 'Looking up live records on Wikipedia…';
      loadWiki(h.id);
      return;
    }
    if (rec.state === 'fail' || !rec.data) {
      srcEl.textContent = 'built-in facts';
      liveEl.textContent = 'Offline: showing built-in facts only. The live Wikipedia text needs internet.';
      return;
    }
    const d = rec.data;
    srcEl.textContent = 'built-in facts + Wikipedia';
    liveEl.textContent = 'Live record: ' + (d.title || h.name) + (d.description ? ' — ' + d.description : '');
    if (d.image) {
      imgEl.src = d.image;
      imgEl.alt = 'Real picture of ' + h.name + ' from Wikipedia';
      imgEl.hidden = false;
    }
    if (d.extract) {
      exEl.textContent = d.extract;
      exEl.hidden = false;
    }
    if (d.url) {
      linkEl.href = d.url;
      linkEl.hidden = false;
    }
  }

  function select(partId) {
    const parts = partsNow();
    selected = parts.some((p) => p.id === partId) ? partId : null;
    if (chipsEl) {
      chipsEl.querySelectorAll('button[data-part]').forEach((b) => {
        const on = (b.dataset.part === 'all' && !selected) || b.dataset.part === selected;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    const part = parts.find((p) => p.id === selected);
    if (part) {
      setInfo(part.name + ': ' + part.note);
      dlBtn.textContent = 'Download ' + part.name.toLowerCase() + ' .stl';
    } else {
      const list = SUITS[current.id];
      const s = suitDef(current.id, currentSuitId(current.id));
      const alt = s && list && list.length > 1 && s.id !== list[0].id;
      setInfo(arOn ? arIdleInfo() : (alt ? s.name + ': ' + s.note : 'Drag to turn · pinch or scroll to zoom · tap a part'));
      dlBtn.textContent = 'Download ' + parts[0].name.toLowerCase() + ' .stl';
    }
    updateInfoReserve();
  }

  function setHero(heroId, partId) {
    current = findHero(heroId);
    applySuitColors();
    selected = partsNow().some((p) => p.id === partId) ? partId : null;
    yaw = -0.5; pitch = 0.08; zoom = 1; autoSpin = true;
    if (subEl) subEl.textContent = subLabel();
    if (dlBtn) dlBtn.hidden = Boolean(current.custom);
    if (heroEls) {
      heroEls.querySelectorAll('button[data-hero]').forEach((b) => {
        const on = b.dataset.hero === current.id;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    rebuildSuits();
    modelFor(current);
    rebuildChips();
    select(selected);
    renderFile();
    resize();
  }

  function resize() {
    if (!canvas) return;
    updateInfoReserve();
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, r.width);
    h = Math.max(1, r.height);
    const rawDpr = Math.min(2, window.devicePixelRatio || 1);
    const fitDpr = Math.sqrt(PIXEL_BUDGET / Math.max(1, w * h));
    dpr = Math.max(0.8, Math.min(rawDpr, fitDpr)) * quality;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    bgGrad = null;
    poolGrad = null;
    bgCanvas = null;
    haloGrad = null;
  }

  const CAM_DIST = 5.4;
  const MID_Y = 0.93;
  let cy = 0, sy = 0, cp = 0, sp = 0, scale = 1, ox = 0, oy = 0;

  function project(p, out) {
    const x0 = p[0], y0 = p[1] - MID_Y, z0 = p[2];
    const x1 = x0 * cy + z0 * sy;
    const z1 = -x0 * sy + z0 * cy;
    const y2 = y0 * cp - z1 * sp;
    const z2 = y0 * sp + z1 * cp;
    const persp = CAM_DIST / (CAM_DIST - z2);
    out[0] = ox + x1 * scale * persp;
    out[1] = oy - y2 * scale * persp;
    out[2] = z2;
  }

  const pa = [0, 0, 0], pb = [0, 0, 0];

  function strokeSegs(segs, color, alpha, width, glow) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
    ctx.beginPath();
    for (const s of segs) {
      const pts = s.pts;
      project(pts[0], pa);
      ctx.moveTo(pa[0], pa[1]);
      const n = pts.length;
      const lim = s.closed ? n : n - 1;
      for (let i = 0; i < lim; i++) {
        project(pts[(i + 1) % n], pb);
        ctx.lineTo(pb[0], pb[1]);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawFloor(t, still) {
    // Glowing turntable under the figure: rings, ticks and a light pool.
    const col = suitColors || current.colors;
    const RINGS = [0.42, 0.60, 0.80, 0.97];
    const TICKS = 28;
    ctx.save();
    ctx.strokeStyle = col.floor;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Two passes: a wide faint stroke for the glow, then the thin bright ring. No blur, so it stays fast.
    for (let pass = 0; pass < 2; pass++) {
      for (let ri = 0; ri < RINGS.length; ri++) {
        const r = RINGS[ri];
        const thin = ri === 0 ? 2 : 1.2;
        const edge = ri === RINGS.length - 1;
        ctx.globalAlpha = pass === 0 ? (edge ? 0.07 : 0.13) : (edge ? 0.28 : 0.5);
        ctx.lineWidth = pass === 0 ? thin + 7 : thin;
        ctx.beginPath();
        for (let j = 0; j <= 48; j++) {
          const a = (Math.PI * 2 * j) / 48;
          const px0 = r * Math.cos(a), pz0 = r * Math.sin(a);
          project([px0, 0, pz0], pa);
          if (j === 0) ctx.moveTo(pa[0], pa[1]); else ctx.lineTo(pa[0], pa[1]);
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < TICKS; i++) {
      const a = (Math.PI * 2 * i) / TICKS;
      const r0 = RINGS[3], r1 = RINGS[3] + (i % 7 === 0 ? 0.075 : 0.035);
      project([r0 * Math.cos(a), 0, r0 * Math.sin(a)], pa);
      project([r1 * Math.cos(a), 0, r1 * Math.sin(a)], pb);
      ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]);
    }
    ctx.stroke();
    // Soft light pool on the floor. The gradient is cached, so it is not rebuilt every frame.
    project([0, 0, 0], pa);
    const rad = Math.max(8, 1.05 * scale);
    const glowKey = current.id + '|' + currentSuitId(current.id);
    if (!poolGrad || poolHero !== glowKey || Math.abs(rad - poolRad) > 0.5) {
      const g = ctx.createRadialGradient(pa[0], pa[1], 0, pa[0], pa[1], rad);
      const pool = col.pool || [70, 190, 255];
      g.addColorStop(0, 'rgba(' + pool[0] + ',' + pool[1] + ',' + pool[2] + ', 0.24)');
      g.addColorStop(0.6, 'rgba(' + pool[0] + ',' + pool[1] + ',' + pool[2] + ', 0.08)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      poolGrad = g; poolRad = rad; poolHero = glowKey;
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.ellipse(pa[0], pa[1] + 2, rad, rad * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    // Turning radar arcs and an outgoing pulse ring make the base feel alive.
    const tt = t || 0;
    const R = RINGS[3];
    ctx.strokeStyle = col.hot || col.glow || '#bfe9ff';
    for (let s = 0; s < 3; s++) {
      const a0 = tt * 0.0007 + s * 2.0944;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let j = 0; j <= 14; j++) {
        const a = a0 + j * 0.035;
        project([R * Math.cos(a), 0, R * Math.sin(a)], pa);
        if (j === 0) ctx.moveTo(pa[0], pa[1]); else ctx.lineTo(pa[0], pa[1]);
      }
      ctx.stroke();
    }
    const ph = (tt % 3200) / 3200;
    ctx.globalAlpha = (1 - ph) * 0.42;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let j = 0; j <= 40; j++) {
      const a = (Math.PI * 2 * j) / 40, rr = 0.42 + ph * 0.66;
      project([rr * Math.cos(a), 0, rr * Math.sin(a)], pa);
      if (j === 0) ctx.moveTo(pa[0], pa[1]); else ctx.lineTo(pa[0], pa[1]);
    }
    ctx.stroke();
    ctx.restore();
    void still;
  }

  // Future-city backdrop: deep blue space, a glowing horizon with a perspective
  // floor grid, light shafts, scan lines, stars and a dark edge. Drawn once per
  // size into an offscreen canvas so the main loop only copies it.
  function buildBg() {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const cv = document.createElement('canvas');
    if (!cv || !cv.getContext) return null;
    const cw = Math.max(1, Math.round(w)), ch = Math.max(1, Math.round(h));
    cv.width = cw;
    cv.height = ch;
    const c = cv.getContext('2d');
    if (!c) return null;
    const g = c.createRadialGradient(cw * 0.5, ch * 0.46, 0, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.78);
    g.addColorStop(0, '#0a2a52');
    g.addColorStop(0.5, '#041428');
    g.addColorStop(1, '#01060e');
    c.fillStyle = g;
    c.fillRect(0, 0, cw, ch);
    // Faint blueprint grid in the sky.
    const step = Math.max(28, Math.min(64, Math.round(Math.max(cw, ch) / 16)));
    c.strokeStyle = 'rgba(90, 170, 255, 0.055)';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = (cw / 2) % step; x < cw; x += step) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, ch); }
    for (let y = (ch / 2) % step; y < ch; y += step) { c.moveTo(0, y + 0.5); c.lineTo(cw, y + 0.5); }
    c.stroke();
    // Horizon glow, low in the frame like light from a far future city.
    const hy = ch * 0.62;
    const hg = c.createLinearGradient(0, hy - 80, 0, hy + 40);
    hg.addColorStop(0, 'rgba(40,140,255,0)');
    hg.addColorStop(0.72, 'rgba(70,190,255,0.20)');
    hg.addColorStop(1, 'rgba(40,140,255,0)');
    c.fillStyle = hg;
    c.fillRect(0, hy - 80, cw, 120);
    // Perspective floor grid running to the horizon.
    c.save();
    c.strokeStyle = 'rgba(96, 186, 255, 0.16)';
    c.lineWidth = 1;
    c.beginPath();
    const vpx = cw * 0.5;
    for (let i = -14; i <= 14; i++) {
      c.moveTo(vpx + i * 11, hy);
      c.lineTo(vpx + (i * cw) / 10, ch);
    }
    for (let i = 1; i <= 12; i++) {
      const t = i / 12, y = hy + (ch - hy) * t * t * t;
      c.moveTo(0, y); c.lineTo(cw, y);
    }
    c.stroke();
    c.restore();
    // Bright horizon line.
    const lineG = c.createLinearGradient(0, 0, cw, 0);
    lineG.addColorStop(0, 'rgba(90,200,255,0)');
    lineG.addColorStop(0.5, 'rgba(170,232,255,0.6)');
    lineG.addColorStop(1, 'rgba(90,200,255,0)');
    c.fillStyle = lineG;
    c.fillRect(0, hy, cw, 1.5);
    // Vertical light shafts rising from the horizon.
    let seed = 424242;
    const rndA = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 13; i++) {
      const x = cw * (0.04 + 0.92 * rndA()), wd = 14 + rndA() * 54, hgt = ch * (0.30 + 0.55 * rndA());
      const lg = c.createLinearGradient(0, hy, 0, hy - hgt);
      lg.addColorStop(0, 'rgba(110, 200, 255, 0.11)');
      lg.addColorStop(1, 'rgba(110, 200, 255, 0)');
      c.fillStyle = lg;
      c.beginPath();
      c.moveTo(x - wd * 0.18, hy); c.lineTo(x + wd * 0.18, hy); c.lineTo(x + wd, hy - hgt); c.lineTo(x - wd, hy - hgt);
      c.closePath(); c.fill();
    }
    // Fine scan lines over the whole backdrop, like a hologram screen.
    c.globalAlpha = 0.05;
    c.fillStyle = '#9fdcff';
    for (let y = 0; y < ch; y += 4) c.fillRect(0, y, cw, 1);
    c.globalAlpha = 1;
    // Stars and dust specks.
    seed = 1234567;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 150; i++) {
      const x = rnd() * cw, y = rnd() * ch, r = 0.4 + rnd() * 1.4;
      c.globalAlpha = 0.12 + rnd() * 0.5;
      c.fillStyle = i % 3 === 0 ? '#dff3ff' : '#6fb8ff';
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    // Dark edge.
    const v = c.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.34, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.8);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,2,8,0.72)');
    c.fillStyle = v;
    c.fillRect(0, 0, cw, ch);
    return cv;
  }

  // "#rrggbb" plus an alpha value to an rgba() string.
  function hexA(hex, a) {
    const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return 'rgba(127,216,255,' + a + ')';
    const n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // Light cone from the floor projector up through the figure, with thin beams
  // that rise inside it. This gives the "looking into the future" feel.
  function drawBeam(t) {
    const col = suitColors || current.colors;
    const glow = col.glow || '#7fd8ff';
    const baseY = oy + MID_Y * scale;
    const topY = oy - scale * 1.15;
    const halfBase = scale * 0.52, halfTop = scale * 1.0;
    const g = ctx.createLinearGradient(0, baseY, 0, topY);
    g.addColorStop(0, hexA(glow, 0.26));
    g.addColorStop(0.35, hexA(glow, 0.11));
    g.addColorStop(1, hexA(glow, 0));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ox - halfBase, baseY);
    ctx.lineTo(ox + halfBase, baseY);
    ctx.lineTo(ox + halfTop, topY);
    ctx.lineTo(ox - halfTop, topY);
    ctx.closePath();
    ctx.fill();
    // Thin light edges on the cone.
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = hexA(col.hot || '#dff6ff', 0.55);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ox - halfBase, baseY); ctx.lineTo(ox - halfTop, topY);
    ctx.moveTo(ox + halfBase, baseY); ctx.lineTo(ox + halfTop, topY);
    ctx.stroke();
    // Rising light streaks inside the cone.
    const tt = t || 0;
    for (let i = 0; i < 5; i++) {
      const ph = ((tt * 0.00012 + i * 0.211) % 1);
      const yy = baseY - ph * (baseY - topY);
      const xx = ox + Math.sin(i * 2.3 + ph * 6) * (halfBase + ph * (halfTop - halfBase)) * 0.55;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.5;
      ctx.fillStyle = hexA(col.hot || '#e8f8ff', 0.8);
      ctx.fillRect(xx - 0.8, yy - 22, 1.6, 22);
    }
    ctx.restore();
  }

  // Futuristic frame: corner brackets and small side ticks that blink in a wave.
  function drawHud(t) {
    const m = 10, L = Math.min(26, w * 0.05);
    ctx.save();
    ctx.strokeStyle = 'rgba(140, 220, 255, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(m, m + L); ctx.lineTo(m, m); ctx.lineTo(m + L, m);
    ctx.moveTo(w - m - L, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + L);
    ctx.moveTo(m, h - m - L); ctx.lineTo(m, h - m); ctx.lineTo(m + L, h - m);
    ctx.moveTo(w - m - L, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - L);
    ctx.stroke();
    const tt = t || 0;
    ctx.fillStyle = 'rgba(150, 225, 255, 0.6)';
    for (let i = 0; i < 9; i++) {
      const on = (Math.floor(tt / 260) + i) % 9 < 3;
      const y = h * 0.34 + i * 12;
      ctx.globalAlpha = on ? 0.7 : 0.25;
      ctx.fillRect(m + 2, y, on ? 8 : 4, 2);
      ctx.fillRect(w - m - (on ? 10 : 6), y, on ? 8 : 4, 2);
    }
    ctx.restore();
  }

  // Soft glow behind the figure in the character's own colours.
  function drawHalo() {
    const col = suitColors || current.colors;
    const cxp = ox, cyp = oy - scale * 0.12;
    const hr = Math.max(70, scale * 1.75);
    const glowKey = current.id + '|' + currentSuitId(current.id);
    if (!haloGrad || haloHero !== glowKey || Math.abs(hr - haloR) > 1 || Math.abs(cxp - haloX) > 1 || Math.abs(cyp - haloY) > 1) {
      const g = ctx.createRadialGradient(cxp, cyp, 0, cxp, cyp, hr);
      const c = col.pool || [70, 190, 255];
      g.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ', 0.26)');
      g.addColorStop(0.5, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ', 0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      haloGrad = g; haloHero = glowKey; haloX = cxp; haloY = cyp; haloR = hr;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, hr, hr * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // A soft light band sweeps up the figure, like a real hologram projector.
  function drawScanBand(t) {
    const sp = ((t || 0) % 5600) / 5600;
    const y = oy + scale * (0.98 - sp * 2.0);
    const halfW = scale * 0.9;
    const g = ctx.createLinearGradient(0, y - 30, 0, y + 30);
    g.addColorStop(0, 'rgba(150,225,255,0)');
    g.addColorStop(0.5, 'rgba(160,230,255,0.11)');
    g.addColorStop(1, 'rgba(150,225,255,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(ox - halfW, y - 30, halfW * 2, 60);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = 'rgba(200,240,255,0.7)';
    ctx.fillRect(ox - halfW * 0.8, y - 0.6, halfW * 1.6, 1.2);
    ctx.restore();
  }

  // Small glowing motes that rise around the base of the hologram.
  function drawSparks(t) {
    const col = suitColors || current.colors;
    const glow = col.glow || '#7fd8ff';
    const hot = col.hot || '#eaf7ff';
    const tt = t || 0;
    const baseY = oy + MID_Y * scale * 0.9;
    const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const cycle = 3.4 + rnd(i, 1) * 1.6;
      const p = (((tt / 1000) + rnd(i, 2) * cycle) % cycle) / cycle;
      const spread = (rnd(i, 3) - 0.5) * 1.7;
      const sway = Math.sin(tt / 700 + i * 1.7) * 0.12;
      const x = ox + (spread + sway) * scale;
      const y = baseY - p * (1.7 + rnd(i, 4) * 0.5) * scale;
      const a = Math.sin(Math.PI * p) * 0.6;
      const r = (0.8 + rnd(i, 5) * 1.6) * Math.max(0.6, scale / 300);
      ctx.globalAlpha = a * 0.35;
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = a;
      ctx.fillStyle = i % 4 === 0 ? hot : glow;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Smooth normals: one normal per shared vertex, averaged from the faces that
  // touch it. Soft surfaces (cloth, skin, shells) then shade smoothly, while
  // pieces with their own vertices (emblems, plates) keep sharp edges.
  function meshNormals(mesh) {
    if (mesh.vn) return mesh.vn;
    const V = mesh.verts, F = mesh.faces, nv = V.length;
    const vn = new Float32Array(nv * 3);
    for (let i = 0; i < F.length; i++) {
      const f = F[i], a = V[f.a], b = V[f.b], c = V[f.c];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      vn[f.a * 3] += nx; vn[f.a * 3 + 1] += ny; vn[f.a * 3 + 2] += nz;
      vn[f.b * 3] += nx; vn[f.b * 3 + 1] += ny; vn[f.b * 3 + 2] += nz;
      vn[f.c * 3] += nx; vn[f.c * 3 + 1] += ny; vn[f.c * 3 + 2] += nz;
    }
    for (let i = 0; i < nv; i++) {
      const x = vn[i * 3], y = vn[i * 3 + 1], z = vn[i * 3 + 2];
      const l = Math.hypot(x, y, z) || 1;
      vn[i * 3] = x / l; vn[i * 3 + 1] = y / l; vn[i * 3 + 2] = z / l;
    }
    mesh.vn = vn;
    return vn;
  }

  // Solid figures: shaded faces and detail lines, sorted back to front.
  const spScratch = { px: null, py: null, pz: null, nx: null, ny: null, nz: null };
  // Reused each frame so the drawing makes almost no new objects or colour strings.
  const itemPool = [];
  const sortBuf = [];
  const rgbCache = new Map();
  const nzBuf = [];
  let itemCount = 0;

  function shadeRgb(r, g, b) {
    // Step by 2 levels: the eye cannot see the difference, but it lets colours repeat and be cached.
    r &= 254; g &= 254; b &= 254;
    const key = (r << 16) | (g << 8) | b;
    let s = rgbCache.get(key);
    if (s === undefined) {
      s = 'rgb(' + r + ',' + g + ',' + b + ')';
      if (rgbCache.size > 24000) rgbCache.clear();
      rgbCache.set(key, s);
    }
    return s;
  }

  // Soft shoulder for very bright light: values above ~205 fold toward 255 smoothly, so
  // hot spots on gold and yellow stay smooth bands of light instead of flat white tiles.
  function tone(v) { return v <= 205 ? v : 205 + 50 * (1 - Math.exp(-(v - 205) / 50)); }

  function drawSolid(heroId, fade) {
    const spidey = heroId === 'spider-man';
    const fadeK = fade == null ? 1 : fade;
    const sid = currentSuitId(heroId);
    const mesh = spidey ? spiderSolid(sid) : heroSolid(heroId, sid);
    const MAT = matsFor(heroId, sid);
    const LINE = linesFor(heroId, sid);
    const V = mesh.verts, F = mesh.faces, L = mesh.lines, nv = V.length;
    if (!spScratch.px || spScratch.px.length < nv) {
      const cap = Math.max(4096, nv * 2);
      spScratch.px = new Float32Array(cap);
      spScratch.py = new Float32Array(cap);
      spScratch.pz = new Float32Array(cap);
    }
    const px = spScratch.px, py = spScratch.py, pz = spScratch.pz;

    for (let i = 0; i < nv; i++) {
      const p = V[i], x0 = p[0], y0 = p[1] - MID_Y, z0 = p[2];
      const x1 = x0 * cy + z0 * sy, z1 = -x0 * sy + z0 * cy;
      const y2 = y0 * cp - z1 * sp, z2 = y0 * sp + z1 * cp;
      const persp = CAM_DIST / (CAM_DIST - z2);
      px[i] = ox + x1 * scale * persp;
      py[i] = oy - y2 * scale * persp;
      pz[i] = z2;
    }

    // Key light stays at the upper left of the screen, so highlights move over the suit as it turns.
    const LX = -0.36, LY = 0.55, LZ = 0.75;
    const HX = -0.192, HY = 0.294, HZ = 0.936;
    // Key softbox and cool strip light as seen in the mirror-like shine of metal.
    const KX = -0.46, KY = 0.60, KZ = 0.62;
    const cTmp = [0, 0, 0], cA = [0, 0, 0], cB = [0, 0, 0], cC = [0, 0, 0];
    function lit(m, x1, y2, z2, out) {
      if (m.emit) {
        const k = 0.94 + 0.06 * Math.max(0, x1 * LX + y2 * LY + z2 * LZ);
        out[0] = Math.min(255, Math.round(m.emit[0] * k));
        out[1] = Math.min(255, Math.round(m.emit[1] * k));
        out[2] = Math.min(255, Math.round(m.emit[2] * k));
        return;
      }
      const diff = Math.max(0, x1 * LX + y2 * LY + z2 * LZ);
      // A cool fill light from the right keeps the dark side readable.
      const fill = Math.max(0, x1 * 0.55 - y2 * 0.25 + z2 * 0.62) * 0.28;
      const nz = Math.max(0, z2);
      // Mirror direction of this point, then a small studio in the dark:
      // cool sky above, a dark horizon, teal floor light below, a big warm
      // softbox above-left and a thin cool strip on the right.
      const rx = 2 * nz * x1, ry = 2 * nz * y2, rz = 2 * nz * z2 - 1;
      let er, eg, eb;
      if (ry > 0) { const k = Math.pow(ry, 0.7); er = 26 + 96 * k; eg = 42 + 116 * k; eb = 62 + 128 * k; }
      else { const k = Math.pow(-ry, 0.6); er = 26 - 10 * k; eg = 42 - 6 * k; eb = 62 + 14 * k; }
      const kd = Math.max(0, rx * KX + ry * KY + rz * KZ);
      const kd2 = kd * kd, kd4 = kd2 * kd2;
      const box = kd4 * kd2 * kd * 1.15 + Math.pow(kd, 46) * 2.1;
      er += 255 * box; eg += 246 * box; eb += 232 * box;
      const sd = Math.max(0, rx * 0.80 + ry * 0.12 + rz * 0.58);
      const strip = Math.pow(sd, 26) * 0.85;
      er += 110 * strip; eg += 175 * strip; eb += 255 * strip;
      const metal = m.metal || 0;
      const fres = Math.pow(1 - Math.min(1, nz), 3.0);
      const light = m.ambient + 0.80 * diff + fill;
      let r = m.base[0] * light, g = m.base[1] * light, b = m.base[2] * light;
      if (m.spec > 0) {
        const h = Math.max(0, x1 * HX + y2 * HY + z2 * HZ);
        const s = Math.pow(h, m.shin) * m.spec;
        r += 255 * s; g += 255 * s; b += 255 * s;
      }
      const rs = fres * m.rimK;
      r += m.rim[0] * rs; g += m.rim[1] * rs; b += m.rim[2] * rs;
      if (metal > 0) {
        // Metal and gloss paint mirror the studio, tinted by the suit colour.
        const tr = 0.22 + 0.78 * m.base[0] / 255, tg = 0.22 + 0.78 * m.base[1] / 255, tb = 0.22 + 0.78 * m.base[2] / 255;
        const k = metal * 0.80, stay = 1 - 0.5 * metal;
        r = r * stay + er * tr * k;
        g = g * stay + eg * tg * k;
        b = b * stay + eb * tb * k;
      }
      out[0] = Math.round(tone(r));
      out[1] = Math.round(tone(g));
      out[2] = Math.round(tone(b));
    }
    function shade(mat, x1, y2, z2) {
      lit(MAT[mat], x1, y2, z2, cTmp);
      return shadeRgb(cTmp[0], cTmp[1], cTmp[2]);
    }

    // Smooth shading: each face is filled with a small gradient between the
    // colours at its corners, using the average normal at each corner. The
    // result is a round, glossy look instead of hard flat tiles. On slow
    // machines the plain flat fill comes back (see frame()), so turning stays smooth.
    const vn = meshNormals(mesh);
    if (!spScratch.nx || spScratch.nx.length < nv) {
      const cap = Math.max(4096, nv * 2);
      spScratch.nx = new Float32Array(cap);
      spScratch.ny = new Float32Array(cap);
      spScratch.nz = new Float32Array(cap);
    }
    const nxS = spScratch.nx, nyS = spScratch.ny, nzS = spScratch.nz;
    for (let i = 0; i < nv; i++) {
      const nx0 = vn[i * 3], ny0 = vn[i * 3 + 1], nz0 = vn[i * 3 + 2];
      const x1 = nx0 * cy + nz0 * sy, z1 = -nx0 * sy + nz0 * cy;
      nxS[i] = x1; nyS[i] = ny0 * cp - z1 * sp; nzS[i] = ny0 * sp + z1 * cp;
    }
    const useSmooth = !smoothOff;

    itemCount = 0;
    for (let fi = 0; fi < F.length; fi++) {
      const f = F[fi];
      const x1 = f.nx * cy + f.nz * sy, z1 = -f.nx * sy + f.nz * cy;
      const y2 = f.ny * cp - z1 * sp, z2 = f.ny * sp + z1 * cp;
      // Faces on the rim of a surface-hugging patch (like the gold face plate) must
      // stay drawn even when they turn edge-on, or the helmet shows through them.
      if (z2 <= 0.02 && !f.nc) continue;
      let it = itemPool[itemCount];
      if (!it) { it = {}; itemPool[itemCount] = it; }
      itemCount++;
      it.z = (pz[f.a] + pz[f.b] + pz[f.c]) / 3 + (f.bias || 0);
      it.layer = 0; it.kind = 0; it.f = f; it.part = f.part; it.grad = null;
      if (!useSmooth) { it.col = shade(f.mat, x1, y2, z2); continue; }
      const m = MAT[f.mat], a = f.a, b = f.b, c = f.c;
      lit(m, nxS[a], nyS[a], nzS[a], cA);
      lit(m, nxS[b], nyS[b], nzS[b], cB);
      lit(m, nxS[c], nyS[c], nzS[c], cC);
      const la = cA[0] * 0.3 + cA[1] * 0.59 + cA[2] * 0.11;
      const lb = cB[0] * 0.3 + cB[1] * 0.59 + cB[2] * 0.11;
      const lc = cC[0] * 0.3 + cC[1] * 0.59 + cC[2] * 0.11;
      // True smooth shading: the light changes evenly across the triangle, so
      // solve its screen-space slope from the three corner colours. The gradient
      // then lands on the same colour at each shared corner as the next triangle,
      // and the surface reads as one smooth skin, not a set of flat tiles.
      const ux = px[b] - px[a], uy = py[b] - py[a], vx = px[c] - px[a], vy = py[c] - py[a];
      const det = ux * vy - uy * vx;
      const d1 = lb - la, d2 = lc - la;
      const gx = Math.abs(det) > 1e-6 ? (d1 * vy - d2 * uy) / det : 0;
      const gy = Math.abs(det) > 1e-6 ? (ux * d2 - vx * d1) / det : 0;
      const gl = Math.hypot(gx, gy);
      const tMin = Math.min(0, d1, d2), tMax = Math.max(0, d1, d2), tRange = tMax - tMin;
      if (gl < 1e-6 || tRange < 2 || tRange / gl < 1.4) {
        // Almost even colour: one plain fill, using the middle corner's colour.
        const mid = (la <= lb && lb <= lc) || (lc <= lb && lb <= la) ? cB : ((lb <= la && la <= lc) || (lc <= la && la <= lb) ? cA : cC);
        it.col = shadeRgb(mid[0], mid[1], mid[2]);
        continue;
      }
      // Gradient axis: from the darkest point to the brightest point in the triangle.
      const ux2 = gx / gl, uy2 = gy / gl;
      const sx = px[a] + ux2 * (tMin / gl), sy2 = py[a] + uy2 * (tMin / gl);
      const ex = px[a] + ux2 * (tMax / gl), ey = py[a] + uy2 * (tMax / gl);
      // Stop positions of the three corners along that axis (0 at the dark end, 1 at the bright end).
      let p0 = -tMin / tRange, p1 = (d1 - tMin) / tRange, p2 = (d2 - tMin) / tRange;
      let q0 = shadeRgb(cA[0], cA[1], cA[2]), q1 = shadeRgb(cB[0], cB[1], cB[2]), q2 = shadeRgb(cC[0], cC[1], cC[2]);
      let ts;
      if (p1 < p0) { ts = p0; p0 = p1; p1 = ts; ts = q0; q0 = q1; q1 = ts; }
      if (p2 < p1) { ts = p1; p1 = p2; p2 = ts; ts = q1; q1 = q2; q2 = ts; }
      if (p1 < p0) { ts = p0; p0 = p1; p1 = ts; ts = q0; q0 = q1; q1 = ts; }
      const g = ctx.createLinearGradient(sx, sy2, ex, ey);
      g.addColorStop(p0, q0);
      if (q1 !== q0) g.addColorStop(p1, q1);
      if (q2 !== q1) g.addColorStop(p2, q2);
      it.grad = g;
    }

    // Web lines: keep only runs that face the viewer.
    for (let li = 0; li < L.length; li++) {
      const ln = L[li], ids = ln.idx, n = ids.length, style = LINE[ln.mat], nz = nzBuf;
      const lim = ln.closed ? n : n - 1;
      const layer = style.layer || 1;
      let run = null;
      const pushRun = () => {
        if (run && run.length > 1) {
          let z = 0;
          for (let k = 0; k < run.length; k++) z += pz[run[k]];
          let it = itemPool[itemCount];
          if (!it) { it = {}; itemPool[itemCount] = it; }
          itemCount++;
          it.z = z / run.length; it.layer = layer; it.kind = 1; it.ln = ln; it.idx = run; it.style = style; it.part = ln.part;
        }
        run = null;
      };
      for (let i = 0; i < n; i++) {
        const nn = ln.normals[i];
        nz[i] = nn[1] * sp + (-nn[0] * sy + nn[2] * cy) * cp;
      }
      for (let i = 0; i < lim; i++) {
        const a = i, b = (i + 1) % n;
        if (nz[a] > 0.02 && nz[b] > 0.02) {
          if (!run) run = [ids[a]];
          run.push(ids[b]);
        } else if (run) {
          pushRun();
        }
      }
      pushRun();
    }

    sortBuf.length = 0;
    for (let k = 0; k < itemCount; k++) sortBuf.push(itemPool[k]);
    sortBuf.sort((a, b) => (a.z - b.z) || (a.layer - b.layer));

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let ii = 0; ii < sortBuf.length; ii++) {
      const it = sortBuf[ii];
      const dim = Boolean(selected && it.part !== selected);
      ctx.globalAlpha = (dim ? 0.16 : 1) * fadeK;
      if (it.kind === 0) {
        const f = it.f, paint = it.grad || it.col;
        ctx.fillStyle = paint;
        ctx.strokeStyle = paint;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(px[f.a], py[f.a]);
        ctx.lineTo(px[f.b], py[f.b]);
        ctx.lineTo(px[f.c], py[f.c]);
        ctx.closePath();
        // Fill, then trace the same edge with the same paint: this covers the
        // hair-thin gaps that otherwise show between neighbours and make the
        // suit look like a set of tiles.
        ctx.fill();
        ctx.stroke();
      } else {
        const idx = it.idx, st = it.style, off = st.w * scale * 0.17;
        ctx.beginPath();
        ctx.moveTo(px[idx[0]], py[idx[0]]);
        for (let k = 1; k < idx.length; k++) ctx.lineTo(px[idx[k]], py[idx[k]]);
        if (st.fill) {
          ctx.closePath();
          ctx.fillStyle = st.core;
          ctx.fill();
        } else {
          ctx.strokeStyle = st.core;
          ctx.lineWidth = st.w * scale;
          ctx.stroke();
        }
        if (st.hl) {
          const glow = Boolean(st.glow) && !dim;
          if (glow) { ctx.shadowColor = 'rgba(150,200,255,0.7)'; ctx.shadowBlur = st.glow * (scale / 360); }
          ctx.strokeStyle = st.hl;
          ctx.lineWidth = st.hw * scale;
          ctx.beginPath();
          ctx.moveTo(px[idx[0]] - off, py[idx[0]] - off);
          for (let k = 1; k < idx.length; k++) ctx.lineTo(px[idx[k]] - off, py[idx[k]] - off);
          ctx.stroke();
          if (glow) { ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; }
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  function draw(t, still, dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Deep-space backdrop with a blueprint grid, dust and a dark edge. Built
    // once per size in an offscreen canvas and then copied in each frame.
    // In camera projection the canvas stays clear, so the live camera shows through.
    if (!arOn) {
      if (!bgCanvas) bgCanvas = buildBg();
      if (bgCanvas) {
        ctx.drawImage(bgCanvas, 0, 0);
      } else {
        if (!bgGrad) {
          bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
          bgGrad.addColorStop(0, '#061a33');
          bgGrad.addColorStop(0.55, '#030f1f');
          bgGrad.addColorStop(1, '#01060d');
        }
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);
      }
    }

    cy = Math.cos(yaw); sy = Math.sin(yaw);
    cp = Math.cos(pitch); sp = Math.sin(pitch);
    if (arOn) {
      // Camera projection: the hologram sits where the user put it and is about
      // 62% of the stage tall at size 1.
      scale = (h / 1.92) * 0.62 * arSize;
      ox = w * arX;
      oy = h * arY;
    } else {
      // Fill the screen. On a phone the hint line sits at the top, so keep the head below it.
      // A phone screen is narrow, so let the figure use nearly the full width there.
      const small = window.innerWidth < 641;
      const topReserve = small ? infoReserve : 6;
      const bottomReserve = small ? 6 : 6;
      const availH = Math.max(120, h - topReserve - bottomReserve);
      scale = Math.min(w * (small ? 0.85 : 0.62), availH / 1.92) * zoom;
      ox = w * 0.5;
      oy = topReserve + availH * 0.5;

      drawHalo();
      drawFloor(t, still);
      drawBeam(t);
    }

    if (arOn && armOn) {
      drawArmSuit(t, dt);
      return;
    }

    if (current.id === 'spider-man' || HERO_MAT[current.id]) {
      drawSolid(current.id);
    } else {
    // Body: dim parts first, then the selected part bright on top.
    // Each segment can have a tone (red, blue, web, ink, metal) and its own colour.
    const segs = modelFor(current);
    const col = current.colors;
    const tones = col.tones || {};
    const buckets = new Map();
    for (const s of segs) {
      const lvl = selected && s.part !== selected ? 'dim' : ((s.bright || (selected && s.part === selected)) ? 'hot' : 'mid');
      const tone = s.tone || '';
      const key = lvl + '|' + tone;
      let b = buckets.get(key);
      if (!b) { b = { lvl: lvl, tone: tone, segs: [] }; buckets.set(key, b); }
      b.segs.push(s);
    }
    const lvlRank = { dim: 0, mid: 1, hot: 2 };
    const toneOrder = ['blue', 'red', 'belt', 'back', 'web', 'lens', 'ink', 'metal'];
    const rankOf = (t) => { const i = toneOrder.indexOf(t); return i < 0 ? 2 : i; };
    const order = Array.from(buckets.values()).sort((a, b) => (lvlRank[a.lvl] - lvlRank[b.lvl]) || (rankOf(a.tone) - rankOf(b.tone)));
    const base = { dim: col.dim, mid: col.mid, hot: col.hot };
    for (const b of order) {
      const tp = (b.tone && tones[b.tone]) || {};
      const color = tp[b.lvl] || base[b.lvl] || col.mid;
      let alpha = b.lvl === 'dim' ? 0.16 : b.lvl === 'hot' ? 0.98 : 0.72;
      let width = b.lvl === 'dim' ? 1 : b.lvl === 'hot' ? 1.9 : 1.25;
      let glow = b.lvl === 'dim' ? 0 : b.lvl === 'hot' ? 12 : 5;
      if (b.tone === 'web') {
        alpha *= b.lvl === 'dim' ? 0.9 : 0.62;
        width *= 0.72;
        glow = Math.min(glow, 5);
      } else if (b.tone === 'lens') {
        alpha = b.lvl === 'dim' ? 0.18 : b.lvl === 'hot' ? 0.98 : 0.84;
        width *= 1.1;
      } else if (b.tone === 'ink' || b.tone === 'metal') {
        width *= 1.08;
      }
      strokeSegs(b.segs, color, alpha, width, glow);
    }
    }

    // Title block on the canvas (small HUD text). Hidden during camera projection.
    if (!arOn) {
      ctx.save();
      ctx.fillStyle = 'rgba(160, 225, 255, 0.58)';
      ctx.font = '600 10px ui-monospace, Menlo, Consolas, monospace';
      // When the real record panel is open it covers the bottom-left corner, so skip that line there.
      if (!fileOpen()) ctx.fillText('SUBJECT: ' + current.subject + ' · ' + current.name.toUpperCase(), 16, h - 16);
      ctx.textAlign = 'right';
      ctx.fillText(selected ? 'PART: ' + selected.toUpperCase() : 'PARTS: ' + partsNow().length, w - 16, h - 16);
      ctx.restore();
      drawHud(t);
      drawScanBand(t);
      drawSparks(t);
    }
  }

  function frame(ts) {
    if (!open) return;
    const raw = (ts - lastT) / 1000 || 0;
    const dt = Math.min(0.05, raw);
    lastT = ts;
    // If frames arrive slowly, draw fewer pixels so the turn stays smooth. Go back up when frames are fast again.
    if (raw > 0 && raw < 0.2) {
      if (raw > 0.030) { smoothSlow++; smoothFast = 0; } else { smoothFast++; if (smoothSlow > 0) smoothSlow--; }
      if (smoothSlow > 10 && !smoothOff) { smoothOff = true; smoothSlow = 0; smoothFast = 0; }
      else if (smoothOff && smoothFast > 160) { smoothOff = false; smoothSlow = 0; smoothFast = 0; }
      if (raw > 0.026) { slowFrames++; fastFrames = 0; }
      else { fastFrames++; if (slowFrames > 0) slowFrames--; }
      if (slowFrames > 16 && quality > 0.4) {
        quality = Math.max(0.4, quality * 0.8);
        slowFrames = 0; fastFrames = 0;
        resize();
      } else if (fastFrames > 300 && quality < 1) {
        quality = Math.min(1, quality * 1.25);
        slowFrames = 0; fastFrames = 0;
        resize();
      }
    }
    const still = reduceMotion.matches;
    if (autoSpin && !arOn && !still && pointers.size === 0) yaw += dt * 0.45;
    draw(ts, still, dt);
    raf = requestAnimationFrame(frame);
  }

  function show() {
    if (!root) buildDom();
    root.hidden = false;
    open = true;
    quality = 1; slowFrames = 0; fastFrames = 0;
    smoothOff = false; smoothSlow = 0; smoothFast = 0;
    resize();
    select(selected);
    renderFile();
    // Open the real record by itself on wide screens. On a phone it stays behind the "Real file" button.
    toggleFile(window.innerWidth >= 900);
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }

  function close() {
    if (!root || !open) return;
    stopHand();
    stopAr();
    open = false;
    cancelAnimationFrame(raf);
    root.hidden = true;
  }

  function openView(heroId, partId, opts) {
    if (!root) buildDom();
    setHero(heroId || 'spider-man', partId || null);
    if (opts && opts.suit) setSuit(opts.suit);
    show();
    if (opts && opts.ar) {
      const p = toggleAr(true);
      if (opts.arm) Promise.resolve(p).then((ok) => { if (ok && open && arOn) toggleArm(true); });
    } else if (opts && opts.arm) {
      toggleArm(true);
    }
  }

  // Make a brand-new design and show it in the viewer. "suit" or "weapon".
  // The design is added to this tab's list, so parts and projection work as usual.
  function designView(kind) {
    if (!root) buildDom();
    const theme = designPick(DESIGN_THEMES);
    const prefix = designPick(DESIGN_PREFIX);
    const d = kind === 'weapon' ? newWeaponDesign(prefix, theme) : newSuitDesign(prefix, theme);
    DESIGNS.push(d);
    if (DESIGNS.length > 12) DESIGNS.shift();
    setHero(d.id, null);
    show();
    // A new design opens with the real file closed, so the model has room.
    toggleFile(false);
    return { id: d.id, name: d.name, kind: d.kind, parts: d.parts.map((p) => ({ id: p.id, name: p.name })) };
  }

  window.addEventListener('resize', () => { if (open) resize(); });
  document.addEventListener('visibilitychange', () => {
    if (open && document.hidden) { if (arOn) stopAr(); return; }
    if (open && !document.hidden) { lastT = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
  });

  window.JarvisHolo = {
    open: openView,
    close: close,
    isOpen: function () { return open; },
    project: toggleAr,
    isProjecting: function () { return arOn; },
    arm: toggleArm,
    isArm: function () { return armOn; },
    // Suits: list the suits of a hero, pick one for the hero on screen, or read the current one.
    suits: function (heroId) {
      const list = SUITS[heroId || current.id] || [];
      return list.map((s) => ({ id: s.id, name: s.name, note: s.note }));
    },
    setSuit: function (suitId) {
      if (!root) buildDom();
      return setSuit(suitId);
    },
    suit: function () { return currentSuitId(current.id); },
    design: designView,
    heroes: HEROES.map((h) => ({ id: h.id, name: h.name })),
    heroInfo: function (id) {
      const h = findHero(id);
      return { id: h.id, name: h.name, realName: h.subject, fact: h.fact, brief: h.brief, parts: h.parts.map((p) => ({ id: p.id, name: p.name })), suits: (SUITS[h.id] || []).map((s) => ({ id: s.id, name: s.name })) };
    },
    // Used by the automated check to test the print files.
    stl: function (heroId, partId) { return trianglesToStl(stlFor(findHero(heroId), partId)); },
    // Used by the automated check: draw the arm suit with made-up hand points
    // (points in 0..1 picture space, 21 of them, like the hand tracker gives).
    armTest: function (pts) {
      if (!root) buildDom();
      if (!open) show();
      autoSpin = false;
      if (!arOn) { arOn = true; if (root) root.classList.add('ar'); }
      armOn = true;
      armTargetPts = (Array.isArray(pts) && pts.length >= 21) ? pts : null;
      armAlpha = armTargetPts ? 0.4 : armAlpha;
      setArButtons();
      return { arm: armOn, ar: arOn, pts: Boolean(armTargetPts) };
    }
  };
})();
