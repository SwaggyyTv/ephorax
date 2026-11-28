// T-07 accesso al pannello (09 A-01, Struttura comune; 15 Accesso). TC-80 TC-265 TC-274
import { expect, test } from '@playwright/test';
import { login, resetDb, setNow, SEED_NOW, t, TID } from '../../../e2e-support';

test.beforeAll(() => resetDb());
test.beforeEach(async ({ page }) => setNow(SEED_NOW, page));

test('TC-80 [T-07] login operatore → "riservato agli admin" e logout', async ({ page }) => {
  await login(page, 'Luca Testa');
  await expect(page.getByText(t("Il pannello è riservato agli admin. Usa l'app sul telefono."))).toBeVisible();
  await expect(page.getByRole('button', { name: t('Accedi') })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(t('Email'))).toBeVisible(); // la sessione non resta
});

test('TC-265 [T-07] admin entra con il codice e vede tutte le voci, nome e ruolo, Esci', async ({ page }) => {
  await login(page, 'Massimiliano', { mfa: true });
  const nav = page.getByTestId(TID.sidebar);
  for (const v of ['Calendario', 'Operatori', 'Cani e binomi', 'Ferie', 'Ore', 'Note spese', 'Report', 'Registro', 'Impostazioni'])
    await expect(nav.getByRole('link', { name: t(v) })).toBeVisible();
  await expect(nav.getByText('Massimiliano')).toBeVisible();
  await expect(nav.getByText(t('Admin'))).toBeVisible();
  await expect(nav.getByRole('button', { name: t('Esci') })).toBeVisible();
});

test('TC-274 [T-07] sotto 1024 px la barra laterale diventa un menu a scomparsa', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await login(page, 'Massimiliano', { mfa: true });
  await expect(page.getByTestId(TID.sidebar)).toBeHidden();
  const menu = page.getByTestId(TID.menuButton);
  await expect(menu).toBeVisible();
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeLessThan(100);
  expect(box.y).toBeLessThan(100);
  await menu.click();
  await expect(page.getByTestId(TID.sidebar)).toBeVisible();
  await expect(page.getByTestId(TID.sidebar).getByRole('link', { name: t('Calendario') })).toBeVisible();
});
