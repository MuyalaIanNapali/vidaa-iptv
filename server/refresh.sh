#!/data/data/com.termux/files/usr/bin/bash
# Runs on the phone. Caches the playlist and hls.js; keeps the old copy if a download fails.
set -eu
cd "$HOME/vidaa-iptv"
mkdir -p playlist vendor
trap 'rm -f playlist/.new vendor/.new' EXIT

HLS_SHA=484054e8cd03d3f6d1781fb7f402bdc318d8a4c527f933a95c624e27cc9a9470
if ! echo "$HLS_SHA  vendor/hls.min.js" | sha256sum -c --status 2>/dev/null; then
  curl -fsSL --retry 3 --max-time 120 -o vendor/.new https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js
  echo "$HLS_SHA  vendor/.new" | sha256sum -c --status
  mv vendor/.new vendor/hls.min.js
fi

curl -fsSL --retry 3 --max-time 300 -o playlist/.new https://iptv-org.github.io/iptv/index.m3u
head -c 7 playlist/.new | grep -q '#EXTM3U'
[ "$(grep -c '^#EXTINF' playlist/.new)" -gt 100 ]
mv playlist/.new playlist/index.m3u
echo "$(date '+%F %T') refreshed: $(grep -c '^#EXTINF' playlist/index.m3u) channels"
