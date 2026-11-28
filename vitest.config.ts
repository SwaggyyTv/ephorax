import { defineConfig } from 'vitest/config';

// Progetti Vitest del monorepo. Ogni app aggiunge il suo quando nasce (T-06, T-07).
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'shared', root: 'packages/shared', include: ['src/**/*.test.ts'] } },
      { test: { name: 'tokens', root: 'packages/tokens', include: ['src/**/*.test.ts'] } },
      { test: { name: 'mobile', root: 'apps/mobile', include: ['src/**/*.test.ts'] } },
      { test: { name: 'admin', root: 'apps/admin', include: ['src/**/*.test.ts'] } },
      // checks: un file alla volta, nell'ordine (t01-build rifà dist/ che t06-pwa legge)
      { test: { name: 'checks', root: 'scripts/checks', include: ['**/*.test.ts'], fileParallelism: false } },
      { test: { name: 'backup-scripts', root: 'supabase/scripts', include: ['**/*.test.ts'] } },
      // integrazione: RPC e Auth sullo stack Supabase locale (solo in CI, dopo supabase start)
      { test: { name: 'integ', root: 'supabase/tests-integ', include: ['**/*.test.ts'] } },
    ],
  },
});
