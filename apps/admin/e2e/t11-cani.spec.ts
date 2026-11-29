// T-11 cani e binomi (09 A-07; R-80, R-81). TC-87 TC-292
import { expect, test } from '@playwright/test';
import { login, resetDb, setNow, SEED_NOW, shiftId, sql, t, TID, uid } from '../../../e2e-support';

test.beforeEach(async ({ page }) => {
  test.setTimeout(240_000); // db reset prima di ogni test: in locale può superare da solo i 60 s
  resetDb();
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
});

test('TC-87 [T-11] Zeus Infortunato → avviso sui turni futuri → "!" nel calendario', async ({ page }) => {
  await page.goto('/cani');
  const zeus = page.getByRole('article', { name: /Zeus/ });
  await zeus.getByLabel(t('Stato')).selectOption({ label: t('Infortunato') });
  await expect(zeus.getByText(t('Attenzione: {n} turni con un cane non disponibile', { n: 1 }))).toBeVisible();
  await page.goto('/calendario?vista=settimana&data=2026-11-27');
  // s5 passa la mezzanotte: due pezzi con lo stesso testid (TC-305); si guarda il primo (D-47)
  await expect(page.getByTestId(TID.calendarEvent(shiftId('Evento Milano', '2026-11-27'))).first()).toContainText('!');
});

test('TC-292 [T-11] un secondo cane personale per Marco è rifiutato', async ({ page }) => {
  await page.goto('/cani');
  await page.getByRole('button', { name: t('Nuovo cane') }).click();
  const m = page.getByRole('dialog');
  await m.getByLabel(t('Nome')).fill('Rex');
  await m.getByLabel(t('Personale')).check();
  await m.getByLabel(/proprietario/i).selectOption({ label: 'Marco Polo' });
  await m.getByRole('button', { name: t('Salva') }).click();
  await expect(m.getByRole('alert')).toBeVisible();
  expect(sql(`select 1 from dogs where name = 'Rex'`)).toHaveLength(0);
});

test('TC-292 [T-11] togliere K9 a Marco: conferma, poi Max diventa del pool', async ({ page }) => {
  await page.goto(`/operatori/scheda?id=${uid('Marco Polo')}`);
  await page.getByLabel(t('Operatore K9')).uncheck();
  const d = page.getByRole('dialog');
  await expect(d.getByText(t('Max diventerà un cane del pool. Continuare?'))).toBeVisible();
  await d.getByRole('button', { name: t('Continua') }).click();
  await page.goto('/cani');
  await expect(page.getByRole('article', { name: /Max/ }).getByText(t('Pool'))).toBeVisible();
});
