FROM python:3.12-slim

# ffmpeg for muxing / mp3, curl-cffi deps for yt-dlp impersonation (TikTok).
RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg ca-certificates curl tini \
    && rm -rf /var/lib/apt/lists/*

# yt-dlp[default] pulls the impersonation + post-processing extras.
RUN pip install --no-cache-dir -U "yt-dlp[default]"

# Node only serves HTTP; the extraction is yt-dlp's job.
RUN apt-get update && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY . /app
ENV NODE_ENV=production PORT=8080 SLD_STATE_DIR=/data SLD_COOKIE_DIR=/data/cookies
RUN mkdir -p /data/cookies
VOLUME ["/data"]
EXPOSE 8080
ENTRYPOINT ["/usr/bin/tini","--"]
CMD ["node","server.mjs"]
