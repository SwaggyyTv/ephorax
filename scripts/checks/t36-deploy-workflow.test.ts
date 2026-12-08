// TC-418 [T-36] workflow di deploy (02 Rilascio; 14 T-36): main → staging, tag v* → produzione;
// ordine migrazioni → Edge Functions → pannello e PWA; segreti solo da GitHub.
import { describe, expect, test } from 'vitest';
import { read } from './_util';

const wf = () => read('.github/workflows/deploy.yml');

describe('T-36 workflow di deploy', () => {
  test('TC-418 [T-36] push su main e tag v*', () => {
    const s = wf();
    expect(s).toMatch(/branches:\s*\[?\s*['"]?main['"]?/);
    expect(s).toMatch(/tags:\s*\[?\s*['"]?v\*['"]?/);
  });

  test('TC-418 [T-36] main → staging, tag → production', () => {
    const s = wf();
    expect(s).toMatch(/refs\/tags\/v/);
    expect(s).toMatch(/staging/);
    expect(s).toMatch(/production/);
    expect(s).toMatch(/environment:/);
  });

  test('TC-418 [T-36] ordine: migrazioni, poi Edge Functions, poi pannello e PWA', () => {
    const s = wf();
    const mig = s.search(/supabase\s+db\s+push/);
    const fn = s.search(/supabase\s+functions\s+deploy/);
    const admin = s.search(/wrangler[^\n]*deploy[^\n]*\n?[^\n]*admin|apps\/admin[\s\S]{0,200}wrangler[^\n]*deploy/);
    const pwa = s.search(/expo\s+export[^\n]*web/);
    expect(mig).toBeGreaterThan(-1);
    expect(fn).toBeGreaterThan(mig);
    expect(admin).toBeGreaterThan(fn);
    expect(pwa).toBeGreaterThan(fn);
  });

  test('TC-418 [T-36] i segreti arrivano solo da secrets.*, niente valori nel file', () => {
    const s = wf();
    expect(s).toMatch(/\$\{\{\s*secrets\.CLOUDFLARE_API_TOKEN\s*\}\}/);
    expect(s).toMatch(/\$\{\{\s*secrets\.SUPABASE_ACCESS_TOKEN\s*\}\}/);
    expect(s).not.toMatch(/eyJ[\w-]{10,}\.eyJ/);
    expect(s).not.toMatch(/sb_secret_/);
    for (const line of s.split('\n').filter((l) => /(TOKEN|SECRET|KEY|PASSWORD)\s*:/.test(l)))
      expect(line).toMatch(/\$\{\{\s*(secrets|vars)\./);
  });

  test('TC-418 [T-36] nessun deploy di produzione da un push su main', () => {
    const s = wf();
    const prod = s.split(/\n(?=\s{2}\w[\w-]*:\s*$)/m).filter((job) => /production/.test(job));
    expect(prod.length).toBeGreaterThan(0);
    for (const job of prod) expect(job).toMatch(/startsWith\(github\.ref,\s*'refs\/tags\/v'\)|refs\/tags\/v/);
  });

  test('TC-418 [T-36] funzioni chiamate dal database (pg_net, solo x-webhook-secret) senza JWT sul gateway, in staging e produzione', () => {
    // senza --no-verify-jwt il gateway risponde 401 UNAUTHORIZED_NO_AUTH_HEADER prima della funzione (08/12/2026)
    const lines = wf().split('\n').filter((l) => /functions deploy/.test(l));
    expect(lines).toHaveLength(2);
    for (const l of lines) expect(l).toMatch(/push\|archive-expense-report\|sos-live\) pnpm exec supabase functions deploy "\$n" --no-verify-jwt/);
  });
});
