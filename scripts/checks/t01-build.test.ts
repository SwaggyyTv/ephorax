// T-01: build statica del pannello e export web della PWA (14 T-01, 02 Stack, 02 Target iPhone).
// Il controllo esegue la build: richiede le dipendenze installate (pnpm install).
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const sh = (cmd: string) => execSync(cmd, { cwd: ROOT, stdio: 'pipe', timeout: 600_000 });

describe('T-01 build', () => {
  test('TC-201 [T-01] build statica del pannello → apps/admin/out/index.html', { timeout: 600_000 }, () => {
    expect(existsSync(resolve(ROOT, 'apps/admin/package.json')), 'manca apps/admin').toBe(true);
    sh('pnpm --filter admin build');
    expect(existsSync(resolve(ROOT, 'apps/admin/out/index.html'))).toBe(true);
  });

  test('TC-202 [T-01] export web della PWA → apps/mobile/dist/index.html', { timeout: 600_000 }, () => {
    expect(existsSync(resolve(ROOT, 'apps/mobile/package.json')), 'manca apps/mobile').toBe(true);
    sh('pnpm --filter mobile web:build');
    expect(existsSync(resolve(ROOT, 'apps/mobile/dist/index.html'))).toBe(true);
  });
});
