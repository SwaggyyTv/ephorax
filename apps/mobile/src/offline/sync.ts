// 12 Coda locale, regole 1, 4, 5, 7: scrittura in coda, invio in ordine, esiti, logout. T-17, TC-325, TC-326, TC-328.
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
  /** 12 regola 6: per add_expense prima si carica il file dello scontrino (il file già presente conta come caricato). */
  upload?: (row: OutboxRow) => Promise<RpcOutcome>;
}

/** Backoff 5 s, 15 s, 60 s, poi ogni 60 s (12 regola 5). `attempts` = tentativi falliti finora. */
export function retryDelayMs(attempts: number): number {
  return attempts <= 1 ? 5000 : attempts === 2 ? 15_000 : 60_000;
}

type Verdict = 'done' | 'retry' | { failed: string };
function verdict(o: RpcOutcome, row: OutboxRow, inWindow: (s: string | null) => boolean): Verdict {
  switch (o.kind) {
    case 'ok':
      return 'done';
    case 'network':
    case 'server':
      return 'retry';
    case 'rejected':
      return { failed: o.error };
    case 'business':
      // token scaduto: si rinnova e si ritenta; servizio non aperto: si ritenta finché il turno è nella finestra (R-21)
      if (o.code === 'NOT_AUTHENTICATED') return 'retry';
      if (o.code === 'SERVICE_NOT_OPEN' && inWindow(row.shift_id)) return 'retry';
      return { failed: o.code };
  }
}

export function createSync(deps: SyncDeps): {
  /** Scrive in outbox (anche online) e prova subito a inviare; ritorna l'esito del primo tentativo, se c'è stato. */
  enqueue(row: Omit<OutboxRow, 'attempts' | 'last_error'>): Promise<RpcOutcome | null>;
  /** Un giro di invio: ritorna il ritardo del prossimo tentativo, o null se non resta niente da ritentare. */
  syncOnce(): Promise<number | null>;
} {
  const { store } = deps;
  let running: Promise<number | null> | null = null;

  /** Invia una riga; ritorna il ritardo se va ritentata (e il giro si ferma lì, per non cambiare l'ordine). */
  async function send(row: OutboxRow, offline: boolean, seen?: (o: RpcOutcome) => void): Promise<number | null> {
    let outcome: RpcOutcome | null = null;
    if (row.rpc === 'add_expense' && (row.file_uri || row.file_bytes) && deps.upload) {
      try {
        const up = await deps.upload(row);
        if (up.kind !== 'ok') outcome = up;
      } catch {
        outcome = { kind: 'network' };
      }
    }
    try {
      outcome ??= await deps.rpc(row.rpc, {
        ...row.params,
        p_device_now: new Date(deps.now()).toISOString(),
        p_offline: offline,
      });
    } catch {
      outcome = { kind: 'network' };
    }
    if (!outcome) outcome = { kind: 'network' };
    seen?.(outcome);
    // primo invio online fuori zona senza conferma (R-23): niente failed_ops, il telefono mostra il foglio e richiama
    if (!offline && outcome.kind === 'business' && outcome.code === 'VALIDATION' && outcome.detail?.out_of_zone) {
      await store.remove(row.client_op_id);
      return null;
    }
    const v = verdict(outcome, row, deps.inPunchWindow);
    if (v === 'done') {
      await store.remove(row.client_op_id);
      return null;
    }
    if (v === 'retry') {
      const attempts = row.attempts + 1;
      await store.update(row.client_op_id, {
        attempts,
        last_error: outcome.kind === 'business' ? outcome.code : outcome.kind,
      });
      return retryDelayMs(attempts);
    }
    // rifiuto definitivo: la riga e le successive dello stesso turno (dipendono da lei) vanno in failed_ops (regola 5)
    const all = await store.list(row.profile_id);
    const drop = all.filter(
      (r) =>
        r.client_op_id === row.client_op_id ||
        (row.shift_id !== null && r.shift_id === row.shift_id && r.created_at >= row.created_at),
    );
    for (const r of drop) {
      await store.addFailed({
        client_op_id: r.client_op_id,
        rpc: r.rpc,
        params: r.params,
        error_code: v.failed,
        failed_at: deps.now(),
        seen: false,
      });
      await store.remove(r.client_op_id);
    }
    return null;
  }

  async function loop(): Promise<number | null> {
    const me = deps.profileId();
    if (!me) return null;
    const seen = new Set<string>();
    for (;;) {
      // regola 4: in ordine di created_at, una alla volta, solo le righe della sessione attuale
      const next = (await store.list(me)).find((r) => !seen.has(r.client_op_id));
      if (!next) return null;
      seen.add(next.client_op_id);
      const delay = await send(next, true);
      if (delay !== null) return delay;
    }
  }

  return {
    async enqueue(row) {
      const full: OutboxRow = { ...row, attempts: 0, last_error: null };
      await store.put(full);
      await running?.catch(() => null);
      // primo tentativo immediato: p_offline = false (07 regola 8b, D-28); se non va, ci pensa il sincronizzatore
      const before = (await store.list(row.profile_id)).filter(
        (r) => r.created_at < row.created_at && r.client_op_id !== row.client_op_id,
      );
      let first: RpcOutcome | null = null;
      if (before.length === 0) await send(full, false, (o) => (first = o));
      return first;
    },
    syncOnce() {
      running ??= loop().finally(() => {
        running = null;
      });
      return running;
    },
  };
}

export interface LogoutDeps {
  store: OfflineStore;
  clearCache: () => Promise<void>;
  deletePhotos: () => Promise<void>;
  unregisterPushToken: () => Promise<void>;
  signOut: () => Promise<void>;
}

/** M-01 "Esci comunque": unregister_push_token prima, poi coda, cache e foto, poi signOut. */
export async function logout(deps: LogoutDeps): Promise<void> {
  // il token si toglie con la sessione ancora valida; se non riesce si esce lo stesso
  await deps.unregisterPushToken().catch(() => undefined);
  await deps.store.clearAll();
  await deps.clearCache();
  await deps.deletePhotos();
  await deps.signOut();
}
