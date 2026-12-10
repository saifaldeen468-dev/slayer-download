#!/usr/bin/env bash
# One-shot deploy for Slayer download (SLD) on a fresh Ubuntu 22.04/24.04 box.
# Usage: DOMAIN=sld.example.com ./deploy.sh
set -euo pipefail

DOMAIN="${DOMAIN:-}"
APP_DIR=/opt/sld

echo "== docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi

echo "== app files -> $APP_DIR"
mkdir -p "$APP_DIR"
if [ -f ./server.mjs ]; then
  tar -C . -cf - --exclude=./data --exclude=./node_modules . | tar -C "$APP_DIR" -xf -
else
  echo "run this from the app directory" >&2; exit 1
fi
mkdir -p "$APP_DIR/data/cookies"

echo "== build + start"
cd "$APP_DIR"
docker compose up -d --build

if [ -n "$DOMAIN" ]; then
  echo "== caddy for https on $DOMAIN"
  if ! command -v caddy >/dev/null; then
    apt-get update -y && apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -y && apt-get install -y caddy
  fi
  cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
  encode zstd gzip
  reverse_proxy 127.0.0.1:8080
}
EOF
  systemctl reload caddy || systemctl restart caddy
  echo "https://$DOMAIN"
else
  echo "listening on http://<server-ip>:8080 (set DOMAIN= for automatic HTTPS)"
fi

echo "== health"
sleep 3
curl -fsS http://127.0.0.1:8080/api/health | head -c 400; echo
