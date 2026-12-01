// TC-381 [T-26] A-12 Registro (09 A-12, A-03; R-90, R-91): elenco cronologico filtrato; Transizioni nel pannello del turno.
import { expect, test } from '@playwright/test';
import { login, resetDb, seedAuditHistory, setNow, SEED_NOW, shiftId, t, TID } from '../../../e2e-support';

// preparazione: il seed parte con il registro vuoto; le righe dei servizi e delle entrate del seed (e2e-support)
test.beforeAll(() => {
  resetDb();
  seedAuditHistory();
});
test.beforeEach(async ({ page }) => {
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
});

test('TC-381 [T-26] elenco cronologico con filtri per azione, persona, periodo', async ({ page }) => {
  await page.goto('/registro');
  const items = page.getByRole('listitem');
  await expect(items.first()).toBeVisible();
  const times = await items.locator('time').evaluateAll((els) => els.map((e) => e.getAttribute('datetime') ?? ''));
  expect([...times].sort().reverse()).toEqual(times);
  await page.getByLabel(/tipo di azione/i).selectOption({ value: 'service.opened' });
  await expect(items.first()).toContainText('Servizio aperto da');
  for (const txt of await items.allTextContents()) expect(txt).toMatch(/Servizio aperto da/);
  await page.getByLabel(t('Persona')).selectOption({ label: 'Giulia Bianchi' });
  for (const txt of await items.allTextContents()) expect(txt).toContain('Giulia Bianchi');
  await page.getByLabel(t('Dal')).fill('2026-11-26');
  await page.getByLabel(t('Al'), { exact: true }).fill('2026-11-26'); // esatto: "Al" è anche dentro "Dal"
  await expect(items).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Modifica|Elimina/ })).toHaveCount(0); // sola lettura
});

test('TC-381 [T-26] Transizioni nel pannello A-03', async ({ page }) => {
  await page.goto('/calendario?vista=settimana');
  await page.getByTestId(TID.calendarEvent(shiftId('VIP-A', '2026-11-26'))).click();
  const p = page.getByTestId(TID.shiftPanel);
  await expect(p.getByText(t('Transizioni'))).toBeVisible();
  await expect(p.getByText('Servizio aperto da Giulia Bianchi')).toBeVisible();
  await expect(p.getByText(/Entrata di Luca Testa alle 07:3\d \(fuori zona\)/)).toBeVisible();
});
