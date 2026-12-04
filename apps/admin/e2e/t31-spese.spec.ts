// T-31 note spese dal pannello (09 A-10; 08 M-26; R-75, R-76, R-77; D-17). TC-85 TC-396
import { expect, test } from '@playwright/test';
import { login, resetDb, setNow, SEED_NOW, sql, t, TID } from '../../../e2e-support';

test.beforeEach(async ({ page }) => {
  resetDb();
  await setNow(SEED_NOW, page);
});

test('TC-85 [T-31] Note spese → Apri → togli una spunta → Approva → totali aggiornati', async ({ page }) => {
  await login(page, 'Massimiliano', { mfa: true });
  await page.goto('/spese?month=2026-10');
  await page.getByRole('row', { name: /Giulia Bianchi/ }).getByRole('link', { name: t('Apri e decidi ›') }).click();
  const m = page.getByRole('dialog');
  const boxes = m.getByRole('checkbox');
  const n = await boxes.count();
  expect(n).toBeGreaterThanOrEqual(2);
  await expect(m.getByText(t('Le spese senza spunta vengono rifiutate.'))).toBeVisible();
  const sel = m.getByText(t('Selezionate')).locator('..');
  const before = await sel.textContent();
  await m.getByRole('checkbox', { name: /Taxi/ }).uncheck();
  await expect(sel).not.toHaveText(before!);
  await m.getByRole('button', { name: t('Approva {n} spese', { n: n - 1 }) }).click();
  await expect(page.getByRole('row', { name: /Giulia Bianchi/ })).toContainText(t('Approvata'));
  const approved = sql<{ c: number }>(
    `select coalesce(sum(amount_cents), 0)::int c from expenses e join expense_reports r on r.id = e.report_id join profiles p on p.id = r.profile_id where p.full_name = 'Giulia Bianchi' and r.period_month = '2026-10-01' and e.status = 'approved' and not e.vip_advance`,
  )[0]!.c;
  const euro = (approved / 100).toFixed(2).replace('.', ',');
  await expect(page.getByTestId(TID.statTile('reimburse'))).toContainText(euro);
});

test('TC-396 [T-31] D-68: le note in bozza non compaiono e non c\'è nessun sollecito', async ({ page }) => {
  await login(page, 'Massimiliano', { mfa: true });
  await page.goto('/spese?month=2026-11');
  await expect(page.getByText(t('Nessuna nota spese nel mese.'))).toBeVisible();
  await expect(page.getByRole('button', { name: /Sollecita/ })).toHaveCount(0);
});

test('TC-396 [T-31] Sara apre la propria nota in sola lettura; riquadri dei totali', async ({ page }) => {
  await login(page, 'Sara Marini', { mfa: true });
  await page.goto('/spese?month=2026-10');
  for (const s of ['Da rimborsare agli operatori', 'Da fatturare al VIP', 'Note in attesa di approvazione']) await expect(page.getByText(t(s)).first()).toBeVisible();
  await page.getByRole('row', { name: /Sara Marini/ }).getByRole('link').first().click();
  const m = page.getByRole('dialog');
  await expect(m.getByText(t('Serve un altro admin per decidere'))).toBeVisible();
  await expect(m.getByRole('button', { name: /Approva/ })).toHaveCount(0);
  await expect(m.getByRole('button', { name: t('Rifiuta la nota') })).toHaveCount(0);
});
