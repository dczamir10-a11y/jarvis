#!/usr/bin/env bash
# Put a free, static ffmpeg program in vendor/ffmpeg for the clip maker.
# Free hosts such as Render do not ship ffmpeg, so the build runs this script.
# Uses the free static Linux build from johnvansickle.com (no account, no key).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p vendor
if [ -x vendor/ffmpeg ] && vendor/ffmpeg -version >/dev/null 2>&1; then
  echo "ffmpeg is already in vendor/ffmpeg"
  exit 0
fi
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) URL="https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-amd64-static.tar.xz" ;;
  Linux-aarch64|Linux-arm64) URL="https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-arm64-static.tar.xz" ;;
  *) echo "No static ffmpeg download for this system. Put ffmpeg on PATH or set FFMPEG_PATH."; exit 0 ;;
esac
TMP="$(mktemp -d)"
curl -fsSL --retry 3 --max-time 240 -o "$TMP/ffmpeg.tar.xz" "$URL"
tar -xJf "$TMP/ffmpeg.tar.xz" -C "$TMP"
BIN="$(find "$TMP" -maxdepth 2 -type f -name ffmpeg | head -1)"
if [ -z "$BIN" ]; then echo "The ffmpeg download had no ffmpeg program."; rm -rf "$TMP"; exit 0; fi
cp "$BIN" vendor/ffmpeg
chmod +x vendor/ffmpeg
rm -rf "$TMP"
vendor/ffmpeg -version | head -1 || true
