// 12 Posizione: lettura alla pressione di Inizia turno.
import { t } from '@ephorax/shared';

export interface Fix {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number; // epoch ms
  mocked?: boolean;
}

export interface LocationDeps {
  permission: () => Promise<'granted' | 'denied'>;
  /** Ultima posizione da watchPositionAsync, se c'è. */
  last: () => Fix | null;
  getCurrent: (opts: { accuracy: 'high'; timeoutMs: number }) => Promise<Fix>;
  now: () => number;
}

/** Ultima posizione se ha meno di 15 s, altrimenti getCurrentPositionAsync con timeout 8 s; permesso negato → null con il testo di 12. */
export async function positionForPunch(deps: LocationDeps): Promise<{ fix: Fix | null; message: string | null }> {
  if ((await deps.permission()) !== 'granted') return { fix: null, message: t('location.denied') };
  const last = deps.last();
  if (last && deps.now() - last.timestamp < 15_000) return { fix: last, message: null };
  try {
    return { fix: await deps.getCurrent({ accuracy: 'high', timeoutMs: 8000 }), message: null };
  } catch {
    // nessuna lettura entro 8 s: si timbra lo stesso, la timbratura risulta fuori zona (R-22)
    return { fix: null, message: null };
  }
}
