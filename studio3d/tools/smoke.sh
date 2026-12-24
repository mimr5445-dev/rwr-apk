#!/usr/bin/env bash
# Installs the APK on the running emulator and drives the studio through DevTools. Results go to shots/.
set -u
PKG=com.aistudio.scenariostudio.rwxkmt
mkdir -p shots
adb install -r "$1" || exit 1
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell settings put global hide_error_dialogs 1 # the slow emulator reports its own launcher as stuck
adb logcat -c
adb shell am start -W -n "$PKG/com.example.StudioActivity"
node studio3d/tools/smoke.mjs; code=$?
adb logcat -d -s ScenarioStudio:V AndroidRuntime:E chromium:E DEBUG:F | tail -n 200 > shots/logcat.txt
exit $code
