// D-76, D-77: dal link di invito si sceglie la password, poi si entra (MFA); link scaduto → avviso sulla pagina di accesso.
import { expect, test } from '@playwright/test';
import { exec, stack, t } from '../../../e2e-support';

const EMAIL = 'd77-invito@example.test';
const NEW_PW = 'nuova-password-d77';

async function inviteLink(): Promise<string> {
  exec(`delete from auth.users where email = '${EMAIL}'`);
  const key = stack().SERVICE_ROLE_KEY!;
  const r = await fetch(`${stack().API_URL}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    // come invite-user: ritorno al pannello con ?link=invite (sullo stack locale vale l'host di site_url)
    body: JSON.stringify({ type: 'invite', email: EMAIL, redirect_to: 'http://127.0.0.1:3000/?link=invite' }),
  });
  if (!r.ok) throw new Error(`generate_link: ${r.status} ${await r.text()}`);
  const j = (await r.json()) as { action_link: string; id?: string; user?: { id: string } };
  const id = j.id ?? j.user!.id;
  exec(`insert into profiles (id, full_name, email, system_role, works_shifts) values ('${id}', 'Invito Prova', '${EMAIL}', 'admin', false)`);
  return j.action_link;
}

test.afterAll(() => exec(`delete from auth.users where email = '${EMAIL}'`));

test('D-77 invito admin: Scegli la password (minimo 10, uguali), poi la verifica in due passaggi; la password vale', async ({ page, browser }) => {
  await page.goto(await inviteLink());
  await expect(page.getByRole('heading', { name: t('Scegli la password') })).toBeVisible();
  await page.getByLabel(t('Nuova password')).fill('corta');
  await page.getByLabel(t('Ripeti password')).fill('corta');
  await page.getByRole('button', { name: t('Salva e accedi') }).click();
  await expect(page.getByText(t('La password deve avere almeno 10 caratteri.'))).toBeVisible();
  await page.getByLabel(t('Nuova password')).fill(NEW_PW);
  await page.getByLabel(t('Ripeti password')).fill(`${NEW_PW}x`);
  await page.getByRole('button', { name: t('Salva e accedi') }).click();
  await expect(page.getByText(t('Le due password non sono uguali.'))).toBeVisible();
  await page.getByLabel(t('Ripeti password')).fill(NEW_PW);
  await page.getByRole('button', { name: t('Salva e accedi') }).click();
  // primo accesso di un admin: configurazione dell'MFA con il QR (A-01)
  await expect(page.getByLabel(t("Inserisci il codice a 6 cifre dell'app di autenticazione."))).toBeVisible();

  const other = await browser.newPage();
  await other.goto('http://127.0.0.1:3000/');
  await other.getByLabel(t('Email')).fill(EMAIL);
  await other.getByLabel(t('Password')).fill(NEW_PW);
  await other.getByRole('button', { name: t('Accedi') }).click();
  await expect(other.getByLabel(t("Inserisci il codice a 6 cifre dell'app di autenticazione."))).toBeVisible();
  await other.close();
});

test('D-77 link scaduto: avviso sulla pagina di accesso, diverso per invito e reset', async ({ page }) => {
  const err = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
  await page.goto(`/?link=invite${err}`);
  await expect(page.getByText(t("Il link è scaduto. Chiedi un nuovo invito all'amministratore."))).toBeVisible();
  await expect(page.getByRole('button', { name: t('Accedi') })).toBeVisible();
  await page.goto('about:blank');
  await page.goto(`/?link=recovery${err}`);
  await expect(page.getByText(t('Il link è scaduto. Chiedi un nuovo link da Password dimenticata?'))).toBeVisible();
});
