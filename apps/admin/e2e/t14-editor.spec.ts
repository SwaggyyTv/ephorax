// TC-307 [T-14] editor: forzatura, STALE fra due schede, scorciatoie (09 A-04, Struttura comune; 07 save_shift STALE).
import { expect, test } from '@playwright/test';
import { login, resetDb, setNow, SEED_NOW, shiftId, t, TID } from '../../../e2e-support';
import { editor, fillEditor, openCalendar } from './_calendar';

test.beforeEach(() => {
  test.setTimeout(360_000); // resetDb è lento in locale (come T-11)
  resetDb();
});

test('TC-307 [T-14] salvare con avvisi chiede conferma', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
  await openCalendar(page, 'Settimana');
  await page.keyboard.press('n');
  await fillEditor(page, { project: 'VIP-B', day: '2026-11-27', start: '10:00', end: '14:00', people: ['Luca Testa'] });
  await editor(page).getByRole('button', { name: t('Salva comunque ({n})', { n: 1 }) }).click();
  await expect(page.getByRole('dialog').getByText(t('Salvare con {n} avvisi? Verrà registrato che hai forzato.', { n: 1 }))).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: t('Annulla') }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('TC-307 [T-14] due schede sullo stesso turno: la seconda vede STALE con Ricarica', async ({ browser }) => {
  const ctx = await browser.newContext({ baseURL: test.info().project.use.baseURL, viewport: { width: 1280, height: 800 } });
  const a = await ctx.newPage();
  const b = await ctx.newPage();
  await setNow(SEED_NOW, a, b);
  await login(a, 'Massimiliano', { mfa: true });
  const s4 = shiftId('VIP-A', '2026-11-27');
  for (const p of [a, b]) {
    await openCalendar(p, 'Settimana');
    await p.getByTestId(TID.calendarEvent(s4)).click();
    await p.getByTestId(TID.shiftPanel).getByRole('button', { name: t('Modifica') }).click();
  }
  await editor(a).getByLabel(t('Note del turno')).fill('Prima scheda');
  await editor(a).getByRole('button', { name: /Salva/ }).first().click();
  await expect(editor(a)).toHaveCount(0);
  await editor(b).getByLabel(t('Note del turno')).fill('Seconda scheda');
  await editor(b).getByRole('button', { name: /Salva/ }).first().click();
  await expect(b.getByText(t('Il turno è stato modificato da {nome}. Ricarica per vedere le modifiche.', { nome: 'Massimiliano' }))).toBeVisible();
  await b.getByRole('button', { name: t('Ricarica') }).click();
  await expect(editor(b).getByLabel(t('Note del turno'))).toHaveValue('Prima scheda');
  await ctx.close();
});

test('TC-307 [T-14] scorciatoie N, ←, →, T, Esc', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await login(page, 'Massimiliano', { mfa: true });
  await openCalendar(page, 'Settimana');
  const sub = page.getByText('23 - 29 novembre 2026');
  await expect(sub).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('30 novembre - 6 dicembre 2026')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByText('16 - 22 novembre 2026')).toBeVisible();
  await page.keyboard.press('t');
  await expect(sub).toBeVisible();
  await page.keyboard.press('n');
  await expect(editor(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor(page)).toHaveCount(0);
});
