-- T-31 solleciti (R-77; 11 expense_nudge, expense_reminder; 07 nudge_expense_report, job_expense_reminder). TC-48 TC-392 TC-393
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-30 10:00');
-- una nota di novembre in bozza senza righe (Giulia): non deve ricevere solleciti
insert into expense_reports (profile_id, period_month) values (tt.uid('Giulia Bianchi'), '2026-11-01');

-- ---------- TC-392 [T-31] sollecito singolo ----------
select tt.login('Luca Testa');
select is(tt.err(format('select nudge_expense_report(p_report_id => %L, p_all => false)', tt.report('Luca Testa', '2026-11-01'))), 'FORBIDDEN', 'TC-392 [T-31] operatore → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select nudge_expense_report(p_report_id => %L, p_all => false)', tt.report('Luca Testa', '2026-11-01'))), 'ok', 'TC-392 [T-31] Massimiliano sollecita Luca');
reset role;
select is(tt.notifs('expense_nudge', 'Luca Testa'), 1, 'TC-392 [T-31] expense_nudge a Luca');
select isnt((select last_nudged_at from expense_reports where id = tt.report('Luca Testa', '2026-11-01')), null, 'TC-392 [T-31] last_nudged_at');
select is(tt.audits('expense.nudge'), 1, 'TC-392 [T-31] expense.nudge nel registro');

-- ---------- TC-48 [T-31] p_all solo a chi ha una bozza con righe ----------
delete from notifications;
select tt.login('Massimiliano', 'aal2');
select is(((tt.call('nudge_expense_report(p_report_id => null, p_all => true)'))->'data'->>'nudged_count')::int, 3, 'TC-48 [T-31] nudged_count = 3 (Luca, Marco, Davide)');
reset role;
select is(tt.notifs('expense_nudge', 'Marco Polo') + tt.notifs('expense_nudge', 'Davide Ricci') + tt.notifs('expense_nudge', 'Luca Testa'), 3, 'TC-48 [T-31] a Luca, Marco, Davide');
select is(tt.notifs('expense_nudge', 'Giulia Bianchi'), 0, 'TC-48 [T-31] non a Giulia (bozza senza righe)');
select is(tt.notifs('expense_nudge', 'Sara Marini'), 0, 'TC-48 [T-31] non a Sara (nessuna bozza)');

-- ---------- TC-393 [T-31] job_expense_reminder l'1, 2, 3 alle 09, una volta al giorno ----------
delete from notifications;
select tt.at('2026-12-01 09:00'); select job_expense_reminder(); select job_expense_reminder();
select tt.at('2026-12-01 10:00'); select job_expense_reminder();
select is(tt.notifs('expense_reminder', 'Luca Testa'), 1, 'TC-393 [T-31] l''1 alle 09: una volta');
select tt.at('2026-12-02 09:00'); select job_expense_reminder();
select tt.at('2026-12-03 09:00'); select job_expense_reminder();
select is(tt.notifs('expense_reminder', 'Luca Testa'), 3, 'TC-393 [T-31] il 2 e il 3');
select tt.at('2026-12-04 09:00'); select job_expense_reminder();
select is(tt.notifs('expense_reminder', 'Luca Testa'), 3, 'TC-393 [T-31] niente il 4');
select is(tt.notifs('expense_reminder', 'Giulia Bianchi'), 0, 'TC-393 [T-31] niente a chi ha una bozza vuota');

select * from finish();
rollback;
