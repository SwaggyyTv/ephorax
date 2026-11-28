// TC-400 [T-31b] banner dello spazio nella sezione admin dell'app (R-79; 08 Schermate admin sul telefono).
// La parte del pannello è in apps/admin/e2e/t31b-banner.spec.ts.
import { expect, test } from '@playwright/test';
import { exec, openApp, resetDb, secondPhone, setNow, SEED_NOW, t, TID } from './_pwa';

function lowStorage(dbFull = false) {
  exec(`delete from storage_usage`);
  exec(`insert into storage_usage (day, receipts_mb, archives_mb, db_mb)
        select date '2026-11-26' - g, ${dbFull ? 100 : 700} - 200 * g / 30.0, 0, ${dbFull ? 450 : 50} from generate_series(0, 91) g`);
}

test.beforeEach(() => resetDb());

test('TC-400 [T-31b] banner con i giorni, Vai agli archivi, X; ricompare alla nuova apertura', async ({ page, browser }) => {
  lowStorage();
  await setNow(SEED_NOW, page);
  await openApp(page, 'Massimiliano', { mfa: true });
  const b = page.getByTestId(TID.storageBanner);
  await expect(b).toContainText(/Spazio scontrini: circa \d+ giorni rimasti\. Scarica gli archivi delle note approvate e libera lo spazio\./);
  await expect(b.getByRole('link', { name: t('Vai agli archivi') }).or(b.getByRole('button', { name: t('Vai agli archivi') })).first()).toBeVisible();
  await b.getByRole('button', { name: t('Chiudi') }).click();
  await expect(page.getByTestId(TID.storageBanner)).toHaveCount(0);
  await page.getByRole('tab', { name: new RegExp(t('Ore')) }).click();
  await expect(page.getByTestId(TID.storageBanner)).toHaveCount(0);
  const p2 = await secondPhone(browser);
  await setNow(SEED_NOW, p2.page);
  await openApp(p2.page, 'Massimiliano', { mfa: true });
  await expect(p2.page.getByTestId(TID.storageBanner)).toBeVisible();
  await p2.ctx.close();
});

test('TC-400 [T-31b] caso database e operatori senza banner', async ({ page, browser }) => {
  lowStorage(true);
  await setNow(SEED_NOW, page);
  await openApp(page, 'Massimiliano', { mfa: true });
  await expect(page.getByTestId(TID.storageBanner)).toContainText(t('Database quasi pieno: valuta il passaggio a Supabase Pro'));
  const op = await secondPhone(browser);
  await setNow(SEED_NOW, op.page);
  await openApp(op.page, 'Luca Testa');
  await expect(op.page.getByTestId(TID.storageBanner)).toHaveCount(0);
  await op.ctx.close();
});
