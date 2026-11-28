// TC-308 [T-15] admin crea un turno dal telefono con avvisi (08 M-23, M-24; 14 T-15).
import { expect, test } from '@playwright/test';
import { openApp, resetDb, setNow, SEED_NOW, sql, t } from './_pwa';

test.beforeAll(() => resetDb());

test('TC-308 [T-15] Pianifica → Nuovo turno con Luca sovrapposto → Salva comunque (1) → chip "1 avvisi"', async ({ page }) => {
  await setNow(SEED_NOW, page);
  await openApp(page, 'Massimiliano', { mfa: true });
  await expect(page.getByRole('heading', { name: t('Pianifica') })).toBeVisible();
  await page.getByRole('button', { name: /Ven 27/ }).click();
  await page.getByRole('button', { name: t('Nuovo turno') }).click();
  const ed = page.getByRole('dialog', { name: t('Nuovo turno') });
  await ed.getByLabel(t('Progetto')).selectOption({ label: 'VIP-B' });
  await ed.getByLabel(t('Giorno')).fill('2026-11-27');
  await ed.getByLabel(t('Inizio')).fill('10:00');
  await ed.getByLabel(t('Fine')).fill('14:00');
  await ed.getByRole('group', { name: 'Luca Testa' }).getByRole('checkbox').check();
  await expect(ed.getByText(t('{n} avvisi. Puoi salvare lo stesso: chi forza viene registrato nel log.', { n: 1 }))).toBeVisible();
  await ed.getByRole('button', { name: t('Salva comunque ({n})', { n: 1 }) }).click();
  await expect(ed).toHaveCount(0);
  const card = page.getByRole('button', { name: /VIP-B/ }).filter({ hasText: '10:00' });
  await expect(card).toContainText(t('{n} avvisi', { n: 1 }));
  expect(sql(`select 1 from audit_log where action = 'shift.forced'`)).toHaveLength(1);
});
