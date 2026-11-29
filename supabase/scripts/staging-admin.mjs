// Crea (o aggiorna) l'admin di prova di STAGING per TC-273 (14 T-07). Solo staging: gira dal workflow deploy.yml
// a mano (`workflow_dispatch` con setup_admin), con i secret di staging. Mai in produzione, mai dati reali.
// Variabili: SUPABASE_URL, SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME (facoltativa), PROD_URL (facoltativa).
// La verifica in due passaggi la configura Andrea entrando nel pannello di staging (QR); il segreto mostrato sotto
// il QR va salvato come secret STAGING_ADMIN_TOTP.
const need = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`manca ${k}`);
  return v;
};
const url = need('SUPABASE_URL').replace(/\/$/, '');
const key = need('SERVICE_ROLE_KEY');
const email = need('ADMIN_EMAIL').trim().toLowerCase();
const password = need('ADMIN_PASSWORD');
const name = process.env.ADMIN_NAME || 'Admin di prova';
if (process.env.PROD_URL && process.env.PROD_URL.replace(/\/$/, '') === url) throw new Error('staging-admin: questo è il progetto di produzione');
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw new Error('staging-admin: indirizzo Supabase inatteso');
if (password.length < 10) throw new Error('ADMIN_PASSWORD: almeno 10 caratteri');

const h = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };

async function findUser() {
  for (let page = 1; page < 50; page++) {
    const r = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=100`, { headers: h });
    if (!r.ok) throw new Error(`elenco utenti: ${r.status}`);
    const { users } = await r.json();
    const u = users.find((x) => x.email?.toLowerCase() === email);
    if (u) return u;
    if (users.length < 100) return null;
  }
  return null;
}

let user = await findUser();
if (user) {
  const r = await fetch(`${url}/auth/v1/admin/users/${user.id}`, { method: 'PUT', headers: h, body: JSON.stringify({ password, email_confirm: true }) });
  if (!r.ok) throw new Error(`aggiornamento utente: ${r.status}`);
} else {
  const r = await fetch(`${url}/auth/v1/admin/users`, { method: 'POST', headers: h, body: JSON.stringify({ email, password, email_confirm: true }) });
  if (!r.ok) throw new Error(`creazione utente: ${r.status}`);
  user = await r.json();
}

const r = await fetch(`${url}/rest/v1/profiles?on_conflict=id`, {
  method: 'POST',
  headers: { ...h, prefer: 'resolution=merge-duplicates,return=minimal' },
  body: JSON.stringify({ id: user.id, full_name: name, email, system_role: 'admin', works_shifts: false, active: true }),
});
if (!r.ok) throw new Error(`profilo: ${r.status} ${await r.text()}`);
console.log('admin di prova di staging pronto (email e password dai secret STAGING_ADMIN_EMAIL e STAGING_ADMIN_PASSWORD)');
