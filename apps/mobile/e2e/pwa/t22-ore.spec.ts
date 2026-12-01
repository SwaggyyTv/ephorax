// TC-361 [T-22] M-27 Ore di oggi (08 M-27; R-30, R-40; 06 servizio mai aperto).
import { expect, test } from '@playwright/test';
import { exec, goTab, openApp, resetDb, setNow, shiftId, sql, t, uid } from './_pwa';

test.beforeAll(() => resetDb());

test('TC-361 [T-22] sab 28 10:00: richieste di fine in attesa, Correggi con motivo, s4 "servizio mai aperto"', async ({ page }) => {
  const s3 = shiftId('VIP-A', '2026-11-26');
  // Giulia (TL) è uscita, Luca ha chiesto la fine: la conferma passa a un admin
  exec(`update time_entries set clock_out_at = '2026-11-26 18:30+00', closed_by = 'self' where shift_id = '${s3}' and profile_id = '${uid('Giulia Bianchi')}'`);
  exec(`update time_entries set end_requested_at = '2026-11-28 08:30+00' where shift_id = '${s3}' and profile_id = '${uid('Luca Testa')}'`);
  // per oggi (sabato) serve un turno finito senza entrate: si sposta s4 a sabato mattina
  exec(`update shifts set starts_at = '2026-11-28 05:00+00', ends_at = '2026-11-28 08:00+00' where id = '${shiftId('VIP-A', '2026-11-27')}'`);
  await setNow('2026-11-28 10:00', page);
  await openApp(page, 'Massimiliano', { mfa: true });
  await goTab(page, 'Ore');
  const pending = page.getByRole('region', { name: t('Richieste di fine in attesa') });
  await expect(pending).toContainText('Luca Testa');
  await expect(pending.getByRole('button', { name: t('Non ancora') })).toBeVisible();
  await pending.getByRole('button', { name: t('Conferma') }).click();
  await expect(pending).toHaveCount(0);
  const row = page.getByRole('listitem').filter({ hasText: 'Marco Polo' }).first();
  await row.getByRole('button', { name: t('Correggi') }).click();
  const m = page.getByRole('dialog');
  await m.getByLabel(t('Uscita')).fill('19:41');
  await m.getByRole('button', { name: t('Salva') }).click();
  await expect(m.getByRole('alert')).toBeVisible(); // motivo obbligatorio
  await m.getByLabel(t('Motivo')).fill('Uscita dimenticata');
  await m.getByRole('button', { name: t('Salva') }).click();
  await expect(m).toHaveCount(0);
  expect(sql(`select 1 from audit_log where action = 'time_entry.corrected'`).length).toBeGreaterThan(0);
  await expect(page.getByText(/VIP-A · .+ · servizio mai aperto/)).toBeVisible();
});
