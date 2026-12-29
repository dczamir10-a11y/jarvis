#!/usr/bin/env node
// Open Jarvis like a PC app: its own window, no address bar, full screen.
// Uses the browser already installed on the computer (Chrome, Edge, Brave or
// Chromium) in "app mode". No extra packages are needed.
//
//   npm run app                      full-screen app window
//   npm run app -- --windowed        normal window with a title bar
//   npm run app -- --url=<address>   use another address (default: this server)
//   npm run app -- --dry             only print what would run
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

function readEnvValue(key) {
  try {
    const text = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
    const m = text.match(new RegExp('^\\s*' + key + '\\s*=\\s*(.*)$', 'm'));
    if (!m) return '';
    return m[1].trim().replace(/^['"]|['"]$/g, '');
  } catch (err) {
    return '';
  }
}

function reachable(url, timeoutMs) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(url); } catch (err) { resolve(false); return; }
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.get({ hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: '/healthz', timeout: timeoutMs || 800 }, (res) => {
      res.resume();
      resolve(res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

// Which address to open: --url, JARVIS_URL, then this computer's server
// (http://localhost:PORT) when it answers, else PUBLIC_URL from .env.
async function pickUrl() {
  const arg = process.argv.find((a) => a.startsWith('--url='));
  if (arg) return arg.slice('--url='.length);
  if (process.env.JARVIS_URL) return process.env.JARVIS_URL;
  const port = readEnvValue('PORT') || process.env.PORT || '3000';
  const local = `http://localhost:${port}`;
  if (await reachable(local, 800)) return local;
  const pub = readEnvValue('PUBLIC_URL') || process.env.PUBLIC_URL || '';
  if (pub) return pub;
  console.log(`Jarvis does not answer at ${local} yet. Start it first with: npm start`);
  return local;
}

function onPath(name) {
  const dirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', ''] : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      const p = path.join(dir, name + ext);
      try { if (fs.statSync(p).isFile()) return p; } catch (err) { /* keep looking */ }
    }
  }
  return '';
}

function firstExisting(list) {
  return list.find((p) => {
    try { return Boolean(p) && fs.existsSync(p); } catch (err) { return false; }
  }) || '';
}

// Every installed browser that can run an app-mode window, best first.
function findBrowsers() {
  const out = [];
  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || '';
    const rel = [
      ['Google\\Chrome\\Application\\chrome.exe', pf, pf86, local],
      ['Microsoft\\Edge\\Application\\msedge.exe', pf86, pf, local],
      ['BraveSoftware\\Brave-Browser\\Application\\brave.exe', pf, pf86, local],
      ['Chromium\\Application\\chrome.exe', local, pf, pf86]
    ];
    for (const [exe, ...bases] of rel) {
      const hit = firstExisting(bases.filter(Boolean).map((b) => path.join(b, exe)));
      if (hit) out.push(hit);
    }
    return out;
  }
  if (process.platform === 'darwin') {
    const apps = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    ];
    const home = process.env.HOME || '';
    if (home) apps.push(path.join(home, 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'));
    const hit = firstExisting(apps);
    if (hit) out.push(hit);
    return out;
  }
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable', 'brave-browser']) {
    const hit = onPath(name);
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out;
}

function appArgs(url, windowed) {
  const args = ['--app=' + url, '--no-first-run', '--no-default-browser-check'];
  if (!windowed) args.push('--start-fullscreen');
  return args;
}

// Open the Jarvis app window. Resolves to { ok, browser, args, child }.
async function openApp(opts) {
  const o = opts || {};
  const dry = process.argv.includes('--dry');
  const windowed = process.argv.includes('--windowed');
  const url = o.url || await pickUrl();
  const forced = o.browser || ((process.argv.find((a) => a.startsWith('--browser=')) || '').slice('--browser='.length));
  const list = forced ? [forced] : findBrowsers();
  const browser = list[0];
  if (!browser || (forced && !fs.existsSync(forced))) {
    console.log('No Chrome, Edge, Brave or Chromium browser was found on this computer.');
    console.log('Install one of them, then run "npm run app" again. Or just open ' + url + ' in any browser.');
    return { ok: false, error: 'no_browser', url };
  }
  const args = appArgs(url, windowed);
  if (dry) {
    console.log('Would run: ' + browser + ' ' + args.join(' '));
    return { ok: true, dry: true, browser, args, url };
  }
  let child;
  try {
    child = spawn(browser, args, { detached: true, stdio: 'ignore' });
  } catch (err) {
    console.log('Could not start the browser: ' + err.message);
    return { ok: false, error: err.message, browser, url };
  }
  child.on('error', (err) => console.log('Browser error: ' + err.message));
  child.unref();
  console.log('J.A.R.V.I.S. app window opened: ' + url);
  console.log('F11 switches full screen on or off. Alt+F4 (Cmd+Q on a Mac) closes it.');
  return { ok: true, browser, args, url, child };
}

if (require.main === module) {
  openApp().then((r) => {
    if (!r.ok) process.exitCode = 1;
  }).catch((err) => {
    console.log('Could not open the app window: ' + (err && err.message ? err.message : err));
    process.exitCode = 1;
  });
}

module.exports = { openApp, pickUrl, findBrowsers, appArgs, reachable, readEnvValue };
