// TC-279 [T-08] pannello di prova su workers.dev (14 T-08 punto 4): intestazioni (come curl -I) e nessun errore CSP.
// Accesso esterno: ADMIN_WORKERS_TEST_URL = indirizzo del Worker di prova pubblicato in T-08.
import { expect, test } from '@playwright/test';
import { cspErrors, expectSecurityHeaders } from './_headers-check';

const base = () => {
  const v = process.env.ADMIN_WORKERS_TEST_URL;
  if (!v) throw new Error('manca ADMIN_WORKERS_TEST_URL (Worker di prova di T-08)');
  return v;
};

test('TC-279 [T-08] richiesta HEAD: intestazioni di 15', async () => {
  const r = await fetch(base(), { method: 'HEAD' });
  expect(r.status).toBeLessThan(400);
  await expectSecurityHeaders(base());
});

test('TC-279 [T-08] apertura: console senza errori CSP; indirizzo interno senza 404', async ({ page }) => {
  expect(await cspErrors(page, [base(), new URL('/calendario', base()).toString()])).toEqual([]);
  const r = await page.goto(new URL('/operatori/scheda?id=00000000-0000-0000-0000-000000000000', base()).toString());
  expect(r?.status()).toBeLessThan(400);
});
