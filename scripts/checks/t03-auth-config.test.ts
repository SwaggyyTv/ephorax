// TC-424 [T-03] config Auth (15 Accesso): password di almeno 10 caratteri, MFA TOTP attiva in iscrizione e verifica.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const ROOT = resolve(__dirname, '../..');

// config.jsonc: toglie i commenti // e /* */ fuori dalle stringhe, poi JSON.parse
function readJsonc(path: string): Record<string, unknown> {
  const src = readFileSync(path, 'utf8');
  let out = '';
  for (let i = 0, inStr = false; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      out += c;
      if (c === '\\') out += src[++i] ?? '';
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
      out += c;
    } else if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && src[i + 1] === '*') {
      i = src.indexOf('*/', i + 2) + 1;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1')) as Record<string, unknown>;
}

describe('T-03 config Auth', () => {
  const cfg = readJsonc(resolve(ROOT, 'supabase/config.jsonc')) as {
    auth: { minimum_password_length: number; mfa: { totp: { enroll_enabled: boolean; verify_enabled: boolean } } };
  };

  test('TC-424 [T-03] minimum_password_length = 10', () => {
    expect(cfg.auth.minimum_password_length).toBe(10);
  });

  test('TC-424 [T-03] MFA TOTP abilitata in iscrizione e verifica', () => {
    expect(cfg.auth.mfa.totp).toMatchObject({ enroll_enabled: true, verify_enabled: true });
  });
});
