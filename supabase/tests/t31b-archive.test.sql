-- T-31b archivio delle note approvate (R-78; 04 archive_on_approve; 07 mark_archive_downloaded, storage_status; D-29). TC-397 TC-399
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 10:00');

-- ---------- TC-397 [T-31b] archive_on_approve: una richiesta all'approvazione, nessuna per il sollecito ----------
select tt.set('q0', (select count(*) from net.http_request_queue where url like '%/functions/v1/archive-expense-report%')::text);
update expense_reports set last_nudged_at = app_now() where id = tt.report('Sara Marini', '2026-10-01');
select is((select count(*) from net.http_request_queue where url like '%/functions/v1/archive-expense-report%'), tt.get('q0')::bigint,
  'TC-397 [T-31b] un sollecito (update senza cambio di stato) non chiama archive-expense-report');
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select decide_expense_report(p_report_id => %L, p_approve => true, p_approved_expense_ids => %L::uuid[], p_reason => null)',
  tt.report('Sara Marini', '2026-10-01'), array[tt.exp('Sara Marini', 'fuel')])), 'ok', 'TC-397 [T-31b] nota di Sara approvata');
reset role;
select is((select count(*) from net.http_request_queue where url like '%/functions/v1/archive-expense-report%'), tt.get('q0')::bigint + 1,
  'TC-397 [T-31b] una richiesta pg_net verso archive-expense-report');
select ok(exists(select 1 from net.http_request_queue where url like '%/functions/v1/archive-expense-report%' and headers ? 'x-webhook-secret'),
  'TC-397 [T-31b] con l''header segreto (D-29)');
select ok(exists(select 1 from net.http_request_queue where url like '%/functions/v1/archive-expense-report%'
  and convert_from(body, 'utf8') like '%' || tt.report('Sara Marini', '2026-10-01') || '%'), 'TC-397 [T-31b] con l''id della nota');

-- ---------- TC-438 [T-31b] D-68: anche l'invio chiama archive-expense-report (PDF dell'invio) ----------
select tt.at('2026-11-30 10:00');
select tt.set('q438', (select count(*) from net.http_request_queue where url like '%/functions/v1/archive-expense-report%')::text);
select tt.login('Luca Testa');
select is(tt.err(format('select send_expense_report(p_report_id => %L)', tt.report('Luca Testa', '2026-11-01'))), 'ok', 'TC-438 [T-31b] Luca invia la nota');
reset role;
select is((select count(*) from net.http_request_queue where url like '%/functions/v1/archive-expense-report%'), tt.get('q438')::bigint + 1,
  'TC-438 [T-31b] D-68 una richiesta pg_net all''invio');
select ok(exists(select 1 from net.http_request_queue where url like '%/functions/v1/archive-expense-report%'
  and convert_from(body, 'utf8') like '%' || tt.report('Luca Testa', '2026-11-01') || '%'), 'TC-438 [T-31b] con l''id della nota inviata');
select tt.at('2026-11-26 10:00');

-- ---------- TC-399 [T-31b] mark_archive_downloaded e storage_status solo admin ----------
update expense_reports set archive_status = 'ready', archive_path = '2026-10/' || profile_id || '.pdf' where id = tt.report('Sara Marini', '2026-10-01');
insert into storage_usage (day, receipts_mb, archives_mb, db_mb) values ('2026-11-26', 100, 20, 40);
select tt.login('Luca Testa');
select is(tt.err(format('select mark_archive_downloaded(p_report_ids => %L::uuid[])', array[tt.report('Sara Marini', '2026-10-01')])), 'FORBIDDEN',
  'TC-399 [T-31b] Luca mark_archive_downloaded → FORBIDDEN');
select is(tt.err('select storage_status()'), 'FORBIDDEN', 'TC-399 [T-31b] Luca storage_status → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select mark_archive_downloaded(p_report_ids => %L::uuid[])', array[tt.report('Sara Marini', '2026-10-01')])), 'ok',
  'TC-399 [T-31b] admin segna lo scaricamento');
select ok((tt.call('storage_status()'))->'data' ? 'warn', 'TC-399 [T-31b] admin legge lo stato');
reset role;
select isnt((select archive_downloaded_at from expense_reports where id = tt.report('Sara Marini', '2026-10-01')), null, 'TC-399 [T-31b] archive_downloaded_at');

select * from finish();
rollback;
