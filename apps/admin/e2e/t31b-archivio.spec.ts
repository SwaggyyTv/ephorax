// TC-89b [T-31b] Note spese → Archivio (09 A-10; R-78): ZIP con un PDF per nota (creato dal browser);
// "Ho salvato l'archivio, libera lo spazio" disattivato con "In attesa del backup di stanotte" finché manca archive_backed_up_at.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { api, exec, login, resetDb, setNow, SEED_NOW, sql, t } from './_archive';

test.beforeEach(async ({ page }) => {
  resetDb();
  await setNow(SEED_NOW, page);
});

test('TC-89b [T-31b] Scarica tutti i PDF (ZIP) e Libera lo spazio disattivato senza backup', async ({ page }) => {
  const reps = sql<{ id: string; profile_id: string }>(`select id, profile_id from expense_reports where period_month = '2026-10-01'`);
  expect(reps.length).toBe(2);
  for (const r of reps) {
    const path = `2026-10/${r.profile_id}.pdf`;
    await api.putArchive(path, `%PDF-1.4\n% nota ${r.id}\n%%EOF\n`);
    exec(`update expense_reports set status = 'approved', decided_at = now(), archive_status = 'ready', archive_path = '${path}', archive_backed_up_at = null where id = '${r.id}'`);
  }
  await login(page, 'Massimiliano', { mfa: true });
  await page.goto('/spese?tab=archivio');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: t('Scarica tutti i PDF (ZIP)') }).click();
  const d = await dl;
  expect(d.suggestedFilename()).toMatch(/\.zip$/);
  const zip = readFileSync((await d.path())!);
  // ogni voce di un ZIP inizia con la firma PK\x03\x04
  const entries = zip.toString('latin1').split('PK\u0003\u0004').length - 1;
  expect(entries).toBe(2);
  expect(zip.toString('latin1')).toMatch(/\.pdf/);
  const free = page.getByRole('button', { name: t("Ho salvato l'archivio, libera lo spazio") });
  await expect(free).toBeDisabled();
  await expect(page.getByText(t('In attesa del backup di stanotte'))).toBeVisible();
  // dopo il backup e lo scaricamento il pulsante si attiva
  exec(`update expense_reports set archive_backed_up_at = now() where period_month = '2026-10-01'`);
  await page.reload();
  await expect(page.getByRole('button', { name: t("Ho salvato l'archivio, libera lo spazio") })).toBeEnabled();
});
