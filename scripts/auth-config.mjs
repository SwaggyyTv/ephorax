// Impostazioni di Supabase Auth applicate dal deploy (docs/15, D-76, D-77): indirizzi di ritorno dei link,
// password di almeno 10 caratteri, link validi 24 ore, oggetti e testi in italiano delle email di invito e di reset.
// L'SMTP (Resend) no: la sua password è una chiave che Andrea mette una volta dalla dashboard.
// Uso: node scripts/auth-config.mjs <project-ref> <url PWA> <url pannello> [--dry]
// Serve SUPABASE_ACCESS_TOKEN (lo stesso della CLI).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const SUBJECTS = { invite: 'Ti hanno invitato su Ephorax', recovery: 'Reimposta la password di Ephorax' };

const root = new URL('..', import.meta.url);
const css = readFileSync(new URL('packages/tokens/tokens.css', root), 'utf8');
// colori del tema chiaro (il primo blocco :root di tokens.css)
const light = css.slice(css.indexOf(':root'), css.indexOf('}'));
const color = (name) => {
  const m = light.match(new RegExp(`--${name}: *(#[0-9A-Fa-f]{3,8})`));
  if (!m) throw new Error(`token ${name} non trovato`);
  return m[1];
};

export function template(name) {
  const html = readFileSync(new URL(`supabase/templates/${name}.html`, root), 'utf8');
  return html.replace(/<!--[\s\S]*?-->\s*/, '').replace(/\{\{c:([a-z-]+)\}\}/g, (_, n) => color(n));
}

export function authConfig(app, admin) {
  const a = admin.replace(/\/+$/, '');
  const p = app.replace(/\/+$/, '');
  return {
    site_url: a,
    uri_allow_list: `${a}/**,${p}/**`,
    password_min_length: 10,
    // D-77: i link di invito e di reset valgono 24 ore (lo dicono anche le email)
    mailer_otp_exp: 86400,
    mailer_subjects_invite: SUBJECTS.invite,
    mailer_templates_invite_content: template('invite'),
    mailer_subjects_recovery: SUBJECTS.recovery,
    mailer_templates_recovery_content: template('recovery'),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [ref, app, admin, flag] = process.argv.slice(2);
  if (!ref || !app || !admin) throw new Error('uso: auth-config.mjs <ref> <url PWA> <url pannello>');
  const body = authConfig(app, admin);
  if (flag === '--dry') {
    console.log(JSON.stringify({ ...body, mailer_templates_invite_content: '…', mailer_templates_recovery_content: '…' }, null, 2));
  } else {
    const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'supabase-cli' },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`config/auth ${r.status}: ${(await r.text()).slice(0, 300)}`);
    console.log('Auth: indirizzi, password minima e email aggiornati');
  }
}
