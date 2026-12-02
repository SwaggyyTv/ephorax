// T-22 Ore dal pannello (09 A-09; R-40, R-42; 06 Servizio mai aperto). TC-83 TC-84 TC-362
import { expect, test } from '@playwright/test';
import { exec, login, resetDb, setNow, sql, t, TID, uid } from '../../../e2e-support';

test.beforeEach(async ({ page }) => {
  resetDb();
  // sabato 28: s4 (venerdì) è passato senza nessuna entrata
  await setNow('2026-11-28 10:00', page);
  await login(page, 'Massimiliano', { mfa: true });
});

test('TC-83 [T-22] Ore → Fuori zona da verificare → Correggi senza motivo: errore; con motivo: "Corretta"', async ({ page }) => {
  await page.goto('/ore');
  await page.getByLabel(t('Stato')).selectOption({ label: t('Fuori zona da verificare') });
  const row = page.getByRole('row', { name: /Luca Testa.*VIP-A/ }); // s3, entrata 07:31 fuori zona
  await expect(row).toHaveCount(1); // attesa: il filtro aggiorna la tabella dopo la nuova query
  await row.getByRole('button', { name: t('Correggi') }).click();
  const m = page.getByRole('dialog');
  await m.getByLabel(t('La posizione era corretta')).check();
  await m.getByRole('button', { name: t('Salva') }).click();
  await expect(m.getByRole('alert')).toBeVisible();
  await m.getByLabel(t('Motivo')).fill('Arrivato in orario, GPS impreciso');
  await m.getByRole('button', { name: t('Salva') }).click();
  await page.getByLabel(t('Stato')).selectOption({ label: t('Tutti') });
  await expect(page.getByRole('row', { name: /Luca Testa.*VIP-A/ }).filter({ hasText: t('Corretta') })).toHaveCount(1);
});

test('TC-84 [T-22] Chiudi novembre → Correggi sparisce → Riapri con motivo', async ({ page }) => {
  exec(`update time_entries set clock_out_at = '2026-11-26 18:30+00', closed_by = 'team_leader' where clock_out_at is null`);
  exec(`update shifts set service_status = 'closed' where service_status = 'open'`);
  await setNow('2026-12-01 10:00', page);
  await page.goto('/ore?month=2026-11');
  await expect(page.getByText(t('Novembre aperto'))).toBeVisible();
  await page.getByRole('button', { name: t('Chiudi novembre') }).click();
  await page.getByRole('dialog').getByRole('button', { name: t('Chiudi novembre') }).click();
  await expect(page.getByText(t('Novembre chiuso'))).toBeVisible();
  await expect(page.getByRole('button', { name: t('Correggi') })).toHaveCount(0);
  await expect(page.getByText(t('Il mese è chiuso: le ore non si modificano. Riaprirlo richiede un motivo e finisce nel registro.'))).toBeVisible();
  await page.getByRole('button', { name: t('Riapri mese') }).click();
  const m = page.getByRole('dialog');
  await m.getByLabel(t('Motivo')).fill('Correzione ore di Luca');
  await m.getByRole('button', { name: t('Riapri mese') }).click();
  await expect(page.getByText(t('Novembre aperto'))).toBeVisible();
  await expect(page.getByRole('button', { name: t('Correggi') }).first()).toBeVisible();
  expect(sql(`select 1 from audit_log where action = 'month.reopened'`)).toHaveLength(1);
});

test('TC-362 [T-22] riquadri, filtri nell\'URL, conteggio, Conferma fine, chip di stato', async ({ page }) => {
  exec(`update time_entries set end_requested_at = '2026-11-26 11:00+00' where profile_id = '${uid('Marco Polo')}' and clock_out_at is null`);
  await page.goto('/ore');
  for (const s of ['Ore totali in elenco', 'Fuori zona da verificare', 'Correzioni nel registro', 'Servizi mai aperti']) await expect(page.getByText(t(s)).first()).toBeVisible();
  await expect(page.getByTestId(TID.statTile('never_opened'))).toContainText('2'); // s4 e s5 di venerdì
  await page.getByLabel(t('Operatore')).selectOption({ label: 'Luca Testa' });
  await page.getByLabel(t('Stato')).selectOption({ label: t('Fuori zona da verificare') });
  await expect(page).toHaveURL(new RegExp(`op=${uid('Luca Testa')}.*status=out_of_zone|status=out_of_zone.*op=${uid('Luca Testa')}`));
  const tot = sql<{ n: number }>(`select count(*)::int n from time_entries where clock_in_at >= '2026-10-31 23:00+00'`)[0]!.n;
  await expect(page.getByText(new RegExp(`\\d+ di ${tot} timbrature`))).toBeVisible();
  await page.getByRole('button', { name: t('Azzera filtri') }).click();
  await expect(page).not.toHaveURL(/status=/);
  const marco = page.getByRole('row', { name: /Marco Polo.*VIP-A/ }).filter({ hasText: t('Fine richiesta') });
  await marco.getByRole('button', { name: t('Conferma fine') }).click();
  await expect(marco).toHaveCount(0);
  await expect(page.getByRole('row', { name: /VIP-A/ }).filter({ hasText: t('Servizio mai aperto') }).first()).toContainText('—');
  await expect(page.getByRole('row', { name: /Luca Testa.*VIP-A/ }).filter({ hasText: t('Fuori zona') }).first()).toBeVisible();
  await expect(page.getByRole('row', { name: /Luca Testa.*VIP-B/ }).getByText(t('Corretta'))).toBeVisible(); // s6 già corretta nel seed
});
