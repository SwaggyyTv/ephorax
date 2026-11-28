#!/usr/bin/env bash
# Diagnosi quando un flusso Maestro fallisce (job maestro, emulatore ancora acceso): cosa c'è sullo schermo e log JS/crash.
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep -o 'text="[^"]*"\|content-desc="[^"]*"\|package="[^"]*"' | sort -u | head -60
adb logcat -d -s ReactNativeJS:V ReactNative:V AndroidRuntime:E Expo:V | tail -150
exit 1
