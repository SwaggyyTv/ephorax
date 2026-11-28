// Aiuti dei test della PWA (WebKit, viewport iPhone).
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { login, t, TID } from '../../../../e2e-support';

export * from '../../../../e2e-support';
export { STORAGE_KEYS } from '../../../../packages/shared/src/storage-keys';

/** Come se la PWA fosse aperta dall'icona della Home (navigator.standalone, display-mode standalone): niente M-00. */
export async function installed(ctx: BrowserContext): Promise<void> {
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { get: () => true });
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q: string) =>
      /display-mode:\s*standalone/.test(q) ? ({ ...mm(q), matches: true, media: q } as MediaQueryList) : mm(q);
  });
}

/** Apre l'app installata e fa il login (con il codice se `mfa`, cioè sezione admin). */
export async function openApp(page: Page, name: string, opts: { mfa?: boolean } = {}): Promise<void> {
  await installed(page.context());
  await login(page, name, { mfa: opts.mfa, path: '/' });
  await expect(page.getByTestId(TID.tabBar).or(page.getByRole('button', { name: t('Esci') })).first()).toBeVisible();
}

export const tabBar = (page: Page) => page.getByTestId(TID.tabBar);
/** Etichette delle schede nell'ordine. */
export async function tabNames(page: Page): Promise<string[]> {
  return (await tabBar(page).getByRole('tab').allTextContents()).map((s) => s.trim().replace(/\d+$/, '').trim());
}
/** Attende che la barra mostri proprio queste schede, in ordine. */
export async function expectTabs(page: Page, names: string[]): Promise<void> {
  await expect.poll(() => tabNames(page), { timeout: 15_000 }).toEqual(names.map((n) => t(n)));
}
export async function selectedTab(page: Page): Promise<string> {
  return ((await tabBar(page).getByRole('tab', { selected: true }).textContent()) ?? '').trim().replace(/\d+$/, '').trim();
}
export async function goTab(page: Page, name: string): Promise<void> {
  await tabBar(page).getByRole('tab', { name: new RegExp(`^${t(name)}`) }).click();
}
/** Altro → Sezione → Admin / Operatore (M-29). */
export async function switchSection(page: Page, to: 'Admin' | 'Operatore'): Promise<void> {
  await goTab(page, 'Altro');
  await page.getByRole('radio', { name: t(to) }).or(page.getByRole('button', { name: t(to) })).first().click();
}

/** Chiude le timbrature aperte e il servizio di s3 del seed (come tt.close_open_s3 dei test SQL). */
export async function closeS3(): Promise<void> {
  const { exec, shiftId } = await import('../../../../e2e-support');
  const s3 = shiftId('VIP-A', '2026-11-26');
  exec(`update breaks set ended_at = '2026-11-26 18:00+00' where ended_at is null and shift_id = '${s3}'`);
  exec(`update time_entries set clock_out_at = '2026-11-26 18:30+00', closed_by = 'team_leader' where clock_out_at is null and shift_id = '${s3}'`);
  exec(`update shifts set service_status = 'closed', service_closed_at = '2026-11-26 18:30+00' where id = '${s3}'`);
}

/** Secondo telefono con la stessa configurazione del progetto (WebKit iPhone), già installato. */
export async function secondPhone(browser: import('@playwright/test').Browser) {
  const { test } = await import('@playwright/test');
  const ctx = await browser.newContext({ ...test.info().project.use });
  await installed(ctx);
  return { ctx, page: await ctx.newPage() };
}
