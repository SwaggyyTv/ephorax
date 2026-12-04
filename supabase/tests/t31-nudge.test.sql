-- D-68 (Andrea 04/12/2026): bozze invisibili all'admin e al TL fino all'invio (S3 opzione A); niente solleciti né
-- notifiche sulle spese (S1, 11). TC-48 TC-392 TC-393
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-30 10:00');

-- ---------- TC-48 [T-31] l'admin non vede le bozze; le vede dopo l'invio ----------
select tt.login('Massimiliano', 'aal2');
select is((select count(*)::int from expense_reports where id = tt.report('Luca Testa', '2026-11-01')), 0, 'TC-48 [T-31] D-68 admin: la nota in bozza di Luca non si vede');
select is((select count(*)::int from expenses where profile_id = tt.uid('Luca Testa')), 0, 'TC-48 [T-31] D-68 admin: le righe in bozza non si vedono');
select is((select count(*)::int from expense_reports where id = tt.report('Giulia Bianchi', '2026-10-01')), 1, 'TC-48 [T-31] D-68 admin: la nota inviata di Giulia sì');
select is((select count(*)::int from storage.objects o join expenses x on x.receipt_path = o.name
           where o.bucket_id = 'receipts' and x.profile_id = tt.uid('Luca Testa')), 0, 'TC-48 [T-31] D-68 admin: nessuno scontrino in bozza');
reset role;
select tt.login('Luca Testa');
select is((select count(*)::int from expenses where profile_id = tt.uid('Luca Testa')), 1, 'TC-48 [T-31] D-68 Luca vede la sua bozza');
select is(tt.err(format('select send_expense_report(p_report_id => %L)', tt.report('Luca Testa', '2026-11-01'))), 'ok', 'TC-48 [T-31] Luca invia');
reset role;
select tt.login('Massimiliano', 'aal2');
select is((select count(*)::int from expenses where profile_id = tt.uid('Luca Testa')), 1, 'TC-48 [T-31] D-68 dopo l''invio l''admin vede la riga');
select is((select count(*)::int from expense_reports where id = tt.report('Luca Testa', '2026-11-01')), 1, 'TC-48 [T-31] D-68 e la nota');
reset role;

-- ---------- TC-392 [T-31] il TL del turno non vede la bozza collegata al turno, né nel riepilogo ----------
select tt.set('x392', '00000000-0000-4000-8000-000000000006');
-- la spesa si collega a un turno con un TL che non è chi l'ha fatta
select tt.set('s392', (select a.shift_id::text from shift_assignments a where a.is_team_leader
                       and a.profile_id <> (select profile_id from expenses where id = tt.get('x392')::uuid) limit 1));
update expenses set shift_id = tt.get('s392')::uuid where id = tt.get('x392')::uuid;
select tt.set('tl392', (select a.profile_id::text from shift_assignments a where a.shift_id = tt.get('s392')::uuid and a.is_team_leader
                        and a.profile_id <> (select profile_id from expenses where id = tt.get('x392')::uuid) limit 1));
select isnt(tt.get('tl392'), null, 'TC-392 [T-31] il turno della spesa ha un TL diverso da chi l''ha fatta');
select tt.login_id(tt.get('tl392')::uuid);
select is((select count(*)::int from expenses where id = tt.get('x392')::uuid), 0, 'TC-392 [T-31] D-68 il TL non vede la spesa in bozza');
select is(((tt.call(format('service_summary(p_shift_id => %L)', tt.get('s392'))))->'data'->>'expenses_cents')::int, 0,
  'TC-392 [T-31] D-68 né nel riepilogo del servizio');
reset role;

-- ---------- TC-393 [T-31] niente solleciti e niente notifiche sulle spese ----------
select is((select count(*)::int from pg_proc where proname in ('nudge_expense_report', 'job_expense_reminder')), 0,
  'TC-393 [T-31] D-68 nudge_expense_report e job_expense_reminder non esistono');
select is((select count(*)::int from cron.job where command ilike '%expense%'), 0, 'TC-393 [T-31] D-68 nessun job sulle spese');
select is((select count(*)::int from notifications where kind::text like 'expense%'), 0, 'TC-393 [T-31] D-68 nessuna notifica sulle spese');

select * from finish();
rollback;
