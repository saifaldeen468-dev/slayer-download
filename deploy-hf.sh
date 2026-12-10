#!/usr/bin/env bash
# Deploy SLD to a Hugging Face Docker Space (free, no card).
# Usage: HF_TOKEN=hf_xxx HF_USER=username ./deploy-hf.sh [space-name]
set -euo pipefail
: "${HF_TOKEN:?set HF_TOKEN}"
: "${HF_USER:?set HF_USER}"
SPACE="${1:-sld}"
URL="https://${HF_USER}:${HF_TOKEN}@huggingface.co/spaces/${HF_USER}/${SPACE}"
WORK=$(mktemp -d)
git clone "https://huggingface.co/spaces/${HF_USER}/${SPACE}" "$WORK/repo" 2>/dev/null || {
  curl -s -X POST https://huggingface.co/api/repos/create \
    -H "Authorization: Bearer ${HF_TOKEN}" -H 'Content-Type: application/json' \
    -d "{\"type\":\"space\",\"name\":\"${SPACE}\",\"sdk\":\"docker\",\"private\":false}" >/dev/null
  git clone "$URL" "$WORK/repo"
}
rsync -a --exclude '.git' --exclude 'data' ./ "$WORK/repo"/
cd "$WORK/repo"
git add -A
git -c user.email=sld@local -c user.name=SLD commit -qm "SLD deploy" || true
git push "$URL" HEAD:main
echo "Space: https://huggingface.co/spaces/${HF_USER}/${SPACE}"
echo "App:   https://${HF_USER}-${SPACE}.hf.space"
