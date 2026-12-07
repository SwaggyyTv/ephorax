// D-69 S-8 (R-85, D-72): posizione dal vivo durante l'SOS. Finché il suo SOS è aperto e l'app è aperta, il telefono di
// chi l'ha mandato segue la posizione e la manda con update_sos_position quando si sposta di almeno 10 m, e comunque
// ogni 30 s, mai più di una volta ogni 10 s. Non passa dalla coda offline: senza rete un aggiornamento si perde.
import { haversine } from '@ephorax/shared';
import { useEffect, useRef } from 'react';
import type { Fix } from '../location';
import { supabase } from '../supabase';
import { useFix } from '../timbra/geo';

const MIN_GAP_MS = 10_000;
const MAX_GAP_MS = 30_000;
const MIN_MOVE_M = 10;

export interface Sent {
  at: number;
  lat: number;
  lng: number;
}

/** Va mandata la posizione `f` adesso, dato l'ultimo invio? (D-72) */
export function shouldSendLive(f: Fix, last: Sent | null, now: number): boolean {
  if (!last) return true;
  const gap = now - last.at;
  if (gap < MIN_GAP_MS) return false;
  if (gap >= MAX_GAP_MS) return true;
  return haversine({ lat: last.lat, lng: last.lng }, { lat: f.lat, lng: f.lng }) >= MIN_MOVE_M;
}

export function useLiveSosPosition(sosId: string | null) {
  const { fix } = useFix(!!sosId);
  const last = useRef<Sent | null>(null);
  const busy = useRef(false);
  const latest = useRef<Fix | null>(null);
  latest.current = fix;

  useEffect(() => {
    last.current = null;
    if (!sosId) return;
    const tick = () => {
      const f = latest.current;
      const now = Date.now();
      if (!f || busy.current || !shouldSendLive(f, last.current, now)) return;
      busy.current = true;
      void supabase
        .rpc('update_sos_position', {
          p_sos_id: sosId,
          p_lat: f.lat,
          p_lng: f.lng,
          p_accuracy_m: Math.round(f.accuracy),
        })
        .then(({ error }) => {
          // errore (rete, SOS appena chiuso): si riprova al prossimo giro
          if (!error) last.current = { at: now, lat: f.lat, lng: f.lng };
        })
        .then(
          () => (busy.current = false),
          () => (busy.current = false),
        );
    };
    // un giro ogni 2 s: una lettura nuova parte entro 2 s se supera le soglie
    tick();
    const id = setInterval(tick, 2_000);
    return () => clearInterval(id);
  }, [sosId]);
}
