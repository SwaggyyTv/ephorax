// TC-440 [T-33] D-69 S-4 e S-7: canale SOS che ignora Non disturbare, schermata guidata per l'accesso a Non disturbare,
// servizio in primo piano "Ephorax: SOS pronto" durante il turno (notifee) con il tipo dichiarato nel manifest.
// TC-443 [T-33] D-69 S-8 nel servizio (D-72): posizione dal vivo dallo Shell e servizio con tipo location.
// TC-444 [T-33] D-69 tasti del volume (D-74): modulo nativo locale con MediaSession, attivo nello Shell durante il turno.
// TC-451 [T-33] D-69 S-9 diretta audio/video (D-75): WebRTC sull'APK, solo guardare dalla PWA, nessuna registrazione,
// token di Cloudflare Realtime solo nella Edge Function sos-live.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { serviceMode } from '../../apps/mobile/src/sos/serviceMode';
import { read, walk } from './_util';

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
    expect(shell).toMatch(/openEntry \|\| cur\.data\?\.currentShiftId/);
    expect(shell).toMatch(/hasOpenEntry \|\| hasQueuedPunchIn\(offline\.queued\)/); // T-17: anche l'inizio turno in coda
    expect(shell).toMatch(/syncSosService\(\{ onDuty, sosOpen: !!liveSos \}\)/);
    expect(read('apps/mobile/src/sos/service.ts')).toMatch(/syncSosService/); // PWA: nessun servizio (D-71)
  });

  test('TC-440 [T-33] S-7 permessi e tipo specialUse del servizio nel manifest', () => {
    const app = JSON.parse(read('apps/mobile/app.json')) as { expo: { android: { permissions: string[] }; plugins: unknown[] } };
    for (const p of ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE', 'ACCESS_NOTIFICATION_POLICY'])
      expect(app.expo.android.permissions).toContain(`android.permission.${p}`);
    expect(app.expo.plugins).toContain('./plugins/with-sos-service');
    const plugin = read('apps/mobile/plugins/with-sos-service.js');
    expect(plugin).toContain('app.notifee.core.ForegroundService');
    expect(plugin).toContain("'android:foregroundServiceType': 'specialUse|location'");
    expect(plugin).toContain('PROPERTY_SPECIAL_USE_FGS_SUBTYPE');
  });

  test('TC-443 [T-33] S-8 modo del servizio: SOS aperto vince sul turno, anche fuori turno', () => {
    expect(serviceMode({ onDuty: false, sosOpen: false })).toBe('off');
    expect(serviceMode({ onDuty: true, sosOpen: false })).toBe('ready');
    expect(serviceMode({ onDuty: true, sosOpen: true })).toBe('sos');
    expect(serviceMode({ onDuty: false, sosOpen: true })).toBe('sos');
  });

  test('TC-443 [T-33] S-8 posizione dal vivo nello Shell, non più nella card', () => {
    const shell = read('apps/mobile/src/Shell.tsx');
    expect(shell).toMatch(/useLiveSosPosition\(liveSos\)/);
    expect(shell).toMatch(/queryKey: mineKey/);
    expect(read('apps/mobile/src/sos/SosCard.tsx')).not.toMatch(/useLiveSosPosition/);
    // in secondo piano expo-location sospende il watch: letture singole ogni 10 s
    const live = read('apps/mobile/src/sos/live.ts');
    expect(live).toMatch(/AppState\.currentState !== 'active'/);
    expect(live).toMatch(/readFixOnce\(/);
  });

  test('TC-443 [T-33] S-8 tipo location con ripiego su specialUse, permesso dichiarato, niente posizione in background', () => {
    const svc = read('apps/mobile/src/sos/service.native.ts');
    expect(svc).toMatch(/withLocation \? \[SPECIAL, LOCATION\] : \[SPECIAL\]/);
    expect(svc).toMatch(/show\(want, false\)/);
    expect(svc).toContain("'sos.live'");
    const app = JSON.parse(read('apps/mobile/app.json')) as {
      expo: { android: { permissions: string[]; blockedPermissions: string[] } };
    };
    expect(app.expo.android.permissions).toContain('android.permission.FOREGROUND_SERVICE_LOCATION');
    expect(app.expo.android.blockedPermissions).toContain('android.permission.ACCESS_BACKGROUND_LOCATION');
  });

  test('TC-444 [T-33] tasti del volume: modulo nativo locale con MediaSession locale attiva a schermo spento o con Ephorax davanti', () => {
    const cfg = JSON.parse(read('apps/mobile/modules/sos-volume/expo-module.config.json')) as { platforms: string[] };
    expect(cfg.platforms).toEqual(['android']);
    const kt = read('apps/mobile/modules/sos-volume/android/src/main/java/it/k9pro/ephorax/sosvolume/SosVolumeModule.kt');
    // da Android 13 una sessione con volume remoto senza instradamento media non riceve i tasti: sessione locale
    expect(kt).toContain('setPlaybackToLocal');
    expect(kt).not.toContain('setPlaybackToRemote');
    expect(kt).toContain('PlaybackState.STATE_PLAYING');
    // pressioni lette dal volume ogni 80 ms: VOLUME_CHANGED_ACTION da Android 14 arriva in ritardo e solo l'ultimo
    expect(kt).not.toContain('VOLUME_CHANGED_ACTION"');
    expect(kt).toContain('POLL_MS = 80L');
    expect(kt).toMatch(/main\.postDelayed\(poll, POLL_MS\)/);
    expect(kt).toMatch(/sendEvent\("onPress", bundleOf\("direction" to dir, "screenOn" to interactive\)\)/);
    // sessione attiva a schermo spento o con Ephorax davanti; dentro un'altra app i tasti fanno il loro solito lavoro
    expect(kt).toMatch(/val want = !interactive \|\| foreground/);
    expect(kt).toContain('OnActivityEntersBackground { main.post { foreground = false; update() } }');
    expect(kt).toMatch(/private fun deactivate\(\) \{\s*main\.removeCallbacks\(poll\)\s*session\?\.isActive = false\s*restore\(\)/);
    // musica di un'altra app: il volume non si tocca
    expect(kt).toMatch(/if \(!am\.isMusicActive\) \{/);
    expect(kt).toContain('RECEIVER_NOT_EXPORTED');
    // a schermo acceso con Ephorax davanti i tasti si leggono dalla finestra dell'app (KeyTap), il volume cambia come
    // sempre; il cambio di volume conta solo quando la finestra dell'app non ha il fuoco (conferma aperta)
    expect(kt).toMatch(/if \(interactive && foreground\) tap\(\) else untap\(\)/);
    expect(kt).toMatch(/return orig\.dispatchKeyEvent\(e\)/);
    expect(kt).toMatch(/if \(!byKeys\(\)\) repeat/);
    expect(kt).toMatch(/hasWindowFocus\(\)/);
  });

  test('TC-444 [T-33] tasti del volume attivi nello Shell solo in turno, senza SOS aperto, e invio dalla coda', () => {
    expect(read('apps/mobile/src/Shell.tsx')).toMatch(/const volumeSos = useVolumeSos\(onDuty && !liveSos && section === 'operator'\)/);
    const v = read('apps/mobile/src/sos/volume.ts');
    expect(v).toMatch(/enqueue\(\s*'send_sos'/);
    expect(v).toMatch(/readFixOnce\(5_000\)/);
    // a schermo acceso prima "Stai attivando SOS": si manda solo con Invia SOS (D-74, Andrea 08/12)
    expect(v).toMatch(/if \(p\.screenOn\) \{\s*Vibration\.vibrate\(200\);\s*open\(true\);\s*\} else \{\s*void send\.current/);
    expect(v).toMatch(/\(p\.screenOn \? countOn : countOff\)\(now\)/);
    // schermata aperta ma i tasti continuano: altre 4 pressioni entro 5 s mandano comunque (Andrea 08/12)
    expect(v).toMatch(/if \(pending\.current\(now\)\) \{\s*open\(false\);\s*void send\.current/);
    expect(read('apps/mobile/src/Shell.tsx')).toContain('<VolumeConfirm v={volumeSos} />');
    const ui = read('apps/mobile/src/sos/VolumeConfirm.tsx');
    expect(ui).toContain("t('sos.volumeTitle')");
    expect(ui).toMatch(/label=\{t\('sos\.volumeSend'\)\} onPress=\{v\.confirm\}/);
    expect(ui).toMatch(/label=\{t\('common\.cancel'\)\} onPress=\{v\.cancel\}/);
  });

  test("TC-451 [T-33] S-9 diretta dall'APK: plugin WebRTC, microfono e telecamera, nello Shell solo a SOS aperto", () => {
    const app = JSON.parse(read('apps/mobile/app.json')) as {
      expo: { android: { permissions: string[]; blockedPermissions: string[] }; plugins: unknown[] };
    };
    expect(app.expo.plugins).toContain('@config-plugins/react-native-webrtc');
    for (const p of ['CAMERA', 'RECORD_AUDIO']) expect(app.expo.android.permissions).toContain(`android.permission.${p}`);
    // il plugin dichiara anche la finestra sopra le altre app: non serve
    expect(app.expo.android.blockedPermissions).toContain('android.permission.SYSTEM_ALERT_WINDOW');
    const shell = read('apps/mobile/src/Shell.tsx');
    expect(shell).toMatch(/useSosLivePublish\(liveSos\)/);
    const pub = read('apps/mobile/src/sos/publish.native.ts');
    expect(pub).toMatch(/shouldPublish\(\{ sosId, active, os: Platform\.OS \}\)/);
    expect(pub).toMatch(/sendEncodings\(track\.kind\)/);
    expect(pub).toMatch(/direction: 'sendonly'/);
    // all'uscita (secondo piano, SOS chiuso): tracce ferme, PeerConnection chiusa, sessioni chiuse sull'SFU
    expect(pub).toMatch(/getTracks\(\)\.forEach\(\(t\) => t\.stop\(\)\)/);
    expect(pub).toMatch(/pc\?\.close\(\)/);
    expect(pub).toMatch(/action: 'stop'/);
    // PWA (iPhone): dalla PWA la diretta non parte (D-71)
    expect(read('apps/mobile/src/sos/publish.ts')).not.toMatch(/getUserMedia/);
  });

  test("TC-451 [T-33] S-9 M-22b: Guarda e ascolta solo a SOS aperto, mai per chi l'ha mandato; solo ricezione", () => {
    const m22b = read('apps/mobile/app/sos/[id].tsx');
    expect(m22b).toContain('s.live_at && !s.resolved_at && !own ? <LiveView sosId={s.id} liveAt={s.live_at} />');
    expect(read('apps/mobile/src/sos/LivePanel.tsx')).toContain("t('sos.liveWatch')");
    for (const f of ['apps/mobile/src/sos/LiveView.tsx', 'apps/mobile/src/sos/LiveView.native.tsx', 'apps/mobile/src/sos/liveViewer.ts'])
      expect(read(f)).not.toMatch(/getUserMedia|addTransceiver/);
  });

  test('TC-451 [T-33] S-9 niente registrazione e token di Cloudflare Realtime mai nei client', () => {
    const client = [...walk('apps/mobile/src'), ...walk('apps/mobile/app'), ...walk('apps/admin/src')].filter((f) => /\.(ts|tsx|js|mjs)$/.test(f));
    expect(client.length).toBeGreaterThan(20);
    for (const f of client) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/MediaRecorder|CF_REALTIME|rtc\.live\.cloudflare\.com/);
    }
    const fn = read('supabase/functions/sos-live/index.ts') + read('supabase/functions/_shared/sfu.ts');
    expect(fn).toContain("'CF_REALTIME_TOKEN'");
    expect(fn).toContain('https://rtc.live.cloudflare.com/v1');
    expect(fn).not.toMatch(/MediaRecorder|recording/i);
    // il token arriva alla funzione dai secret di GitHub Actions, mai scritto nel repository
    expect(read('.github/workflows/deploy.yml')).toMatch(/CF_REALTIME_TOKEN: \$\{\{ secrets\.CF_REALTIME_TOKEN \}\}/);
  });
});
