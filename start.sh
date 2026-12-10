#!/bin/sh
# Boot: serve immediately, refresh yt-dlp in the background so a cold start
# is not delayed by pip. The in-process updater keeps it current afterwards.
(pip install --no-cache-dir -U "yt-dlp[default]" >/tmp/ytdlp-update.log 2>&1 || true) &
exec node server.mjs
