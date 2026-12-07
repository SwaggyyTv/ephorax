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
  # app.json chiede google-services.json (FCM, T-36): per l'APK dei test un file finto ben formato (le push non servono qui)
  [ -f google-services.json ] || cat > google-services.json <<'JSON'
{"project_info":{"project_number":"000000000000","project_id":"ephorax-e2e","storage_bucket":"ephorax-e2e.appspot.com"},"client":[{"client_info":{"mobilesdk_app_id":"1:000000000000:android:0000000000000000","android_client_info":{"package_name":"it.k9pro.ephorax"}},"oauth_client":[],"api_key":[{"current_key":"e2e-placeholder"}],"services":{"appinvite_service":{"other_platform_oauth_client":[]}}}],"configuration_version":"1"}
JSON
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
  # Prova di avvio: se l'APK si chiude all'avvio (come il 04/12 con WorkManager) si ferma qui, con il crash nel log,
  # invece di far cadere uno per uno tutti i flussi Maestro (~1 minuto e mezzo ciascuno). Minuti di Actions (07/12).
  adb logcat -c || true
  adb shell monkey -p it.k9pro.ephorax -c android.intent.category.LAUNCHER 1 > /dev/null
  sleep 20
  if ! adb shell pidof it.k9pro.ephorax > /dev/null; then
    echo "::error::L'app si chiude all'avvio"
    adb logcat -d -b crash | head -n 80 || adb logcat -d | grep -A 40 'FATAL EXCEPTION' | head -n 80
    exit 1
  fi
  adb shell am force-stop it.k9pro.ephorax
fi
