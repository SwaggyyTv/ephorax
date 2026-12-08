// Sincronizzatore della coda (12 Coda locale, regola 3): parte all'avvio, al ritorno in primo piano, quando NetInfo
// segnala la rete, ogni 30 s se la coda non è vuota, e al ritardo chiesto dal backoff. Espone a Timbra e ad Altro le
// azioni in coda (stato ottimistico, badge "In coda", foglio di uscita M-01) e quelle rifiutate (riquadro rosso). T-17.
import NetInfo from '@react-native-community/netinfo';
import { STORAGE_KEYS } from '@ephorax/shared';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { useAuth } from '../auth';
import { newOpId } from '../ids';
import { requestPersistentStorage } from './idb-store';
import { callQueued, offlineStore, uploadQueued } from './shared';
import { createSync } from './sync';
import type { FailedOp, OutboxRow, QueuedRpc, RpcOutcome } from './types';

interface OfflineValue {
  online: boolean;
  /** La coda è stata letta almeno una volta (T-17: la scheda di apertura dipende da un inizio turno in coda). */
  loaded: boolean;
  queued: OutboxRow[];
  failed: FailedOp[];
  /** Scrive l'azione in coda e prova subito a inviarla (regola 1). */
  enqueue(
    rpc: QueuedRpc,
    shiftId: string | null,
    params: Record<string, unknown>,
    deviceAt?: Date,
    /** add_expense: lo scontrino da caricare prima della RPC (12 regola 6). */
    file?: { bytes?: ArrayBuffer; base64?: string },
  ): Promise<RpcOutcome | null>;
  /** "Ho capito" sul riquadro rosso. */
  ack(): Promise<void>;
  /** Finestra R-20 del turno, per ritentare SERVICE_NOT_OPEN solo finché ha senso (R-21). */
  setShiftWindow(shiftId: string, startsAt: string, endsAt: string): void;
}
const Ctx = createContext<OfflineValue | null>(null);
export const useOffline = () => useContext(Ctx)!;

const BEFORE_MS = 120 * 60_000;
const AFTER_MS = 360 * 60_000;

export function OfflineProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const me = profile?.id ?? null;
  const meRef = useRef(me);
  meRef.current = me;
  const qc = useQueryClient();
  const store = offlineStore();
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState<OutboxRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState<FailedOp[]>([]);
  const windows = useRef(new Map<string, { s: number; e: number }>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    const id = meRef.current;
    setQueued(id ? await store.list(id) : []);
    setFailed((await store.listFailed()).filter((f) => !f.seen));
    setLoaded(true);
  }, [store]);

  const sync = useMemo(
    () =>
      createSync({
        store,
        rpc: callQueued,
        upload: uploadQueued,
        profileId: () => meRef.current,
        now: () => Date.now(),
        inPunchWindow: (shiftId) => {
          const w = shiftId ? windows.current.get(shiftId) : undefined;
          if (!w) return true;
          const t = Date.now();
          return w.s - BEFORE_MS <= t && t <= w.e + AFTER_MS;
        },
      }),
    [store],
  );

  const run = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const before = queued.length;
    const delay = await sync.syncOnce().catch(() => 5000);
    await refresh();
    if (before || delay !== null) {
      void qc.invalidateQueries({ queryKey: ['timbra'] });
      void qc.invalidateQueries({ queryKey: ['current'] });
      void qc.invalidateQueries({ queryKey: ['spese'] });
    }
    if (delay !== null) timer.current = setTimeout(() => void run(), delay);
  }, [sync, refresh, qc, queued.length]);
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    if (!me) return;
    void refresh().then(() => runRef.current());
    // PWA: storage persistente chiesto una volta al primo avvio (12)
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      const flags = {
        get: () => {
          try {
            return localStorage.getItem(STORAGE_KEYS.persistAsked) === '1';
          } catch {
            return true;
          }
        },
        set: (v: boolean) => {
          try {
            localStorage.setItem(STORAGE_KEYS.persistAsked, v ? '1' : '0');
          } catch {
            // niente
          }
        },
      };
      void requestPersistentStorage(navigator as { storage?: { persist?: () => Promise<boolean> } }, flags);
    }
  }, [me, refresh]);

  useEffect(() => {
    const off = NetInfo.addEventListener((s) => {
      const on = s.isConnected !== false;
      setOnline(on);
      if (on) void runRef.current();
    });
    const app = AppState.addEventListener('change', (st) => {
      if (st === 'active') void runRef.current();
    });
    const every = setInterval(() => {
      if (queued.length) void runRef.current();
    }, 30_000);
    // PWA: anche l'evento `online` del browser (in Safari/WebKit NetInfo non sempre lo segnala), così la coda parte
    // appena torna la rete e non al controllo dei 30 s (12 Coda locale, regola 3; TC-330)
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    const onOnline = () => {
      setOnline(true);
      void runRef.current();
    };
    const onOffline = () => setOnline(false);
    if (web) {
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
    }
    return () => {
      off();
      app.remove();
      clearInterval(every);
      if (web) {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      }
    };
  }, [queued.length]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const value = useMemo<OfflineValue>(
    () => ({
      online,
      loaded,
      queued,
      failed,
      async enqueue(rpc, shiftId, params, deviceAt = new Date(), file) {
        if (!me) return null;
        const id = newOpId();
        const at = deviceAt.getTime();
        const row = {
          client_op_id: id,
          profile_id: me,
          shift_id: shiftId,
          rpc,
          params: {
            p_client_op_id: id,
            ...(shiftId ? { p_shift_id: shiftId } : {}),
            p_device_at: deviceAt.toISOString(),
            ...params,
          },
          file_uri: file?.base64 ? `data:image/jpeg;base64,${file.base64}` : null,
          file_bytes: file?.bytes ?? null,
          created_at: Math.max(at, ...queued.map((q) => q.created_at + 1)),
        };
        // offline si scrive soltanto: il sincronizzatore invia al ritorno della rete. Lo stato della rete si legge
        // adesso, non dall'ultimo evento di NetInfo (che può arrivare dopo la pressione)
        const nowOnline =
          Platform.OS === 'web' && typeof navigator !== 'undefined'
            ? navigator.onLine !== false
            : (await NetInfo.fetch().catch(() => null))?.isConnected !== false;
        const first = nowOnline
          ? await sync.enqueue(row)
          : (await store.put({ ...row, attempts: 0, last_error: null }), null);
        await refresh();
        if (
          nowOnline &&
          (first === null || (first.kind !== 'ok' && !(first.kind === 'business' && first.code === 'VALIDATION')))
        )
          void runRef.current();
        else if (!nowOnline) {
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => void runRef.current(), 5000);
        }
        return first;
      },
      async ack() {
        for (const f of failed) await store.addFailed({ ...f, seen: true });
        await refresh();
      },
      setShiftWindow(shiftId, s, e) {
        windows.current.set(shiftId, { s: Date.parse(s), e: Date.parse(e) });
      },
    }),
    [online, loaded, queued, failed, me, sync, store, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
