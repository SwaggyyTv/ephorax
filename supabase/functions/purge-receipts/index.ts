// purge-receipts (07; 05 R-78; 09 A-10 "Ho salvato l'archivio, libera lo spazio"). T-31b, TC-107, TC-107b, TC-108.
// Admin con aal2, `{ month: 'YYYY-MM-01' }`. Solo note `approved` con il PDF pronto: se una di queste non è stata
// scaricata (archive_downloaded_at) o copiata dal backup notturno (archive_backed_up_at) → INVALID_STATE e nessun file
// cancellato. Altrimenti cancella le foto di `receipts` e poi il PDF da `archives`, segna receipt_deleted_at sulle spese e
// archive_status = 'purged', scrive expense.archive_purged nel registro. Ritorna { reports, files, freed_mb }.
import { AppError, audit, handle, ok, requireAdmin, serviceClient } from '../_shared/admin.ts';

interface Rep {
  id: string;
  profile_id: string;
  archive_path: string | null;
  archive_downloaded_at: string | null;
  archive_backed_up_at: string | null;
}

Deno.serve(
  handle(async (req, body) => {
    const db = serviceClient();
    const actor = await requireAdmin(req, db);
    const month = body.month;
    if (typeof month !== 'string' || !/^\d{4}-\d{2}-01$/.test(month)) throw new AppError('VALIDATION');
    const ym = month.slice(0, 7);
    const { data, error } = await db
      .from('expense_reports')
      .select('id, profile_id, archive_path, archive_downloaded_at, archive_backed_up_at')
      .eq('period_month', month)
      .eq('status', 'approved')
      .eq('archive_status', 'ready');
    if (error) throw new Error(error.message);
    const reps = data as Rep[];
    if (!reps.length || reps.some((r) => !r.archive_downloaded_at || !r.archive_backed_up_at)) throw new AppError('INVALID_STATE');

    let files = 0;
    let bytes = 0;
    const now = new Date().toISOString();
    for (const r of reps) {
      const { data: ex, error: e1 } = await db.from('expenses').select('id, receipt_path').eq('report_id', r.id).is('receipt_deleted_at', null);
      if (e1) throw new Error(e1.message);
      const paths = (ex as { id: string; receipt_path: string }[]).map((x) => x.receipt_path);
      // dimensioni prima di cancellare (per freed_mb)
      const listed = await db.storage.from('receipts').list(`${r.profile_id}/${ym}`, { limit: 1000 });
      const size = new Map((listed.data ?? []).map((o) => [`${r.profile_id}/${ym}/${o.name}`, Number((o.metadata as { size?: number } | null)?.size ?? 0)]));
      if (paths.length) {
        const rm = await db.storage.from('receipts').remove(paths);
        if (rm.error) throw new Error(rm.error.message);
        for (const o of rm.data ?? []) {
          files += 1;
          bytes += size.get(o.name) ?? 0;
        }
      }
      if (r.archive_path) {
        const arc = await db.storage.from('archives').list(ym, { limit: 1000 });
        const pdfSize = Number((arc.data ?? []).find((o) => `${ym}/${o.name}` === r.archive_path)?.metadata?.size ?? 0);
        const rm = await db.storage.from('archives').remove([r.archive_path]);
        if (rm.error) throw new Error(rm.error.message);
        if (rm.data?.length) {
          files += rm.data.length;
          bytes += pdfSize;
        }
      }
      const u1 = await db.from('expenses').update({ receipt_deleted_at: now }).eq('report_id', r.id);
      if (u1.error) throw new Error(u1.error.message);
      const u2 = await db.from('expense_reports').update({ archive_status: 'purged' }).eq('id', r.id);
      if (u2.error) throw new Error(u2.error.message);
    }
    const freed = Math.round((bytes / 1048576) * 10) / 10;
    await audit(db, {
      actor_id: actor,
      action: 'expense.archive_purged',
      entity: 'expense_reports',
      entity_id: ym,
      after: { month: ym, reports: reps.length, files, freed_mb: freed },
    });
    return ok({ reports: reps.length, files, freed_mb: freed });
  }),
);
