// T-26: shift_history usa una copia SQL dei testi di it.json (scripts/gen-audit-sql.mjs → 0016_audit_texts.sql). R-90.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const root = join(__dirname, '../../../..');

test('TC-380 [T-26] i testi del registro in SQL sono quelli di it.json', () => {
  expect(() =>
    execFileSync('node', ['scripts/gen-audit-sql.mjs', '--check'], { cwd: root, stdio: 'pipe' }),
  ).not.toThrow();
});
