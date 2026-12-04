// TC-409 [T-32] chat (08 M-16, M-17; 14 T-32): messaggio in tempo reale, Annunci in sola lettura, offline.
import { expect, test } from '@playwright/test';
import { goTab, openApp, resetDb, secondPhone, setNow, SEED_NOW, t } from './_pwa';

test.beforeAll(() => resetDb());

test('TC-409 [T-32] Giulia scrive in VIP-A, Luca lo riceve senza ricaricare; Annunci; offline', async ({ page, context, browser }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Chat');
  const ann = page.getByRole('link', { name: /Annunci/ }).or(page.getByRole('button', { name: /Annunci/ })).first();
  await expect(ann).toContainText(t('Solo lettura'));
  await expect(page.getByRole('link', { name: /VIP-A · Team/ }).or(page.getByRole('button', { name: /VIP-A · Team/ })).first()).toContainText(/Polo M\.: Ricevuto\. Con Max sul punto 3\./);
  await page.getByRole('link', { name: /VIP-A · Team/ }).or(page.getByRole('button', { name: /VIP-A · Team/ })).first().click();
  await expect(page.getByRole('link', { name: t('‹ Chat') }).or(page.getByRole('button', { name: t('‹ Chat') })).first()).toBeVisible();
  const g = await secondPhone(browser);
  await setNow(SEED_NOW, g.page);
  await openApp(g.page, 'Giulia Bianchi');
  await goTab(g.page, 'Chat');
  await g.page.getByRole('link', { name: /VIP-A · Team/ }).or(g.page.getByRole('button', { name: /VIP-A · Team/ })).first().click();
  await g.page.getByPlaceholder(t('Scrivi un messaggio')).fill('Cambio di percorso: uscita dal retro.');
  await g.page.getByRole('button', { name: t('Invia') }).click();
  await expect(page.getByText('Cambio di percorso: uscita dal retro.')).toBeVisible(); // Realtime
  await g.ctx.close();
  await page.getByRole('link', { name: t('‹ Chat') }).or(page.getByRole('button', { name: t('‹ Chat') })).first().click();
  await ann.click();
  await expect(page.getByText(t('Solo gli admin scrivono negli annunci.'))).toBeVisible();
  await expect(page.getByPlaceholder(t('Scrivi un messaggio'))).toHaveCount(0);
  await page.getByRole('link', { name: t('‹ Chat') }).or(page.getByRole('button', { name: t('‹ Chat') })).first().click();
  await page.getByRole('link', { name: /VIP-A · Team/ }).or(page.getByRole('button', { name: /VIP-A · Team/ })).first().click();
  await context.setOffline(true);
  const field = page.getByPlaceholder(t('Sei offline'));
  await expect(field).toBeDisabled();
});
