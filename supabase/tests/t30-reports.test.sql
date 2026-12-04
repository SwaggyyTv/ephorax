-- T-30 invio e riapertura della nota (R-74, R-75; 06 Nota spese; 07 send_expense_report, reopen_expense_report). TC-97 TC-386
begin;
\ir _tt.psql
select no_plan();

-- ---------- TC-97 [T-30] invio il 26 → REPORT_TOO_EARLY, il 30 passa ----------
select tt.at('2026-11-26 10:00');
select tt.login('Luca Testa');
select is(tt.err(format('select send_expense_report(p_report_id => %L)', tt.report('Luca Testa', '2026-11-01'))), 'REPORT_TOO_EARLY', 'TC-97 [T-30] il 26 → REPORT_TOO_EARLY');
reset role;
select tt.at('2026-11-30 09:00');
select tt.login('Marco Polo');
select is(tt.err(format('select send_expense_report(p_report_id => %L)', tt.report('Luca Testa', '2026-11-01'))), 'FORBIDDEN', 'TC-386 [T-30] nota di un altro → FORBIDDEN');
reset role;
select tt.login('Luca Testa');
select is(tt.err(format('select send_expense_report(p_report_id => %L)', tt.report('Luca Testa', '2026-11-01'))), 'ok', 'TC-97 [T-30] il 30 passa');
reset role;
select is((select status::text from expense_reports where id = tt.report('Luca Testa', '2026-11-01')), 'sent', 'TC-386 [T-30] nota sent');
select is((select count(*)::int from expenses where report_id = tt.report('Luca Testa', '2026-11-01') and status <> 'sent'), 0, 'TC-386 [T-30] righe sent');
select is(tt.notifs('expense_report_sent', 'Massimiliano'), 0, 'TC-386 [T-30] D-68 nessuna notifica agli admin');
select is(tt.audits('expense_report.sent'), 1, 'TC-386 [T-30] expense_report.sent nel registro');

-- nota vuota → REPORT_EMPTY
insert into expense_reports (profile_id, period_month) values (tt.uid('Giulia Bianchi'), '2026-11-01');
select tt.login('Giulia Bianchi');
select is(tt.err(format('select send_expense_report(p_report_id => %L)', tt.report('Giulia Bianchi', '2026-11-01'))), 'REPORT_EMPTY', 'TC-386 [T-30] nota vuota → REPORT_EMPTY');
reset role;

-- reopen
select tt.login('Luca Testa');
select is(tt.err(format('select reopen_expense_report(p_report_id => %L)', tt.report('Luca Testa', '2026-11-01'))), 'INVALID_STATE', 'TC-386 [T-30] reopen di una sent → INVALID_STATE');
reset role;
update expense_reports set status = 'rejected', rejection_reason = 'Manca uno scontrino' where id = tt.report('Luca Testa', '2026-11-01');
update expenses set status = 'rejected' where report_id = tt.report('Luca Testa', '2026-11-01');
select tt.login('Luca Testa');
select is(tt.err(format('select reopen_expense_report(p_report_id => %L)', tt.report('Luca Testa', '2026-11-01'))), 'ok', 'TC-386 [T-30] reopen di una rejected');
reset role;
select is((select status::text from expense_reports where id = tt.report('Luca Testa', '2026-11-01')), 'draft', 'TC-386 [T-30] di nuovo draft');
select is((select count(*)::int from expenses where report_id = tt.report('Luca Testa', '2026-11-01') and status <> 'draft'), 0, 'TC-386 [T-30] righe draft');
select is(tt.audits('expense_report.reopened'), 1, 'TC-386 [T-30] expense_report.reopened nel registro');

select * from finish();
rollback;
