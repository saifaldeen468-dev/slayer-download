#!/bin/bash
# Atomic deploy: stage the whole app, then swap public/ in one rename so nobody
# ever sees a page whose HTML is newer than its CSS/JS.
set -e
SSHOPT="-i $HOME/.ssh/sld_key -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o ConnectTimeout=20"
HOST=slayerdownload@ssh-slayerdownload.alwaysdata.net
cd /home/sandbox/sld
tar czf /downloads/sld-app.tar.gz --exclude=.git --exclude=data .
scp $SSHOPT /downloads/sld-app.tar.gz $HOST:~/ 2>&1 | grep -v Warning || true
ssh $SSHOPT $HOST 'set -e
  rm -rf ~/sld-next && mkdir -p ~/sld-next
  tar xzf ~/sld-app.tar.gz -C ~/sld-next
  rm -rf ~/sld/public.old
  mv ~/sld/public ~/sld/public.old
  mv ~/sld-next/public ~/sld/public
  rm -rf ~/sld/public.old
  cp ~/sld-next/server.py ~/sld/server.py 2>/dev/null || true
  rm -rf ~/sld-next
  echo "swapped"' 2>&1 | grep -v Warning
