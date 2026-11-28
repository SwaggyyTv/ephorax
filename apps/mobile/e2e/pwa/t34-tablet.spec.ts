// TC-415 [T-34] tablet oltre 600 pt (10 Tablet): Turni + Scheda turno e Approva + Dettaglio nota affiancati.
import { expect, test } from '@playwright/test';
import { goTab, openApp, resetDb, setNow, SEED_NOW, shiftId, t, TID } from './_pwa';

test.beforeAll(() => resetDb());
test.use({ viewport: { width: 820, height: 1180 } });

test('TC-415 [T-34] Turni: lista e scheda affiancate', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Turni');
  const card = page.getByTestId(TID.shiftCard(shiftId('VIP-A', '2026-11-27')));
  await card.click();
  await expect(card).toBeVisible(); // la lista resta
  const detail = page.getByRole('region', { name: new RegExp(t('Cosa succede'), 'i') });
  await expect(detail).toBeVisible();
  const a = (await card.boundingBox())!;
  const b = (await detail.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 1); // a destra della lista
});

test('TC-415 [T-34] Approva: lista e dettaglio della nota affiancati', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Massimiliano', { mfa: true });
  await goTab(page, 'Approva');
  const card = page.getByRole('article', { name: t('Nota spese · {nome}', { nome: 'Giulia Bianchi' }) });
  await card.getByText(t('Apri e decidi ›')).click();
  await expect(card).toBeVisible();
  const detail = page.getByText(t('Le spese senza spunta vengono rifiutate.'));
  await expect(detail).toBeVisible();
  expect((await detail.boundingBox())!.x).toBeGreaterThan((await card.boundingBox())!.x + (await card.boundingBox())!.width - 1);
});
