// D-76, D-77: l'operatore dal link di invito sceglie la password sulla PWA (prima di M-00), poi entra; link scaduto → avviso.
import { expect, test } from '@playwright/test';
import { exec, stack, t } from '../../../../e2e-support';

const EMAIL = 'd77-operatore@example.test';
const NEW_PW = 'nuova-password-d77';

async function inviteLink(): Promise<string> {
  exec(`delete from auth.users where email = '${EMAIL}'`);
  const key = stack().SERVICE_ROLE_KEY!;
  const r = await fetch(`${stack().API_URL}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    // come invite-user per un operatore: ritorno alla PWA con ?link=invite
    body: JSON.stringify({ type: 'invite', email: EMAIL, redirect_to: 'http://127.0.0.1:8081/?link=invite' }),
  });
  if (!r.ok) throw new Error(`generate_link: ${r.status} ${await r.text()}`);
  const j = (await r.json()) as { action_link: string; id?: string; user?: { id: string } };
  const id = j.id ?? j.user!.id;
  exec(`insert into profiles (id, full_name, email, system_role, works_shifts) values ('${id}', 'Operatore Invito', '${EMAIL}', 'operator', true)`);
  return j.action_link;
}

test.afterAll(() => exec(`delete from auth.users where email = '${EMAIL}'`));

test('D-77 invito operatore: Scegli la password, poi l app; la password vale per entrare', async ({ page, browser }) => {
  await page.goto(await inviteLink());
  await expect(page.getByText(t('Scegli la password'), { exact: true }).first()).toBeVisible();
  await page.getByLabel(t('Nuova password')).fill('corta');
  await page.getByLabel(t('Ripeti password')).fill('corta');
  await page.getByRole('button', { name: t('Salva e accedi') }).click();
  await expect(page.getByText(t('La password deve avere almeno 10 caratteri.'))).toBeVisible();
  await page.getByLabel(t('Nuova password')).fill(NEW_PW);
  await page.getByLabel(t('Ripeti password')).fill(NEW_PW);
  await page.getByRole('button', { name: t('Salva e accedi') }).click();
  // nel browser (non installata) dopo la password arriva M-00; da lì si continua nell'app
  await page.getByRole('button', { name: t('Continua nel browser') }).click();
  await expect(page.getByRole('button', { name: t('Turni') }).or(page.getByRole('tab', { name: t('Turni') })).first()).toBeVisible();

  const other = await browser.newPage();
  await other.goto('http://127.0.0.1:8081/');
  // nel browser M-00 compare sempre prima dell'accesso
  await other.getByRole('button', { name: t('Continua nel browser') }).click();
  await other.getByLabel(t('Email')).fill(EMAIL);
  await other.getByLabel(t('Password')).fill(NEW_PW);
  await other.getByRole('button', { name: t('Accedi') }).click();
  await expect(other.getByLabel(t('Email'))).toBeHidden();
  await other.close();
});

test('D-77 D-78 link scaduto: avviso e Mandami un nuovo link', async ({ page }) => {
  const err = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
  await page.goto(`/?link=recovery${err}`);
  await page.getByRole('button', { name: t('Continua nel browser') }).click();
  await expect(page.getByText(t('Il link è scaduto o è già stato usato. Scrivi la tua email e tocca Mandami un nuovo link.'))).toBeVisible();
  await expect(page.getByLabel(t('Password'), { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: t('Mandami un nuovo link') }).click();
  await expect(page.getByText(t('Scrivi la tua email.'))).toBeVisible();
  await page.getByLabel(t('Email')).fill('nessuno@example.test');
  await page.getByRole('button', { name: t('Mandami un nuovo link') }).click();
  await expect(page.getByText(t("Fatto. Se l'email è di un utente Ephorax, ti arriva un link entro qualche minuto (guarda anche nello spam)."))).toBeVisible({ timeout: 20_000 }); // prima chiamata: la funzione parte a freddo
  await expect(page.getByText(/Puoi chiederne un altro tra \d+ s\./)).toBeVisible();
  await expect(page.getByRole('button', { name: t('Mandami un nuovo link') })).toBeDisabled();
});
