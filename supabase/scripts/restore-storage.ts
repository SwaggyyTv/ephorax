// Ripristino dei file da R2 (15 Backup e ripristino). T-31b, TC-402.
// Elenca files/ su R2, decifra con l'identità age (AGE_IDENTITY_FILE: file con la chiave privata) e ricarica ogni file
// nello stesso bucket e percorso del progetto in SB_URL. Con `--to-dir <cartella>` scrive i file su disco invece di
// caricarli (prova di ripristino in CI, restore-check).
// Variabili: R2_BACKUP_BUCKET, AGE_IDENTITY_FILE, e SB_URL + SB_SERVICE se non si usa --to-dir.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { client, need, r2, run } from './sb-rest.ts';
import { restoreStorage } from './storage-backup-lib.ts';

const env = need('R2_BACKUP_BUCKET', 'AGE_IDENTITY_FILE');
const i = process.argv.indexOf('--to-dir');
const dir = i > 0 ? process.argv[i + 1] : undefined;
const bucket = r2(env.R2_BACKUP_BUCKET!);
const sb = dir ? null : client(need('SB_URL').SB_URL!, need('SB_SERVICE').SB_SERVICE!);
const keys = run('pnpm', ['--filter', '@ephorax/admin', 'exec', 'wrangler', 'r2', 'object', 'list', env.R2_BACKUP_BUCKET!, '--prefix', 'files/', '--remote']);

const out = await restoreStorage(
  {
    // wrangler stampa JSON con { objects: [{ key }] } (o un array)
    listR2: async () => {
      const j = JSON.parse(new TextDecoder().decode(keys).replace(/^[^[{]*/, '')) as { objects?: { key: string }[] } | { key: string }[];
      return (Array.isArray(j) ? j : (j.objects ?? [])).map((o) => o.key);
    },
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
