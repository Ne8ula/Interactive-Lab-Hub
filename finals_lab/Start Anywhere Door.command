#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 24 ? 1 : 0)'; then
  echo 'Install Node.js 24 or newer before presenting, then run this launcher again.'
  echo 'For film playback now, open any MP4 in output/atlas-school-pi/rooms.'
  exit 1
fi
exec node pc-controller/preview.mjs --school --open
