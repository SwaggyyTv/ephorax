// TC-259 [T-06] M-00 installazione (08 M-00; D-02, D-03): Safari fuori dalla Home e user agent Android.
import { expect, test } from '@playwright/test';
import { resetDb, setNow, SEED_NOW, t } from './_pwa';

test.beforeAll(() => resetDb());

test('TC-259 [T-06] Safari non dalla Home: "Installa Ephorax" con i passi e "Continua nel browser"', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: t('Installa Ephorax') })).toBeVisible();
  await expect(page.getByText(t('Serve per ricevere notifiche, SOS e conferme del team leader.'))).toBeVisible();
  for (const step of ['Condividi', 'Aggiungi alla schermata Home']) await expect(page.getByText(new RegExp(t(step))).first()).toBeVisible();
  await page.getByRole('link', { name: t('Continua nel browser') }).or(page.getByRole('button', { name: t('Continua nel browser') })).first().click();
  await expect(page.getByRole('button', { name: t('Accedi') })).toBeVisible();
});

test('TC-259 [T-06] user agent Android: Scarica per Android', async ({ browser }) => {
  const ctx = await browser.newContext({
    ...test.info().project.use,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
  });
  const page = await ctx.newPage();
  await setNow(SEED_NOW, page);
  await page.goto('/');
  await expect(page.getByRole('link', { name: t('Scarica per Android') }).or(page.getByRole('button', { name: t('Scarica per Android') })).first()).toBeVisible();
  await ctx.close();
});
