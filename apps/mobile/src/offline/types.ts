// 12 Coda locale: righe di outbox e failed_ops (apps/mobile/src/offline/db.ts in SQLite, IndexedDB sulla PWA).
export type QueuedRpc = 'punch_in' | 'start_break' | 'end_break' | 'request_end' | 'send_sos' | 'add_expense';

export interface OutboxRow {
  client_op_id: string;
  profile_id: string;
  shift_id: string | null;
  rpc: QueuedRpc;
  params: Record<string, unknown>; // con p_device_at già valorizzato
  file_uri: string | null; // Android: JPEG dello scontrino in base64 (data URL)
  /** PWA: JPEG dello scontrino in IndexedDB (12), come ArrayBuffer: un Blob non si salva in ogni WebKit. */
  file_bytes?: ArrayBuffer | null;
  created_at: number; // epoch ms
  attempts: number;
  last_error: string | null;
}

export interface FailedOp {
  client_op_id: string;
  rpc: QueuedRpc;
  params: Record<string, unknown>;
  error_code: string;
  failed_at: number;
  seen: boolean;
}

/** Operazioni comuni allo store SQLite (Android) e IndexedDB (PWA). */
export interface OfflineStore {
  put(row: OutboxRow): Promise<void>;
  /** Righe di quel profilo in ordine di created_at. */
  list(profileId: string): Promise<OutboxRow[]>;
  update(clientOpId: string, patch: Partial<Pick<OutboxRow, 'attempts' | 'last_error'>>): Promise<void>;
  remove(clientOpId: string): Promise<void>;
  addFailed(op: FailedOp): Promise<void>;
  listFailed(): Promise<FailedOp[]>;
  count(profileId: string): Promise<number>;
  /** Svuota coda, failed_ops e cache (logout, 12 regole 7 e 8). */
  clearAll(): Promise<void>;
}

/** Esito di una chiamata RPC vista dal sincronizzatore. */
export type RpcOutcome =
  | { kind: 'ok'; data: unknown }
  | { kind: 'rejected'; error: string } // { ok: false, error } (07 regola 8b)
  | { kind: 'business'; code: string; detail?: Record<string, unknown> | null } // P0001 con message = CODE
  | { kind: 'network' }
  | { kind: 'server'; status: number }; // 5xx
