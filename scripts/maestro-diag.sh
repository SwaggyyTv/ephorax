#!/usr/bin/env bash
# Diagnosi quando un flusso Maestro fallisce (job maestro, emulatore ancora acceso): cosa c'è sullo schermo e log JS/crash.
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb shell cat /sdcard/ui.xml | sed 's/></>\n</g' | grep -o 'text="[^"]*"\|content-desc="[^"]*"\|package="[^"]*"' | sort -u | head -60
adb logcat -d -s ReactNativeJS:V ReactNative:V AndroidRuntime:E Expo:V | tail -150
# posizione (Timbra, R-22; D-51): localizzazione accesa, provider, ultime posizioni, esito di geo fix
echo '== location'
adb shell settings get secure location_mode
adb emu geo fix 9.204 45.4811 2>&1 | head -3
adb shell dumpsys location 2>/dev/null | grep -iE 'enabled|last location|gps|fused|mock|test provider' | head -40
exit 1
