// TC-240 [T-04] password del seed fuori dal repository (04 Password di test; RISPOSTE secondo giro, 3).
// seed.sql crea gli utenti con password inutilizzabile; `pnpm db:seed-passwords` le imposta da SEED_PASSWORD.
// Serve lo stack Supabase locale (supabase start): gira in CI. URL e chiavi del solo stack locale da `supabase status`.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, test } from 'vitest';

const ROOT = resolve(__dirname, '../..');
let api = '';
let anonKey = '';
let serviceKey = '';

beforeAll(() => {
  const st = JSON.parse(execSync('pnpm exec supabase status -o json', { cwd: ROOT, encoding: 'utf8' })) as Record<
    string,
    string
  >;
  api = st.API_URL ?? '';
  anonKey = st.ANON_KEY ?? '';
  serviceKey = st.SERVICE_ROLE_KEY ?? '';
});

describe('T-04 password del seed', () => {
  test('TC-240 [T-04] seed.sql non contiene password né hash utilizzabili', () => {
    const seed = readFileSync(resolve(ROOT, 'supabase/seed.sql'), 'utf8');
    expect(seed).not.toMatch(/\$2[aby]\$\d\d\$/); // hash bcrypt
    expect(seed).not.toMatch(/\bcrypt\s*\(/i); // password calcolata nel seed
    const pw = process.env.SEED_PASSWORD;
    if (pw) expect(seed.includes(pw)).toBe(false);
  });

  test('TC-240 [T-04] dopo db:seed-passwords i 6 utenti del seed entrano', { timeout: 120_000 }, async () => {
    const pw = process.env.SEED_PASSWORD;
    expect(pw, 'manca SEED_PASSWORD').toBeTruthy();
    execSync('pnpm db:seed-passwords', { cwd: ROOT, stdio: 'pipe', env: process.env });
    const res = await fetch(`${api}/rest/v1/profiles?select=email`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
    const emails = ((await res.json()) as { email: string }[]).map((r) => r.email);
    expect(emails).toHaveLength(6);
    for (const email of emails) {
      const r = await fetch(`${api}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pw }),
      });
      expect(r.status, `login di ${email}`).toBe(200);
    }
  });
});
