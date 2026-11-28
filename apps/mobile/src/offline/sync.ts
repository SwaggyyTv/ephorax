// 12 Coda locale, regole 1, 4, 5, 7: scrittura in coda, invio in ordine, esiti, logout.
import { notImplemented } from '../notimpl';
import type { OfflineStore, OutboxRow, QueuedRpc, RpcOutcome } from './types';

export interface SyncDeps {
  store: OfflineStore;
  /** Chiama la RPC con i parametri già completi (p_device_now, p_offline). */
  rpc: (name: QueuedRpc, params: Record<string, unknown>) => Promise<RpcOutcome>;
  /** Profilo della sessione attuale. */
  profileId: () => string | null;
  now: () => number;
  /** R-20/R-21: il turno è ancora nella finestra in cui SERVICE_NOT_OPEN va ritentato. */
  inPunchWindow: (shiftId: string | null) => boolean;
}

/** Backoff 5 s, 15 s, 60 s, poi ogni 60 s (12 regola 5). `attempts` = tentativi falliti finora. */
export function retryDelayMs(_attempts: number): number {
  return notImplemented('retryDelayMs');
}

export function createSync(_deps: SyncDeps): {
  /** Scrive in outbox (anche online) e prova subito a inviare. */
  enqueue(row: Omit<OutboxRow, 'attempts' | 'last_error'>): Promise<void>;
  /** Un giro di invio: ritorna il ritardo del prossimo tentativo, o null se non resta niente da ritentare. */
  syncOnce(): Promise<number | null>;
} {
  return notImplemented('createSync');
}

export interface LogoutDeps {
  store: OfflineStore;
  clearCache: () => Promise<void>;
  deletePhotos: () => Promise<void>;
  unregisterPushToken: () => Promise<void>;
  signOut: () => Promise<void>;
}

/** M-01 "Esci comunque": unregister_push_token prima, poi coda, cache e foto, poi signOut. */
export function logout(_deps: LogoutDeps): Promise<void> {
  return notImplemented('logout');
}
