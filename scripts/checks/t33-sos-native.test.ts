// TC-440 [T-33] D-69 S-4 e S-7: canale SOS che ignora Non disturbare, schermata guidata per l'accesso a Non disturbare,
// servizio in primo piano "Ephorax: SOS pronto" durante il turno (notifee) con il tipo dichiarato nel manifest.
import { describe, expect, test } from 'vitest';
import { read } from './_util';

describe('T-33 SOS nativo (D-69 S-4, S-7)', () => {
  test('TC-440 [T-33] S-4 canale sos con bypassDnd e importanza massima', () => {
    const s = read('apps/mobile/src/notifiche/push.native.ts');
    const sos = s.slice(s.indexOf("setNotificationChannelAsync('sos'"));
    expect(sos).toMatch(/bypassDnd: true/);
    expect(sos).toMatch(/AndroidImportance\.MAX/);
  });

  test('TC-440 [T-33] S-4 schermata guidata: apre le impostazioni di accesso a Non disturbare, voce in Altro solo su Android', () => {
    expect(read('apps/mobile/app/sos/dnd.tsx')).toContain('android.settings.NOTIFICATION_POLICY_ACCESS_SETTINGS');
    const altro = read('apps/mobile/app/altro.tsx');
    expect(altro).toMatch(/Platform\.OS === 'android'[\s\S]{0,120}\/sos\/dnd/);
  });

  test('TC-440 [T-33] S-7 servizio in primo piano durante il turno, fermo fuori turno', () => {
    const svc = read('apps/mobile/src/sos/service.native.ts');
    expect(svc).toMatch(/asForegroundService: true/);
    expect(svc).toMatch(/registerForegroundService/);
    expect(svc).toMatch(/stopForegroundService/);
    expect(svc).toContain("sos.service.title");
    const shell = read('apps/mobile/src/Shell.tsx');
    expect(shell).toMatch(/hasOpenEntry \|\| cur\.data\?\.currentShiftId/);
    expect(shell).toMatch(/syncSosService\(onDuty\)/);
    expect(read('apps/mobile/src/sos/service.ts')).toMatch(/syncSosService/); // PWA: nessun servizio (D-71)
  });

  test('TC-440 [T-33] S-7 permessi e tipo specialUse del servizio nel manifest', () => {
    const app = JSON.parse(read('apps/mobile/app.json')) as { expo: { android: { permissions: string[] }; plugins: unknown[] } };
    for (const p of ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE', 'ACCESS_NOTIFICATION_POLICY'])
      expect(app.expo.android.permissions).toContain(`android.permission.${p}`);
    expect(app.expo.plugins).toContain('./plugins/with-sos-service');
    const plugin = read('apps/mobile/plugins/with-sos-service.js');
    expect(plugin).toContain('app.notifee.core.ForegroundService');
    expect(plugin).toContain("'android:foregroundServiceType': 'specialUse'");
    expect(plugin).toContain('PROPERTY_SPECIAL_USE_FGS_SUBTYPE');
  });
});
