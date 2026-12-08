// invite-user (07; 09 A-05 "Nuovo operatore", A-13 Utenti "Reinvia invito"). T-10, TC-282.
// Crea l'utente con inviteUserByEmail (l'email parte dall'SMTP personalizzato, D-27), poi il profilo (con email) e,
// se K9, la certificazione k9, in quest'ordine. Se il profilo fallisce cancella l'utente Auth: niente utenti orfani.
// Con { email, resend: true } reinvia l'invito. Registro `user.created`.
import { AppError, audit, handle, ok, requireAdmin, serviceClient } from '../_shared/admin.ts';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ['operator', 'admin']; // enum system_role (04; niente planner, D-08). Il TL è per turno, non un ruolo

function redirectFor(role: string): string | undefined {
  // gli operatori entrano dal telefono (PWA), gli admin dal pannello (09)
  const url = role === 'admin' ? Deno.env.get('NEXT_PUBLIC_ADMIN_URL') : Deno.env.get('NEXT_PUBLIC_APP_URL');
  // D-77: ?link=invite fa aprire "Scegli la password" (e dice che era un invito se il link è scaduto)
  return url ? `${url.replace(/\/+$/, '')}/?link=invite` : undefined;
}

Deno.serve(
  handle(async (req, body) => {
    const db = serviceClient();
    const actor = await requireAdmin(req, db);
    const email = String(body.email ?? '')
      .trim()
      .toLowerCase();
    if (!EMAIL.test(email)) throw new AppError('VALIDATION', { email: 'invalid' });

    if (body.resend === true) {
      const { data: p } = await db.from('profiles').select('system_role').eq('email', email).maybeSingle();
      if (!p) throw new AppError('NOT_FOUND');
      const redirectTo = redirectFor(p.system_role);
      const { error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo });
      if (error) {
        // chi ha già confermato l'account non può ricevere un invito (Auth: "already been registered"): riceve
        // l'email per impostare la password, dallo stesso SMTP (scelta T-10, sviluppo/DECISIONI.md)
        const { error: rErr } = await db.auth.resetPasswordForEmail(email, { redirectTo });
        if (rErr) throw new AppError('INVALID_STATE', { auth: rErr.message });
      }
      return ok({ resent: true });
    }

    const role = String(body.system_role ?? 'operator');
    if (!ROLES.includes(role)) throw new AppError('VALIDATION', { system_role: 'invalid' });
    // D-64.2: nome e cognome separati; full_name (vecchi client) vale come nome completo e lo divide il trigger
    const firstName = String(body.first_name ?? '').trim();
    const lastName = String(body.last_name ?? '').trim();
    const fullName = lastName ? `${firstName} ${lastName}`.trim() : String(body.full_name ?? '').trim();
    const isK9 = body.is_k9 === true;
    // un operatore lavora sempre sui turni (vincolo operator_works); per un admin lo dice il pannello
    const worksShifts = role === 'operator' ? true : body.works_shifts !== false;

    const { data: inv, error: invErr } = await db.auth.admin.inviteUserByEmail(email, {
      redirectTo: redirectFor(role),
      data: { full_name: fullName },
    });
    if (invErr || !inv.user) throw new AppError('VALIDATION', { email: invErr?.message ?? 'invite' });
    const id = inv.user.id;

    const { error: pErr } = await db
      .from('profiles')
      .insert({ id, full_name: fullName, ...(lastName ? { first_name: firstName, last_name: lastName } : {}), email, phone: body.phone ? String(body.phone) : null, system_role: role, works_shifts: worksShifts });
    if (pErr) {
      await db.auth.admin.deleteUser(id); // TC-282: se il profilo fallisce, nessun utente Auth orfano
      throw new AppError('VALIDATION', { profile: pErr.message });
    }
    if (isK9) {
      const { error: cErr } = await db.from('operator_certifications').insert({ profile_id: id, cert_code: 'k9' });
      if (cErr) {
        await db.from('profiles').delete().eq('id', id);
        await db.auth.admin.deleteUser(id);
        throw new AppError('VALIDATION', { is_k9: cErr.message });
      }
    }
    await audit(db, {
      actor_id: actor,
      action: 'user.created',
      entity: 'profiles',
      entity_id: id,
      after: { full_name: fullName, email, system_role: role, works_shifts: worksShifts, is_k9: isK9 },
    });
    return ok({ id });
  }),
);
