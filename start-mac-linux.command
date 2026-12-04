#!/bin/sh
# Serve over localhost so the browser grants secure-context microphone access.
D="$(cd "$(dirname "$0")" && pwd)"
if command -v python3 >/dev/null 2>&1; then
  exec python3 "$D/serve_local.py"
fi
echo "Python 3 is required for the local microphone; falling back to file:// (speech recognition unavailable)."
if command -v open >/dev/null 2>&1; then open "$D/index.html"; else xdg-open "$D/index.html"; fi
