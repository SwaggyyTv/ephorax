// D-76, D-77, docs/15: impostazioni di Supabase Auth applicate dal deploy (scripts/auth-config.mjs).
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
// @ts-expect-error script .mjs senza tipi
import { authConfig } from '../auth-config.mjs';

describe('D-76 D-77 configurazione di Supabase Auth', () => {
  const cfg = authConfig('https://app.example/', 'https://admin.example') as Record<string, string | number>;
  test('link: pannello come indirizzo base, PWA e pannello ammessi', () => {
    expect(cfg.site_url).toBe('https://admin.example');
    expect(cfg.uri_allow_list).toBe('https://admin.example/**,https://app.example/**');
  });
  test('password di almeno 10 caratteri (docs/15)', () => {
    expect(cfg.password_min_length).toBe(10);
  });
  test('D-77 link validi 24 ore, e le email lo dicono', () => {
    expect(cfg.mailer_otp_exp).toBe(86400);
    expect(String(cfg.mailer_templates_invite_content)).toContain('Il link vale 24 ore.');
    expect(String(cfg.mailer_templates_recovery_content)).toContain('Il link vale 24 ore.');
  });
  test('email in italiano, con il link di Supabase e i colori dei token', () => {
    expect(cfg.mailer_subjects_invite).toBe('Ti hanno invitato su Ephorax');
    expect(cfg.mailer_subjects_recovery).toBe('Reimposta la password di Ephorax');
    for (const k of ['mailer_templates_invite_content', 'mailer_templates_recovery_content']) {
      const html = String(cfg[k]);
      expect(html).toContain('{{ .ConfirmationURL }}');
      expect(html).not.toMatch(/\{\{c:|<!--/);
      expect(html).toContain('#1D1D1F');
    }
  });
  test('il deploy applica la configurazione e gli indirizzi di invite-user a staging e produzione', () => {
    const wf = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
    expect(wf.match(/node scripts\/auth-config\.mjs "\$REF"/g)).toHaveLength(2);
    expect(wf.match(/secrets set --yes NEXT_PUBLIC_APP_URL=/g)).toHaveLength(2);
  });
  test('invite-user e request-link tornano con ?link= (D-77, D-78)', () => {
    const shared = readFileSync(new URL('../../supabase/functions/_shared/admin.ts', import.meta.url), 'utf8');
    expect(shared).toContain('/?link=${kind}');
    const invite = readFileSync(new URL('../../supabase/functions/invite-user/index.ts', import.meta.url), 'utf8');
    expect(invite).toContain("linkRedirect(role, 'invite')");
  });
});
