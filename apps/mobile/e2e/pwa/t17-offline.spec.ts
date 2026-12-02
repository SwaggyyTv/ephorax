// T-17 coda offline della PWA (12; 08 M-01 Uscita, M-05). TC-62 TC-62b TC-330
import { expect, test } from '@playwright/test';
import { exec, goTab, moveTo, openApp, resetDb, setNow, SEED_NOW, shiftId, sql, t, TID, uid } from './_pwa';

// resetDb (supabase db reset) blocca per più di un minuto: tempo in più solo per la preparazione, come in T-14 e T-16
test.beforeEach(async ({ page, context }) => {
  test.setTimeout(360_000);
  resetDb();
  await setNow(SEED_NOW, page);
  await moveTo(context, 'VIP-A', 10);
  await openApp(page, 'Davide Ricci');
  await goTab(page, 'Timbra');
});

const entries = () => sql(`select 1 from time_entries where profile_id = '${uid('Davide Ricci')}' and shift_id = '${shiftId('VIP-A', '2026-11-26')}'`).length;

test('TC-62 [T-17] offline → Inizia turno → "In coda: 1" → rete → coda vuota, timbratura sul server', async ({ page, context }) => {
  await context.setOffline(true);
  await page.getByRole('button', { name: new RegExp(t('Inizia turno')) }).click();
  await expect(page.getByTestId(TID.queueBadge)).toContainText(/In coda: 1\b/); // sulla PWA il testo è quello di 12 (Apri l'app quando torna la rete)
  expect(entries()).toBe(0);
  await context.setOffline(false);
  await expect(page.getByTestId(TID.queueBadge)).toHaveCount(0, { timeout: 30_000 });
  expect(entries()).toBe(1);
  expect(sql<{ o: boolean }>(`select created_offline o from time_entries where profile_id = '${uid('Davide Ricci')}' and shift_id = '${shiftId('VIP-A', '2026-11-26')}'`)[0]!.o).toBe(true);
});

test('TC-62b [T-17] coda con 2 azioni → Esci → foglio "Hai 2 azioni non ancora inviate" → Resta', async ({ page, context }) => {
  await context.setOffline(true);
  await page.getByRole('button', { name: new RegExp(t('Inizia turno')) }).click();
  await setNow('2026-11-26 07:45', page);
  await page.getByRole('button', { name: t('Pausa') }).click();
  await expect(page.getByTestId(TID.queueBadge)).toContainText(/In coda: 2\b/);
  await goTab(page, 'Altro');
  await page.getByRole('button', { name: t('Esci') }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText(t('Hai {n} azioni non ancora inviate. Se esci adesso andranno perse.', { n: 2 }));
  await expect(sheet.getByRole('button', { name: t('Esci comunque') })).toBeVisible();
  await sheet.getByRole('button', { name: t('Resta') }).click();
  await expect(sheet).toHaveCount(0);
  await goTab(page, 'Timbra');
  await expect(page.getByTestId(TID.queueBadge)).toContainText('2');
});

test('TC-330 [T-17] PWA: la coda resta dopo la ricarica; "Apri l\'app quando torna la rete"; azione rifiutata → riquadro rosso', async ({ page, context }) => {
  await context.setOffline(true);
  await page.getByRole('button', { name: new RegExp(t('Inizia turno')) }).click();
  await page.reload(); // il service worker apre l'app offline, la coda è in IndexedDB
  await goTab(page, 'Timbra');
  await expect(page.getByTestId(TID.queueBadge)).toContainText(t("In coda: {n}. Apri l'app quando torna la rete.", { n: 1 }));
  // intanto un admin toglie Davide dal turno: al ritorno della rete il server rifiuta l'entrata
  exec(`delete from shift_assignments where profile_id = '${uid('Davide Ricci')}' and shift_id = '${shiftId('VIP-A', '2026-11-26')}'`);
  await context.setOffline(false);
  const box = page.getByTestId(TID.failedOpsBox);
  // attesa: senza l'evento di rete il sincronizzatore riparte al controllo dei 30 s (12 Coda locale, regola 3), più l'invio
  await expect(box).toContainText(/Una timbratura non è stata accettata: .+\. Avvisa il team leader\./, { timeout: 45_000 });
  await box.getByRole('button', { name: t('Ho capito') }).click();
  await expect(box).toHaveCount(0);
  await expect(page.getByTestId(TID.queueBadge)).toHaveCount(0);
  expect(entries()).toBe(0);
});
