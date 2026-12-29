#!/usr/bin/env bash
# J.A.R.V.I.S. keep-alive.
#
# Keeps two things running and puts them back when they fall over:
#   1. the Jarvis server on http://localhost:3000  (node server.js)
#   2. the public ngrok link in PUBLIC_URL         (ngrok http 3000 --domain ...)
#
# It checks both every 20 seconds. If the server does not answer, it starts it again.
# If the public link does not answer, it starts ngrok again (3 slow checks in a row = restart).
#
# Start it in the background:
#   nohup ./keepalive.sh >/dev/null 2>&1 &
#
# Stop the watcher:
#   kill "$(cat logs/keepalive.pid)"
# The app and the tunnel keep running after that. Stop them too with:
#   kill "$(cat logs/jarvis.pid)" "$(cat logs/ngrok.pid)"
#
# It needs Node.js 18.17+, curl and unzip (Linux/macOS). The ngrok token is read from .env
# and written to the private ngrok config file (~/.config/ngrok/ngrok.yml), not passed on
# the command line. Logs: logs/keepalive.log, logs/jarvis.log, logs/ngrok.log.

set -u

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR" || exit 1

LOG_DIR="$DIR/logs"
VENDOR_DIR="$DIR/vendor"
mkdir -p "$LOG_DIR" "$VENDOR_DIR"

APP_LOG="$LOG_DIR/jarvis.log"
TUNNEL_LOG="$LOG_DIR/ngrok.log"
KEEP_LOG="$LOG_DIR/keepalive.log"
APP_PID="$LOG_DIR/jarvis.pid"
TUNNEL_PID="$LOG_DIR/ngrok.pid"
KEEP_PID="$LOG_DIR/keepalive.pid"
NGROK_BIN="$VENDOR_DIR/ngrok"

CHECK_SECONDS=20
FAST_CHECK_SECONDS=8
MAX_LOG_BYTES=2000000

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >> "$KEEP_LOG"; }

rotate_if_big() {
  local f="$1" size
  size=$(stat -c%s "$f" 2>/dev/null || echo 0)
  if [ "$size" -gt "$MAX_LOG_BYTES" ]; then
    mv -f "$f" "$f.1" 2>/dev/null || true
    : > "$f"
  fi
}

# Read simple KEY=VALUE lines from .env (quotes and CR are removed).
load_env() {
  [ -f .env ] || return 0
  local line key val
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|\#*) continue ;; esac
    case "$line" in *=*) ;; *) continue ;; esac
    key="${line%%=*}"
    val="${line#*=}"
    val="${val%$'\r'}"
    val="${val%\"}"; val="${val#\"}"
    val="${val%\'}"; val="${val#\'}"
    case "$key" in
      [A-Za-z_][A-Za-z0-9_]*) export "$key=$val" ;;
    esac
  done < .env
}

pid_alive() {
  local pid
  [ -s "$1" ] || return 1
  pid="$(cat "$1" 2>/dev/null || true)"
  case "$pid" in ''|*[!0-9]*) return 1 ;; esac
  kill -0 "$pid" 2>/dev/null
}

stop_pid_file() {
  local file="$1" pid
  [ -s "$file" ] || return 0
  pid="$(cat "$file" 2>/dev/null || true)"
  case "$pid" in ''|*[!0-9]*) rm -f "$file"; return 0 ;; esac
  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null
    sleep 1
    kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null
  fi
  rm -f "$file"
}

local_ok() {
  curl -fsS -o /dev/null --max-time 5 "http://127.0.0.1:$PORT/" 2>/dev/null
}

public_ok() {
  local body
  body=$(curl -fsS --max-time 12 -H "ngrok-skip-browser-warning: 1" "$PUBLIC_URL/" 2>/dev/null) || return 1
  case "$body" in
    *"J.A.R.V.I.S."*) return 0 ;;
    *) return 1 ;;
  esac
}

start_server() {
  if [ ! -d node_modules ]; then
    log "installing packages (node_modules is missing)"
    npm ci --omit=dev --no-audit --no-fund >> "$KEEP_LOG" 2>&1 || npm install --omit=dev --no-audit --no-fund >> "$KEEP_LOG" 2>&1
  fi
  rotate_if_big "$APP_LOG"
  setsid bash -c 'echo $$ > "$1"; exec node server.js' _ "$APP_PID" >> "$APP_LOG" 2>&1 < /dev/null &
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    sleep 1
    pid_alive "$APP_PID" && break
  done
  if pid_alive "$APP_PID"; then log "started Jarvis server (pid $(cat "$APP_PID"))"; else log "could not start the Jarvis server, see logs/jarvis.log"; fi
}

ensure_ngrok() {
  [ -x "$NGROK_BIN" ] && return 0
  local url tmpd
  url="https://bin.equinox.io/c/bNyj1mQVY4c/ngrok-v3-stable-linux-amd64.zip"
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64|Linux-amd64) url="https://bin.equinox.io/c/bNyj1mQVY4c/ngrok-v3-stable-linux-amd64.zip" ;;
    Linux-aarch64|Linux-arm64) url="https://bin.equinox.io/c/bNyj1mQVY4c/ngrok-v3-stable-linux-arm64.zip" ;;
    Darwin-*) url="https://bin.equinox.io/c/bNyj1mQVY4c/ngrok-v3-stable-darwin-amd64.zip" ;;
  esac
  tmpd="$(mktemp -d)" || return 1
  if curl -fsSL --max-time 180 -o "$tmpd/ngrok.zip" "$url" && (cd "$tmpd" && unzip -o -q ngrok.zip ngrok); then
    mv -f "$tmpd/ngrok" "$NGROK_BIN" && chmod +x "$NGROK_BIN"
    rm -rf "$tmpd"
    log "downloaded the ngrok program into vendor/"
    return 0
  fi
  rm -rf "$tmpd"
  log "could not download the ngrok program"
  return 1
}

# Put the ngrok token in its private config file, so it is not shown in the process list.
write_ngrok_config() {
  [ -n "${NGROK_AUTHTOKEN:-}" ] || return 0
  local cfg_dir cfg
  cfg_dir="${HOME:-/tmp}/.config/ngrok"
  cfg="$cfg_dir/ngrok.yml"
  mkdir -p "$cfg_dir"
  if ! grep -q "authtoken: $NGROK_AUTHTOKEN" "$cfg" 2>/dev/null; then
    ( umask 077; printf 'version: "3"\nagent:\n  authtoken: %s\n' "$NGROK_AUTHTOKEN" > "$cfg" )
    chmod 600 "$cfg" 2>/dev/null || true
    log "saved the ngrok token in the private ngrok config file"
  fi
}

start_tunnel() {
  ensure_ngrok || return 1
  write_ngrok_config
  rotate_if_big "$TUNNEL_LOG"
  local args=(http "$PORT" --log="$TUNNEL_LOG" --log-format=logfmt)
  [ -n "$NGROK_DOMAIN" ] && args+=(--domain="$NGROK_DOMAIN")
  setsid bash -c 'echo $$ > "$1"; shift; exec "$@"' _ "$TUNNEL_PID" "$NGROK_BIN" "${args[@]}" >/dev/null 2>&1 < /dev/null &
  for _ in 1 2 3 4 5; do
    sleep 1
    pid_alive "$TUNNEL_PID" && break
  done
  if pid_alive "$TUNNEL_PID"; then log "started ngrok (pid $(cat "$TUNNEL_PID")) for $NGROK_DOMAIN"; else log "could not start ngrok, see logs/ngrok.log"; fi
}

# One supervisor only.
if pid_alive "$KEEP_PID"; then
  other="$(cat "$KEEP_PID")"
  if [ "$other" != "$$" ]; then
    echo "keepalive.sh is already running (pid $other)"
    exit 0
  fi
fi
echo $$ > "$KEEP_PID"
trap 'rm -f "$KEEP_PID"' EXIT
trap 'log "stopped by signal"; exit 0' INT TERM

load_env
PORT="${PORT:-3000}"
PUBLIC_URL="${PUBLIC_URL:-}"
PUBLIC_URL="${PUBLIC_URL%/}"
# The fixed ngrok address: taken from NGROK_DOMAIN, or from PUBLIC_URL when that is an ngrok address.
NGROK_DOMAIN="${NGROK_DOMAIN:-}"
case "$PUBLIC_URL" in
  https://*.ngrok-free.dev|https://*.ngrok-free.app|https://*.ngrok.io)
    [ -z "$NGROK_DOMAIN" ] && NGROK_DOMAIN="${PUBLIC_URL#https://}" ;;
esac

if [ -z "$PUBLIC_URL" ]; then
  log "no PUBLIC_URL in .env: the server will be kept up, but the public link cannot be checked"
fi

log "keep-alive started (pid $$), port $PORT, link ${PUBLIC_URL:-none}"

node_fail=0
tun_fail=0

while true; do
  load_env
  PORT="${PORT:-3000}"
  PUBLIC_URL="${PUBLIC_URL:-${NGROK_DOMAIN:+https://$NGROK_DOMAIN}}"
  PUBLIC_URL="${PUBLIC_URL%/}"

  # 1. The local server.
  if local_ok; then
    node_fail=0
  elif pid_alive "$APP_PID"; then
    node_fail=$((node_fail + 1))
    if [ "$node_fail" -ge 2 ]; then
      log "server is not answering: restarting it"
      stop_pid_file "$APP_PID"
      start_server
      node_fail=0
    fi
  else
    start_server
    node_fail=0
  fi

  # 2. The public link (the ngrok tunnel).
  if [ -n "$NGROK_DOMAIN" ]; then
    if ! pid_alive "$TUNNEL_PID"; then
      start_tunnel
      sleep 10
    elif public_ok; then
      tun_fail=0
    else
      # One quick retry first: a short ngrok blip should not restart the tunnel.
      sleep 3
      if public_ok; then
        tun_fail=0
      else
        tun_fail=$((tun_fail + 1))
        if [ "$tun_fail" -ge 2 ]; then
          log "public link is not answering: restarting ngrok"
          stop_pid_file "$TUNNEL_PID"
          start_tunnel
          tun_fail=0
          sleep 10
        fi
      fi
    fi
  fi

  if [ "$tun_fail" -gt 0 ] || [ "$node_fail" -gt 0 ]; then
    sleep "$FAST_CHECK_SECONDS"
  else
    sleep "$CHECK_SECONDS"
  fi
done
