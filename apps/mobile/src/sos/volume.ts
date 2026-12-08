// D-69 (Andrea 04/12/2026): SOS con 4 pressioni dei tasti del volume durante il turno (solo APK Android, D-71).
// Scelte (D-74): valgono sia volume su sia volume giù, mescolati; le 4 pressioni entro 3 s; dopo l'invio i tasti non
// contano per 10 s (niente secondo SOS per sbaglio); l'invio è lo stesso del pulsante (send_sos dalla coda, posizione
// la migliore entro 5 s), con la vibrazione forte del pulsante; per chi lo manda resta silenzioso.
// A schermo spento l'SOS parte subito; a schermo acceso (Ephorax davanti) si apre "Stai attivando SOS" e parte solo con
// Invia SOS (Andrea 08/12/2026: per non mandarlo per sbaglio). Il modulo nativo (modules/sos-volume) riceve i tasti con
// una MediaSession; qui si contano.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppState, Vibration } from 'react-native';
import { SosVolume } from '../../modules/sos-volume';
import { useOffline } from '../offline/OfflineProvider';
import { readFixOnce } from '../timbra/geo';
import { mineKey } from './mine';
import { pressCounter } from './volumeCount';

export interface VolumeSos {
  /** schermata "Stai attivando SOS" aperta (4 pressioni a schermo acceso) */
  confirming: boolean;
  confirm(): void;
  cancel(): void;
}

/** Finché `enabled` (servizio "SOS pronto": in turno e nessun SOS aperto) i tasti del volume possono mandare l'SOS. */
export function useVolumeSos(enabled: boolean): VolumeSos {
  const { enqueue } = useOffline();
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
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
    if (!enabled) setConfirming(false);
    if (!enabled || !SosVolume) return;
    const count = pressCounter();
    const sub = SosVolume.addListener('onPress', (p) => {
      const now = Date.now();
      if (!count(now)) return;
      if (p.screenOn) {
        Vibration.vibrate(200);
        setConfirming(true);
      } else {
        void send.current(new Date(now));
      }
    });
    SosVolume.start(AppState.currentState === 'active');
    return () => {
      sub.remove();
      SosVolume?.stop();
    };
  }, [enabled]);

  return {
    confirming,
    confirm: () => {
      setConfirming(false);
      void send.current(new Date());
    },
    cancel: () => setConfirming(false),
  };
}
