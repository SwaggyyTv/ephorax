// T-20 ferie dal pannello (09 A-08; R-50…R-52; D-16, D-17). TC-89 TC-350
import { expect, test } from '@playwright/test';
import { exec, login, resetDb, setNow, SEED_NOW, sql, t, TID, uid } from '../../../e2e-support';

test.beforeEach(() => resetDb());

test('TC-350 [T-20] approva le ferie di Luca: turni in quei giorni, stato Approvata, blocchetto nel calendario', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
  await page.goto('/ferie');
  const row = page.getByRole('row', { name: /Luca Testa/ });
  const n = sql<{ n: number }>(
    `select count(*)::int n from shift_assignments a join shifts s on s.id = a.shift_id where a.profile_id = '${uid('Luca Testa')}' and (s.starts_at at time zone 'Europe/Rome')::date between '2026-12-03' and '2026-12-04'`,
  )[0]!.n;
  if (n > 0) await expect(row.getByText(t('Ha {n} turni in quei giorni', { n }))).toBeVisible();
  await row.getByRole('button', { name: t('Approva') }).click();
  await expect(row.getByText(t('Approvata'))).toBeVisible();
  await page.goto('/calendario?vista=operatore&data=2026-12-03');
  await expect(page.getByTestId(TID.calendarCell(uid('Luca Testa'), '2026-12-03'))).toContainText(t('ferie'));
});

test('TC-350 [T-20] Sara vede la propria richiesta senza Approva: "Serve un altro admin"', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await login(page, 'Sara Marini', { mfa: true });
  await page.goto('/ferie');
  const row = page.getByRole('row', { name: /Sara Marini/ });
  await expect(row.getByText(t('Serve un altro admin'))).toBeVisible();
  await expect(row.getByRole('button', { name: t('Approva') })).toHaveCount(0);
});

test('TC-89 [T-20] Ferie → Approvate → Annulla sulle ferie di Luca → motivo → "Annullata" con il motivo', async ({ page }) => {
  exec(`update leave_requests set status = 'approved', decided_by = '${uid('Massimiliano')}', decided_at = now() where profile_id = '${uid('Luca Testa')}'`);
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
  await page.goto('/ferie');
  await page.getByRole('radio', { name: t('Approvate') }).or(page.getByRole('button', { name: t('Approvate') })).first().click();
  await page.getByRole('row', { name: /Luca Testa/ }).getByRole('button', { name: t('Annulla') }).click();
  const m = page.getByRole('dialog');
  await expect(m.getByText(t('Annullare le ferie di {nome} dal {dal} al {al}? Viene avvisato con il motivo.', { nome: 'Luca Testa', dal: '03/12', al: '04/12' }))).toBeVisible();
  await m.getByRole('button', { name: t('Annulla ferie') }).or(m.getByRole('button', { name: t('Conferma') })).first().click();
  await expect(m.getByRole('alert')).toBeVisible(); // motivo obbligatorio
  await m.getByLabel(t('Motivo')).fill('Servizio straordinario');
  await m.getByRole('button', { name: t('Annulla ferie') }).or(m.getByRole('button', { name: t('Conferma') })).first().click();
  await page.getByRole('radio', { name: t('Tutte') }).or(page.getByRole('button', { name: t('Tutte') })).first().click();
  const row = page.getByRole('row', { name: /Luca Testa/ });
  await expect(row.getByText(t('Annullata'))).toBeVisible();
  await expect(row.getByText(/Servizio straordinario/)).toBeVisible();
  await expect(row.getByText(/Massimiliano/)).toBeVisible();
});
