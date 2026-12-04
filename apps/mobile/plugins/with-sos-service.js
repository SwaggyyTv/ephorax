// S-7 (D-69): il servizio in primo piano di notifee deve dichiarare il suo tipo (Android 14+). Tipo specialUse con il
// motivo "sos": il servizio tiene l'SOS pronto durante il turno. Plugin di configurazione locale, nessuna libreria.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- i plugin di Expo si caricano come CommonJS
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withSosService(config) {
  return withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest;
    m.$['xmlns:tools'] = m.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    const app = m.application[0];
    app.service = (app.service || []).filter((s) => s.$['android:name'] !== 'app.notifee.core.ForegroundService');
    app.service.push({
      $: {
        'android:name': 'app.notifee.core.ForegroundService',
        'android:exported': 'false',
        'android:foregroundServiceType': 'specialUse',
        'tools:replace': 'android:foregroundServiceType',
      },
      property: [{ $: { 'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE', 'android:value': 'sos' } }],
    });
    return c;
  });
};
