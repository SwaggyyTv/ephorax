-- T-33 SOS (R-85; 07 send_sos, resolve_sos; 11 sos, sos_resolved). TC-117 TC-410 TC-411
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 10:00');
create function tt.sos_of(p_name text) returns uuid language sql stable security definer set search_path = public as
  $$ select id from sos_events where profile_id = tt.uid(p_name) order by created_at desc limit 1 $$;
grant execute on function tt.sos_of(text) to authenticated;

-- ---------- TC-410 [T-33] send_sos ----------
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.sos_sql('2026-11-26 10:00')), 'ok', 'TC-410 [T-33] Luca su s3 manda un SOS');
reset role;
select is((select shift_id from sos_events where id = tt.sos_of('Luca Testa')), tt.s('s3'), 'TC-410 [T-33] collegato al turno corrente');
select is(tt.notifs('sos', 'Giulia Bianchi'), 1, 'TC-410 [T-33] sos a Giulia (TL)');
select is(tt.notifs('sos', 'Massimiliano'), 1, 'TC-410 [T-33] sos agli admin');
select is(tt.notifs('sos', 'Marco Polo'), 0, 'TC-410 [T-33] non agli altri del turno');
select is(tt.audits('sos.sent'), 1, 'TC-410 [T-33] sos.sent nel registro');
-- il TL manda un SOS: solo agli admin
delete from notifications;
select tt.login('Giulia Bianchi');
select is(tt.err('select ' || tt.sos_sql('2026-11-26 10:00', p_nopos => true)), 'ok', 'TC-410 [T-33] Giulia (TL) manda un SOS senza posizione');
reset role;
select is(tt.notifs('sos', 'Massimiliano') + tt.notifs('sos', 'Sara Marini'), 2, 'TC-410 [T-33] solo agli admin');
select is(tt.notifs('sos', 'Giulia Bianchi'), 0, 'TC-410 [T-33] non a sé stessa');
select is((select lat from sos_events where id = tt.sos_of('Giulia Bianchi')), null, 'TC-410 [T-33] senza posizione');
-- dalla coda oltre sos_stale_minutes (10): delayed
select tt.at('2026-11-26 10:30');
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.sos_sql('2026-11-26 10:15', p_now => '2026-11-26 10:30', p_offline => true)), 'ok', 'TC-410 [T-33] SOS dalla coda dopo 15 min');
reset role;
select is((select delayed from sos_events where id = tt.sos_of('Marco Polo')), true, 'TC-410 [T-33] delayed = true');
select is((select device_at from sos_events where id = tt.sos_of('Marco Polo')), tt.utc('2026-11-26 10:15'), 'TC-410 [T-33] device_at = pressione');
-- idempotenza
select tt.set('op', gen_random_uuid()::text);
select tt.login('Marco Polo');
select tt.err('select ' || tt.sos_sql('2026-11-26 10:30', p_op => tt.get('op')::uuid)) as _setup \gset
select tt.err('select ' || tt.sos_sql('2026-11-26 10:30', p_op => tt.get('op')::uuid)) as _setup \gset
reset role;
select is((select count(*)::int from sos_events where client_op_id = tt.get('op')::uuid), 1, 'TC-410 [T-33] stesso client_op_id: un solo SOS');

-- ---------- TC-411 / TC-117 [T-33] resolve_sos ----------
select tt.login('Luca Testa');
select is(tt.err(format('select resolve_sos(p_sos_id => %L)', tt.sos_of('Luca Testa'))), 'FORBIDDEN', 'TC-411 [T-33] Luca sul proprio → FORBIDDEN');
reset role;
select tt.login('Marco Polo');
select is(tt.err(format('select resolve_sos(p_sos_id => %L)', tt.sos_of('Luca Testa'))), 'FORBIDDEN', 'TC-411 [T-33] Marco (non destinatario) → FORBIDDEN');
reset role;
delete from notifications;
select tt.login('Giulia Bianchi');
select is(tt.err(format('select resolve_sos(p_sos_id => %L)', tt.sos_of('Luca Testa'))), 'ok', 'TC-117 [T-33] Giulia gestisce l''SOS di Luca');
reset role;
select is((select resolved_by from sos_events where id = tt.sos_of('Luca Testa')), tt.uid('Giulia Bianchi'), 'TC-117 [T-33] resolved_by = Giulia');
select is(tt.notifs('sos_resolved', 'Luca Testa'), 1, 'TC-117 [T-33] sos_resolved a Luca');
select is(tt.notifs('sos_resolved', 'Massimiliano'), 1, 'TC-117 [T-33] e agli admin');
select is(tt.notifs('sos_resolved', 'Giulia Bianchi'), 0, 'TC-411 [T-33] non a chi l''ha gestito');
select is(tt.audits('sos.resolved'), 1, 'TC-411 [T-33] sos.resolved nel registro');
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select resolve_sos(p_sos_id => %L)', tt.sos_of('Luca Testa'))), 'INVALID_STATE', 'TC-117 [T-33] secondo resolve_sos → INVALID_STATE');
reset role;

select * from finish();
rollback;
