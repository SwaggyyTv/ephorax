// TC-343 [T-19] Servizio in tempo reale su due telefoni (14 T-19; 07 Realtime): Giulia vede "In pausa" e poi la
// richiesta di fine di Marco senza ricaricare.
import { expect, test } from '@playwright/test';
import { goTab, moveTo, openApp, resetDb, secondPhone, setNow, SEED_NOW, t, TID } from './_pwa';

test.beforeAll(() => resetDb());

test('TC-343 [T-19] Marco va in pausa e chiede la fine: Giulia lo vede senza ricaricare', async ({ page, context, browser }) => {
  await setNow(SEED_NOW, page);
  await moveTo(context, 'VIP-A', 5);
  await openApp(page, 'Giulia Bianchi');
  await goTab(page, 'Servizio');
  const row = page.getByTestId(TID.teamRow('Marco Polo'));
  await expect(row).toContainText(t('In servizio'));
  const m = await secondPhone(browser);
  await setNow(SEED_NOW, m.page);
  await moveTo(m.ctx, 'VIP-A', 5);
  await openApp(m.page, 'Marco Polo');
  await m.page.getByRole('button', { name: t('Pausa') }).click();
  await expect(row).toContainText(t('In pausa'));
  await setNow('2026-11-26 07:50', page, m.page);
  await m.page.getByRole('button', { name: t('Riprendi') }).click();
  await m.page.getByRole('button', { name: t('Fine turno') }).click();
  await m.page.getByRole('dialog').getByRole('button', { name: t('Conferma fine turno') }).click();
  await expect(page.getByTestId(TID.endRequestCard('Marco Polo'))).toContainText(t('{nome} chiede di terminare', { nome: 'Marco Polo' }));
  await expect(row).toContainText(t('Chiede fine'));
  await m.ctx.close();
});
