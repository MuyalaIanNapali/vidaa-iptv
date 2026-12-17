#!/usr/bin/env bash
# Runs on the laptop: server/deploy.sh <phone-ip>
set -euo pipefail
IP=${1:?usage: server/deploy.sh <phone-ip>}
KEY=${IPTV_KEY:-$HOME/.ssh/iptv_phone}
SSH="ssh -p 8022 -i $KEY -o IdentitiesOnly=yes -o IdentityAgent=none -o ConnectTimeout=15"
cd "$(dirname "$0")/.."

rsync -rtz --delete -e "$SSH" server/ "$IP:iptv-server/" --exclude refresh.log
rsync -rtzR -e "$SSH" index.html css js "$IP:vidaa-iptv/"
$SSH "$IP" 'bash -s' <<'REMOTE'
set -eu
cd ~/iptv-server
chmod +x refresh.sh boot.sh
cp nginx.conf "$PREFIX/etc/nginx/nginx.conf"
nginx -t
mkdir -p ~/.termux/boot
cp boot.sh ~/.termux/boot/start.sh && chmod 700 ~/.termux/boot/start.sh
crontab crontab
set +eu; . "$PREFIX/etc/profile.d/start-services.sh"; set -eu
sleep 3
for s in sshd nginx crond; do sv-enable "$s"; done
sleep 6
for s in nginx crond; do sv up "$s"; done
nginx -s reload || true
./refresh.sh
REMOTE
echo "Open http://$IP:8080/"
