#!/usr/bin/env node
'use strict';

/*
 * J.A.R.V.I.S. computer helper (runs on YOUR computer, not on the server).
 *
 *   npm run helper              pair (first time) and wait for approved actions
 *   npm run helper -- --pair    pair again with a new code from the Computer panel
 *   npm run helper -- --unpair  forget this computer's pairing
 *
 * The helper talks to the Jarvis server over HTTPS/HTTP and only runs the fixed
 * action list below: open an app from a small allowlist, type text, press a key
 * or key combo, move the mouse, click, or scroll. It cannot run shell commands.
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const readline = require('node:readline');
const { spawnSync, spawn } = require('node:child_process');

const CONFIG_FILE = path.join(__dirname, '.device.json');
const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';
const IS_LINUX = process.platform === 'linux';
const VERSION = '1.0.0';

// ---------------------------------------------------------------------------
// App names (same canonical list as the server)
// ---------------------------------------------------------------------------
const APP_LABELS = {
  notepad: 'Notepad', calculator: 'Calculator', paint: 'Paint', explorer: 'File Explorer',
  settings: 'Settings', cmd: 'Command Prompt', powershell: 'PowerShell', terminal: 'Terminal',
  chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', browser: 'your browser',
  spotify: 'Spotify', word: 'Word', excel: 'Excel', powerpoint: 'PowerPoint', outlook: 'Outlook',
  discord: 'Discord', steam: 'Steam', vscode: 'Visual Studio Code', taskmgr: 'Task Manager',
  camera: 'Camera', photos: 'Photos', control: 'Control Panel', store: 'Microsoft Store'
};

const WIN_APPS = {
  notepad: ['notepad.exe'], calculator: ['calc.exe'], paint: ['mspaint.exe'], explorer: ['explorer.exe'],
  settings: ['ms-settings:'], cmd: ['cmd.exe'], powershell: ['powershell.exe'],
  terminal: ['wt.exe', 'powershell.exe'], chrome: ['chrome.exe'], edge: ['msedge.exe'],
  firefox: ['firefox.exe'], browser: ['https://www.google.com'], spotify: ['spotify:'],
  word: ['winword.exe'], excel: ['excel.exe'], powerpoint: ['powerpnt.exe'], outlook: ['outlook.exe'],
  discord: ['discord://'], steam: ['steam://open/main'], vscode: ['code'], taskmgr: ['taskmgr.exe'],
  camera: ['microsoft.windows.camera:'], photos: ['ms-photos:'], control: ['control.exe'],
  store: ['ms-windows-store:']
};

const MAC_APPS = {
  notepad: ['TextEdit'], calculator: ['Calculator'], paint: ['Preview'], explorer: ['Finder'],
  settings: ['System Settings'], cmd: ['Terminal'], powershell: ['Terminal'], terminal: ['Terminal'],
  chrome: ['Google Chrome'], edge: ['Microsoft Edge'], firefox: ['Firefox'], browser: ['__URL__https://www.google.com'],
  spotify: ['Spotify'], word: ['Microsoft Word'], excel: ['Microsoft Excel'], powerpoint: ['Microsoft PowerPoint'],
  outlook: ['Microsoft Outlook'], discord: ['Discord'], steam: ['Steam'], vscode: ['Visual Studio Code'],
  taskmgr: ['Activity Monitor'], camera: ['Photo Booth'], photos: ['Photos'], control: ['System Settings'],
  store: ['App Store']
};

const LINUX_APPS = {
  notepad: ['gedit', 'kate', 'mousepad', 'xed'], calculator: ['gnome-calculator', 'kcalc', 'galculator'],
  paint: ['gimp', 'krita'], explorer: ['nautilus', 'dolphin', 'thunar', 'nemo'],
  settings: ['gnome-control-center', 'systemsettings', 'xfce4-settings-manager'],
  cmd: ['x-terminal-emulator', 'gnome-terminal', 'konsole', 'xfce4-terminal'],
  powershell: ['x-terminal-emulator', 'gnome-terminal', 'konsole', 'xfce4-terminal'],
  terminal: ['x-terminal-emulator', 'gnome-terminal', 'konsole', 'xfce4-terminal'],
  chrome: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'],
  edge: ['microsoft-edge', 'microsoft-edge-stable'], firefox: ['firefox'],
  browser: ['__URL__https://www.google.com'], spotify: ['spotify'],
  word: ['libreoffice', '--writer'], excel: ['libreoffice', '--calc'], powerpoint: ['libreoffice', '--impress'],
  outlook: ['thunderbird'], discord: ['discord'], steam: ['steam'], vscode: ['code', 'codium'],
  taskmgr: ['gnome-system-monitor', 'ksysguard'], camera: ['cheese'], photos: ['eog', 'gwenview'],
  control: ['gnome-control-center', 'systemsettings'], store: ['gnome-software', 'plasma-discover']
};

// ---------------------------------------------------------------------------
// Keys: canonical "ctrl+shift+c" -> OS key codes
// ---------------------------------------------------------------------------
const KEY_NAMES = [
  'enter', 'tab', 'escape', 'space', 'backspace', 'delete', 'insert', 'up', 'down', 'left', 'right',
  'home', 'end', 'pageup', 'pagedown', 'win',
  'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12'
];

const WIN_VK = {
  enter: 0x0D, tab: 0x09, escape: 0x1B, space: 0x20, backspace: 0x08, delete: 0x2E, insert: 0x2D,
  up: 0x26, down: 0x28, left: 0x25, right: 0x27, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22,
  win: 0x5B, ctrl: 0x11, alt: 0x12, shift: 0x10
};
for (let i = 1; i <= 12; i++) WIN_VK['f' + i] = 0x6F + i;

const MAC_KEYCODES = {
  a: 0, s: 1, d: 2, f: 3, h: 4, g: 5, z: 6, x: 7, c: 8, v: 9, b: 11, q: 12, w: 13, e: 14, r: 15,
  y: 16, t: 17, '1': 18, '2': 19, '3': 20, '4': 21, '6': 22, '5': 23, '9': 25, '7': 26, '8': 28, '0': 29,
  o: 31, u: 32, i: 34, p: 35, l: 37, j: 38, k: 40, n: 45, m: 46,
  tab: 48, space: 49, backspace: 51, escape: 53, delete: 117, home: 115, end: 119, pageup: 116,
  pagedown: 121, left: 123, right: 124, down: 125, up: 126,
  f1: 122, f2: 120, f3: 99, f4: 118, f5: 96, f6: 97, f7: 98, f8: 100, f9: 101, f10: 109, f11: 103, f12: 111,
  win: 55, ctrl: 59, alt: 58, shift: 56, enter: 36
};
const MAC_MODS = { ctrl: 'control down', alt: 'option down', shift: 'shift down', win: 'command down' };

const XDO_KEYS = {
  enter: 'Return', tab: 'Tab', escape: 'Escape', space: 'space', backspace: 'BackSpace', delete: 'Delete',
  insert: 'Insert', up: 'Up', down: 'Down', left: 'Left', right: 'Right', home: 'Home', end: 'End',
  pageup: 'Prior', pagedown: 'Next', win: 'Super_L'
};
for (let i = 1; i <= 12; i++) XDO_KEYS['f' + i] = 'F' + i;
const XDO_MODS = { ctrl: 'ctrl', alt: 'alt', shift: 'shift', win: 'super' };

function keyParts(key) {
  const m = String(key || '').toLowerCase().match(/^(?:(ctrl|alt|shift|win)\+)*(?:([a-z0-9])|(enter|tab|escape|space|backspace|delete|insert|up|down|left|right|home|end|pageup|pagedown|win|f(?:1[0-2]|[1-9])))$/);
  if (!m) return null;
  const raw = String(key).toLowerCase().split('+');
  return { mods: raw.slice(0, -1), base: raw[raw.length - 1] };
}

function prettyKey(key) {
  const parts = String(key || '').split('+');
  const names = { ctrl: 'Control', alt: 'Alt', shift: 'Shift', win: 'Windows', enter: 'Enter', tab: 'Tab', escape: 'Escape', space: 'Space', backspace: 'Backspace', delete: 'Delete', insert: 'Insert', pageup: 'Page Up', pagedown: 'Page Down' };
  const base = parts.pop() || '';
  const label = names[base] || (base.length === 1 ? base.toUpperCase() : base.toUpperCase());
  return [...parts.map((p) => names[p] || p), label].join(' + ');
}

// ---------------------------------------------------------------------------
// Windows: PowerShell scripts (no extra packages needed)
// ---------------------------------------------------------------------------
const PS_PRELUDE = [
  "$ErrorActionPreference = 'Stop'",
  'Add-Type -AssemblyName System.Windows.Forms',
  'Add-Type @"',
  'using System;',
  'using System.Runtime.InteropServices;',
  'public class JarvisInput {',
  '  public struct POINT { public int X; public int Y; }',
  '  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);',
  '  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT lpPoint);',
  '  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, int dwData, UIntPtr dwExtraInfo);',
  '  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);',
  '}',
  '"@'
].join('\n');

function psQuote(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

function runPowerShell(script) {
  const full = PS_PRELUDE + '\n' + script + '\n';
  const encoded = Buffer.from(full, 'utf16le').toString('base64');
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', encoded], {
    encoding: 'utf8', timeout: 12000, windowsHide: true
  });
  if (r.error) {
    if (r.error.code === 'ENOENT') throw new Error('Windows PowerShell was not found');
    throw new Error(r.error.message || 'PowerShell failed');
  }
  if (r.status !== 0) {
    const line = String(r.stderr || r.stdout || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)[0];
    throw new Error(line || 'PowerShell could not complete the action');
  }
}

function winScript(app) {
  const targets = WIN_APPS[app];
  if (!targets) throw new Error('that app is not on my list');
  const lines = [];
  lines.push('$targets = @(' + targets.map(psQuote).join(', ') + ')');
  lines.push('$last = ""');
  lines.push('foreach ($t in $targets) {');
  lines.push('  try { Start-Process -FilePath $t -ErrorAction Stop; exit 0 } catch { $last = $_.Exception.Message }');
  lines.push('}');
  lines.push('throw ("Could not find " + ' + psQuote(APP_LABELS[app] || app) + ' + ". " + $last)');
  return lines.join('\n');
}

function winOpen(app) {
  runPowerShell(winScript(app));
}

function winMove(params) {
  if (params.to === 'center') {
    runPowerShell(
      '$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds\n' +
      '[JarvisInput]::SetCursorPos([int]($b.Width / 2), [int]($b.Height / 2)) | Out-Null'
    );
    return;
  }
  const dx = Math.trunc(Number(params.dx) || 0);
  const dy = Math.trunc(Number(params.dy) || 0);
  runPowerShell(
    "$p = New-Object 'JarvisInput+POINT'\n" +
    '[JarvisInput]::GetCursorPos([ref]$p) | Out-Null\n' +
    `[JarvisInput]::SetCursorPos($p.X + (${dx}), $p.Y + (${dy})) | Out-Null`
  );
}

function winClick(button) {
  const flags = button === 'right' ? [0x0008, 0x0010] : [0x0002, 0x0004];
  const one = (down, up) => `[JarvisInput]::mouse_event([uint32]${down}, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 45; [JarvisInput]::mouse_event([uint32]${up}, 0, 0, 0, [UIntPtr]::Zero)`;
  const script = button === 'double'
    ? [one(0x0002, 0x0004), 'Start-Sleep -Milliseconds 70', one(0x0002, 0x0004)].join('\n')
    : one(flags[0], flags[1]);
  runPowerShell(script);
}

function winScroll(clicks) {
  const delta = Math.max(-30, Math.min(30, Math.trunc(Number(clicks) || 0))) * 120;
  runPowerShell(`[JarvisInput]::mouse_event([uint32]0x0800, 0, 0, ${delta}, [UIntPtr]::Zero)`);
}

function winType(text) {
  const value = String(text).slice(0, 500);
  runPowerShell(
    '$old = $null; $had = $false\n' +
    'try { $old = Get-Clipboard -Raw -ErrorAction Stop; $had = $true } catch { }\n' +
    `Set-Clipboard -Value ${psQuote(value)}\n` +
    'Start-Sleep -Milliseconds 130\n' +
    "[System.Windows.Forms.SendKeys]::SendWait('^v')\n" +
    'Start-Sleep -Milliseconds 450\n' +
    "if ($had -and $null -ne $old) { try { Set-Clipboard -Value $old -ErrorAction Stop } catch { } }"
  );
}

// Arrow, navigation and Windows keys are "extended" keys in Windows.
const WIN_EXTENDED = new Set(['up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown', 'insert', 'delete', 'win']);

function winKeyScript(key) {
  const parts = keyParts(key);
  if (!parts) throw new Error('that key is not on my list');
  const codes = [];
  const ext = [];
  for (const mod of parts.mods) {
    if (WIN_VK[mod] === undefined) throw new Error('that key is not on my list');
    codes.push(WIN_VK[mod]);
    ext.push(WIN_EXTENDED.has(mod) ? 1 : 0);
  }
  const vk = WIN_VK[parts.base] !== undefined ? WIN_VK[parts.base] : parts.base.toUpperCase().charCodeAt(0);
  if (!vk) throw new Error('that key is not on my list');
  codes.push(vk);
  ext.push(WIN_EXTENDED.has(parts.base) ? 1 : 0);
  const up = ext.map((e) => 2 + e); // KEYEVENTF_KEYUP (2) plus KEYEVENTF_EXTENDEDKEY (1)
  return [
    `$codes = @(${codes.join(',')})`,
    `$ext = @(${ext.join(',')})`,
    `$up = @(${up.join(',')})`,
    'for ($i = 0; $i -lt $codes.Length; $i++) { [JarvisInput]::keybd_event([byte]$codes[$i], 0, [uint32]$ext[$i], [UIntPtr]::Zero); Start-Sleep -Milliseconds 25 }',
    'for ($i = $codes.Length - 1; $i -ge 0; $i--) { [JarvisInput]::keybd_event([byte]$codes[$i], 0, [uint32]$up[$i], [UIntPtr]::Zero); Start-Sleep -Milliseconds 25 }'
  ].join('\n');
}

function winKey(key) {
  runPowerShell(winKeyScript(key));
}

// ---------------------------------------------------------------------------
// macOS: AppleScript for apps/keys/text, Python Quartz for the mouse
// ---------------------------------------------------------------------------
function runCmd(file, args, timeout = 12000) {
  const r = spawnSync(file, args, { encoding: 'utf8', timeout, windowsHide: true });
  if (r.error) {
    if (r.error.code === 'ENOENT') throw new Error(file + ' was not found');
    throw new Error(r.error.message || (file + ' failed'));
  }
  if (r.status !== 0) {
    const line = String(r.stderr || r.stdout || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)[0];
    throw new Error(line || (file + ' failed'));
  }
  return String(r.stdout || '');
}

function osa(lines) {
  const args = [];
  for (const line of lines) { args.push('-e', line); }
  return runCmd('osascript', args);
}

function macOpen(app) {
  const targets = MAC_APPS[app];
  if (!targets) throw new Error('that app is not on my list');
  const t = targets[0];
  if (t.startsWith('__URL__')) { runCmd('open', [t.slice(7)]); return; }
  runCmd('open', ['-a', t]);
}

function applescriptString(text) {
  return '"' + String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

function macType(text) {
  const lines = ['tell application "System Events"'];
  const parts = String(text).slice(0, 500).split(/(\n|\t)/);
  for (const part of parts) {
    if (!part) continue;
    if (part === '\n') lines.push('key code 36');
    else if (part === '\t') lines.push('key code 48');
    else lines.push('keystroke ' + applescriptString(part));
    lines.push('delay 0.01');
  }
  lines.push('end tell');
  osa(lines);
}

function macKey(key) {
  const parts = keyParts(key);
  if (!parts) throw new Error('that key is not on my list');
  const code = MAC_KEYCODES[parts.base];
  if (code === undefined) throw new Error('that key is not on my list');
  if (parts.base === 'win' && !parts.mods.length) { osa(['tell application "System Events" to key code 55 using command down']); return; }
  const mods = parts.mods.map((m) => MAC_MODS[m]).filter(Boolean);
  osa(['tell application "System Events" to key code ' + code + (mods.length ? ' using {' + mods.join(', ') + '}' : '')]);
}

const MAC_MOUSE_PY = [
  'import sys, time',
  'import Quartz',
  'op = sys.argv[1]',
  'args = sys.argv[2:]',
  'def post_mouse(t, x, y):',
  '    e = Quartz.CGEventCreateMouseEvent(None, t, (x, y), 0)',
  '    Quartz.CGEventPost(Quartz.kCGHIDEventTap, e)',
  'loc = Quartz.CGEventGetLocation(Quartz.CGEventCreate(None))',
  'x, y = int(loc.x), int(loc.y)',
  'if op == "move":',
  '    if args and args[0] == "center":',
  '        b = Quartz.CGDisplayBounds(Quartz.CGMainDisplayID())',
  '        x, y = int(b.size.width / 2), int(b.size.height / 2)',
  '    else:',
  '        x += int(args[0]); y += int(args[1])',
  '    Quartz.CGWarpMouseCursorPosition((x, y))',
  '    post_mouse(Quartz.kCGEventMouseMoved, x, y)',
  'elif op == "click":',
  '    button = args[0]',
  '    down = Quartz.kCGEventRightMouseDown if button == "right" else Quartz.kCGEventLeftMouseDown',
  '    up = Quartz.kCGEventRightMouseUp if button == "right" else Quartz.kCGEventLeftMouseUp',
  '    count = 2 if button == "double" else 1',
  '    for i in range(count):',
  '        post_mouse(down, x, y); time.sleep(0.04); post_mouse(up, x, y)',
  '        if i + 1 < count: time.sleep(0.09)',
  'elif op == "scroll":',
  '    e = Quartz.CGEventCreateScrollWheelEvent(None, Quartz.kCGScrollEventUnitLine, 1, int(args[0]))',
  '    Quartz.CGEventPost(Quartz.kCGHIDEventTap, e)'
].join('\n');

function macMouse(op, args) {
  try {
    runCmd('python3', ['-c', MAC_MOUSE_PY, op, ...args.map(String)]);
  } catch (err) {
    const msg = String((err && err.message) || err);
    if (/Quartz|No module named/i.test(msg)) {
      throw new Error('mouse control on a Mac needs Python 3 with Quartz (run: pip3 install pyobjc-framework-Quartz)');
    }
    if (/not allowed|assistive|accessibility|1002/i.test(msg)) {
      throw new Error('allow Accessibility access for Terminal (or node) in System Settings, then try again');
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Linux: xdotool (mouse + keyboard) and normal desktop apps
// ---------------------------------------------------------------------------
function hasCmd(name) {
  const r = spawnSync('which', [name], { encoding: 'utf8' });
  return r.status === 0;
}

function needXdotool() {
  if (!hasCmd('xdotool')) throw new Error('Linux needs xdotool for mouse and keyboard control (install it with: sudo apt install xdotool)');
}

function xdo(args) {
  return runCmd('xdotool', args);
}

function linuxOpen(app) {
  const targets = LINUX_APPS[app];
  if (!targets) throw new Error('that app is not on my list');
  if (targets[0].startsWith('__URL__')) {
    if (!hasCmd('xdg-open')) throw new Error('xdg-open was not found');
    spawn('xdg-open', [targets[0].slice(7)], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  // Entries that carry their own argument (for example libreoffice --writer).
  if (targets[0] === 'libreoffice') {
    if (!hasCmd('libreoffice')) throw new Error('LibreOffice was not found');
    spawn('libreoffice', [targets[1]], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  const found = targets.find((t) => hasCmd(t));
  if (!found) throw new Error((APP_LABELS[app] || app) + ' was not found on this computer');
  spawn(found, [], { detached: true, stdio: 'ignore' }).unref();
}

function linuxMouse(op, args) {
  needXdotool();
  if (op === 'move') {
    if (args[0] === 'center') {
      const geo = xdo(['getdisplaygeometry']).trim().split(/\s+/).map(Number);
      if (geo.length < 2) throw new Error('could not read the screen size');
      xdo(['mousemove', String(Math.round(geo[0] / 2)), String(Math.round(geo[1] / 2))]);
    } else {
      xdo(['mousemove_relative', '--', String(args[0]), String(args[1])]);
    }
  } else if (op === 'click') {
    const button = args[0];
    if (button === 'double') xdo(['click', '--repeat', '2', '--delay', '80', '1']);
    else xdo(['click', button === 'right' ? '3' : '1']);
  } else if (op === 'scroll') {
    const clicks = Math.trunc(Number(args[0]) || 0);
    if (!clicks) return;
    xdo(['click', '--repeat', String(Math.abs(clicks)), '--delay', '25', clicks > 0 ? '4' : '5']);
  }
}

function linuxKey(key) {
  needXdotool();
  const parts = keyParts(key);
  if (!parts) throw new Error('that key is not on my list');
  const base = XDO_KEYS[parts.base] || (parts.base === 'win' ? 'Super_L' : parts.base);
  if (!base) throw new Error('that key is not on my list');
  const combo = [...parts.mods.map((m) => XDO_MODS[m]).filter(Boolean), base].join('+');
  xdo(['key', '--clearmodifiers', combo]);
}

// ---------------------------------------------------------------------------
// Run one command from Jarvis
// ---------------------------------------------------------------------------
function cleanError(err) {
  return String((err && err.message) || err || 'unknown error')
    .replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
}

function executeDesktopCommand(action, params) {
  const p = params && typeof params === 'object' ? params : {};
  try {
    if (action === 'open_app') {
      const app = String(p.app || '');
      if (!APP_LABELS[app]) throw new Error('that app is not on my list');
      try {
        if (IS_WIN) winOpen(app);
        else if (IS_MAC) macOpen(app);
        else if (IS_LINUX) linuxOpen(app);
        else throw new Error('this operating system is not supported');
      } catch (err) {
        throw new Error('I could not open ' + APP_LABELS[app] + '. ' + cleanError(err));
      }
      return { ok: true, message: APP_LABELS[app] + ' is open' };
    }

    if (action === 'type_text') {
      const text = String(p.text == null ? '' : p.text).slice(0, 500);
      if (!text.trim()) throw new Error('there was no text to type');
      try {
        if (IS_WIN) winType(text);
        else if (IS_MAC) macType(text);
        else if (IS_LINUX) { needXdotool(); xdo(['type', '--delay', '18', '--clearmodifiers', '--', text]); }
        else throw new Error('this operating system is not supported');
      } catch (err) {
        throw new Error('I could not type the text. ' + cleanError(err));
      }
      return { ok: true, message: 'I typed the text' };
    }

    if (action === 'press_key') {
      const key = String(p.key || '');
      try {
        if (IS_WIN) winKey(key);
        else if (IS_MAC) macKey(key);
        else if (IS_LINUX) linuxKey(key);
        else throw new Error('this operating system is not supported');
      } catch (err) {
        throw new Error('I could not press that key. ' + cleanError(err));
      }
      return { ok: true, message: 'I pressed ' + prettyKey(key) };
    }

    if (action === 'mouse_move') {
      try {
        if (p.to === 'center') {
          if (IS_WIN) winMove({ to: 'center' });
          else if (IS_MAC) macMouse('move', ['center']);
          else if (IS_LINUX) linuxMouse('move', ['center']);
          else throw new Error('this operating system is not supported');
          return { ok: true, message: 'I moved the mouse to the center' };
        }
        const dx = Math.max(-2000, Math.min(2000, Math.trunc(Number(p.dx) || 0)));
        const dy = Math.max(-2000, Math.min(2000, Math.trunc(Number(p.dy) || 0)));
        if (!dx && !dy) throw new Error('there was no movement');
        if (IS_WIN) winMove({ dx, dy });
        else if (IS_MAC) macMouse('move', [dx, dy]);
        else if (IS_LINUX) linuxMouse('move', [dx, dy]);
        else throw new Error('this operating system is not supported');
      } catch (err) {
        throw new Error('I could not move the mouse. ' + cleanError(err));
      }
      return { ok: true, message: 'I moved the mouse' };
    }

    if (action === 'click') {
      const button = ['left', 'right', 'double'].includes(p.button) ? p.button : 'left';
      try {
        if (IS_WIN) winClick(button);
        else if (IS_MAC) macMouse('click', [button]);
        else if (IS_LINUX) linuxMouse('click', [button]);
        else throw new Error('this operating system is not supported');
      } catch (err) {
        throw new Error('I could not click. ' + cleanError(err));
      }
      return { ok: true, message: button === 'left' ? 'I clicked' : button === 'right' ? 'I right-clicked' : 'I double-clicked' };
    }

    if (action === 'scroll') {
      const clicks = Math.max(-30, Math.min(30, Math.trunc(Number(p.clicks) || 0)));
      if (!clicks) throw new Error('there was no scroll amount');
      try {
        if (IS_WIN) winScroll(clicks);
        else if (IS_MAC) macMouse('scroll', [clicks]);
        else if (IS_LINUX) linuxMouse('scroll', [clicks]);
        else throw new Error('this operating system is not supported');
      } catch (err) {
        throw new Error('I could not scroll. ' + cleanError(err));
      }
      return { ok: true, message: clicks > 0 ? 'I scrolled up' : 'I scrolled down' };
    }

    throw new Error('I do not know that computer action');
  } catch (err) {
    return { ok: false, message: cleanError(err) };
  }
}

// ---------------------------------------------------------------------------
// Pairing + connection
// ---------------------------------------------------------------------------
function loadConfig() {
  try {
    const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    if (parsed && parsed.serverUrl && parsed.deviceId && parsed.token) return parsed;
  } catch { /* not paired yet */ }
  return null;
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  try { fs.chmodSync(CONFIG_FILE, 0o600); } catch { /* Windows ignores this */ }
}

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function friendlyServerUrl(raw) {
  let value = String(raw || '').trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) value = 'http://' + value;
  try {
    const u = new URL(value);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return (u.origin + u.pathname).replace(/\/+$/, '');
  } catch { return ''; }
}

function authHeaders(cfg, extra) {
  return Object.assign({
    'X-Jarvis-Device': cfg.deviceId,
    Authorization: 'Bearer ' + cfg.token
  }, extra || {});
}

async function readMessage(res) {
  try {
    const data = await res.json();
    if (data && data.error && data.error.message) return data.error.message;
  } catch { /* not JSON */ }
  return '';
}

async function pairInteractive(serverArg) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise((resolve) => rl.question(q, (a) => resolve(String(a || '').trim())));
  try {
    let serverUrl = friendlyServerUrl(serverArg || process.env.JARVIS_SERVER || '');
    if (!serverUrl) {
      const entered = await ask('Jarvis server address (for example https://your-jarvis-address or http://localhost:3000): ');
      serverUrl = friendlyServerUrl(entered);
    }
    if (!serverUrl) {
      console.error('That server address is not valid. It must start with http:// or https://.');
      return null;
    }
    const codeRaw = await ask('Pairing code from the Computer panel: ');
    const code = codeRaw.replace(/\D/g, '');
    if (code.length !== 6) {
      console.error('The pairing code must be 6 digits. Open the Computer panel in Jarvis and press "Get pairing code".');
      return null;
    }
    process.stdout.write('Pairing with ' + serverUrl + ' ... ');
    let res;
    try {
      res = await fetch(serverUrl + '/api/desktop/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, name: os.hostname().slice(0, 40) || 'My computer' }),
        signal: AbortSignal.timeout(15000)
      });
    } catch (err) {
      console.log('failed.');
      console.error('Could not reach ' + serverUrl + '. Check the address and your internet connection. (' + cleanError(err) + ')');
      return null;
    }
    if (!res.ok) {
      console.log('failed.');
      console.error((await readMessage(res)) || ('The server refused the pairing (HTTP ' + res.status + ').'));
      return null;
    }
    const data = await res.json();
    const cfg = { serverUrl, deviceId: data.deviceId, token: data.token, name: data.name || os.hostname() };
    saveConfig(cfg);
    console.log('done.');
    console.log('Paired as "' + cfg.name + '". This computer is now saved. You do not need the code again.');
    return cfg;
  } finally {
    rl.close();
  }
}

async function runHelper() {
  const args = process.argv.slice(2);
  const flag = (name) => args.includes(name);
  const valueOf = (name) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : '';
  };

  console.log('J.A.R.V.I.S. computer helper ' + VERSION);
  console.log('This small app runs on your computer. It obeys only approved mouse, keyboard and app actions from Jarvis.');

  if (flag('--unpair')) {
    try { fs.unlinkSync(CONFIG_FILE); console.log('Pairing removed. Run "npm run helper" to pair again.'); } catch { console.log('This computer was not paired.'); }
    return;
  }

  let cfg = loadConfig();
  if (!cfg || flag('--pair')) {
    cfg = await pairInteractive(valueOf('--server'));
    if (!cfg) { process.exitCode = 1; return; }
  } else {
    console.log('Paired with ' + cfg.serverUrl + ' as "' + (cfg.name || 'My computer') + '".');
  }

  let stopping = false;
  let currentAbort = null;
  process.on('SIGINT', () => {
    stopping = true;
    if (currentAbort) { try { currentAbort.abort(); } catch { /* ignore */ } }
    console.log('\nHelper stopped. Jarvis cannot control this computer until you start it again.');
    process.exit(0);
  });

  console.log('Waiting for commands. Keep this window open. Press Ctrl+C to stop.');
  let lastProblem = '';
  let lastProblemAt = 0;

  while (!stopping) {
    const ctrl = new AbortController();
    currentAbort = ctrl;
    const timer = setTimeout(() => { try { ctrl.abort(); } catch { /* ignore */ } }, 25000);
    let res;
    try {
      res = await fetch(cfg.serverUrl + '/api/desktop/poll?wait=15', { headers: authHeaders(cfg), signal: ctrl.signal });
    } catch (err) {
      clearTimeout(timer);
      if (stopping) break;
      const now = Date.now();
      if (now - lastProblemAt > 12000) {
        console.log('Cannot reach Jarvis at ' + cfg.serverUrl + '. Retrying... (' + cleanError(err) + ')');
        lastProblemAt = now;
        lastProblem = cleanError(err);
      }
      await sleep(2000);
      continue;
    }
    clearTimeout(timer);
    currentAbort = null;

    if (res.status === 401) {
      console.error('This pairing is no longer valid. Run "npm run helper -- --pair" with a new code from the Computer panel.');
      process.exitCode = 1;
      return;
    }
    if (res.status === 204) { lastProblem = ''; continue; }
    if (!res.ok) {
      const now = Date.now();
      if (now - lastProblemAt > 12000) {
        console.log('Jarvis answered with an error (HTTP ' + res.status + '). Retrying... ' + (await readMessage(res)));
        lastProblemAt = now;
      }
      await sleep(2000);
      continue;
    }

    let data;
    try { data = await res.json(); } catch { continue; }
    const cmd = data && data.command;
    if (!cmd || !cmd.id || !cmd.action) continue;
    if (lastProblem) { console.log('Connected to Jarvis again.'); lastProblem = ''; }

    const out = executeDesktopCommand(cmd.action, cmd.params || {});
    console.log((out.ok ? 'Done: ' : 'Failed: ') + out.message);
    try {
      await fetch(cfg.serverUrl + '/api/desktop/result', {
        method: 'POST',
        headers: authHeaders(cfg, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ id: cmd.id, ok: out.ok, message: out.message }),
        signal: AbortSignal.timeout(12000)
      });
    } catch { /* the action already ran; the browser will report a timeout */ }
  }
}

if (require.main === module) {
  runHelper().catch((err) => {
    console.error('Helper error: ' + cleanError(err));
    process.exitCode = 1;
  });
}

module.exports = {
  executeDesktopCommand, keyParts, prettyKey, friendlyServerUrl, cleanError,
  WIN_APPS, MAC_APPS, LINUX_APPS, WIN_VK, MAC_KEYCODES, XDO_KEYS,
  _test: { winScript, winKeyScript, winMove, winClick, winScroll, winType, macType, linuxKey }
};

