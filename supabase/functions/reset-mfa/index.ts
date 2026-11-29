// reset-mfa (07; 09 A-13 Utenti; 15). T-10, TC-284.
// Per un admin che ha perso il telefono dell'autenticatore: cancella i suoi fattori MFA e revoca le sue sessioni; al
// prossimo accesso rifà la configurazione TOTP (M-01b, A-01). Mai su sé stessi (FORBIDDEN). Registro `user.mfa_reset`.
import { AppError, audit, handle, ok, requireAdmin, serviceClient } from '../_shared/admin.ts';

Deno.serve(
  handle(async (req, body) => {
    const db = serviceClient();
    const actor = await requireAdmin(req, db);
    const id = String(body.profile_id ?? '');
    if (id === actor) throw new AppError('FORBIDDEN');
    const { data: p } = await db.from('profiles').select('id').eq('id', id).maybeSingle();
    if (!p) throw new AppError('NOT_FOUND');

    const { data: list, error: lErr } = await db.auth.admin.mfa.listFactors({ userId: id });
    if (lErr) throw lErr;
    for (const f of list.factors) {
      const { error } = await db.auth.admin.mfa.deleteFactor({ id: f.id, userId: id });
      if (error) throw error;
    }
    const { error: sErr } = await db.rpc('revoke_user_sessions', { p_user: id });
    if (sErr) throw sErr;
    await audit(db, {
      actor_id: actor,
      action: 'user.mfa_reset',
      entity: 'profiles',
      entity_id: id,
      after: { factors: list.factors.length },
    });
    return ok({ id, factors: list.factors.length });
  }),
);
