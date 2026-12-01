// Playwright della PWA iPhone (T-06 e seguenti): export web di Expo servito da `pnpm preview` (wrangler dev del
// Worker di soli asset, fallback SPA, _headers) su :8081, collegato allo stack Supabase locale. Gira in CI.
// WebKit con viewport iPhone (Parte B: i flussi della PWA anche in Playwright WebKit).
import { execSync } from 'node:child_process';
import { defineConfig, devices } from '@playwright/test';

function supabaseEnv(): Record<string, string> {
  try {
    const st = JSON.parse(
      execSync('pnpm exec supabase status -o json', {
        cwd: '../..',
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }),
    ) as Record<string, string>;
    return {
      EXPO_PUBLIC_SUPABASE_URL: st.API_URL ?? '',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: st.ANON_KEY ?? '',
      EXPO_PUBLIC_APP_URL: 'http://localhost:8081',
    };
  } catch {
    return {};
  }
}

export default defineConfig({
  testDir: './e2e/pwa',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['iPhone 13'],
    baseURL: process.env.PWA_BASE_URL ?? 'http://localhost:8081',
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    // la posizione la imposta ogni test con moveTo() di e2e-support, dalle coordinate del progetto nel seed
    permissions: ['geolocation'],
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'webkit-iphone', use: { browserName: 'webkit' } },
    // T-24 (TC-372): Playwright espone i service worker e le push solo in Chromium; solo per il file del service worker
    { name: 'chromium-sw', testMatch: '**/t24-sw.spec.ts', use: { browserName: 'chromium', channel: 'chromium' } }, // nuovo headless: quello vecchio nega le notifiche al service worker
  ],
  webServer: process.env.PWA_BASE_URL
    ? undefined
    : {
        command: 'pnpm run build:web && pnpm run preview',
        port: 8081,
        reuseExistingServer: !process.env.CI,
        timeout: 300_000,
        env: supabaseEnv(),
      },
});
