#!/usr/bin/env sh
# Starts the AI Web Office on macOS or Linux. Everything runs on this computer (127.0.0.1 only).
cd "$(dirname "$0")" || exit 1
node office/app/setup.js || exit 1   # first run: asks for the studio's details
URL="http://127.0.0.1:${OFFICE_PORT:-4747}"
( sleep 2
  if command -v open >/dev/null 2>&1; then open "$URL"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL" >/dev/null 2>&1
  else echo "Open $URL in your browser."; fi ) &
exec node office/app/server.js
