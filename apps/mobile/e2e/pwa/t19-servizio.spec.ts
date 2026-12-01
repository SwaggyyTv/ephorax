// T-19 Servizio del TL (08 M-07…M-12; R-30…R-36). TC-64 TC-65 TC-72 TC-344 TC-345 TC-346
import { expect, test, type Page } from '@playwright/test';
import { exec, goTab, moveTo, openApp, resetDb, setNow, SEED_NOW, shiftId, sql, t, tabBar, TID, uid } from './_pwa';

test.beforeEach(async ({ page, context }) => {
  resetDb();
  await setNow(SEED_NOW, page);
  await moveTo(context, 'VIP-A', 5);
});

const s3 = () => shiftId('VIP-A', '2026-11-26');

async function giulia(page: Page, tab = 'Servizio') {
  await openApp(page, 'Giulia Bianchi');
  await goTab(page, tab);
}

test('TC-344 [T-19] M-09: 3/3 in servizio, da gestire ambra, TEAM con stati, card fuori zona; M-12 ora futura', async ({ page }) => {
  await giulia(page);
  await expect(page.getByText(t('{progetto} · sei il team leader', { progetto: 'VIP-A' }))).toBeVisible();
  await expect(page.getByTestId(TID.serviceCount)).toHaveText('3/3');
  const todo = page.getByTestId(TID.toHandleBadge);
  await expect(todo).toHaveText('1');
  await expect(todo).toHaveAttribute('data-tone', 'warn');
  await expect(page.getByTestId(TID.teamRow('Marco Polo'))).toContainText(/K9 Max · dalle 07:28/);
  await expect(page.getByTestId(TID.teamRow('Marco Polo'))).toContainText(t('In servizio'));
  await expect(page.getByTestId(TID.teamRow('Luca Testa'))).toContainText(t('Fuori zona'));
  await expect(page.getByTestId(TID.teamRow('Davide Ricci'))).toContainText(t('Non ancora'));
  const oz = page.getByTestId(TID.outOfZoneCard('Luca Testa'));
  await expect(oz).toContainText(t('{nome} fuori zona', { nome: 'Luca Testa' }));
  await expect(oz).toContainText(/Entrata alle 07:31, a \d+ m dal punto/);
  await oz.getByRole('button', { name: t('Correggi arrivo') }).click();
  const m = page.getByRole('dialog');
  await expect(m).toContainText(t('{nome} ha timbrato alle {ora}, fuori zona. Indica quando è arrivato davvero. Non cambia nient\'altro.', { nome: 'Luca Testa', ora: '07:31' }));
  await m.getByLabel(t('Arrivo reale')).fill('08:15');
  await m.getByRole('button', { name: t('Salva arrivo') }).click();
  await expect(m.getByText(t("L'arrivo non può essere nel futuro"))).toBeVisible();
});

test('TC-64 [T-19] Era sul punto → card sparisce, badge diminuisce', async ({ page }) => {
  await giulia(page);
  const badge = tabBar(page).getByRole('tab', { name: new RegExp(t('Servizio')) });
  await expect(badge).toContainText('1');
  await page.getByTestId(TID.outOfZoneCard('Luca Testa')).getByRole('button', { name: t('Era sul punto') }).click();
  await expect(page.getByTestId(TID.outOfZoneCard('Luca Testa'))).toHaveCount(0);
  await expect(badge).not.toContainText('1');
  expect(sql<{ r: string }>(`select oz_resolution::text r from time_entries where profile_id = '${uid('Luca Testa')}' and shift_id = '${s3()}'`)[0]!.r).not.toBeNull();
});

test('TC-72 [T-19] Passa il ruolo: chi ha chiesto di finire non compare nella select', async ({ page }) => {
  exec(`update time_entries set end_requested_at = '2026-11-26 06:35+00' where profile_id = '${uid('Marco Polo')}' and shift_id = '${s3()}'`);
  await giulia(page);
  await page.getByRole('button', { name: t('Termina servizio') }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText(t('{progetto} · Sei il team leader e ci sono ancora {n} operatori in servizio.', { progetto: 'VIP-A', n: 2 }));
  const sel = sheet.getByRole('combobox');
  const opts = await sel.locator('option').allTextContents();
  expect(opts.join('|')).toContain('Luca Testa');
  expect(opts.join('|')).not.toContain('Marco Polo');
});

test('TC-65 [T-19] Chiudi per tutti tranne Luca → Chiudi turno per 2 → report → note → Salva', async ({ page }) => {
  await giulia(page);
  await page.getByRole('button', { name: t('Termina servizio') }).click();
  await page.getByRole('dialog').getByRole('button', { name: t('Chiudi per tutti') }).click();
  const close = page.getByRole('dialog');
  await expect(close.getByRole('checkbox', { name: /Giulia Bianchi|Tu/ })).toBeDisabled();
  await close.getByRole('checkbox', { name: /Luca Testa/ }).uncheck();
  await expect(close.getByText(t('Chi resta chiuderà con la conferma di un admin.'))).toBeVisible();
  await close.getByRole('button', { name: t('Chiudi turno per {n}', { n: 2 }) }).click();
  await expect(page.getByText(t('Turno chiuso per {n}. Gli altri restano in servizio.', { n: 2 }))).toBeVisible();
  const rep = page.getByRole('dialog', { name: t('Fine servizio · {progetto}', { progetto: 'VIP-A' }) });
  await rep.getByLabel(t('Note e appunti del team leader')).fill('Tutto regolare, cliente soddisfatto.');
  await rep.getByRole('button', { name: t('Salva e chiudi') }).click();
  await expect(page.getByText(t('Report del servizio salvato'))).toBeVisible();
  expect(sql<{ n: string }>(`select tl_report_notes n from shifts where id = '${s3()}'`)[0]!.n).toBe('Tutto regolare, cliente soddisfatto.');
  expect(sql(`select 1 from time_entries where shift_id = '${s3()}' and clock_out_at is null and profile_id = '${uid('Luca Testa')}'`)).toHaveLength(1);
});

test('TC-345 [T-19] M-08: Report del servizio e Il mio report', async ({ page }) => {
  // preparazione (D-53): nel seed nessuna spesa è collegata a s3 (TC-341); qui una spesa Pasti di Giulia sul servizio
  exec(`insert into expense_reports (id, profile_id, period_month) values ('00000000-0000-4000-f000-0000000000a1', '${uid('Giulia Bianchi')}', '2026-11-01') on conflict do nothing`);
  exec(
    `insert into expenses (report_id, profile_id, project_id, shift_id, category, amount_cents, spent_on, vip_advance, receipt_path)
     select r.id, r.profile_id, s.project_id, s.id, 'meals', 3800, '2026-11-26', true, r.profile_id || '/2026-11/t19.jpg'
     from expense_reports r, shifts s where r.profile_id = '${uid('Giulia Bianchi')}' and r.period_month = '2026-11-01' and s.id = '${s3()}'`,
  );
  await giulia(page);
  await page.getByRole('button', { name: t('Termina servizio') }).click();
  await page.getByRole('dialog').getByRole('button', { name: t('Chiudi per tutti') }).click();
  await page.getByRole('dialog').getByRole('button', { name: t('Chiudi turno per {n}', { n: 3 }) }).click();
  const rep = page.getByRole('dialog', { name: t('Fine servizio · {progetto}', { progetto: 'VIP-A' }) });
  const svc = rep.getByRole('region', { name: t('Report del servizio') });
  for (const n of ['Giulia Bianchi', 'Marco Polo', 'Luca Testa']) await expect(svc).toContainText(n);
  await expect(svc).toContainText(/07:25 → 07:40 · 0 h 15/);
  await expect(svc).toContainText(/Pasti/); // spesa del servizio (x2, 38 €)
  await expect(svc.getByLabel(t('Note e appunti del team leader'))).toHaveAttribute('placeholder', t('Cosa è successo, cosa ricordare, richieste al cliente'));
  const mine = rep.getByRole('region', { name: t('Il mio report') });
  for (const l of ['Ore lavorate', 'Ore di pausa', 'Soldi spesi']) await expect(mine).toContainText(t(l));
  await rep.getByRole('button', { name: t('Salva e chiudi') }).click();
  await expect(page.getByText(t('Report del servizio salvato'))).toBeVisible();
});

test('TC-346 [T-19] M-07 TL solo: "Chiudere il servizio?" → report del servizio', async ({ page }) => {
  exec(`update time_entries set clock_out_at = '2026-11-26 06:35+00', closed_by = 'team_leader' where shift_id = '${s3()}' and profile_id <> '${uid('Giulia Bianchi')}'`);
  await giulia(page, 'Timbra');
  await page.getByRole('button', { name: t('Fine turno') }).click();
  const sheet = page.getByRole('dialog', { name: t('Chiudere il servizio?') });
  await expect(sheet).toContainText(t('Sei rimasto solo in servizio: il servizio finisce per tutti.'));
  await sheet.getByRole('button', { name: t('Conferma: chiudi il servizio') }).click();
  await expect(page.getByRole('dialog', { name: t('Fine servizio · {progetto}', { progetto: 'VIP-A' }) }).getByRole('region', { name: t('Report del servizio') })).toBeVisible();
});
