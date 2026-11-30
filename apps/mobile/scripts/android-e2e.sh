#!/usr/bin/env bash
# APK per i flussi Maestro sull'emulatore della CI (job maestro). Solo test: punta allo stack Supabase locale
# attraverso l'host dell'emulatore (10.0.2.2) e permette HTTP in chiaro, che l'APK vero (EAS, D-32) non ha.
# `build`: solo la build (in CI prima di avviare l'emulatore: insieme saturano il runner). `install`: adb install.
# Senza argomenti: tutte e due.
set -euo pipefail
cd "$(dirname "$0")/.."
APK=android/app/build/outputs/apk/release/app-release.apk
step=${1:-all}
if [ "$step" = build ] || [ "$step" = all ]; then
  ST=$(cd ../.. && pnpm exec supabase status -o json)
  export EXPO_PUBLIC_SUPABASE_ANON_KEY=$(node -e 'console.log(JSON.parse(process.argv[1]).ANON_KEY)' "$ST")
  export EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321
  export EXPO_PUBLIC_APP_URL=http://10.0.2.2:8081
  export NODE_ENV=production
  pnpm exec expo prebuild --platform android --no-install --clean
  sed -i 's#<application #<application android:usesCleartextTraffic="true" #' android/app/src/main/AndroidManifest.xml
  (cd android && ./gradlew assembleRelease -PreactNativeArchitectures=x86_64 --no-daemon -q)
fi
if [ "$step" = install ] || [ "$step" = all ]; then
  adb install -r "$APK"
  # root per cambiare l'ora del telefono da /now (date -u); va fatto prima di Maestro perché riavvia adbd
  adb root && adb wait-for-device
  # localizzazione accesa (Timbra, R-22): la posizione arriva dal GPS dell'emulatore impostato da /place
  adb shell cmd location set-location-enabled true || adb shell settings put secure location_mode 3 || true
  # "Precisione della posizione" di Google attiva: senza, i servizi Google rifiutano le richieste ad alta precisione
  # ("unsatisfied device settings") anche con il GPS acceso (D-51)
  adb shell settings put global network_location_opt_in 1 || true
  adb shell settings put secure location_providers_allowed +network || true
  adb shell settings put global assisted_gps_enabled 1 || true
fi
