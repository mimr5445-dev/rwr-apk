#!/usr/bin/env bash
# Installs an APK on the running emulator or phone and runs the scenario: smoke.sh <file.apk> <smoke.json>
set -u
HERE=$(cd "$(dirname "$0")" && pwd); get() { node -p "JSON.parse(require('fs').readFileSync('$2')).$1"; }
PKG=$(get package "$2"); ACT=$(get activity "$2"); TAG=$(get logTag "$2")
adb install -r "$1" || exit 1
adb shell settings put secure immersive_mode_confirmations confirmed
adb logcat -c
adb shell am start -W -n "$PKG/$ACT"
node "$HERE/smoke.mjs" "$2"; code=$?
adb logcat -d -s "$TAG:V" AndroidRuntime:E chromium:E DEBUG:F | tail -n 200 > shots/logcat.txt
exit $code
