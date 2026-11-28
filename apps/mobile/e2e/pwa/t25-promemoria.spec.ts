// TC-378 [T-25] promemoria in app oltre la fine presunta (05 R-33; 08 M-05, M-09).
import { expect, test } from '@playwright/test';
import { goTab, openApp, resetDb, secondPhone, setNow, t, TID } from './_pwa';

test.beforeAll(() => resetDb());

const NOW = '2026-11-26 23:31'; // s3: fine presunta 19:30 + 4 h

test('TC-378 [T-25] Marco: "Il turno doveva finire alle 19:30…", Sto ancora lavorando nasconde per 30 min', async ({ page }) => {
  await setNow(NOW, page);
  await openApp(page, 'Marco Polo');
  const box = page.getByTestId(TID.overtimeBox);
  await expect(box).toContainText(t('Il turno doveva finire alle {ora}. Sono passate 4 ore. Hai finito?', { ora: '19:30' }));
  await expect(box.getByRole('button', { name: t('Termina ora') })).toBeVisible();
  await box.getByRole('button', { name: t('Sto ancora lavorando') }).click();
  await expect(box).toHaveCount(0);
  await setNow('2026-11-26 23:50', page);
  await page.reload();
  await expect(page.getByTestId(TID.overtimeBox)).toHaveCount(0);
  await setNow('2026-11-27 00:02', page);
  await page.reload();
  await expect(page.getByTestId(TID.overtimeBox)).toBeVisible();
});

test('TC-378 [T-25] Giulia su Servizio: "Servizio oltre la fine presunta di 4 ore…"', async ({ browser }) => {
  const g = await secondPhone(browser);
  await setNow(NOW, g.page);
  await openApp(g.page, 'Giulia Bianchi');
  await goTab(g.page, 'Servizio');
  await expect(g.page.getByText(t('Servizio oltre la fine presunta di 4 ore. Chiudi il turno per chi ha finito.'))).toBeVisible();
  await g.ctx.close();
});
