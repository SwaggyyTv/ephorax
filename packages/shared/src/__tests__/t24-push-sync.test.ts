// T-24: la funzione `push` usa una copia generata di notify.ts e dei testi di it.json (scripts/gen-push-content.mjs).
// Se si cambia un testo di 11 o la logica dei link, la copia va rigenerata: questo test lo ricorda. TC-365.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

test('TC-365 [T-24] supabase/functions/_shared/notify.gen.ts è aggiornato', () => {
  const root = resolve(__dirname, '../../../..');
  expect(() => execFileSync('node', ['scripts/gen-push-content.mjs', '--check'], { cwd: root, stdio: 'pipe' })).not.toThrow();
});
