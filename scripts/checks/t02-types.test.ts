// TC-207 [T-02] `pnpm db:types` produce packages/shared/src/db.types.ts con tutte le tabelle di 04 (14 T-02).
// Serve il DB locale con le migrazioni (supabase start): gira in CI.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const OUT = resolve(ROOT, 'packages/shared/src/db.types.ts');

// docs/04, sezione SQL
const TABLES = [
  'profiles',
  'certification_types',
  'operator_certifications',
  'dogs',
  'dog_handlers',
  'project_types',
  'project_type_requirements',
  'projects',
  'shifts',
  'shift_assignments',
  'time_entries',
  'breaks',
  'leave_requests',
  'shift_swaps',
  'expense_reports',
  'expenses',
  'month_closures',
  'chat_channels',
  'chat_members',
  'chat_messages',
  'notifications',
  'push_tokens',
  'sos_events',
  'audit_log',
  'client_ops',
  'storage_usage',
  'job_runs',
  'settings',
];

describe('T-02 tipi del database', () => {
  test('TC-207 [T-02] db:types produce db.types.ts con tutte le tabelle di 04', { timeout: 300_000 }, () => {
    execSync('pnpm db:types', { cwd: ROOT, stdio: 'pipe', timeout: 300_000 });
    expect(existsSync(OUT)).toBe(true);
    const src = readFileSync(OUT, 'utf8');
    const missing = TABLES.filter((t) => !new RegExp(`\\b${t}: \\{\\s*Row:`).test(src));
    expect(missing, `inizio di db.types.ts:
${src.slice(0, 1500)}`).toEqual([]);
  });
});
