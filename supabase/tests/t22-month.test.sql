-- T-22 chiusura e riapertura del mese (R-41, R-42; 07 close_month, reopen_month; regola 8b). TC-359
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 07:40');
-- un turno di ottobre di Luca senza timbrature aperte
insert into shifts (project_id, starts_at, ends_at, service_status) values ((select id from projects where code_name = 'VIP-B'), tt.utc('2026-10-30 08:00'), tt.utc('2026-10-30 12:00'), 'closed');
insert into shift_assignments (shift_id, profile_id, is_team_leader) values (tt.shift('VIP-B', '2026-10-30'), tt.uid('Luca Testa'), true);
insert into time_entries (client_op_id, shift_id, profile_id, clock_in_at, clock_out_at, out_of_zone)
  values (gen_random_uuid(), tt.shift('VIP-B', '2026-10-30'), tt.uid('Luca Testa'), tt.utc('2026-10-30 08:00'), tt.utc('2026-10-30 12:00'), true);

select tt.login('Luca Testa');
select is(tt.err($$ select close_month(p_month => '2026-10-01') $$), 'FORBIDDEN', 'TC-359 [T-22] operatore → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.err($$ select close_month(p_month => '2026-10-01') $$), 'ok', 'TC-359 [T-22] admin chiude ottobre');
reset role;
select is(tt.audits('month.closed'), 1, 'TC-359 [T-22] month.closed nel registro');

-- con ottobre chiuso
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(jsonb_set(tt.draft_of(tt.shift('VIP-B', '2026-10-30')), '{notes}', '"x"'), true)), 'MONTH_CLOSED', 'TC-359 [T-22] save_shift in ottobre → MONTH_CLOSED');
select is(tt.err(format('select resolve_out_of_zone(p_time_entry_id => %L, p_mode => %L, p_arrival_at => null)', tt.entry(tt.shift('VIP-B', '2026-10-30'), 'Luca Testa'), 'confirmed_on_site')),
  'MONTH_CLOSED', 'TC-359 [T-22] resolve_out_of_zone in ottobre → MONTH_CLOSED');
reset role;
-- punch_in dalla coda con device_at in ottobre: { ok: false, MONTH_CLOSED } e notifica agli admin
insert into shifts (project_id, starts_at, ends_at) values ((select id from projects where code_name = 'VIP-B'), tt.utc('2026-10-31 20:00'), tt.utc('2026-11-01 02:00'));
insert into shift_assignments (shift_id, profile_id, is_team_leader) values (tt.shift('VIP-B', '2026-10-31'), tt.uid('Davide Ricci'), true);
select tt.at('2026-11-01 01:00');
select tt.login('Davide Ricci');
select is((tt.call(format('punch_in(p_client_op_id => gen_random_uuid(), p_shift_id => %L, p_device_at => %L, p_device_now => %L, p_lat => %s, p_lng => %s, p_accuracy_m => 10, p_confirm_out_of_zone => true, p_mocked => false, p_offline => true)',
  tt.shift('VIP-B', '2026-10-31'), tt.utc('2026-10-31 20:00'), tt.utc('2026-11-01 01:00'), tt.lat(tt.shift('VIP-B', '2026-10-31')), tt.lng(tt.shift('VIP-B', '2026-10-31')))))->>'error',
  'MONTH_CLOSED', 'TC-359 [T-22] punch_in dalla coda nel mese chiuso → { ok: false, MONTH_CLOSED }');
reset role;
select is(tt.notifs('punch_rejected', 'Massimiliano'), 1, 'TC-359 [T-22] notifica agli admin');

-- riapertura
select tt.login('Massimiliano', 'aal2');
select is(tt.err($$ select reopen_month(p_month => '2026-10-01', p_reason => '') $$), 'REASON_REQUIRED', 'TC-359 [T-22] riapertura senza motivo → REASON_REQUIRED');
select is(tt.err($$ select reopen_month(p_month => '2026-10-01', p_reason => 'Correzione ore di Luca') $$), 'ok', 'TC-359 [T-22] riapertura con motivo');
reset role;
select is(tt.audits('month.reopened'), 1, 'TC-359 [T-22] month.reopened nel registro');
select is((select reopen_reason from month_closures where month = '2026-10-01'), 'Correzione ore di Luca', 'TC-359 [T-22] motivo salvato');
select tt.login('Massimiliano', 'aal2');
select is(tt.err($$ select close_month(p_month => '2026-10-01') $$), 'ok', 'TC-359 [T-22] richiusura');
reset role;
select is((select count(*)::int from month_closures where month = '2026-10-01'), 1, 'TC-359 [T-22] stessa riga aggiornata');
select is((select reopened_at from month_closures where month = '2026-10-01'), null, 'TC-359 [T-22] riga di nuovo chiusa');

select * from finish();
rollback;
