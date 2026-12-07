// S-7 (D-69): il servizio in primo piano di notifee deve dichiarare il suo tipo (Android 14+). Tipo specialUse con il
// motivo "sos": il servizio tiene l'SOS pronto durante il turno. S-8 (D-72): anche location, che il servizio prende solo
// finché il proprio SOS è aperto (src/sos/service.native.ts) per la posizione dal vivo con l'app in secondo piano.
// Non è la posizione in background (ACCESS_BACKGROUND_LOCATION resta bloccato): vale solo col servizio e la sua notifica.
// Plugin di configurazione locale, nessuna libreria.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- i plugin di Expo si caricano come CommonJS
const { withAndroidManifest, withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- come sopra
const fs = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- come sopra
const path = require('path');

// notifee usa WorkManager, che crea il suo database Room per riflessione: nella build release R8 toglie il costruttore
// di WorkDatabase_Impl e l'app si chiude all'avvio (NoSuchMethodException WorkDatabase_Impl.<init>). Regole per tenerlo.
const RULES = `
# S-7 (D-69): WorkManager di notifee, database Room creato per riflessione
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
`;
// notifee porta WorkManager 2.8, che con il Room 2.7 delle altre librerie non crea il suo database ("Failed to create
// an instance of class androidx.work.impl.WorkDatabase"): si forza anche una WorkManager recente.
const WORK = "implementation 'androidx.work:work-runtime:2.10.1'";
function withWorkManager(config) {
  return withAppBuildGradle(config, (c) => {
    const g = c.modResults.contents;
    if (!g.includes(WORK)) c.modResults.contents = g.replace(/dependencies\s*\{/, (m) => m + '\n    ' + WORK);
    return c;
  });
}

function withRoomKeep(config) {
  return withDangerousMod(config, [
    'android',
    (c) => {
      const f = path.join(c.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const s = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
      if (!s.includes('androidx.room.RoomDatabase')) fs.writeFileSync(f, s + RULES);
      return c;
    },
  ]);
}

module.exports = function withSosService(config) {
  config = withWorkManager(config);
  config = withRoomKeep(config);
  return withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest;
    m.$['xmlns:tools'] = m.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    const app = m.application[0];
    app.service = (app.service || []).filter((s) => s.$['android:name'] !== 'app.notifee.core.ForegroundService');
    app.service.push({
      $: {
        'android:name': 'app.notifee.core.ForegroundService',
        'android:exported': 'false',
        'android:foregroundServiceType': 'specialUse|location',
        'tools:replace': 'android:foregroundServiceType',
      },
      property: [{ $: { 'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE', 'android:value': 'sos' } }],
    });
    return c;
  });
};
