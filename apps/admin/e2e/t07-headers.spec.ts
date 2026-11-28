// TC-271 [T-07] preview statica (pnpm --filter @ephorax/admin preview): intestazioni di 15 e nessun errore CSP (13 Prima del rilascio).
import { expect, test } from '@playwright/test';
import { login, resetDb, setNow, SEED_NOW } from '../../../e2e-support';
import { cspErrors, expectSecurityHeaders, MAIN_PAGES } from './_headers-check';

test.beforeAll(() => resetDb());

test('TC-271 [T-07] le intestazioni di 15 sono nella risposta', async ({ baseURL }) => {
  for (const p of ['/', '/calendario/', '/operatori/scheda/?id=x']) await expectSecurityHeaders(new URL(p, baseURL).toString());
});

test('TC-271 [T-07] pagine principali senza errori CSP in console (mappa compresa)', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
  expect(await cspErrors(page, [...MAIN_PAGES, '/impostazioni?tab=progetti'])).toEqual([]);
});
