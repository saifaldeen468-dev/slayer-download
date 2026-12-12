FROM python:3.12-slim

# ffmpeg for mp3 and for merging video+audio; tini so the process dies cleanly.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg ca-certificates tini \
    && rm -rf /var/lib/apt/lists/*

# yt-dlp[default] carries the impersonation extras that TikTok needs.
RUN pip install --no-cache-dir -U "yt-dlp[default]" pywebpush

WORKDIR /app
COPY . /app

# Free tiers give an ephemeral disk, so state and cookies live in /tmp.
ENV PORT=8080 \
    SLD_STATE_DIR=/tmp/sld \
    SLD_COOKIE_DIR=/tmp/sld/cookies \
    SLD_MAX_ACTIVE=1 \
    SLD_TRANSCODE=0 \
    SLD_MAX_HEIGHT=720 \
    SLD_PROGRESSIVE_MAX=1080 \
    SLD_TRANSCODE_HEIGHT=720 \
    SLD_JOB_TIMEOUT=600 \
    SLD_STALL_TIMEOUT=180 \
    PYTHONUNBUFFERED=1
RUN mkdir -p /tmp/sld/cookies

EXPOSE 8080
ENTRYPOINT ["/usr/bin/tini","--"]
CMD ["python3","-u","server.py"]
