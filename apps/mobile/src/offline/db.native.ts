// 12 Coda locale sul telefono Android: tabelle SQLite outbox e failed_ops (schema di 12) e una tabella kv per la
// cache letta offline (profilo, Timbra). Stessa semantica di createMemoryStore (idb-store.ts). T-17.
import * as SQLite from 'expo-sqlite';
import type { FailedOp, OfflineStore, OutboxRow } from './types';

let handle: SQLite.SQLiteDatabase | null = null;
function db(): SQLite.SQLiteDatabase {
  if (handle) return handle;
  handle = SQLite.openDatabaseSync('ephorax-offline.db');
  handle.execSync(`
    create table if not exists outbox (
      client_op_id text primary key, profile_id text not null, shift_id text, rpc text not null, params text not null,
      file_uri text, created_at integer not null, attempts integer not null default 0, last_error text);
    create table if not exists failed_ops (
      client_op_id text primary key, rpc text not null, params text not null, error_code text not null,
      failed_at integer not null, seen integer not null default 0);
    create table if not exists kv (key text primary key, value text not null);
  `);
  return handle;
}

type Row = Omit<OutboxRow, 'params'> & { params: string };
type FRow = Omit<FailedOp, 'params' | 'seen'> & { params: string; seen: number };

export function openStore(): OfflineStore {
  const list = async (profileId: string) =>
    (
      await db().getAllAsync<Row>(
        'select * from outbox where profile_id = ? order by created_at, client_op_id',
        profileId,
      )
    ).map((r) => ({
      ...r,
      params: JSON.parse(r.params) as Record<string, unknown>,
    }));
  return {
    put: async (r) => {
      await db().runAsync(
        'insert or replace into outbox (client_op_id, profile_id, shift_id, rpc, params, file_uri, created_at, attempts, last_error) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        r.client_op_id,
        r.profile_id,
        r.shift_id,
        r.rpc,
        JSON.stringify(r.params),
        r.file_uri,
        r.created_at,
        r.attempts,
        r.last_error,
      );
    },
    list,
    update: async (id, p) => {
      const [cur] = await db().getAllAsync<Row>('select * from outbox where client_op_id = ?', id);
      if (!cur) return;
      await db().runAsync(
        'update outbox set attempts = ?, last_error = ? where client_op_id = ?',
        p.attempts ?? cur.attempts,
        p.last_error !== undefined ? p.last_error : cur.last_error,
        id,
      );
    },
    remove: async (id) => {
      await db().runAsync('delete from outbox where client_op_id = ?', id);
    },
    addFailed: async (f) => {
      await db().runAsync(
        'insert or replace into failed_ops (client_op_id, rpc, params, error_code, failed_at, seen) values (?, ?, ?, ?, ?, ?)',
        f.client_op_id,
        f.rpc,
        JSON.stringify(f.params),
        f.error_code,
        f.failed_at,
        f.seen ? 1 : 0,
      );
    },
    listFailed: async () =>
      (await db().getAllAsync<FRow>('select * from failed_ops order by failed_at')).map((f) => ({
        ...f,
        params: JSON.parse(f.params) as Record<string, unknown>,
        seen: !!f.seen,
      })),
    count: async (profileId) =>
      (await db().getAllAsync<{ n: number }>('select count(*) as n from outbox where profile_id = ?', profileId))[0]
        ?.n ?? 0,
    clearAll: async () => {
      await db().execAsync('delete from outbox; delete from failed_ops; delete from kv;');
    },
  };
}

/** Cache letta offline (12: dati personali nella cartella privata dell'app, cancellati all'uscita). */
export const kv = {
  get: async (key: string) =>
    (await db().getAllAsync<{ value: string }>('select value from kv where key = ?', key))[0]?.value ?? null,
  set: async (key: string, value: string) => {
    await db().runAsync('insert or replace into kv (key, value) values (?, ?)', key, value);
  },
  clear: async () => {
    await db().execAsync('delete from kv;');
  },
};
