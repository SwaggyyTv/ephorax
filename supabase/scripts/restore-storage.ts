// Ripristino dei file da R2 (15 Backup e ripristino). T-31b, TC-402.
// Elenca files/ su R2, decifra con l'identità age (AGE_IDENTITY_FILE: file con la chiave privata) e ricarica ogni file
// nello stesso bucket e percorso del progetto in SB_URL. Con `--to-dir <cartella>` scrive i file su disco invece di
// caricarli (prova di ripristino in CI, restore-check).
// Variabili: R2_BACKUP_BUCKET, AGE_IDENTITY_FILE, CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID (elenco degli oggetti:
// wrangler non ha `r2 object list`, si usa l'API di Cloudflare), e SB_URL + SB_SERVICE se non si usa --to-dir.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { client, need, r2, run } from './sb-rest.ts';
import { restoreStorage } from './storage-backup-lib.ts';

const env = need('R2_BACKUP_BUCKET', 'AGE_IDENTITY_FILE', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID');
const i = process.argv.indexOf('--to-dir');
const dir = i > 0 ? process.argv[i + 1] : undefined;
const bucket = r2(env.R2_BACKUP_BUCKET!);
const sb = dir ? null : client(need('SB_URL').SB_URL!, need('SB_SERVICE').SB_SERVICE!);

/** Chiavi sotto files/ con l'API di Cloudflare (a pagine, con cursor). */
async function listFiles(): Promise<string[]> {
  const keys: string[] = [];
  let cursor = '';
  do {
    const q = new URLSearchParams({ prefix: 'files/', per_page: '1000', ...(cursor ? { cursor } : {}) });
    const url = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/r2/buckets/${env.R2_BACKUP_BUCKET}/objects?${q}`;
    const r = await fetch(url, { headers: { authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}` } });
    const j = (await r.json()) as { success: boolean; result?: { key: string }[]; result_info?: { cursor?: string; is_truncated?: boolean }; errors?: unknown };
    if (!r.ok || !j.success) throw new Error(`elenco R2: ${r.status} ${JSON.stringify(j.errors ?? '')}`);
    keys.push(...(j.result ?? []).map((o) => o.key));
    cursor = j.result_info?.is_truncated ? (j.result_info.cursor ?? '') : '';
  } while (cursor);
  return keys;
}

const out = await restoreStorage(
  {
    listR2: listFiles,
    get: async (k) => bucket.get(k),
    decrypt: async (data, identity) => run('age', ['-d', '-i', identity], data),
    upload: async (b, p, data) => {
      if (dir) {
        mkdirSync(dirname(join(dir, b, p)), { recursive: true });
        writeFileSync(join(dir, b, p), data);
      } else await sb!.upload(b, p, data, p.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    },
  },
  env.AGE_IDENTITY_FILE!,
);
console.log(`file ripristinati: ${out.restored}`);
