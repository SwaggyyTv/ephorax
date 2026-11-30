// T-16 Timbra (08 M-05, M-06; R-20, R-21, R-22, R-27). TC-60 TC-61a TC-63 TC-321
import { expect, test } from '@playwright/test';
import { closeS3, goTab, moveTo, openApp, resetDb, secondPhone, setNow, SEED_NOW, sql, t, TID, uid } from './_pwa';

// resetDb (supabase db reset) blocca per più di un minuto: tempo in più solo per la preparazione, come nei test di T-14
test.beforeEach(() => {
  test.setTimeout(360_000);
  resetDb();
});

test('TC-60 [T-16] Marco (timbratura aperta su s3) → l\'app apre Timbra', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Marco Polo');
  await expect(page.getByRole('heading', { name: t('Timbra') })).toBeVisible();
  await expect(page.getByTestId(TID.timer)).toBeVisible();
});

test('TC-61a [T-16] Davide in zona: Inizia turno → timer → Pausa → Riprendi', async ({ page, context }) => {
  await setNow(SEED_NOW, page);
  await moveTo(context, 'VIP-A', 10);
  await openApp(page, 'Davide Ricci');
  await goTab(page, 'Timbra');
  await expect(page.getByTestId(TID.zoneChip)).toContainText(/In zona, a \d+ m/);
  await page.getByRole('button', { name: new RegExp(t('Inizia turno')) }).click();
  await expect(page.getByTestId(TID.timer)).toHaveText(/^\d+:\d\d$/);
  await expect(page.getByText(/ore lavorate · pausa/)).toBeVisible();
  await page.getByRole('button', { name: t('Pausa') }).click();
  await expect(page.getByText(t('In pausa'))).toBeVisible();
  await setNow('2026-11-26 07:55', page); // la pausa deve durare (break_end_after_start)
  await page.getByRole('button', { name: t('Riprendi') }).click();
  await expect(page.getByText(t('In servizio'))).toBeVisible();
  await expect
    .poll(() => sql(`select 1 from breaks b join time_entries e on e.id = b.time_entry_id where e.profile_id = '${uid('Davide Ricci')}' and b.ended_at is not null`).length)
    .toBe(1);
});

test('TC-63 [T-16] posizione a 480 m → foglio fuori zona → Timbra comunque → riquadro ambra', async ({ page, context }) => {
  await setNow(SEED_NOW, page);
  await moveTo(context, 'VIP-A', 480);
  await openApp(page, 'Davide Ricci');
  await goTab(page, 'Timbra');
  await expect(page.getByTestId(TID.zoneChip)).toContainText(/Fuori zona, a \d+ m/);
  await page.getByRole('button', { name: new RegExp(t('Inizia turno')) }).click();
  const sheet = page.getByRole('dialog', { name: t('Sei fuori dal punto di servizio') });
  await expect(sheet).toContainText(/Sei a \d+ m\. Se continui, la timbratura viene segnalata al team leader e registrata nel log\. Potrà essere corretta\./);
  await sheet.getByRole('button', { name: t('Timbra comunque') }).click();
  await expect(page.getByTestId(TID.outOfZoneBox)).toHaveText(t('Entrata segnalata fuori zona. Il team leader è stato avvisato e può correggerla.'));
});

test('TC-321 [T-16] prima dell\'entrata: servizio non aperto, si sblocca quando Giulia apre, offline', async ({ page, context, browser }) => {
  await closeS3();
  await setNow('2026-11-27 07:00', page);
  await moveTo(context, 'VIP-A', 12);
  await openApp(page, 'Luca Testa');
  await goTab(page, 'Timbra');
  await expect(page.getByTestId(TID.zoneChip)).toContainText(/In zona, a \d+ m/);
  await expect(page.getByText(t('{luogo}, raggio {r} m', { luogo: 'Hotel Principe', r: 150 }))).toBeVisible();
  const card = page.getByTestId(TID.serviceNotOpenCard);
  await expect(card).toContainText(t('Servizio non ancora aperto. Lo apre il team leader {nome}. Potrai timbrare subito dopo.', { nome: 'Giulia Bianchi' }));
  await expect(card).toContainText(t('Se il team leader è già arrivato ma è senza rete, il servizio si apre appena il suo telefono si collega.'));
  // Giulia apre il servizio dal suo telefono
  const g = await secondPhone(browser);
  await setNow('2026-11-27 07:00', g.page);
  await moveTo(g.ctx, 'VIP-A', 5);
  await openApp(g.page, 'Giulia Bianchi');
  await goTab(g.page, 'Timbra');
  await g.page.getByRole('button', { name: new RegExp(t('Apri il servizio')) }).click();
  await expect(card).toHaveCount(0); // Realtime, senza ricaricare
  await expect(page.getByRole('button', { name: new RegExp(t('Inizia turno')) })).toBeEnabled();
  await g.ctx.close();
  await context.setOffline(true);
  await expect(page.getByText(t('Sei offline: potrai timbrare lo stesso.'))).toBeVisible();
});
