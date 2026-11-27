// T-05: it.json completo rispetto a 07 (errori) e 11 (notifiche); niente en.json nel primo rilascio (D-13).
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const ROOT = resolve(__dirname, '../../../..');
const IT = resolve(__dirname, '../../i18n/it.json');
const doc = (f: string) => readFileSync(resolve(ROOT, 'docs', f), 'utf8');
const load = () => JSON.parse(readFileSync(IT, 'utf8')) as Record<string, Record<string, unknown>>;

// docs usa {x}, 11 usa {{x}}: i18next usa {{x}}
const norm = (s: string) => s.replace(/\{\{?(\w+)\}?\}/g, '{{$1}}').trim();

describe('T-05 i18n', () => {
  test('TC-251 [T-05] ogni codice di errore di 07 ha errors.<CODICE> con il testo di 07', () => {
    expect(existsSync(IT)).toBe(true);
    const it = load();
    const rows = [...doc('07-api.md').matchAll(/^\| `([A-Z_]+)` \| (.+?) \|$/gm)];
    expect(rows.length).toBeGreaterThanOrEqual(25);
    for (const [, code, text] of rows) expect(norm(String(it.errors?.[code!]))).toBe(norm(text!));
  });

  test('TC-251 [T-05] ogni kind di 11 ha titolo e testo', () => {
    const it = load();
    const rows = [...doc('11-notifiche-e-job.md').matchAll(/^\| `([a-z_]+)` \| [^|]+ \| ([^|]+) \| ([^|]+) \|/gm)];
    expect(rows.length).toBeGreaterThanOrEqual(25);
    const n = it.notifications as Record<string, { title: string; body: string }>;
    for (const [, kind, title, body] of rows) {
      expect(n?.[kind!], kind).toBeDefined();
      expect(norm(n[kind!]!.title)).toBe(norm(title!));
      expect(norm(n[kind!]!.body)).toBe(norm(body!));
    }
  });

  test('TC-251 [T-05] en.json non esiste (D-13)', () => {
    expect(existsSync(resolve(__dirname, '../../i18n/en.json'))).toBe(false);
  });
});
