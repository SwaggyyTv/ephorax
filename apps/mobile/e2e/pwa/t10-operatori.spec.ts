// TC-290 [T-10] M-28 operatori dal telefono (08 M-28): elenco con chip, toast "Salvato", Attivo bloccato sulla propria scheda.
import { expect, test } from '@playwright/test';
import { goTab, openApp, resetDb, setNow, SEED_NOW, sql, t, uid } from './_pwa';

test.beforeAll(() => resetDb());

test('TC-290 [T-10] Altro → Operatori → Luca: cambia telefono; propria scheda con Attivo bloccato', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Massimiliano', { mfa: true });
  await goTab(page, 'Altro');
  await page.getByRole('button', { name: t('Operatori') }).or(page.getByRole('link', { name: t('Operatori') })).first().click();
  const marco = page.getByRole('button', { name: /Marco Polo/ }).or(page.getByRole('link', { name: /Marco Polo/ })).first();
  await expect(marco).toContainText(t('K9'));
  await expect(marco).toContainText(/cane Max/);
  await page.getByRole('button', { name: /Luca Testa/ }).or(page.getByRole('link', { name: /Luca Testa/ })).first().click();
  const phone = page.getByLabel(t('Telefono'));
  await phone.fill('+39 347 555 0000');
  await phone.blur();
  await expect(page.getByText(t('Salvato'))).toBeVisible();
  expect(sql<{ phone: string }>(`select phone from profiles where id = '${uid('Luca Testa')}'`)[0]!.phone).toBe('+39 347 555 0000');
  await page.goBack();
  await page.getByRole('button', { name: /Massimiliano/ }).or(page.getByRole('link', { name: /Massimiliano/ })).first().click();
  await expect(page.getByLabel(t('Attivo'))).toBeDisabled();
});
