// T-23 Report (09 A-11, A-06; 07 export-hours). TC-86 TC-88 TC-364
import { expect, test } from '@playwright/test';
import ExcelJS from 'exceljs';
import { login, resetDb, setNow, SEED_NOW, t } from '../../../e2e-support';

test.beforeAll(() => resetDb());
test.beforeEach(async ({ page }) => {
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
  await page.goto('/report');
});

test('TC-364 [T-23] mese corrente di default; ore nette per operatore × progetto, colonna Totale, riga "Totale progetto"', async ({ page }) => {
  await expect(page.getByText(t('Report ore per progetto'))).toBeVisible();
  await expect(page.getByText(/novembre 2026/i).first()).toBeVisible();
  await expect(page.getByRole('columnheader', { name: t('Totale') })).toBeVisible();
  for (const p of ['VIP-A', 'VIP-B']) await expect(page.getByRole('columnheader', { name: p })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(t('Totale progetto')) })).toBeVisible();
  // Giulia su VIP-B solo s6: 05:28–19:03 con 30 min di pausa = 13:05
  await expect(page.getByRole('row', { name: /Bianchi G\./ })).toContainText(/13[:,.]05|13 h 05/);
});

test('TC-86 [T-23] clic su operatore → scheda Ore e report → "‹ Report" torna al Report', async ({ page }) => {
  await page.getByRole('row', { name: /Testa L\./ }).click();
  await expect(page).toHaveURL(/\/operatori\/scheda\?id=.*tab=ore/);
  await expect(page.getByRole('heading', { name: 'Luca Testa' })).toBeVisible();
  await page.getByRole('link', { name: t('‹ Report') }).click();
  await expect(page).toHaveURL(/\/report/);
  await expect(page.getByText(t('Report ore per progetto'))).toBeVisible();
});

test('TC-88 [T-23] Esporta Excel: una riga per operatore × progetto', async ({ page }) => {
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: t('Esporta Excel') }).click();
  const file = await (await dl).path();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file!);
  const ws = wb.worksheets[0]!;
  const rows: string[] = [];
  ws.eachRow((r, i) => {
    if (i > 1) rows.push(`${r.getCell(1).text}|${r.getCell(2).text}`);
  });
  const pairs = rows.filter((r) => !/Totale/.test(r));
  expect(new Set(pairs).size).toBe(pairs.length);
  // export: nome completo (D-64.2 N2)
  for (const p of ['Marco Polo|VIP-A', 'Giulia Bianchi|VIP-B', 'Luca Testa|VIP-B']) expect(pairs).toContain(p);
});
