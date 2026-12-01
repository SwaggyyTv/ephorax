// Chiamate a Storage, PostgREST e Auth con la service role, per gli script di backup e ripristino (02 Backup dei file;
// 15 Backup e ripristino). Solo fetch: niente librerie. T-31b.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function client(url: string, key: string) {
  const base = url.replace(/\/$/, '');
  const h = { apikey: key, authorization: `Bearer ${key}` };
  async function call(path: string, init: RequestInit = {}): Promise<Response> {
    const r = await fetch(`${base}${path}`, { ...init, headers: { ...h, ...((init.headers as Record<string, string>) ?? {}) } });
    if (!r.ok) throw new Error(`${init.method ?? 'GET'} ${path}: ${r.status} ${await r.text()}`);
    return r;
  }
  const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/');
  /** Tutti i file di un bucket con la data di creazione (le cartelle hanno id null e si visitano). */
  async function list(bucket: string, prefix = ''): Promise<{ path: string; createdAt: string }[]> {
    const out: { path: string; createdAt: string }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const r = await call(`/storage/v1/object/list/${bucket}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
      });
      const items = (await r.json()) as { id: string | null; name: string; created_at: string }[];
      for (const it of items) {
        const p = prefix ? `${prefix}/${it.name}` : it.name;
        if (it.id === null) out.push(...(await list(bucket, p)));
        else if (it.name !== '.emptyFolderPlaceholder') out.push({ path: p, createdAt: it.created_at });
      }
      if (items.length < 1000) return out;
    }
  }
  return {
    call,
    list,
    download: async (bucket: string, path: string) => new Uint8Array(await (await call(`/storage/v1/object/${bucket}/${enc(path)}`)).arrayBuffer()),
    upload: async (bucket: string, path: string, data: Uint8Array, type: string) =>
      void (await call(`/storage/v1/object/${bucket}/${enc(path)}`, { method: 'POST', headers: { 'content-type': type, 'x-upsert': 'true' }, body: new Blob([data as Uint8Array<ArrayBuffer>]) })),
  };
}

/** Esegue un comando con stdin e ritorna stdout; errore se il codice non è 0. */
export function run(cmd: string, args: string[], input?: Uint8Array): Uint8Array {
  const r = spawnSync(cmd, args, { input, maxBuffer: 1 << 30, shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error(`${cmd} ${args[0] ?? ''}: ${r.stderr?.toString() ?? r.error?.message ?? ''}`);
  return new Uint8Array(r.stdout);
}

/** R2 con wrangler (02: `wrangler r2 object put`), passando dai file temporanei. */
export function r2(bucket: string) {
  const w = (args: string[]) => run('pnpm', ['--filter', '@ephorax/admin', 'exec', 'wrangler', 'r2', 'object', ...args, '--remote']);
  return {
    put(key: string, data: Uint8Array) {
      const d = mkdtempSync(join(tmpdir(), 'r2-'));
      try {
        writeFileSync(join(d, 'f'), data);
        w(['put', `${bucket}/${key}`, '--file', join(d, 'f'), '--content-type', 'application/octet-stream']);
      } finally {
        rmSync(d, { recursive: true, force: true });
      }
    },
    get(key: string): Uint8Array {
      const d = mkdtempSync(join(tmpdir(), 'r2-'));
      try {
        w(['get', `${bucket}/${key}`, '--file', join(d, 'f')]);
        return new Uint8Array(readFileSync(join(d, 'f')));
      } finally {
        rmSync(d, { recursive: true, force: true });
      }
    },
  };
}

export function need(...keys: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of keys) {
    const v = process.env[k];
    if (!v) throw new Error(`manca ${k}`);
    out[k] = v;
  }
  return out;
}
