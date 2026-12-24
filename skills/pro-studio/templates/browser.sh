#!/usr/bin/env bash
# Runs the same scenario in headless Chrome: browser.sh <chrome binary> <url> <smoke.json>
# Software rendering, so it also works on machines without a GPU. Expect seconds per frame in heavy 3D scenes.
set -u
PORT=${PORT:-9333}; PROFILE=$(mktemp -d); HERE=$(cd "$(dirname "$0")" && pwd)
"$1" --headless --no-sandbox --remote-debugging-port="$PORT" --user-data-dir="$PROFILE" --window-size="${SIZE:-900,420}" --disable-dev-shm-usage \
  --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --autoplay-policy=no-user-gesture-required "$2" > "$PROFILE/log" 2>&1 &
B=$!; trap 'kill $B 2>/dev/null; wait $B 2>/dev/null; rm -rf "$PROFILE"' EXIT
for _ in $(seq 40); do curl -sf "http://127.0.0.1:$PORT/json" > /dev/null && break; sleep 0.5; done
WEB="http://127.0.0.1:$PORT" node "$HERE/smoke.mjs" "$3"
