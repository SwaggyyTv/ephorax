// set-user-active (07; 09 A-06 Scheda "Attivo", A-13 Utenti; 15 "Nessuno si chiude fuori da solo"). T-10, TC-115, TC-283.
// profiles.active true/false. Disattivando revoca le sessioni e toglie i token push: la persona perde subito l'accesso.
// Rifiuta su sé stessi e sull'ultimo admin attivo (LAST_ADMIN; il trigger guard_profile_update lo garantisce comunque).
// Registro `user.deactivated` / `user.reactivated`.
import { AppError, audit, handle, ok, pgCode, requireAdmin, serviceClient } from '../_shared/admin.ts';

Deno.serve(
  handle(async (req, body) => {
    const db = serviceClient();
    const actor = await requireAdmin(req, db);
    const id = String(body.profile_id ?? '');
    if (typeof body.active !== 'boolean') throw new AppError('VALIDATION', { active: 'required' });
    const active = body.active;
    const { data: p } = await db.from('profiles').select('id, active').eq('id', id).maybeSingle();
    if (!p) throw new AppError('NOT_FOUND');
    if (id === actor && !active) throw new AppError('LAST_ADMIN');
    if (p.active === active) return ok({ id, active }); // già così: niente registro

    const { error } = await db.from('profiles').update({ active }).eq('id', id);
    if (error) throw new AppError(pgCode(error) ?? 'INVALID_STATE', pgCode(error) ? undefined : { db: error.message });
    if (!active) {
      await db.from('push_tokens').delete().eq('profile_id', id);
      const { error: sErr } = await db.rpc('revoke_user_sessions', { p_user: id });
      if (sErr) throw sErr;
    }
    await audit(db, {
      actor_id: actor,
      action: active ? 'user.reactivated' : 'user.deactivated',
      entity: 'profiles',
      entity_id: id,
      before: { active: !active },
      after: { active },
    });
    return ok({ id, active });
  }),
);
