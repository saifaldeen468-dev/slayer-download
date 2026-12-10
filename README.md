# Slayer download (SLD)

فيديو وصوت من يوتيوب، تيك توك، إنستجرام، بينترست — الصق الرابط، اختار الجودة، نزّل.

Its own app: own repo, own container, own domain. Nothing shared with any other project.

```
server.py            HTTP API + UI, Python stdlib only (no framework, ~30 MB RSS)
public/              RTL Arabic UI
Dockerfile           python:3.12-slim + ffmpeg + yt-dlp
```

## Why this shape

Cloudflare Workers cannot run `yt-dlp`, and every platform here blocks server-side
extraction. `yt-dlp` is the piece that keeps working, because its maintainers ship
extractor fixes every few days. So SLD is one small always-on container: `yt-dlp`
(plus `ffmpeg`, plus the impersonation extras for TikTok) behind a thin API.

The server is plain Python on purpose: free tiers give 256 MB of RAM, and a
framework would spend a quarter of that on itself.

## Run it

```bash
docker compose up -d --build     # http://localhost:8080
# or, with yt-dlp and ffmpeg on PATH:
python3 -u server.py
```

Env: `PORT`, `SLD_STATE_DIR`, `SLD_COOKIE_DIR`, `SLD_YTDLP`, `SLD_FFMPEG`,
`SLD_MAX_ACTIVE` (default 1, keep it 1 under 512 MB), `SLD_CHECK_MINUTES`.

## Deploy free (no card): Back4App Web Deployment

1. back4app.com → sign up (free plan, no card) → verify the email.
2. New App → Web Deployment → connect GitHub → install the Back4App GitHub App
   on the `slayer-download` repo.
3. Pick the repo, branch `main`. It finds the `Dockerfile` by itself.
4. Plan: Free (0.25 CPU, 256 MB RAM, 100 GB transfer). Deploy.
5. First build takes 5–10 minutes. You get a URL.

The free tier sleeps or restarts, so finished files are temporary by design: they
are deleted 45 minutes after a download.

## What actually works, by platform

This depends on the host's IP reputation more than on the code. Measured on a
plain datacenter IP (2026-12-10):

| Platform | Status | Note |
|---|---|---|
| Pinterest | works | real qualities from the pin, video and MP3 |
| Instagram | works | public posts and reels, no login |
| TikTok | blocked by IP | extractor works, TikTok refuses datacenter IPs |
| YouTube | blocked by IP | "Sign in to confirm you're not a bot" on every client |

Fixes, cheapest first:

1. **Cookies (free).** Export `cookies.txt` from a logged-in browser and drop it at
   `cookies/<platform>.txt` (`youtube.txt`, `tiktok.txt`, `instagram.txt`), or set
   `SLD_COOKIES_YOUTUBE` to its contents (a free host has an ephemeral disk, so the
   env var survives restarts). Cookies last weeks to months; the canary tells you
   when one expired.
2. **Residential proxy (~$5–10/mo).** Clean egress, no cookies to babysit.
3. **Paid extraction API (~$10–20/mo).** Someone else owns the cat-and-mouse.

## Self-maintenance

No redeploy, no button, no code change.

- **Every 6 h** (`SLD_CHECK_MINUTES`): a canary resolves one real URL per platform.
  Results land in `/api/health` and in the header chip of the app.
- **On boot**: yt-dlp is refreshed in the background, so a cold start is not
  delayed by pip.
- **After every update**: the canary runs again. If a platform that worked now
  fails, it rolls back to the previous yt-dlp version and records why.

### How you find out it broke silently

1. `GET /api/health` → `{"ok": false, "broken": ["youtube"], "canary": {...}}`.
   Point any uptime monitor at it (UptimeRobot free, keyword `"ok": true`).
2. The app header shows a chip: green `جاهز`, amber `N منصة متعطلة`. Tapping it
   lists each platform's state in Arabic.
3. `state.history` keeps the last 20 events (update, rollback, degraded).

A canary failing with `code: "gone"` means the sample video was deleted, not that
the platform broke. Those are separated on purpose so the alert stays honest.

## Limits

- One download at a time (`SLD_MAX_ACTIVE`), because free tiers have 256 MB.
- Finished files live 45 minutes, then are deleted.
- One link, one file: playlists and carousels are not expanded.
- Private or age-gated content needs that platform's cookies.

## Install as an app (PWA)

The site ships a web manifest (`public/manifest.webmanifest`), 192/512 PNG icons, a maskable 512 icon, and a 180x180 `apple-touch-icon.png`, with `display: standalone` and theme colour `#08090C`. On Android/Chrome: menu -> "Add to Home screen". On iPhone/Safari: Share -> "Add to Home Screen". It then opens full screen, no browser bar, with the lime slash icon and the name **SLD**.
