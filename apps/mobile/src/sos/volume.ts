// D-69 (Andrea 04/12/2026): SOS con 4 pressioni dei tasti del volume, anche a schermo spento, durante il turno (solo
// APK Android, D-71). Scelte di sviluppo (D-74, da confermare): valgono sia volume su sia volume giù, mescolati; le 4
// pressioni entro 3 s; dopo l'invio i tasti non contano per 10 s (niente secondo SOS per sbaglio); l'invio è lo stesso
// del pulsante (send_sos dalla coda, posizione la migliore entro 5 s), con la vibrazione forte del pulsante; per chi lo
// manda resta silenzioso. Il modulo nativo (modules/sos-volume) riceve i tasti con una MediaSession; qui si contano.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Vibration } from 'react-native';
import { SosVolume } from '../../modules/sos-volume';
import { useOffline } from '../offline/OfflineProvider';
import { readFixOnce } from '../timbra/geo';
import { mineKey } from './mine';
import { pressCounter } from './volumeCount';

/** Finché `enabled` (servizio "SOS pronto": in turno e nessun SOS aperto) i tasti del volume possono mandare l'SOS. */
export function useVolumeSos(enabled: boolean) {
  const { enqueue } = useOffline();
  const qc = useQueryClient();
  const send = useRef<(at: Date) => Promise<void>>(async () => undefined);
  send.current = async (at) => {
    Vibration.vibrate(400);
    // a schermo spento l'app è in secondo piano: lettura singola (il watch di expo-location è sospeso)
    const fix = await readFixOnce(5_000);
    await enqueue(
      'send_sos',
      null,
      { p_lat: fix?.lat ?? null, p_lng: fix?.lng ?? null, p_accuracy_m: fix ? Math.round(fix.accuracy) : null },
      at,
    );
    void qc.invalidateQueries({ queryKey: mineKey });
  };

  useEffect(() => {
    if (!enabled || !SosVolume) return;
    const count = pressCounter();
    const sub = SosVolume.addListener('onPress', () => {
      const now = Date.now();
      if (count(now)) void send.current(new Date(now));
    });
    SosVolume.start();
    return () => {
      sub.remove();
      SosVolume?.stop();
    };
  }, [enabled]);
}
