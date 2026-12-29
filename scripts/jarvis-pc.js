#!/usr/bin/env node
// "npm run pc": start the computer helper AND open Jarvis as a full-screen app
// window, together. Closing the helper window (or Ctrl+C) also closes the app.
// Extra arguments go to the helper, for example: npm run pc -- --pair
'use strict';

const path = require('path');
const { spawn } = require('child_process');
const { openApp } = require('./jarvis-app');

const ROOT = path.resolve(__dirname, '..');
const helperArgs = [path.join(ROOT, 'helper', 'jarvis-helper.js'), ...process.argv.slice(2)];

console.log('Starting the computer helper and opening the Jarvis app window...');
const helper = spawn(process.execPath, helperArgs, { cwd: ROOT, stdio: 'inherit' });

let appChild = null;
let closing = false;

function closeApp() {
  if (appChild) {
    try { appChild.kill(); } catch (err) { /* already closed */ }
    appChild = null;
  }
}

setTimeout(() => {
  openApp().then((r) => {
    if (r && r.ok && r.child) appChild = r.child;
  }).catch(() => {});
}, 1200);

process.on('SIGINT', () => {
  try { helper.kill('SIGINT'); } catch (err) { /* already closed */ }
});
process.on('SIGTERM', () => {
  try { helper.kill('SIGTERM'); } catch (err) { /* already closed */ }
});

helper.on('exit', (code, signal) => {
  if (closing) return;
  closing = true;
  closeApp();
  console.log('Helper stopped. The Jarvis app window has been closed.');
  process.exit(typeof code === 'number' ? code : (signal ? 0 : 1));
});
