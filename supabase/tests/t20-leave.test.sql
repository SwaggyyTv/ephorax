-- T-20 ferie (R-50, R-51, R-52; D-16, D-17; 07 request_leave, cancel_leave, decide_leave, revoke_leave).
-- TC-111 TC-347 TC-348 TC-349. Seed: Davide approvate 25/11, Luca in attesa 3-4/12, Sara in attesa 14-18/12.
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 07:40');
create function tt.rl(p_from text, p_to text, p_note text default null) returns text language sql immutable as
  $$ select format('select request_leave(p_start => %L::date, p_end => %L::date, p_note => %L)', p_from, p_to, p_note) $$;
grant execute on function tt.rl(text, text, text) to authenticated;

-- ---------- TC-347 [T-20] request_leave ----------
select tt.login('Luca Testa');
select is(tt.err(tt.rl('2026-12-10', '2026-12-09')), 'VALIDATION', 'TC-347 [T-20] al < dal → VALIDATION');
select is(tt.err(tt.rl('2026-11-25', '2026-11-27')), 'VALIDATION', 'TC-347 [T-20] dal nel passato → VALIDATION');
select is(tt.err(tt.rl('2026-12-04', '2026-12-05')), 'VALIDATION', 'TC-347 [T-20] sovrapposta alla sua in attesa → VALIDATION');
select is(tt.err(tt.rl('2026-12-20', '2026-12-21', repeat('a', 301))), 'VALIDATION', 'TC-347 [T-20] nota di 301 caratteri → VALIDATION');
select is(tt.err(tt.rl('2026-12-20', '2026-12-21', 'Matrimonio')), 'ok', 'TC-347 [T-20] richiesta valida');
reset role;
select is((select status::text from leave_requests where profile_id = tt.uid('Luca Testa') and start_date = '2026-12-20'), 'pending', 'TC-347 [T-20] pending');
select is(tt.notifs('leave_requested', 'Massimiliano'), 1, 'TC-347 [T-20] leave_requested agli admin');
select is(tt.audits('leave.requested'), 1, 'TC-347 [T-20] leave.requested nel registro');
update profiles set works_shifts = false where legal_name = 'Massimiliano';
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.rl('2026-12-20', '2026-12-21')), 'FORBIDDEN', 'TC-347 [T-20] admin senza works_shifts → FORBIDDEN');
reset role;
update profiles set works_shifts = true where legal_name = 'Massimiliano';

-- ---------- TC-348 [T-20] cancel_leave e decide_leave ----------
select tt.set('l', (select id from leave_requests where profile_id = tt.uid('Luca Testa') and start_date = '2026-12-20')::text);
select tt.login('Marco Polo');
select is(tt.err(format('select cancel_leave(p_leave_id => %L)', tt.get('l'))), 'FORBIDDEN', 'TC-348 [T-20] Marco annulla quella di Luca → FORBIDDEN');
reset role;
select tt.login('Luca Testa');
select is(tt.err(format('select cancel_leave(p_leave_id => %L)', tt.get('l'))), 'ok', 'TC-348 [T-20] Luca annulla la sua');
reset role;
select is((select status::text from leave_requests where id = tt.get('l')::uuid), 'cancelled', 'TC-348 [T-20] cancelled, la riga resta');
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select decide_leave(p_leave_id => %L, p_approve => true)', tt.get('l'))), 'INVALID_STATE', 'TC-348 [T-20] decidere una annullata → INVALID_STATE');
reset role;
select tt.login('Sara Marini', 'aal2');
select is(tt.err(format('select decide_leave(p_leave_id => %L, p_approve => true)', tt.leave('Sara Marini'))), 'SELF_DECISION', 'TC-348 [T-20] Sara sulla propria → SELF_DECISION');
reset role;
select tt.login('Luca Testa');
select is(tt.err(format('select decide_leave(p_leave_id => %L, p_approve => true)', tt.leave('Sara Marini'))), 'FORBIDDEN', 'TC-348 [T-20] operatore decide → FORBIDDEN');
reset role;
-- Sara unica admin attiva: può decidere la propria, con self_decision nel registro (D-17)
savepoint sc;
update profiles set active = false where legal_name = 'Massimiliano';
select tt.login('Sara Marini', 'aal2');
select is(tt.err(format('select decide_leave(p_leave_id => %L, p_approve => true)', tt.leave('Sara Marini'))), 'ok', 'TC-348 [T-20] unica admin attiva decide la propria');
reset role;
select ok((select count(*)::int from audit_log where action = 'leave.decided' and (after ? 'self_decision' or reason ilike '%self_decision%')) = 1,
  'TC-348 [T-20] self_decision nel registro');
rollback to savepoint sc;

-- ---------- TC-111 / TC-349 [T-20] ferie di Luca 3-4/12 approvate, avviso leave, revoca ----------
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select decide_leave(p_leave_id => %L, p_approve => true)', tt.leave('Luca Testa'))), 'ok', 'TC-349 [T-20] approvate le ferie di Luca 3-4/12');
reset role;
select is(tt.notifs('leave_decided', 'Luca Testa'), 1, 'TC-348 [T-20] leave_decided all''interessato');
select tt.login('Massimiliano', 'aal2');
select ok(exists(select 1 from jsonb_array_elements((tt.call(format('check_conflicts(p_draft => %L::jsonb)',
  tt.draft('VIP-A', '2026-12-03 08:00', '2026-12-03 16:00', array['Luca Testa']))))->'data'->'warnings') w where w->>'code' = 'leave'),
  'TC-349 [T-20] turno di Luca il 3/12: avviso leave');
select is(tt.err(format('select revoke_leave(p_leave_id => %L, p_reason => %L)', tt.leave('Luca Testa'), '')), 'REASON_REQUIRED', 'TC-111 [T-20] revoke_leave senza motivo → REASON_REQUIRED');
select is(tt.err(format('select revoke_leave(p_leave_id => %L, p_reason => %L)', tt.leave('Luca Testa'), 'Servizio straordinario')), 'ok', 'TC-111 [T-20] revoke_leave con motivo');
reset role;
select is((select status::text from leave_requests where id = tt.leave('Luca Testa')), 'cancelled', 'TC-111 [T-20] cancelled');
select is((select cancel_reason from leave_requests where id = tt.leave('Luca Testa')), 'Servizio straordinario', 'TC-111 [T-20] cancel_reason');
select is(tt.notifs('leave_revoked', 'Luca Testa'), 1, 'TC-111 [T-20] leave_revoked a Luca');
select is(tt.audits('leave.revoked'), 1, 'TC-111 [T-20] leave.revoked nel registro');
select tt.login('Massimiliano', 'aal2');
select ok(not exists(select 1 from jsonb_array_elements((tt.call(format('check_conflicts(p_draft => %L::jsonb)',
  tt.draft('VIP-A', '2026-12-03 08:00', '2026-12-03 16:00', array['Luca Testa']))))->'data'->'warnings') w where w->>'code' = 'leave'),
  'TC-349 [T-20] dopo la revoca l''avviso leave sparisce');
select is(tt.err(format('select revoke_leave(p_leave_id => %L, p_reason => %L)', tt.leave('Davide Ricci'), 'Motivo valido')), 'INVALID_STATE',
  'TC-111 [T-20] ferie di Davide del 25/11 già finite → INVALID_STATE');
reset role;

select * from finish();
rollback;
