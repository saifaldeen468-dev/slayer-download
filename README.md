---
title: Slayer download
emoji: "🗡"
colorFrom: gray
colorTo: green
sdk: docker
app_port: 8080
pinned: false
short_description: Video and audio downloader
---

# Slayer download (SLD)

فيديو وصوت من يوتيوب، تيك توك، إنستجرام، بينترست — الصق الرابط، اختار الجودة، نزّل.

A separate product: its own app, its own container, its own domain. Nothing shared
with any other project (no shared code, database, worker or naming).

```
server.mjs            HTTP + API (no npm dependencies)
lib/extract.mjs       platform detection + quality list built from the real formats
lib/jobs.mjs          download jobs, live progress, file streaming
lib/selfupdate.mjs    yt-dlp auto-update, canary checks, rollback
public/               RTL Arabic UI
```

## Why this shape

Cloudflare Workers cannot run `yt-dlp`, and every platform here actively blocks
server-side extraction. So SLD is one small always-on container: `yt-dlp` (plus
`ffmpeg`, plus `curl_cffi` for browser impersonation) behind a thin Node API.
`yt-dlp` is the piece that keeps working, because its maintainers ship extractor
fixes every few days — which is exactly what the self-update below rides on.

## Run it

```bash
docker compose up -d --build
# http://localhost:8080
```

Or without Docker: `node server.mjs` (needs `yt-dlp` and `ffmpeg` on PATH).

Env: `PORT` (8080), `SLD_STATE_DIR` (/data), `SLD_COOKIE_DIR` (/data/cookies),
`SLD_YTDLP`, `SLD_FFMPEG`, `SLD_NO_UPDATE=1` to freeze updates on a dev box.

## What actually works, by platform

Depends on the host's IP reputation more than on the code. Measured on a plain
datacenter IP (2026-12-10):

| Platform | Status | Note |
|---|---|---|
| Pinterest | works | public pins, all HLS qualities |
| Instagram | works | public posts/reels, no login |
| TikTok | blocked by IP | extractor works; TikTok refuses datacenter IPs |
| YouTube | blocked by IP | "Sign in to confirm you're not a bot" |

Fixes, in order of cost:

1. **Cookies (free).** Export a `cookies.txt` from a logged-in browser and drop it
   at `data/cookies/<platform>.txt` (`youtube.txt`, `tiktok.txt`, `instagram.txt`).
   SLD passes it automatically. Cookies last weeks to months; the canary tells you
   when one has expired.
2. **Residential proxy (~$5–10/mo).** Route yt-dlp through it for clean egress;
   no cookies to babysit.
3. **Paid extraction API (~$10–20/mo).** Someone else owns the cat-and-mouse.

## Self-maintenance

Nothing here needs a redeploy, a button or a code change.

- **Every 6 h**: a canary resolves one real URL per platform. Results land in
  `/api/health` and in the header chip.
- **When a new yt-dlp release is published** (checked every 6 h): SLD runs
  `pip install -U yt-dlp[default]` immediately, because a new release is usually
  the fix for a broken platform. If none is new, it refreshes every 2 days anyway.
- **After every update**: it re-runs the full canary sweep. If a platform that
  worked before now fails, it rolls back to the previous version and records why
  (`lastRollback` in `/api/health`).
- **Every 5 s after boot** the update loop starts; state lives in `state.json`
  next to the data volume so a restart does not lose the history.

### How you find out it broke silently

Silence is the failure mode, so SLD makes noise in three places:

1. `GET /api/health` → `{"ok": false, "broken": ["youtube"], "canary": {...}}`.
   Point any uptime monitor at it (UptimeRobot, free, keyword check on `"ok":true`,
   alert to email/Telegram).
2. The app header shows a chip: green `جاهز`, amber `N منصة متعطلة`. Tapping it
   lists the per-platform state in Arabic.
3. `state.history` keeps the last 20 events (update, rollback, degraded) with
   timestamps, so "when did it stop working" is answerable.

A canary that fails with `code: "gone"` means the sample video was deleted, not
that the platform broke — those are separated on purpose so the alert stays honest.

## Limits worth knowing

- One download at a time per job, two concurrently per container.
- Finished files live 45 minutes, then are deleted.
- Playlists and carousels are not expanded: one link, one file.
- Private or age-gated content needs the platform's cookies.
