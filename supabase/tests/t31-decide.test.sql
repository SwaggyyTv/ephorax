-- T-31 approvazione delle note (R-75, R-76; D-17; 06 Nota spese; 07 decide_expense_report). TC-46 TC-47 TC-96 TC-391
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 10:00');
create function tt.dec(p_report uuid, p_approve boolean, p_ids uuid[], p_reason text) returns text language sql immutable as
  $$ select format('select decide_expense_report(p_report_id => %L, p_approve => %L, p_approved_expense_ids => %L::uuid[], p_reason => %L)',
     p_report, p_approve, p_ids, p_reason) $$;
grant execute on function tt.dec(uuid, boolean, uuid[], text) to authenticated;
-- la nota di ottobre di Giulia ha Pasti e Taxi: si aggiunge una terza riga
insert into expenses (report_id, profile_id, project_id, category, amount_cents, spent_on, receipt_path, status)
values (tt.report('Giulia Bianchi', '2026-10-01'), tt.uid('Giulia Bianchi'), (select id from projects where code_name = 'VIP-A'), 'parking', 800, '2026-10-28',
  tt.uid('Giulia Bianchi') || '/2026-10/' || gen_random_uuid() || '.jpg', 'sent');

-- ---------- TC-96 [T-31] Sara sulla propria nota → SELF_DECISION ----------
select tt.login('Sara Marini', 'aal2');
select is(tt.err(tt.dec(tt.report('Sara Marini', '2026-10-01'), true, array[tt.exp('Sara Marini', 'fuel')], null)), 'SELF_DECISION', 'TC-96 [T-31] Sara sulla propria → SELF_DECISION');
reset role;

-- ---------- TC-391 [T-31] validazioni ----------
select tt.login('Luca Testa');
select is(tt.err(tt.dec(tt.report('Giulia Bianchi', '2026-10-01'), true, array[tt.exp('Giulia Bianchi', 'meals')], null)), 'FORBIDDEN', 'TC-391 [T-31] operatore → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.dec(tt.report('Giulia Bianchi', '2026-10-01'), true, array[tt.exp('Sara Marini', 'fuel')], null)), 'VALIDATION', 'TC-391 [T-31] id di un''altra nota → VALIDATION');
select is(tt.err(tt.dec(tt.report('Giulia Bianchi', '2026-10-01'), true, array[]::uuid[], null)), 'NOTHING_SELECTED', 'TC-391 [T-31] nessun id → NOTHING_SELECTED');
-- ---------- TC-47 [T-31] rifiuto senza motivo → REASON_REQUIRED ----------
select is(tt.err(tt.dec(tt.report('Giulia Bianchi', '2026-10-01'), false, null, '')), 'REASON_REQUIRED', 'TC-47 [T-31] rifiuto senza motivo → REASON_REQUIRED');
reset role;

-- ---------- TC-46 [T-31] nota con 3 righe, approvate 2 ----------
savepoint sc;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.dec(tt.report('Giulia Bianchi', '2026-10-01'), true, array[tt.exp('Giulia Bianchi', 'meals'), tt.exp('Giulia Bianchi', 'parking')], null)), 'ok',
  'TC-46 [T-31] approva 2 righe su 3');
reset role;
select is((select count(*)::int from expenses where report_id = tt.report('Giulia Bianchi', '2026-10-01') and status = 'approved'), 2, 'TC-46 [T-31] 2 approved');
select is((select status::text from expenses where id = tt.exp('Giulia Bianchi', 'taxi')), 'rejected', 'TC-46 [T-31] Taxi rejected');
select is((select status::text from expense_reports where id = tt.report('Giulia Bianchi', '2026-10-01')), 'approved', 'TC-46 [T-31] nota approved');
select is(tt.notifs('expense_report_decided', 'Giulia Bianchi'), 1, 'TC-391 [T-31] expense_report_decided a Giulia');
select is(tt.audits('expense_report.decided'), 1, 'TC-391 [T-31] expense_report.decided nel registro');
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.dec(tt.report('Giulia Bianchi', '2026-10-01'), true, array[tt.exp('Giulia Bianchi', 'meals')], null)), 'INVALID_STATE', 'TC-391 [T-31] decisione su nota non sent → INVALID_STATE');
reset role;
rollback to savepoint sc;

-- rifiuto con motivo: tutte rejected
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.dec(tt.report('Giulia Bianchi', '2026-10-01'), false, null, 'Scontrini illeggibili')), 'ok', 'TC-391 [T-31] rifiuto con motivo');
reset role;
select is((select count(*)::int from expenses where report_id = tt.report('Giulia Bianchi', '2026-10-01') and status <> 'rejected'), 0, 'TC-391 [T-31] tutte rejected');
select is((select rejection_reason from expense_reports where id = tt.report('Giulia Bianchi', '2026-10-01')), 'Scontrini illeggibili', 'TC-391 [T-31] motivo salvato');

select * from finish();
rollback;
