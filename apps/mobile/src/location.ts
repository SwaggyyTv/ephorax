// 12 Posizione: lettura alla pressione di Inizia turno.
import { notImplemented } from './notimpl';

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
export function positionForPunch(_deps: LocationDeps): Promise<{ fix: Fix | null; message: string | null }> {
  return notImplemented('positionForPunch');
}
