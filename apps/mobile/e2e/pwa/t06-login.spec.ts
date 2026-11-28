// T-06 login PWA (08 M-01, Avvio; 15 Accesso). TC-258 TC-261
import { expect, test } from '@playwright/test';
import { emailOf, installed, openApp, resetDb, setNow, SEED_NOW, STORAGE_KEYS, t } from './_pwa';

test.beforeAll(() => resetDb());
test.beforeEach(async ({ page }) => {
  await setNow(SEED_NOW, page);
  await installed(page.context());
});

test('TC-258 [T-06] credenziali sbagliate: "Email o password non corretti."', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(t('Email')).fill(emailOf('Luca Testa'));
  await page.getByLabel(t('Password')).fill('password-sbagliata-123');
  await page.getByRole('button', { name: t('Accedi') }).click();
  await expect(page.getByText(t('Email o password non corretti.'))).toBeVisible();
});

test('TC-261 [T-06] ultima apertura 31 giorni fa: logout e messaggio dei 30 giorni', async ({ page }) => {
  await openApp(page, 'Luca Testa');
  const old = new Date(Date.parse('2026-11-26T06:40:00Z') - 31 * 86_400_000).toISOString();
  await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [STORAGE_KEYS.lastOpenAt, old]);
  await page.reload();
  await expect(page.getByText(t("Per sicurezza, dopo 30 giorni senza aprire l'app devi accedere di nuovo."))).toBeVisible();
  await expect(page.getByRole('button', { name: t('Accedi') })).toBeVisible();
  const token = await page.evaluate(() => Object.keys(localStorage).some((k) => k.includes('auth-token')));
  expect(token).toBe(false);
});
