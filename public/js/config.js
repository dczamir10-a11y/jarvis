/*
 * J.A.R.V.I.S. overlay configuration.
 *
 * Every coordinate that positions something on top of the interface photo lives here.
 *   - left / width / right / cx / d   are percentages of the STAGE WIDTH
 *   - top / bottom / height / cy      are percentages of the STAGE HEIGHT
 * The stage always keeps the exact aspect ratio of the photo, so these stay aligned
 * at any screen size.
 *
 * Press D in the app to outline every area and check the alignment by eye.
 * The values below were measured from the photo (1672 x 941) and verified against it.
 */
window.JARVIS_CONFIG = {
  image: {
    src: './assets/interface.png',
    width: 1672,
    height: 941,
    background: '#01070d'
  },

  // Rectangular overlay areas (percent of the stage).
  areas: {
    // Live clock over "10:24 PM" (covers the printed time with the photo's own background tone).
    // The box starts a little to the left of the printed digits so 12-hour and longer dates fit at any width.
    clock: { left: 82.5, top: 3.3, width: 8.1, height: 3.7 },
    // Live date over "Mon, Apr 28".
    date: { left: 82.5, top: 6.95, width: 8.1, height: 2.65 },
    // State word over "Online" (the frame line on the right starts at about x = 11 %, so this box stops before it).
    status: { left: 3.65, top: 91.9, width: 7.45, height: 2.7 },
    // Caption dock. Anchored to the bottom so it grows upward as captions appear.
    caption: { left: 22.0, width: 56.0, bottom: 7.4 },
    // Timer / reminder alert (below the hands-free notice so the two never overlap).
    toast: { left: 30.0, top: 15.4, width: 40.0 },
    // "Open link" confirm dialog.
    dialog: { left: 34.0, top: 33.0, width: 32.0 },
    // Shared by the three sidebar panels (timers, transcript, settings).
    panel: { left: 8.8, top: 21.0, width: 21.5, height: 55.0 },
    // Hands-free notice, top centre.
    hf: { left: 36.5, top: 9.8, width: 27.0 },
    // Technical error text, bottom right.
    tech: { right: 2.6, bottom: 2.2, width: 27.0 },
    // Short hint shown at boot when the browser has not unlocked sound yet.
    soundHint: { left: 39.0, top: 15.4, width: 22.0 },
    // Debug banner, top centre (visible only while debug mode is on).
    debugHint: { left: 36.0, top: 2.0, width: 28.0 },

    // Invisible click areas over the five sidebar icons in the photo.
    'icon-home': { left: 1.55, top: 27.2, width: 4.1, height: 5.3 },
    'icon-grid': { left: 1.55, top: 36.0, width: 4.1, height: 5.3 },
    'icon-calendar': { left: 1.55, top: 44.2, width: 4.1, height: 5.3 },
    'icon-mail': { left: 1.55, top: 52.4, width: 4.1, height: 5.3 },
    'icon-gear': { left: 1.55, top: 60.5, width: 4.1, height: 5.3 }
  },

  // Circular areas, positioned by centre (cx, cy) and diameter (d), all in percent of the stage width for d.
  circles: {
    // The inner core of the photo: click or tap here to talk.
    coreHit: { cx: 50.35, cy: 45.5, d: 29.0 },
    // The green "Online" dot in the bottom-left corner. The overlay dot changes colour with the state.
    statusDot: { cx: 2.72, cy: 93.25, d: 0.94 }
  },

  // Animation layer. Everything here blends over the photo with mix-blend-mode: screen.
  fx: {
    // Breathing glow over the core. d = diameter in percent of stage width.
    glow: { cx: 50.35, cy: 45.5, d: 29.0 },

    // Square SVG that holds the rotating arcs. d = side length in percent of stage width.
    rings: { cx: 50.35, cy: 45.5, d: 40.0 },

    // Speaking waveform, drawn over the heartbeat line inside the core.
    waveform: { left: 41.9, top: 48.55, width: 16.9, height: 5.5 },

    // Number of drifting star particles. Kept low for a calm, minimal look.
    particles: 10,

    /*
     * Rotating arcs. r = radius in percent of stage width (measured from the photo's rings).
     * width, dash and offset are in the SVG's 1000 x 1000 viewBox units.
     * speed is relative; dir is 1 (clockwise) or -1. The state decides the global speed
     * (degrees per second = dir * speed * states[state].ring * 2.4).
     */
    arcs: [
      { r: 12.35, width: 5.0, dash: '95 275', offset: 10, dir: 1, speed: 1.0, opacity: 0.30, color: '#9deeff' },
      { r: 13.55, width: 8.0, dash: '190 400', offset: 120, dir: -1, speed: 0.8, opacity: 0.24, color: '#8fe6ff' },
      { r: 14.85, width: 3.5, dash: '70 230', offset: 40, dir: 1, speed: 1.4, opacity: 0.20, color: '#8fe6ff' },
      { r: 16.15, width: 6.0, dash: '150 470', offset: 200, dir: -1, speed: 0.65, opacity: 0.17, color: '#7fdcff' },
      { r: 17.35, width: 3.0, dash: '55 400', offset: 30, dir: 1, speed: 1.8, opacity: 0.15, color: '#7fdcff' },
      { r: 18.35, width: 4.0, dash: '80 560', offset: 300, dir: -1, speed: 1.1, opacity: 0.13, color: '#6fd4ff' },
      { r: 19.15, width: 2.5, dash: '40 700', offset: 90, dir: 1, speed: 1.5, opacity: 0.11, color: '#6fd4ff' }
    ],

    /*
     * Ring rotation speed for each state, in "degrees per second per speed unit" (multiplied by the arc's own speed).
     * glow is the resting brightness of the core glow (0 to 1).
     */
    states: {
      boot: { ring: 26, glow: 0.06, tint: 'cyan' },
      idle: { ring: 1.0, glow: 0.14, tint: 'cyan' },
      listening: { ring: 1.6, glow: 0.18, tint: 'cyan' },
      thinking: { ring: 14.0, glow: 0.20, tint: 'cyan' },
      speaking: { ring: 3.4, glow: 0.18, tint: 'cyan' },
      error: { ring: 0.5, glow: 0.22, tint: 'amber' }
    }
  }
};
