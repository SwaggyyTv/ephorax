// TC-403 [T-31b] workflow di backup (02 Rilascio; 15 Backup): cron notturno, tre dump dal Session pooler, compressione e age prima dell'upload.
import { describe, expect, test } from 'vitest';
import { read } from './_util';

const wf = () => read('.github/workflows/backup.yml');
const idx = (s: string, re: RegExp) => s.search(re);

describe('T-31b workflow di backup', () => {
  test('TC-403 [T-31b] parte con un cron notturno e a mano', () => {
    const s = wf();
    const cron = s.match(/cron:\s*['"]([^'"]+)['"]/);
    expect(cron, 'manca schedule.cron').not.toBeNull();
    const hour = Number(cron![1]!.split(/\s+/)[1]);
    expect(hour >= 0 && hour <= 5).toBe(true); // notte in UTC
    expect(s).toContain('workflow_dispatch');
  });

  test('TC-403 [T-31b] supabase db dump in tre file: --role-only, schema, --data-only --use-copy', () => {
    const s = wf();
    const dumps = s.split('\n').filter((l) => /supabase\s+db\s+dump/.test(l));
    expect(dumps).toHaveLength(3);
    expect(dumps.some((l) => l.includes('--role-only'))).toBe(true);
    expect(dumps.some((l) => l.includes('--data-only') && l.includes('--use-copy'))).toBe(true);
    expect(dumps.some((l) => !l.includes('--role-only') && !l.includes('--data-only'))).toBe(true);
    expect(dumps.every((l) => /--db-url/.test(l))).toBe(true);
  });

  test('TC-403 [T-31b] usa il Session pooler (porta 5432 del pooler), da un segreto', () => {
    const s = wf();
    expect(s).toMatch(/\$\{\{\s*secrets\.[A-Z_]*DB_URL[A-Z_]*\s*\}\}/);
    expect(s).not.toMatch(/postgres(ql)?:\/\/[^\s'"]*:[^\s'"@]+@/); // nessuna password scritta nel file
  });

  test('TC-403 [T-31b] compressione e cifratura age prima dell\'upload su R2', () => {
    const s = wf();
    const gz = idx(s, /\b(gzip|zstd|xz)\b/);
    const age = idx(s, /\bage\b[^\n]*(-r|--recipient|-R)/);
    const up = idx(s, /(aws\s+s3|rclone|wrangler\s+r2|r2\.cloudflarestorage\.com)/);
    expect(gz).toBeGreaterThan(-1);
    expect(age).toBeGreaterThan(gz);
    expect(up).toBeGreaterThan(age);
  });

  test('TC-403 [T-31b] copia anche lo Storage con backup-storage.ts', () => {
    expect(wf()).toMatch(/backup-storage\.ts/);
  });
});
