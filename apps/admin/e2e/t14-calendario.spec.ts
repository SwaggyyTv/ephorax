// T-14 calendario del pannello (09 A-02, A-03, A-04; R-11; R-90). TC-81 TC-82 TC-304 TC-305
import { expect, test } from '@playwright/test';
import { login, resetDb, seedAuditHistory, setNow, SEED_NOW, shiftId, sql, t, TID, uid } from '../../../e2e-support';
import { editor, fillEditor, openCalendar } from './_calendar';

test.beforeEach(async ({ page }) => {
  test.setTimeout(360_000); // resetDb è lento in locale (come T-11)
  resetDb();
  seedAuditHistory(); // preparazione (T-26, D-60): il seed parte con il registro vuoto; righe dei servizi e delle entrate del seed
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
});

test('TC-81 [T-14] Nuovo turno con Luca sovrapposto → avviso → Salva comunque → registro', async ({ page }) => {
  await openCalendar(page, 'Settimana');
  await page.getByRole('button', { name: t('Nuovo turno') }).click();
  await fillEditor(page, { project: 'VIP-B', day: '2026-11-27', start: '10:00', end: '14:00', people: ['Luca Testa'] });
  const ed = editor(page);
  await expect(
    ed.getByText(t('{n} avvisi. Puoi salvare lo stesso: chi forza viene registrato nel log.', { n: 1 })),
  ).toBeVisible();
  await ed.getByRole('button', { name: t('Salva comunque ({n})', { n: 1 }) }).click();
  const m = page.getByRole('dialog');
  await expect(m.getByText(t('Salvare con {n} avvisi? Verrà registrato che hai forzato.', { n: 1 }))).toBeVisible();
  await m.getByRole('button', { name: t('Salva comunque') }).click();
  await expect
    .poll(
      () => sql(`select 1 from audit_log where action = 'shift.forced' and actor_id = '${uid('Massimiliano')}'`).length,
    )
    .toBe(1);
  await page.goto('/registro');
  await expect(page.getByText('Salvato forzando 1 avvisi (Massimiliano)')).toBeVisible();
});

test('TC-82 [T-14] Settimana → VIP-A giovedì → pannello con le transizioni', async ({ page }) => {
  await openCalendar(page, 'Settimana');
  await page.getByTestId(TID.calendarEvent(shiftId('VIP-A', '2026-11-26'))).click();
  const p = page.getByTestId(TID.shiftPanel);
  await expect(p.getByText(t('In corso'))).toBeVisible();
  await expect(p.getByRole('heading', { name: 'VIP-A' })).toBeVisible();
  await expect(p.getByText(/Giovedì · 07:30 → aperto/)).toBeVisible();
  await expect(p.getByText(t('Transizioni'))).toBeVisible();
  await expect(p.getByText('Servizio aperto da Giulia Bianchi')).toBeVisible();
});

test('TC-304 [T-14] vista Per operatore: chip, blocchetti, ferie, training, clic su cella vuota', async ({ page }) => {
  await openCalendar(page, 'Per operatore');
  const marco = page.getByRole('row', { name: /Marco Polo/ });
  await expect(marco.getByText(t('K9'))).toBeVisible();
  await expect(page.getByRole('row', { name: /Massimiliano/ }).getByText(t('admin'))).toBeVisible();
  await expect(page.getByTestId(TID.calendarCell(uid('Marco Polo'), '2026-11-24'))).toContainText(
    '07:30-19:30 VIP-A · Max',
  );
  const ferie = page.getByTestId(TID.calendarCell(uid('Davide Ricci'), '2026-11-25'));
  await expect(ferie).toContainText(t('ferie'));
  const training = page
    .getByTestId(TID.calendarCell(uid('Davide Ricci'), '2026-11-23'))
    .getByRole('button')
    .first();
  await expect(training).toHaveCSS('border-style', 'dashed');
  await page.getByTestId(TID.calendarCell(uid('Sara Marini'), '2026-11-24')).click();
  const ed = editor(page);
  await expect(ed.getByLabel(t('Giorno'))).toHaveValue('2026-11-24');
  await expect(ed.getByRole('group', { name: 'Sara Marini' }).getByRole('checkbox')).toBeChecked();
});

test("TC-305 [T-14] vista Settimana: s5 oltre la mezzanotte, oggi in rosso, linea dell'ora, 05:00, clic vuoto", async ({
  page,
}) => {
  await openCalendar(page, 'Settimana');
  const s5 = shiftId('Evento Milano', '2026-11-27');
  const parts = page.getByTestId(TID.calendarEvent(s5));
  await expect(parts).toHaveCount(2);
  await expect(parts.first()).toContainText('→');
  await expect(parts.last()).toContainText('↳');
  const today = page.getByTestId(TID.calendarDay('2026-11-26'));
  await expect(today).toHaveAttribute('data-today', 'true');
  await expect(page.getByTestId(TID.nowLine)).toBeVisible();
  const scroller = page.getByTestId(TID.nowLine).locator('xpath=ancestor::*[@data-scroll="week"]');
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(5 * 28);
  // clic su spazio vuoto di lunedì alle 15:00 → editor con 15:00 e 8 h
  const day = page.getByTestId(TID.calendarDay('2026-11-23'));
  const box = (await day.boundingBox())!;
  await page.mouse.click(box.x + 5, box.y + 15 * 28 + 5);
  const ed = editor(page);
  await expect(ed.getByLabel(t('Inizio'))).toHaveValue('15:00');
  await expect(ed.getByLabel(t('Fine'))).toHaveValue('23:00');
});
