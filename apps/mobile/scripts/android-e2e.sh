#!/usr/bin/env bash
# APK per i flussi Maestro sull'emulatore della CI (job maestro). Solo test: punta allo stack Supabase locale
# attraverso l'host dell'emulatore (10.0.2.2) e permette HTTP in chiaro, che l'APK vero (EAS, D-32) non ha.
set -euo pipefail
cd "$(dirname "$0")/.."
ST=$(cd ../.. && pnpm exec supabase status -o json)
export EXPO_PUBLIC_SUPABASE_ANON_KEY=$(node -e 'console.log(JSON.parse(process.argv[1]).ANON_KEY)' "$ST")
export EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321
export EXPO_PUBLIC_APP_URL=http://10.0.2.2:8081
export NODE_ENV=production
pnpm exec expo prebuild --platform android --no-install --clean
sed -i 's#<application #<application android:usesCleartextTraffic="true" #' android/app/src/main/AndroidManifest.xml
(cd android && ./gradlew assembleRelease -PreactNativeArchitectures=x86_64 --no-daemon -q)
adb install -r android/app/build/outputs/apk/release/app-release.apk
