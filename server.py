#!/usr/bin/env python3
"""Slayer download (SLD) - HTTP API + UI, stdlib only.

One process, no framework: this runs on free tiers with 256 MB of RAM, so every
megabyte of runtime counts. yt-dlp does the extraction in a subprocess.
"""
import base64
import hashlib
import json
import os
import queue
import re
import shutil
import signal
import subprocess
import tempfile
import threading
import time
import socket
import urllib.parse
import sys
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(BASE, "public")
PORT = int(os.environ.get("PORT", "8080"))
HOST = os.environ.get("HOST", "0.0.0.0")
STATE_DIR = os.environ.get("SLD_STATE_DIR", "/data")
COOKIE_DIR = os.environ.get("SLD_COOKIE_DIR", os.path.join(STATE_DIR, "cookies"))
YTDLP = os.environ.get("SLD_YTDLP", "yt-dlp")
# The local build ships yt-dlp as a Python package inside the portable
# interpreter instead of a standalone exe, so it can be run as a module.
if os.environ.get("SLD_YTDLP_MODULE") == "1":
    YTDLP = [sys.executable, "-m", "yt_dlp"]
else:
    YTDLP = [YTDLP]
FFMPEG = os.environ.get("SLD_FFMPEG", "ffmpeg")
# Stamped into /api/health so a running deployment can be told apart from an
# older one at a glance.
BUILD = os.environ.get("SLD_BUILD", "2026-12-12-ui")

# YouTube is deliberately not supported any more: the user asked for it to be
# removed, so a YouTube link is answered plainly instead of being attempted.
YOUTUBE_OFF = {"id": "youtube", "name": "YouTube", "hosts": [], "off": True}

PLATFORMS = [
    {"id": "tiktok", "name": "TikTok", "hosts": ["tiktok.com", "vm.tiktok.com", "vt.tiktok.com"]},
    {"id": "instagram", "name": "Instagram", "hosts": ["instagram.com", "instagr.am"]},
    {"id": "pinterest", "name": "Pinterest", "hosts": ["pinterest.com", "pin.it", "pinterest.co.uk", "pinterest.de"]},
    {"id": "facebook", "name": "Facebook", "hosts": ["facebook.com", "fb.watch", "fb.com", "fb.me", "m.facebook.com"]},
    {"id": "twitter", "name": "X", "hosts": ["x.com", "twitter.com", "t.co", "mobile.twitter.com"]},
]

# Per-platform reachability, learned from real resolve attempts and kept on
# disk so the logo row under the link box shows only what actually works.
STATUS_FILE = os.path.join(STATE_DIR, "platforms.json")
PLATFORM_STATUS = {}


def load_status():
    try:
        with open(STATUS_FILE) as f:
            data = json.load(f)
        if isinstance(data, dict):
            PLATFORM_STATUS.update(data)
    except Exception:
        pass


def save_status():
    try:
        os.makedirs(STATE_DIR, exist_ok=True)
        tmp = STATUS_FILE + ".tmp"
        with open(tmp, "w") as f:
            json.dump(PLATFORM_STATUS, f)
        os.replace(tmp, STATUS_FILE)
    except Exception:
        pass


DOWN_AFTER = 2          # consecutive real failures before a chip goes red
FORGET_AFTER = 20 * 60  # quiet seconds after which a red chip goes back to neutral


def platform_chip(platform_id):
    st = PLATFORM_STATUS.get(platform_id) or {}
    if not st:
        return {"ok": None, "state": "unknown", "code": None}
    age = int(time.time()) - int(st.get("at") or 0)
    if st.get("ok"):
        return {"ok": True, "state": "up", "code": None}
    if age > FORGET_AFTER:
        return {"ok": None, "state": "unknown", "code": None}
    if int(st.get("fails") or 0) >= DOWN_AFTER:
        return {"ok": False, "state": "down", "code": st.get("code")}
    return {"ok": None, "state": "unknown", "code": st.get("code")}


def mark(platform_id, ok, code=None):
    """Record a real request outcome. A platform only turns 'down' after two
    consecutive failures, and it forgets them after 20 quiet minutes."""
    prev = PLATFORM_STATUS.get(platform_id) or {}
    now = int(time.time())
    if ok:
        st = {"ok": True, "code": None, "at": now, "fails": 0}
    else:
        fails = int(prev.get("fails") or 0) + 1 if not prev.get("ok") else 1
        st = {"ok": False, "code": code, "at": now, "fails": fails}
    PLATFORM_STATUS[platform_id] = st
    save_status()
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
         ".png": "image/png", ".ico": "image/x-icon",
         ".webmanifest": "application/manifest+json", ".json": "application/json"}


def detect(url):
    try:
        host = urllib.parse.urlparse(url.strip()).hostname or ""
    except Exception:
        return None
    host = host.lower()
    if host.startswith("www."):
        host = host[4:]
    # Pinterest runs a separate domain per country (pinterest.ca, .co.uk, .fr ...)
    # and every one of them serves the same pins.
    if host == "youtube.com" or host.endswith(".youtube.com") or host in ("youtu.be", "youtube-nocookie.com"):
        return YOUTUBE_OFF
    if host.startswith("pinterest.") or host == "pin.it":
        return next((p for p in PLATFORMS if p["id"] == "pinterest"), None)
    for p in PLATFORMS:
        for h in p["hosts"]:
            if host == h or host.endswith("." + h):
                return p
    return None

# A profile or channel link is not something we can download, and telling the
# user "that post may be private" when they pasted an account is a lie. These
# are the first path segments that mean "this is a single item, not an account".
ITEM_PATHS = {
    "instagram": {"p", "reel", "reels", "tv", "stories", "share", "explore", "accounts", "direct", "s"},
    "facebook": {"watch", "reel", "reels", "videos", "video.php", "story.php", "permalink.php",
                 "share", "photo", "photos", "groups", "events", "marketplace", "login"},
    "twitter": {"i", "status", "search", "hashtag", "home", "explore", "intent"},
    "tiktok": {"video", "t", "music", "tag", "discover", "foryou", "live"},
    "pinterest": {"pin", "search", "ideas", "today"},
}

PROFILE_HINT = {
    "instagram": "That is a profile link, not a post. Open the post you want, tap the ... button on it, then Copy link, and paste that.",
    "tiktok": "That is a profile link, not a video. Open the video, tap Share, then Copy link.",
    "facebook": "That is a profile link, not a video. Open the video, tap Share, then Copy link.",
    "pinterest": "That is a profile link, not a pin. Open the pin, tap Share, then Copy link.",
    "twitter": "That is a profile link, not a post. Open the post, tap Share, then Copy link.",
}


def looks_like_profile(platform_id, url):
    """True when the link points at an account or channel, not one item."""
    try:
        parts = urllib.parse.urlparse(url.strip())
    except Exception:
        return False
    segs = [x for x in (parts.path or "").split("/") if x]
    if not segs:
        return False
    first = segs[0].lower()
    if first in ITEM_PATHS.get(platform_id, ()):
        return False
    if platform_id == "tiktok" and first.startswith("@") and len(segs) >= 2:
        return False
    if platform_id == "twitter" and len(segs) >= 2 and segs[1].lower() == "status":
        return False
    return len(segs) == 1


def cookie_args(platform):
    f = os.path.join(COOKIE_DIR, platform + ".txt")
    return ["--cookies", f] if os.path.exists(f) else []


def classify(text):
    t = (text or "").lower()
    rules = [
        (r"unable to obtain file audio codec|does not have any audio|no audio",
         "noaudio", "That video has no sound, so there is no MP3 to make. Download it as video."),
        (r"confirm you.?re not a bot|sign in to confirm", "ip_block",
         "The site refused this server (bot check). Needs cookies or a proxy."),
        (r"no video formats found", "novideo",
         "That post has no video in it, so there is nothing to download."),
        (r"private video|video unavailable|not available|has been removed|does not exist|"
         r"unable to find|404|410", "gone", "That content is gone or private."),
        (r"login required|log in|rate.?limit|429|too many requests|blocked", "auth",
         "The site wants a login, or it rate-limited us."),
        (r"unsupported url|no suitable extractor", "unsupported", "That link is not supported."),
        (r"timed out|timeout|temporary failure|connection reset|getaddrinfo|name or service",
         "network", "Network problem. Try again."),
    ]
    for pat, code, msg in rules:
        if re.search(pat, t):
            return {"code": code, "message": msg}
    return {"code": "unknown", "message": "Something went wrong."}


def run(cmd, timeout=None):
    try:
        p = subprocess.run(cmd, capture_output=True, timeout=timeout)
        return p.returncode, p.stdout.decode("utf-8", "replace"), p.stderr.decode("utf-8", "replace")
    except subprocess.TimeoutExpired:
        return -1, "", "timed out"
    except FileNotFoundError as e:
        return -1, "", str(e)


# ---------------------------------------------------------------- extraction
def pick_size(f):
    return f.get("filesize") or f.get("filesize_approx")


def shape(info, platform_id):
    formats = info.get("formats") or []
    video = [f for f in formats if f.get("vcodec") not in (None, "none")]
    audio = [f for f in formats if f.get("vcodec") == "none" and f.get("acodec") not in (None, "none")]

    by_height = {}
    for f in video:
        h = f.get("height") or 0
        if not h:
            continue
        prev = by_height.get(h)
        better = (prev is None or (f.get("ext") == "mp4" and prev.get("ext") != "mp4")
                  or (f.get("ext") == prev.get("ext") and (f.get("tbr") or 0) > (prev.get("tbr") or 0)))
        if better:
            by_height[h] = f

    qualities = []
    for h in sorted(by_height, reverse=True):
        f = by_height[h]
        progressive = f.get("vcodec") not in (None, "none") and f.get("acodec") not in (None, "none")
        if h > MAX_HEIGHT and (h > PROGRESSIVE_MAX or not progressive):
            continue
        qualities.append({"height": h, "label": "%dp" % h, "fps": f.get("fps"),
                          "ext": f.get("ext") or "mp4", "size": pick_size(f),
                          "progressive": progressive,
                          "hasAudio": f.get("acodec") not in (None, "none") or bool(audio)})
    if not qualities:
        cand = sorted([f for f in formats if f.get("url")], key=lambda f: pick_size(f) or 0, reverse=True)
        if cand:
            f = cand[0]
            h = f.get("height") or 0
            qualities.append({"height": h, "label": ("%dp" % h) if h else (f.get("format_note") or "best available"),
                              "fps": f.get("fps"), "ext": f.get("ext") or "mp4", "size": pick_size(f),
                              "hasAudio": f.get("acodec") != "none"})

    audio_size = max([pick_size(f) or 0 for f in audio], default=0) or None
    return {"platform": platform_id, "id": info.get("id"),
            "title": (info.get("title") or info.get("description") or "untitled")[:300],
            "uploader": info.get("uploader") or info.get("channel") or info.get("uploader_id"),
            "thumbnail": info.get("thumbnail"), "duration": info.get("duration"),
            "isLive": bool(info.get("is_live")), "audioSize": audio_size,
            "hasAudioOnly": bool(audio) or bool(qualities), "qualities": qualities}


YT_CLIENT = {"value": ""}
INFO_DIR = os.path.join(STATE_DIR, "info")
INFO_TTL = 1800          # a resolved info file stays usable for 30 minutes
RESOLVE_BUDGET = 34      # seconds for the whole client chain


def info_path(url):
    return os.path.join(INFO_DIR, hashlib.sha1(url.encode()).hexdigest()[:16] + ".json")


def info_save(url, raw, client):
    try:
        os.makedirs(INFO_DIR, exist_ok=True)
        fp = info_path(url)
        with open(fp + ".tmp", "w") as f:
            f.write(raw)
        os.replace(fp + ".tmp", fp)
        with open(fp + ".client", "w") as f:
            f.write(client or "")
    except Exception:
        pass


def info_usable(url):
    """Returns (path, client) for a recent resolve, else (None, None)."""
    fp = info_path(url)
    try:
        if os.path.isfile(fp) and time.time() - os.path.getmtime(fp) < INFO_TTL:
            client = ""
            if os.path.isfile(fp + ".client"):
                with open(fp + ".client") as f:
                    client = f.read().strip()
            return fp, client
    except Exception:
        pass
    return None, None


def friendly(platform_id, code):
    """Plain-English failure text per platform, instead of a generic error."""
    table = {
        ("tiktok", "auth"): "TikTok is rate-limiting our server. Try again in a minute.",
        ("tiktok", "gone"): "That TikTok post is private, deleted or region-locked.",
        ("tiktok", "noaudio"): "That TikTok post has no sound, so there is no MP3 to make.",
        ("instagram", "noaudio"): "That Instagram video has no sound, so there is no MP3 to make. Download it as video.",
        ("instagram", "auth"): "Instagram wants a login for that post.",
        ("instagram", "gone"): "That Instagram post is private or deleted.",
        ("instagram", "novideo"): "That Instagram post is a photo post, not a video. Slayer downloads videos and audio only.",
        ("pinterest", "novideo"): "That Pinterest pin is an image, not a video.",
        ("twitter", "novideo"): "That X post has no video in it, so there is nothing to download.",
        ("facebook", "auth"): "That Facebook video needs a login.",
        ("twitter", "auth"): "X wants a login for that post. Try a public post, or send me the link to check.",
        ("twitter", "gone"): "That X post is deleted, private or has no video.",
        ("twitter", "unsupported"): "That X post has no video or photo to download.",
        ("twitter", "noaudio"): "That X video has no sound, so there is no MP3 to make.",
    }
    msg = table.get((platform_id, code))
    if msg:
        return msg
    # never let a raw "Something went wrong" reach a row
    return {
        "tiktok": "TikTok did not give us that post. It may be private or rate-limited.",
        "instagram": "Instagram did not give us that post. It may be private or need a login.",
        "pinterest": "Pinterest did not give us that pin.",
        "facebook": "Facebook did not give us that video.",
        "twitter": "X did not give us that post. It may be private or need a login.",
        "novideo": "That post has no video in it, so there is nothing to download.",
    }.get(platform_id)
YT_CLIENTS = ["", "tv_embedded", "android", "android_vr", "web_safari", "mweb", "ios", "tv_simply", "web_embedded"]


def is_playlist_url(url):
    try:
        u = urllib.parse.urlparse(url)
    except Exception:
        return False
    q = urllib.parse.parse_qs(u.query or "")
    if u.path.rstrip("/").endswith("/playlist"):
        return True
    if "list" in q and "v" not in q:
        return True
    return False


PLAYLIST_MAX = 25


def resolve_playlist(url, platform_id):
    """Expand a playlist link into individual items (capped)."""
    cmd = YTDLP + ["--yes-playlist", "--flat-playlist", "--no-warnings", "--no-call-home",
           "--socket-timeout", "15", "--playlist-end", str(PLAYLIST_MAX), "-J"]
    cmd += cookie_args(platform_id) + [url]
    code, out, err = run(cmd, timeout=40)
    try:
        with open("/tmp/sld-playlist.log", "a") as f:
            f.write("code=%s out=%d err=%s\n" % (code, len(out), (err or "")[-200:].replace("\n", " ")))
    except Exception:
        pass
    if code != 0:
        return None
    try:
        info = json.loads(out)
    except Exception:
        return None
    entries = info.get("entries") or []
    if len(entries) < 2:
        return None
    items = []
    for e in entries[:PLAYLIST_MAX]:
        if not e:
            continue
        eu = e.get("url") or e.get("webpage_url")
        if not eu and e.get("id"):
            eu = ("https://www.youtube.com/watch?v=" + e["id"]) if platform_id == "youtube" else None
        if not eu:
            continue
        items.append({"url": eu, "title": (e.get("title") or "untitled")[:200],
                      "thumbnail": e.get("thumbnail") or ((e.get("thumbnails") or [{}])[-1].get("url") if e.get("thumbnails") else None),
                      "duration": e.get("duration"), "id": e.get("id")})
    if not items:
        return None
    return {"ok": True, "playlist": {"title": (info.get("title") or "Playlist")[:120],
                                     "count": len(items),
                                     "truncated": len(entries) >= PLAYLIST_MAX,
                                     "items": items},
            "platform": platform_id}


def has_audio(info):
    return any(f.get("vcodec") == "none" and f.get("acodec") not in (None, "none")
               for f in (info.get("formats") or []))


def usable_media(media):
    """A real result has at least one video quality we could actually download."""
    for q in media.get("qualities") or []:
        if (q.get("height") or 0) >= 144 and (q.get("ext") or "").lower() in ("mp4", "webm", "mkv", "mov"):
            return True
    return False


def _try_client(url, platform_id, client, timeout=20):
    cmd = YTDLP + ["--no-playlist", "--no-warnings", "--no-call-home", "--socket-timeout", "15",
           "--ignore-no-formats-error", "-J"]
    if client:
        cmd += ["--extractor-args", "youtube:player_client=" + client]
    cmd += cookie_args(platform_id) + [url]
    return run(cmd, timeout=timeout)


def resolve(url, platform_id):
    """Walk the client chain, prefer a client that also yields audio, stop early."""
    clients = [""]
    deadline = time.time() + RESOLVE_BUDGET
    last = None
    fallback = None
    fails = 0
    attempts = [(c, False) for c in clients]
    for client, retry in attempts:
        if time.time() > deadline:
            break
        code, out, err = _try_client(url, platform_id, client, timeout=18)
        if code != 0:
            last = classify(err or out)
            if last["code"] in ("ip_block", "auth", "network"):
                fails += 1
                continue
            # a failed lookup does not turn the chip red; only a real download does
            last["ok"] = False
            last["message"] = friendly(platform_id, last["code"]) or last["message"]
            return last
        try:
            info = json.loads(out)
            media = shape(info, platform_id)
        except Exception:
            last = {"ok": False, "code": "unknown", "message": "Could not read that link."}
            continue
        if not media["qualities"]:
            # Nothing playable: either the post is a photo post (Instagram
            # carousels of images, image pins) or the content is really gone.
            has_video = any(f.get("vcodec") not in (None, "none") for f in (info.get("formats") or []))
            code = "novideo" if not has_video else "gone"
            last = {"ok": False, "code": code,
                    "message": friendly(platform_id, code) or "No downloadable file in that link."}
            continue
        YT_CLIENT["value"] = client
        info_save(url, out, client)
        mark(platform_id, True)
        return {"ok": True, "media": media}
    if fallback:
        client, media, out, muted = fallback
        YT_CLIENT["value"] = client
        info_save(url, out, client)
        mark(platform_id, True)
        return {"ok": True, "media": media, "mutedOnly": True}
    last = last or {"ok": False, "code": "unknown", "message": "Something went wrong."}
    last["ok"] = False
    last["message"] = friendly(platform_id, last["code"]) or last["message"]
    return last


def selector(mode, height, progressive=False):
    """Format string for a job.

    With sound we take a combined stream first: sites like TikTok already ship
    audio inside the mp4, and merging a separate mp3 into an mp4 produces a file
    iPhone plays silently. Merging is only used when the audio is AAC/m4a.
    """
    if mode == "audio":
        return "ba/b"
    if progressive:
        # One file only: never a video stream plus a separate audio stream,
        # because merging is what pushes a 256 MB container over the edge.
        h = height or PROGRESSIVE_MAX
        return ("b[ext=mp4][acodec!=none][vcodec!=none][height<=%d]/"
                "b[acodec!=none][vcodec!=none][height<=%d]/"
                "b[height<=%d][acodec!=none][vcodec!=none]/"
                % (h, h, h)) + selector(mode, min(h, MAX_HEIGHT))
    if mode == "muted":
        return "bv*[height<=%d]/b[height<=%d]" % (height, height) if height else "bv*/b"
    if height:
        # 1 h264 + aac, 2 any codec + aac (VP9/AV1 gets transcoded later),
        # 3 progressive mp4 that already carries sound (Facebook sd/hd),
        # 4 h264 + whatever audio, 5 any progressive, 6 video only.
        return ("bv*[height<=%d][vcodec^=avc1]+ba[ext=m4a]/"
                "bv*[height<=%d]+ba[ext=m4a]/"
                "b[ext=mp4][acodec!=none][vcodec!=none][height<=%d]/"
                "bv*[height<=%d][vcodec^=avc1]+ba/"
                "b[height<=%d][acodec!=none][vcodec!=none]/"
                "bv*[height<=%d][vcodec^=avc1]/"
                "bv*[vcodec^=avc1]/"
                "bv*[height<=%d]"
                % (height, height, height, height, height, height, height))
    return ("bv*[vcodec^=avc1]+ba[ext=m4a]/bv*+ba[ext=m4a]/"
            "b[ext=mp4][acodec!=none][vcodec!=none]/"
            "b[acodec!=none][vcodec!=none]/bv*[vcodec^=avc1]/bv*+ba/bv*")


# --------------------------------------------------------------------- jobs
JOBS = {}
QUEUE = []
LOCK = threading.Lock()
ACTIVE = [0]
MAX_ACTIVE = int(os.environ.get("SLD_MAX_ACTIVE", "1"))
# The free plan gives a quarter of a CPU. Transcoded output is capped low and
# can be switched off entirely with SLD_TRANSCODE=0.
TRANSCODE_ON = os.environ.get("SLD_TRANSCODE", "1") not in ("0", "off", "no")
TRANSCODE_HEIGHT = int(os.environ.get("SLD_TRANSCODE_HEIGHT", "720"))
# Nothing above this is offered or fetched: it is what keeps a download inside
# the free plan's budget.
MAX_HEIGHT = int(os.environ.get("SLD_MAX_HEIGHT", "720"))
# Above the default cap only a single progressive file is offered: no merge step,
# so the free plan's 256 MB never has to hold two streams plus ffmpeg at once.
PROGRESSIVE_MAX = int(os.environ.get("SLD_PROGRESSIVE_MAX", "1080"))
JOB_TIMEOUT = int(os.environ.get("SLD_JOB_TIMEOUT", "480"))
STALL_TIMEOUT = int(os.environ.get("SLD_STALL_TIMEOUT", "150"))
FILE_TTL = 45 * 60
PROG = re.compile(r"SLDPROG (\d+) (\d+|NA) (\d+|NA) ([\d.]+|NA) (\d+|NA)")


def new_job(url, platform, mode, height, title, trim=None, progressive=False):
    jid = "%08x%04x" % (int(time.time() * 1000) & 0xFFFFFFFF, hash(url) & 0xFFFF)
    job = {"id": jid, "url": url, "platform": platform, "mode": mode, "height": height,
           "title": title, "state": "queued", "progress": 0.0, "speed": None, "eta": None,
           "trim": trim or {}, "progressive": bool(progressive),
           "total": None, "size": None, "error": None, "file": None, "filename": None,
           "mime": None, "created": time.time()}
    with LOCK:
        JOBS[jid] = job
        QUEUE.append(job)
    pump()
    return job


def pump():
    with LOCK:
        while ACTIVE[0] < MAX_ACTIVE and QUEUE:
            job = QUEUE.pop(0)
            ACTIVE[0] += 1
            threading.Thread(target=_worker, args=(job,), daemon=True).start()


def _worker(job):
    try:
        _download(job)
    except Exception as e:  # never leave a job hanging
        job["state"] = "error"
        job["error"] = {"code": "unknown", "message": str(e)[:200]}
    finally:
        with LOCK:
            ACTIVE[0] -= 1
        pump()


def _download(job):
    d = tempfile.mkdtemp(prefix="sld-")
    job["dir"] = d
    job["state"] = "running"
    out = os.path.join(d, "media.%(ext)s")
    cmd = YTDLP + ["--no-playlist", "--no-warnings", "--newline", "--no-part",
           "--socket-timeout", "20", "--retries", "3",
           "-f", job_selector(job), "-o", out,
           "--progress-template",
           "download:SLDPROG %(progress.downloaded_bytes)s %(progress.total_bytes)s "
           "%(progress.total_bytes_estimate)s %(progress.speed)s %(progress.eta)s"]
    cmd += cookie_args(job["platform"])
    ipath, iclient = info_usable(job["url"])
    if ipath:
        cmd += ["--load-info-json", ipath]   # skips a second full extraction

    ff = ["--ffmpeg-location", FFMPEG] if "/" in FFMPEG else []
    if job["mode"] == "audio":
        cmd += ["-x", "--audio-format", "mp3", "--audio-quality", "0"] + ff
    else:
        cmd += ["--merge-output-format", "mp4"] + ff
    cmd += ["--concurrent-fragments", "1"]
    cmd.append(job["url"])

    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    job["proc"] = proc
    errbuf = []
    lines = queue.Queue()

    def _reader(p, q):
        try:
            for raw in p.stdout:
                q.put(raw)
        except Exception:
            pass
        q.put(None)

    threading.Thread(target=_reader, args=(proc, lines), daemon=True).start()
    deadline = time.time() + JOB_TIMEOUT
    last = time.time()
    while True:
        try:
            raw = lines.get(timeout=5)
        except queue.Empty:
            if time.time() > deadline or time.time() - last > STALL_TIMEOUT:
                try:
                    proc.kill()
                except Exception:
                    pass
                job["state"] = "error"
                job["error"] = {"code": "timeout",
                                "message": "The download took too long. Try a lower quality or another link."}
                shutil.rmtree(d, ignore_errors=True)
                return
            continue
        if raw is None:
            break
        last = time.time()
        line = raw.decode("utf-8", "replace").strip()
        m = PROG.search(line)
        if m:
            dl, total, est, speed, eta = m.groups()
            t = int(total) if total != "NA" else (int(est) if est != "NA" else 0)
            d2 = int(dl)
            job["done"] = d2
            if t > 0:
                job["progress"] = min(0.99, d2 / float(t))
                job["total"] = t
            job["speed"] = float(speed) if speed != "NA" else None
            job["eta"] = int(float(eta)) if eta != "NA" else None
        elif line:
            errbuf.append(line)
            if len(errbuf) > 60:
                errbuf.pop(0)
    code = proc.wait()

    if code != 0:
        job["state"] = "error"
        job["error"] = classify("\n".join(errbuf))
        job["error"]["message"] = friendly(job["platform"], job["error"].get("code")) or job["error"]["message"]
        if job["error"].get("code") not in ("gone",):
            mark(job["platform"], False, job["error"].get("code") or "download_failed")
        if job["error"].get("code") == "unknown" and errbuf:
            job["error"]["detail"] = " ".join(errbuf[-3:])[:220]
        shutil.rmtree(d, ignore_errors=True)
        return

    files = [f for f in os.listdir(d) if not f.endswith(".part")]
    main = next((f for f in files if re.search(r"\.(mp4|mp3|m4a|webm|mov|mkv|jpg|png)$", f, re.I)), None) or (files[0] if files else None)
    if not main:
        job["state"] = "error"
        job["error"] = {"code": "unknown", "message": "The download finished but the file is missing."}
        return
    full = os.path.join(d, main)
    tr = job.get("trim") or {}
    if tr.get("end") and tr["end"] > tr.get("start", 0):
        cut = os.path.join(d, "cut" + os.path.splitext(main)[1])
        ff = FFMPEG if os.path.isfile(FFMPEG) else (shutil.which("ffmpeg") or "ffmpeg")
        cmd2 = [ff, "-y", "-ss", str(tr.get("start") or 0), "-to", str(tr["end"]),
                "-i", full, "-c", "copy", "-avoid_negative_ts", "make_zero", cut]
        try:
            subprocess.run(cmd2, capture_output=True, timeout=180)
        except Exception:
            pass
        if os.path.isfile(cut) and os.path.getsize(cut) > 0:
            try:
                os.remove(full)
            except Exception:
                pass
            main = os.path.basename(cut)
            full = cut
    # A "with sound" download that came out silent is a bug, not a result.
    # iPhone cannot play VP9/AV1 inside mp4, and Instagram only serves those
    # for reels. Convert to H.264 so the file actually plays on his phone.
    try:
        pre = ffprobe_streams(full)
        vcodec = (pre.get("video") or "").lower()
        if vcodec.startswith(("vp9", "vp09", "av01", "av1")) and TRANSCODE_ON:
            fixed = os.path.join(d, "h264.mp4")
            ff = FFMPEG if os.path.isfile(FFMPEG) else (shutil.which("ffmpeg") or "ffmpeg")
            acopy = ["-c:a", "copy"] if (pre.get("audio") or "").lower() in ("aac", "mp3") else (
                ["-c:a", "aac", "-b:a", "128k"] if pre.get("audio") else ["-an"])
            # the free plan kills ffmpeg above a small memory ceiling, so keep
            # it single-threaded, scale to 1280 and encode light
            cmd3 = [ff, "-y", "-v", "error", "-threads", "1", "-i", full,
                    "-vf", "scale=-2:'min(%d,ih)'" % TRANSCODE_HEIGHT,
                    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "28", "-threads", "1",
                    "-movflags", "+faststart"] + acopy + [fixed]
            rr = subprocess.run(cmd3, capture_output=True, timeout=600)
            try:
                with open("/tmp/sld-transcode.log", "a") as lf:
                    lf.write("rc=%s err=%s\n" % (rr.returncode, (rr.stderr or b"")[-300:].decode("utf-8", "replace")))
            except Exception:
                pass
            post = ffprobe_streams(fixed) if os.path.isfile(fixed) else {}
            if post.get("video") in ("h264", "hevc") and os.path.getsize(fixed) > 1024:
                os.remove(full)
                main = "h264.mp4"
                full = fixed
    except Exception:
        pass
    if not TRANSCODE_ON:
        try:
            if (ffprobe_streams(full).get("video") or "").lower().startswith(("vp9", "vp09", "av01", "av1")):
                job["note"] = "This source only had a format iPhone cannot play, and converting is switched off on this server."
        except Exception:
            pass
    if job["mode"] != "muted":
        try:
            probe = ffprobe_streams(full)
            if not probe.get("audio") and not source_has_audio(job["url"]):
                job["note"] = "This source gave us no sound for that clip."
            if not probe.get("audio") and source_has_audio(job["url"]):
                job["error"] = {"code": "noaudio",
                                "message": "That file came out without sound. Try a lower quality."}
                job["state"] = "error"
                shutil.rmtree(d, ignore_errors=True)
                return
            job["audio"] = probe["audio"]
        except Exception:
            pass
    job["file"] = full
    job["size"] = os.path.getsize(full)
    job["filename"] = safe_name(job["title"] or "sld", main)
    job["mime"] = mime_for(main)
    job["progress"] = 1.0
    job["state"] = "done"
    threading.Timer(FILE_TTL, lambda: cleanup(job["id"])).start()
    try:
        threading.Thread(target=notify_done, args=(dict(job),), daemon=True).start()
    except Exception:
        pass


PUSH_FILE = os.path.join(STATE_DIR, "push.json")
VAPID_FILE = os.path.join(STATE_DIR, "vapid.pem")
VAPID_SUB = "mailto:saifaldeen468@gmail.com"


def _b64url(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def vapid_public_key():
    """Return the application server key the browser subscribes with."""
    try:
        from py_vapid import Vapid
    except Exception:
        return None
    try:
        if not os.path.exists(VAPID_FILE):
            os.makedirs(STATE_DIR, exist_ok=True)
            v = Vapid()
            v.generate_keys()
            v.save_key(VAPID_FILE)
        v = Vapid.from_file(VAPID_FILE)
        pub = getattr(v, "public_key", None)
        if pub is None:
            return None
        from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
        raw = pub.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
        return _b64url(raw)
    except Exception:
        return None


def push_load():
    try:
        with open(PUSH_FILE) as f:
            return json.load(f)
    except Exception:
        return []


def push_save(items):
    try:
        os.makedirs(STATE_DIR, exist_ok=True)
        with open(PUSH_FILE + ".tmp", "w") as f:
            json.dump(items[-40:], f)
        os.replace(PUSH_FILE + ".tmp", PUSH_FILE)
    except Exception:
        pass


def push_add(sub):
    items = push_load()
    if not isinstance(sub, dict) or not sub.get("endpoint"):
        return False
    items = [x for x in items if x.get("endpoint") != sub["endpoint"]]
    items.append(sub)
    push_save(items)
    return True


def push_send(title, body, url="/", tag="sld-download"):
    try:
        from pywebpush import webpush
    except Exception:
        return 0
    subs = push_load()
    if not subs:
        return 0
    sent = 0
    dead = []
    for sub in subs:
        try:
            webpush(subscription_info=sub,
                    data=json.dumps({"title": title, "body": body, "url": url, "tag": tag}),
                    vapid_private_key=VAPID_FILE,
                    vapid_claims={"sub": VAPID_SUB},
                    timeout=12)
            sent += 1
        except Exception as e:
            txt = str(e)
            if "410" in txt or "404" in txt or "Unauthorized" in txt:
                dead.append(sub)
    if dead:
        push_save([x for x in push_load() if x not in dead])
    return sent


def notify_done(job):
    name = job.get("filename") or "Your file"
    size = job.get("size") or 0
    body = "%s · %s" % (name[:60], ("%.1f MB" % (size / 1048576.0)) if size else "ready")
    push_send("Download finished", body, "/", "sld-" + job["id"])


def source_has_audio(url):
    """Did the source itself offer an audio stream? Unknown counts as yes only
    when we have no cached info, so a genuinely silent clip is not failed."""
    ipath, _client = info_usable(url)
    if not ipath:
        return False
    try:
        with open(ipath) as f:
            info = json.load(f)
    except Exception:
        return False
    return has_audio(info)


def ffprobe_streams(path):
    """Which codecs are really inside the finished file.

    Uses `ffmpeg -i` and reads its stderr, so it needs no separate ffprobe
    binary (the free host has ffmpeg only, and PATH is not guaranteed).
    """
    ff = FFMPEG if os.path.isfile(FFMPEG) else (shutil.which("ffmpeg") or "ffmpeg")
    out = subprocess.run([ff, "-hide_banner", "-i", path], capture_output=True, timeout=60)
    text = (out.stderr or b"").decode("utf-8", "replace")
    res = {"video": None, "audio": None}
    for line in text.splitlines():
        line = line.strip()
        if not line.startswith("Stream #"):
            continue
        if " Audio: " in line and not res["audio"]:
            res["audio"] = line.split(" Audio: ", 1)[1].split(",")[0].split(" ")[0].strip()
        elif " Video: " in line and not res["video"]:
            res["video"] = line.split(" Video: ", 1)[1].split(",")[0].split(" ")[0].strip()
    return res


def sweep_temp(max_age=3600):
    """Remove job folders left behind by restarts (cleanup timers do not survive one)."""
    base = tempfile.gettempdir()
    now = time.time()
    try:
        names = os.listdir(base)
    except Exception:
        return
    for name in names:
        if not name.startswith("sld-"):
            continue
        full = os.path.join(base, name)
        try:
            if now - os.path.getmtime(full) > max_age:
                shutil.rmtree(full, ignore_errors=True)
        except Exception:
            pass


def sweep_loop():
    while True:
        time.sleep(600)
        sweep_temp()


def cleanup(jid):
    job = JOBS.pop(jid, None)
    if job and job.get("dir"):
        shutil.rmtree(job["dir"], ignore_errors=True)


def mime_for(name):
    ext = name.rsplit(".", 1)[-1].lower()
    return {"mp4": "video/mp4", "mp3": "audio/mpeg", "m4a": "audio/mp4", "webm": "video/webm",
            "mov": "video/quicktime", "mkv": "video/x-matroska", "jpg": "image/jpeg",
            "png": "image/png"}.get(ext, "application/octet-stream")


def safe_name(title, filename):
    ext = filename.rsplit(".", 1)[-1]
    base = re.sub(r"[\\/:*?\"<>|\n\r\t]+", " ", str(title))
    base = re.sub(r"\s+", " ", base).strip()[:70] or "sld"
    return base + "." + ext


def build_id():
    """Fingerprint of the shipped front-end files; changes on every deploy."""
    newest = 0
    try:
        for name in ("index.html", "styles.css", "app.js", "mark.png", "slayer-mark.png"):
            fp = os.path.join(PUB, name)
            if os.path.isfile(fp):
                newest = max(newest, int(os.path.getmtime(fp)))
    except Exception:
        pass
    return str(newest or 1)


def net_info():
    """What the outside world sees for this program's egress."""
    out = {}
    for name, host in (("v4", "https://api.ipify.org"), ("v6", "https://api64.ipify.org")):
        try:
            with urllib.request.urlopen(host, timeout=8) as r:
                out[name] = r.read().decode().strip()
        except Exception as e:
            out[name] = "error: " + str(e)[:60]
    try:
        with urllib.request.urlopen("https://ifconfig.co/json", timeout=8) as r:
            j = json.loads(r.read().decode())
            out["country"] = j.get("country_iso")
            out["asn"] = j.get("asn_org")
    except Exception:
        pass
    return out


PROBE_CLIENTS = ["", "tv_embedded", "tv_simply", "web_safari", "web_embedded", "mweb", "android_vr", "ios", "android", "web_music"]


def job_selector(job):
    """Format string for a job. The android_vr client only exposes combined
    streams, so ask for one file there instead of video+audio."""
    return selector(job["mode"], job["height"], job.get("progressive", False))


def job_view(job):
    return {"id": job["id"], "state": job["state"], "progress": job["progress"],
            "speed": job["speed"], "eta": job["eta"], "total": job["total"],
            "error": job["error"], "filename": job["filename"], "size": job["size"], "note": job.get("note"),
            "done": job.get("done"), "paused": bool(job.get("paused")), "mode": job.get("mode"),
            "downloadUrl": ("/download/" + job["id"]) if job["state"] == "done" else None}


# ------------------------------------------------------------------ health
class Health:
    def __init__(self):
        self.state = {"ytdlp": None, "lastUpdate": None, "lastCheck": None,
                      "lastRollback": None, "canary": {}, "history": []}

    def log(self, event, detail=""):
        self.state["history"].insert(0, {"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                                         "event": event, "detail": str(detail)[:200]})
        del self.state["history"][20:]

    def version(self):
        code, out, _ = run(YTDLP + ["--version"], timeout=25)
        return out.strip().splitlines()[-1] if code == 0 and out.strip() else None

    def canary(self):
        out = {}
        for p in PLATFORMS:
            url = os.environ.get("SLD_CANARY_" + p["id"].upper())
            if not url:
                continue
            code, _, err = run(YTDLP + ["--no-playlist", "--no-warnings", "--socket-timeout", "20",
                                "-J", url], timeout=75)
            if code == 0:
                out[p["id"]] = {"ok": True, "code": "ok", "checkedAt": int(time.time() * 1000)}
            else:
                c = classify(err)
                out[p["id"]] = {"ok": False, "code": c["code"], "message": c["message"],
                                "checkedAt": int(time.time() * 1000)}
        self.state["canary"] = out
        return out

    def update(self, reason="timer"):
        before = self.state["ytdlp"]
        self.log("update-start", reason)
        code, out, err = run([os.environ.get("SLD_PIP", "pip3"), "install", "--no-cache-dir",
                              "-U", "yt-dlp[default]"], timeout=420)
        self.state["lastCheck"] = int(time.time() * 1000)
        if code != 0:
            self.log("update-failed", err[-200:])
            return False
        self.state["ytdlp"] = self.version()
        self.state["lastUpdate"] = int(time.time() * 1000)
        self.log("updated", "%s -> %s" % (before, self.state["ytdlp"]))
        after = self.canary()
        broken = [k for k, v in after.items() if not v["ok"] and v["code"] != "gone"]
        if broken and before:
            self.log("rollback-start", ",".join(broken))
            run([os.environ.get("SLD_PIP", "pip3"), "install", "--no-cache-dir",
                 "yt-dlp==" + before], timeout=420)
            self.state["ytdlp"] = self.version()
            self.state["lastRollback"] = {"at": int(time.time() * 1000), "to": before, "because": broken}
            self.log("rolled-back", before)
            self.canary()
        return True

    def loop(self):
        self.state["ytdlp"] = self.version()
        every = int(os.environ.get("SLD_CHECK_MINUTES", "360")) * 60
        while True:
            time.sleep(every)
            try:
                self.state["canary"] = self.canary()
            except Exception as e:
                self.log("canary-error", e)


HEALTH = Health()


# ------------------------------------------------------------------ handler
class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "SLD"

    def log_message(self, *a):
        pass

    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        if getattr(self, "head_only", False):
            return
        self.wfile.write(body)

    def _body(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
            return json.loads(self.rfile.read(min(n, 32000)) or b"{}")
        except Exception:
            return {}

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "content-type")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        self.head_only = True
        try:
            self.do_GET()
        finally:
            self.head_only = False

    def _speedtest(self):
        """Bytes for the in-app speed test: never cached, never compressed, so
        the number on his phone is the real link speed."""
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        try:
            size = int(q.get("bytes", ["6000000"])[0])
        except Exception:
            size = 6000000
        size = max(200000, min(12000000, size))
        chunk = os.urandom(65536)
        self.send_response(200)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Content-Length", str(size))
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Content-Encoding", "identity")
        self.end_headers()
        if getattr(self, "head_only", False):
            return
        left = size
        try:
            while left > 0:
                n = min(left, len(chunk))
                self.wfile.write(chunk[:n])
                left -= n
        except Exception:
            pass

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/health":
            st = HEALTH.state
            broken = [k for k, v in (st["canary"] or {}).items() if not v["ok"] and v["code"] != "gone"]
            return self._json(200, {"ok": not broken, "build": BUILD, "ytdlp": st["ytdlp"], "lastUpdate": st["lastUpdate"],
                                    "lastUpdateCheck": st["lastCheck"], "lastRollback": st["lastRollback"],
                                    "canary": st["canary"], "broken": broken,
                                    "platforms": [dict(id=p["id"], name=p["name"], **platform_chip(p["id"]))
                                                  for p in PLATFORMS]})
        if path == "/api/push/key":
            return self._json(200, {"ok": True, "key": vapid_public_key()})
        if path == "/api/speedtest":
            return self._speedtest()
        if path == "/api/platforms":
            return self._json(200, {"platforms": [{"id": p["id"], "name": p["name"]} for p in PLATFORMS]})
        if path.startswith("/api/job/"):
            job = JOBS.get(path.rsplit("/", 1)[-1])
            if not job:
                return self._json(404, {"ok": False, "message": "No such job."})
            return self._json(200, {"ok": True, "job": job_view(job)})
        if path.startswith("/download/"):
            return self._serve_file(path.rsplit("/", 1)[-1])
        return self._serve_static(path)

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/resolve":
            data = self._body()
            url = (data.get("url") or "").strip()
            if not url:
                return self._json(400, {"ok": False, "code": "bad", "message": "A link is required."})
            p = detect(url)
            if not p:
                return self._json(400, {"ok": False, "code": "unsupported",
                                        "message": "That link is not from a supported site."})
            if p.get("off"):
                return self._json(422, {"ok": False, "code": "unsupported", "platform": p["id"],
                                        "message": "YouTube is not supported here. Use Instagram, TikTok, Pinterest, Facebook or X."})
            if looks_like_profile(p["id"], url):
                return self._json(422, {"ok": False, "code": "profile", "platform": p["id"],
                                        "platformName": p["name"],
                                        "message": PROFILE_HINT.get(p["id"], "That is a profile link, not a single post. Open the post itself and copy its link.")})
            res = None
            if is_playlist_url(url) or p["id"] == "instagram":
                res = resolve_playlist(url, p["id"])
            if res is None:
                res = resolve(url, p["id"])
            res["platform"] = p["id"]
            res["platformName"] = p["name"]
            return self._json(200 if res.get("ok") else 422, res)
        if path == "/api/push/key":
            return self._json(200, {"ok": True, "key": vapid_public_key()})
        if path == "/api/push/subscribe":
            data = self._body()
            ok = push_add(data.get("subscription") or data)
            return self._json(200 if ok else 400, {"ok": ok})
        if path == "/api/push/test":
            n = push_send("Slayer Downloader", "Notifications are on. This is a test.", "/", "sld-test")
            return self._json(200, {"ok": n > 0, "sent": n})
        if path == "/api/push/unsubscribe":
            data = self._body()
            ep = ((data.get("subscription") or {}).get("endpoint")) or data.get("endpoint") or ""
            items = push_load()
            left = [x for x in items if (x.get("endpoint") or "") != ep]
            push_save(left)
            return self._json(200, {"ok": True, "removed": len(items) - len(left)})
        if path.startswith("/api/speedtest"):
            return self._speedtest()
        if path.startswith("/api/job/") and path.rstrip("/").endswith(("/pause", "/resume", "/cancel")):
            parts = path.strip("/").split("/")
            jid, action = parts[2], parts[3]
            job = JOBS.get(jid)
            if not job:
                return self._json(404, {"ok": False, "message": "No such job."})
            proc = job.get("proc")
            try:
                if action == "pause" and proc and job["state"] == "running":
                    os.kill(proc.pid, signal.SIGSTOP)
                    job["paused"] = True
                elif action == "resume" and proc and job["state"] == "running":
                    os.kill(proc.pid, signal.SIGCONT)
                    job["paused"] = False
                elif action == "cancel":
                    if proc:
                        try:
                            os.kill(proc.pid, signal.SIGCONT)
                        except Exception:
                            pass
                        proc.kill()
                    job["paused"] = False
                    job["state"] = "canceled"
                    job["error"] = {"code": "canceled", "message": "Canceled."}
                    d = job.get("dir")
                    if d:
                        shutil.rmtree(d, ignore_errors=True)
            except Exception as e:
                return self._json(500, {"ok": False, "message": str(e)[:120]})
            return self._json(200, {"ok": True, "job": job_view(job)})
        if path == "/api/download":
            data = self._body()
            url = (data.get("url") or "").strip()
            p = detect(url)
            if not p:
                return self._json(400, {"ok": False, "code": "unsupported", "message": "That link is not supported."})
            if p.get("off"):
                return self._json(422, {"ok": False, "code": "unsupported",
                                        "message": "YouTube is not supported here. Use Instagram, TikTok, Pinterest, Facebook or X."})
            if looks_like_profile(p["id"], url):
                return self._json(422, {"ok": False, "code": "profile",
                                        "message": PROFILE_HINT.get(p["id"], "That is a profile link, not a single post. Open the post itself and copy its link.")})
            mode = data.get("mode") if data.get("mode") in ("video", "muted", "audio") else "video"
            trim = data.get("trim") or {}
            try:
                trim = {"start": float(trim.get("start") or 0), "end": float(trim.get("end") or 0)}
            except Exception:
                trim = {}
            if not (trim.get("end") and trim["end"] > trim.get("start", 0)):
                trim = {}
            want = int(data.get("height") or 0) or None
            progressive = False
            if want and want > MAX_HEIGHT:
                # The UI only offers a height above the cap when the source has
                # a single progressive file there, so this is the merge-free path.
                progressive = True
                if want > PROGRESSIVE_MAX:
                    want = PROGRESSIVE_MAX
            job = new_job(url, p["id"], mode, want, data.get("title") or "", trim, progressive)
            return self._json(200, {"ok": True, "job": job_view(job)})
        return self._json(404, {"ok": False, "message": "not found"})

    def _serve_static(self, path):
        rel = "/index.html" if path == "/" else path
        full = os.path.normpath(os.path.join(PUB, rel.lstrip("/")))
        if not full.startswith(PUB) or not os.path.isfile(full):
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        with open(full, "rb") as f:
            data = f.read()
        ext = os.path.splitext(full)[1]
        if ext == ".html":
            # Version the shell so a browser can never pair new HTML with an
            # old stylesheet or script: the ?v= changes whenever files change.
            data = data.replace(b"{{BUILD}}", build_id().encode())
        self.send_response(200)
        self.send_header("Content-Type", TYPES.get(ext, "application/octet-stream"))
        self.send_header("Content-Length", str(len(data)))
        if ext == ".html":
            self.send_header("Cache-Control", "no-cache, must-revalidate")
        else:
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        self.end_headers()
        if getattr(self, "head_only", False):
            return
        self.wfile.write(data)

    def _serve_file(self, jid):
        job = JOBS.get(jid)
        if not job or job["state"] != "done" or not job.get("file") or not os.path.exists(job["file"]):
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        size = os.path.getsize(job["file"])
        name = urllib.parse.quote(job["filename"])
        ext = job["file"].rsplit(".", 1)[-1]
        start, end = 0, size - 1
        rng = self.headers.get("Range")
        partial = False
        if rng and rng.startswith("bytes="):
            try:
                a, _, b = rng[6:].partition("-")
                start = int(a) if a else 0
                end = int(b) if b else size - 1
                end = min(end, size - 1)
                partial = True
            except Exception:
                start, end = 0, size - 1
                partial = False
        length = end - start + 1
        self.send_response(206 if partial else 200)
        self.send_header("Content-Type", job["mime"])
        self.send_header("Content-Length", str(length))
        self.send_header("Accept-Ranges", "bytes")
        inline = "inline=1" in (self.path or "")
        self.send_header("Content-Disposition",
                         ('inline; filename="sld.%s"' if inline else 'attachment; filename="sld.%s"')
                         % ext + "; filename*=UTF-8''%s" % name)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        if partial:
            self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, size))
        self.end_headers()
        with open(job["file"], "rb") as f:
            f.seek(start)
            remaining = length
            while remaining > 0:
                chunk = f.read(min(65536, remaining))
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except Exception:
                    return
                remaining -= len(chunk)


def materialize_cookies():
    try:
        os.makedirs(COOKIE_DIR, exist_ok=True)
        for k, v in os.environ.items():
            m = re.match(r"^SLD_COOKIES_([A-Z]+)$", k)
            if m and v:
                with open(os.path.join(COOKIE_DIR, m.group(1).lower() + ".txt"), "w") as f:
                    f.write(v)
    except Exception:
        pass


def main():
    materialize_cookies()
    os.makedirs(STATE_DIR, exist_ok=True)
    load_status()
    threading.Thread(target=HEALTH.loop, daemon=True).start()
    class Server(ThreadingHTTPServer):
        address_family = socket.AF_INET6 if ":" in HOST else socket.AF_INET
        daemon_threads = True
        allow_reuse_address = True

    sweep_temp(600)
    threading.Thread(target=sweep_loop, daemon=True).start()
    srv = Server((HOST, PORT), Handler)
    if os.environ.get("SLD_OPEN_BROWSER") == "1":
        # Local build: the window he double-clicked should end up on the page.
        threading.Timer(1.5, lambda: webbrowser.open("http://127.0.0.1:%d/" % PORT)).start()
    print("SLD listening on http://%s:%d" % (HOST, PORT), flush=True)
    srv.serve_forever()



if __name__ == "__main__":
    main()
