// File dei bucket `receipts` e `archives` per il backup (docs/02 Backup dei file; T-08 punto 6, TC-281) e controlli
// del ripristino. Solo Storage API e PostgREST con la service role (SB_URL, SB_SERVICE): niente librerie.
//   download <cartella>         scarica tutti i file in <cartella>/{bucket}/{percorso} e scrive manifest.tsv (chiave, sha256)
//   record <giorno>             scrive job_runs(job = 'backup', run_key = giorno)
//   counts <file.json>          conteggi delle tabelle di public e degli utenti di Auth (per il confronto dopo il ripristino)
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const url = (process.env.SB_URL ?? '').replace(/\/$/, '');
const key = process.env.SB_SERVICE ?? '';
if (!url || !key) throw new Error('mancano SB_URL / SB_SERVICE');
const h = { apikey: key, authorization: `Bearer ${key}` };
export const BUCKETS = ['receipts', 'archives'];

async function call(path, init = {}) {
  const r = await fetch(`${url}${path}`, { ...init, headers: { ...h, ...(init.headers ?? {}) } });
  if (!r.ok) throw new Error(`${init.method ?? 'GET'} ${path}: ${r.status} ${await r.text()}`);
  return r;
}

/** Tutti i file di un bucket (le cartelle hanno id null e si visitano). */
async function list(bucket, prefix = '') {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await call(`/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
    });
    const items = await r.json();
    for (const it of items) {
      const p = prefix ? `${prefix}/${it.name}` : it.name;
      if (it.id === null) out.push(...(await list(bucket, p)));
      else if (it.name !== '.emptyFolderPlaceholder') out.push(p);
    }
    if (items.length < 1000) return out;
  }
}

async function download(dir) {
  const rows = [];
  for (const b of BUCKETS) {
    for (const p of await list(b)) {
      const data = new Uint8Array(
        await (await call(`/storage/v1/object/${b}/${p.split('/').map(encodeURIComponent).join('/')}`)).arrayBuffer(),
      );
      const k = `${b}/${p}`;
      mkdirSync(dirname(join(dir, k)), { recursive: true });
      writeFileSync(join(dir, k), data);
      rows.push(`${k}\t${createHash('sha256').update(data).digest('hex')}`);
    }
  }
  writeFileSync(join(dir, 'manifest.tsv'), rows.join('\n') + (rows.length ? '\n' : ''));
  console.log(`file scaricati: ${rows.length}`);
}

async function record(day) {
  await call('/rest/v1/job_runs?on_conflict=job,run_key', {
    method: 'POST',
    headers: { 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ job: 'backup', run_key: day, ran_at: new Date().toISOString() }),
  });
}

async function counts(file) {
  // elenco delle tabelle dall'OpenAPI di PostgREST, poi count=exact su ciascuna
  const spec = await (await call('/rest/v1/', { headers: { accept: 'application/openapi+json' } })).json();
  const tables = Object.keys(spec.definitions ?? {}).sort();
  const out = {};
  for (const t of tables) {
    const r = await call(`/rest/v1/${t}?select=*&limit=1`, { method: 'HEAD', headers: { prefer: 'count=exact' } });
    out[`public.${t}`] = Number((r.headers.get('content-range') ?? '*/0').split('/')[1]);
  }
  let users = 0;
  for (let page = 1; ; page++) {
    const r = await (await call(`/auth/v1/admin/users?page=${page}&per_page=1000`)).json();
    users += r.users.length;
    if (r.users.length < 1000) break;
  }
  out['auth.users'] = users;
  writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
  console.log(`conteggi: ${Object.keys(out).length} tabelle`);
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'download') await download(arg);
else if (cmd === 'record') await record(arg);
else if (cmd === 'counts') await counts(arg);
else throw new Error(`comando sconosciuto: ${cmd}`);
