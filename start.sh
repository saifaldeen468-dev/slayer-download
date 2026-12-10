#!/bin/sh
# Boot: refresh yt-dlp (this is the self-update), then serve.
set -e
pip install --no-cache-dir -U "yt-dlp[default]" 2>&1 | tail -2 || true
exec node server.mjs
