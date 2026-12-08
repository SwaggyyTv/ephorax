// TC-272 [T-07] nessun segreto nei build statici (15 Dati; 02 Variabili). Si cercano in apps/admin/out e apps/mobile/dist.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { walk } from './_util';

const TEXT = /\.(html|js|mjs|css|json|txt|map|webmanifest)$/;

// JWT: header.payload.firma in base64url; si decodifica il payload e si guarda il ruolo
function serviceRoleJwts(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)) {
    try {
      const p = JSON.parse(Buffer.from(m[1]!, 'base64url').toString('utf8')) as { role?: string };
      if (p.role === 'service_role') out.push(m[0].slice(0, 20) + '…');
    } catch {
      /* non è un JWT */
    }
  }
  return out;
}

const NAMES = ['SUPABASE_SERVICE_ROLE_KEY', 'VAPID_PRIVATE_KEY', 'PUSH_WEBHOOK_SECRET', 'CLOUDFLARE_API_TOKEN', 'EXPO_TOKEN', 'SUPABASE_ACCESS_TOKEN', 'R2_SECRET_ACCESS_KEY', 'CF_REALTIME_TOKEN'];

// valori reali dei segreti, se il job li ha nell'ambiente (in CI): non devono comparire nei file
const VALUES = NAMES.map((n) => process.env[n]).filter((v): v is string => !!v && v.length >= 16);

describe('T-07 segreti', () => {
  for (const dir of ['apps/admin/out', 'apps/mobile/dist']) {
    test(`TC-272 [T-07] ${dir}: nessun nome o valore di segreto, nessun JWT service_role`, () => {
      const files = walk(dir, (f) => TEXT.test(f));
      expect(files.length).toBeGreaterThan(0);
      const found: string[] = [];
      for (const f of files) {
        const src = readFileSync(f, 'utf8');
        for (const n of NAMES) if (src.includes(n)) found.push(`${f}: ${n}`);
        for (const v of VALUES) if (src.includes(v)) found.push(`${f}: valore di un segreto`);
        for (const j of serviceRoleJwts(src)) found.push(`${f}: JWT service_role ${j}`);
        if (/sb_secret_[\w-]{10,}/.test(src)) found.push(`${f}: chiave segreta Supabase`);
      }
      expect(found).toEqual([]);
    });
  }
});
