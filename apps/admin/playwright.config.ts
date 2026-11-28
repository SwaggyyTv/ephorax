// Playwright del pannello (T-07 e seguenti). Export statico servito da `pnpm preview` (wrangler dev del Worker di
// soli asset, con _headers) su :3000, collegato allo stack Supabase locale. Gira in CI (serve `supabase start`).
// Chromium, 1280 px come in 13 Prima del rilascio; un file per volta (il database è uno solo).
import { execSync } from 'node:child_process';
import { defineConfig, devices } from '@playwright/test';

function supabaseEnv(): Record<string, string> {
  try {
    const st = JSON.parse(execSync('pnpm exec supabase status -o json', { cwd: '../..', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) as Record<string, string>;
    return { NEXT_PUBLIC_SUPABASE_URL: st.API_URL ?? '', NEXT_PUBLIC_SUPABASE_ANON_KEY: st.ANON_KEY ?? '', NEXT_PUBLIC_APP_URL: 'http://localhost:8081', NEXT_PUBLIC_ADMIN_URL: 'http://localhost:3000' };
  } catch {
    return {};
  }
}

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.ADMIN_BASE_URL ?? 'http://localhost:3000',
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
  },
  webServer: process.env.ADMIN_BASE_URL
    ? undefined
    : { command: 'pnpm run build && pnpm run preview', port: 3000, reuseExistingServer: !process.env.CI, timeout: 300_000, env: supabaseEnv() },
});
