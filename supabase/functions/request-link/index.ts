// request-link (D-78): dalla pagina del link scaduto si chiede da soli un link nuovo, con la propria email.
// Utente attivo mai entrato → nuovo invito; già entrato → link per scegliere una nuova password. Stesso SMTP (D-76).
// La risposta è sempre la stessa (anche per email sconosciute o utenti disattivati): non si scopre chi è registrato.
// Senza sessione: basta la chiave anonima. Contro gli abusi valgono i limiti di invio di Supabase Auth.
import { handle, linkRedirect, ok, serviceClient } from '../_shared/admin.ts';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(
  handle(async (_req, body) => {
    const email = String(body.email ?? '')
      .trim()
      .toLowerCase();
    if (!EMAIL.test(email)) return ok({ sent: true });
    const db = serviceClient();
    const { data: p } = await db.from('profiles').select('id, system_role, active').eq('email', email).maybeSingle();
    if (!p?.active) return ok({ sent: true });
    const { data: u } = await db.auth.admin.getUserById(p.id);
    const neverIn = !u.user?.email_confirmed_at;
    const { error } = neverIn
      ? await db.auth.admin.inviteUserByEmail(email, { redirectTo: linkRedirect(p.system_role, 'invite') })
      : await db.auth.resetPasswordForEmail(email, { redirectTo: linkRedirect(p.system_role, 'recovery') });
    if (error) console.error('request-link', error.message); // es. troppe richieste: la risposta resta uguale
    return ok({ sent: true });
  }),
);
