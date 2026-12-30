#!/usr/bin/env bash
set -euo pipefail

adb install "$APK"
adb shell monkey -p org.upexgalaxy.sapphire -c android.intent.category.LAUNCHER 1

for _ in $(seq 1 30); do
  sleep 5
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || continue
  if adb shell cat /sdcard/ui.xml | grep -q 'resource-id="server-url-input"'; then
    echo 'server-url-input is exposed as resource-id'
    exit 0
  fi
done

adb shell cat /sdcard/ui.xml || true
adb logcat -d | grep -E 'ReactNative|AndroidRuntime' | tail -50 || true
echo 'server-url-input never appeared'
exit 1
