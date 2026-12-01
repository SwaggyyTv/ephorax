// Backup notturno dei file (02 Rilascio, Backup dei file; 15 Backup e ripristino). T-31b, TC-402, TC-405.
// I file di `receipts` e `archives` creati dopo l'ultimo backup riuscito, cifrati con age (AGE_RECIPIENT), su R2
// (files/{bucket}/{percorso}.age); poi archive_backed_up_at sulle note il cui PDF è su R2 e la riga job_runs 'backup'.
// Variabili: SB_URL, SB_SERVICE, AGE_RECIPIENT, R2_BACKUP_BUCKET (+ CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID per wrangler).
//   node supabase/scripts/backup-storage.ts
import { client, need, r2, run } from './sb-rest.ts';
import { backupStorage, type StorageObject } from './storage-backup-lib.ts';

const env = need('SB_URL', 'SB_SERVICE', 'AGE_RECIPIENT', 'R2_BACKUP_BUCKET');
const sb = client(env.SB_URL!, env.SB_SERVICE!);
const bucket = r2(env.R2_BACKUP_BUCKET!);
const json = { 'content-type': 'application/json' };

const out = await backupStorage(
  {
    async listNew(since) {
      const all: StorageObject[] = [];
      for (const b of ['receipts', 'archives'] as const) for (const o of await sb.list(b)) all.push({ bucket: b, path: o.path, createdAt: o.createdAt });
      return all.filter((o) => since == null || o.createdAt > since);
    },
    download: (o) => sb.download(o.bucket, o.path),
    encrypt: async (data, recipient) => run('age', ['-r', recipient], data),
    put: async (key, data) => bucket.put(key, data),
    async lastSuccess() {
      const r = await sb.call('/rest/v1/job_runs?job=eq.backup&select=ran_at&order=ran_at.desc&limit=1');
      return ((await r.json()) as { ran_at: string }[])[0]?.ran_at ?? null;
    },
    async markArchivesBackedUp(paths) {
      const list = paths.map((p) => `"${p.replace(/"/g, '')}"`).join(',');
      await sb.call(`/rest/v1/expense_reports?archive_path=in.(${encodeURIComponent(list)})`, {
        method: 'PATCH',
        headers: { ...json, prefer: 'return=minimal' },
        body: JSON.stringify({ archive_backed_up_at: new Date().toISOString() }),
      });
    },
    async recordRun(at) {
      await sb.call('/rest/v1/job_runs?on_conflict=job,run_key', {
        method: 'POST',
        headers: { ...json, prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ job: 'backup', run_key: at.slice(0, 10), ran_at: at }),
      });
    },
    now: () => new Date().toISOString(),
  },
  env.AGE_RECIPIENT!,
);
console.log(`file caricati su R2: ${out.uploaded}`);
