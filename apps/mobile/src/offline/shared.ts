// Coda unica dell'app (12 Coda locale): lo store della piattaforma (db.ts / db.native.ts) e l'adattatore che traduce
// la risposta di Supabase nell'esito visto dal sincronizzatore (07 regole 8 e 8b). T-17.
import { supabase } from '../supabase';
import { openStore } from './db';
import { receiptBody } from '../spese/receipt-body';
import type { OfflineStore, OutboxRow, QueuedRpc, RpcOutcome } from './types';

let store: OfflineStore | null = null;
export const offlineStore = () => (store ??= openStore());

export async function callQueued(name: QueuedRpc, params: Record<string, unknown>): Promise<RpcOutcome> {
  let res: Awaited<ReturnType<typeof supabase.rpc>>;
  try {
    res = await supabase.rpc(name, params);
  } catch {
    return { kind: 'network' };
  }
  const { data, error, status } = res;
  if (error) {
    if (!status || status === 0) return { kind: 'network' };
    if (status >= 500 && error.code !== 'P0001') return { kind: 'server', status };
    if (/^[A-Z_]+$/.test(error.message)) {
      let detail: Record<string, unknown> | null;
      try {
        detail = error.details ? (JSON.parse(error.details) as Record<string, unknown>) : null;
      } catch {
        detail = null;
      }
      return { kind: 'business', code: error.message, detail };
    }
    // JWT scaduto o non valido: supabase-js rinnova il token, si ritenta (12 regola 5)
    if (status === 401 || error.code === 'PGRST301' || error.code === 'PGRST303')
      return { kind: 'business', code: 'NOT_AUTHENTICATED' };
    return { kind: 'server', status };
  }
  const body = data as { ok?: boolean; error?: string; data?: unknown } | null;
  if (body && body.ok === false) return { kind: 'rejected', error: body.error ?? 'INTERNAL' };
  return { kind: 'ok', data: body?.data ?? null };
}

/** 12 regola 6: carica lo scontrino di add_expense; se il file c'è già (409) prosegue. T-30. */
export async function uploadQueued(row: OutboxRow): Promise<RpcOutcome> {
  const path = String(row.params.p_receipt_path ?? '');
  const base64 = row.file_uri?.startsWith('data:') ? row.file_uri.slice(row.file_uri.indexOf(',') + 1) : undefined;
  let res: Awaited<ReturnType<ReturnType<typeof supabase.storage.from>['upload']>>;
  try {
    res = await supabase.storage
      .from('receipts')
      .upload(path, receiptBody({ bytes: row.file_bytes ?? undefined, base64 }), {
        upsert: false,
        contentType: 'image/jpeg',
      });
  } catch {
    return { kind: 'network' };
  }
  if (!res.error) return { kind: 'ok', data: null };
  const e = res.error as { statusCode?: string | number; status?: number; message?: string };
  const status = Number(e.statusCode ?? e.status ?? 0);
  if (status === 409 || /exists|duplicate/i.test(e.message ?? '')) return { kind: 'ok', data: null };
  if (!status) return { kind: 'network' };
  if (status >= 500) return { kind: 'server', status };
  return { kind: 'business', code: 'RECEIPT_REQUIRED' };
}
