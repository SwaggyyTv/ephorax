-- T-22 correzione delle timbrature (R-40, R-32b; D-17; 07 correct_time_entry). TC-357 TC-358
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 12:00');
create function tt.ce(p_entry uuid, p_in text, p_out text, p_clear boolean, p_reason text) returns text language sql stable as $$
  select format('select correct_time_entry(p_time_entry_id => %L, p_clock_in_at => %L, p_clock_out_at => %s, p_clear_out_of_zone => %L, p_reason => %L)',
    p_entry, tt.utc(p_in), case when p_out is null then 'null' else quote_literal(tt.utc(p_out)) end, p_clear, p_reason) $$;
grant execute on function tt.ce(uuid, text, text, boolean, text) to authenticated;
create function tt.lt6() returns uuid language sql stable as $$ select tt.entry(tt.s('s6'), 'Luca Testa') $$;
grant execute on function tt.lt6() to authenticated;

select tt.login('Luca Testa');
select is(tt.err(tt.ce(tt.lt6(), '2026-11-23 05:30', '2026-11-23 19:00', false, 'Motivo valido')), 'FORBIDDEN', 'TC-357 [T-22] operatore → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.ce(tt.lt6(), '2026-11-23 05:30', '2026-11-23 19:00', false, 'abc')), 'REASON_REQUIRED', 'TC-357 [T-22] motivo di 3 caratteri → REASON_REQUIRED');
select is(tt.err(tt.ce(tt.lt6(), '2026-11-23 05:30', '2026-11-26 13:00', false, 'Motivo valido')), 'FUTURE_TIME', 'TC-357 [T-22] orario futuro → FUTURE_TIME');
select is(tt.err(tt.ce(tt.lt6(), '2026-11-23 05:30', null, false, 'Motivo valido')), 'VALIDATION', 'TC-357 [T-22] svuotare l''uscita di s6 → VALIDATION');
select is(tt.err(tt.ce(tt.lt6(), '2026-11-23 05:30', '2026-11-25 08:00', false, 'Motivo valido')), 'VALIDATION', 'TC-357 [T-22] sovrapposta a un''altra timbratura → VALIDATION');
select is(tt.err(tt.ce(tt.lt6(), '2026-11-23 13:10', '2026-11-23 19:00', false, 'Motivo valido')), 'VALIDATION', 'TC-357 [T-22] pausa fuori dalla timbratura → VALIDATION');
select ok(tt.detail(tt.ce(tt.lt6(), '2026-11-23 13:10', '2026-11-23 19:00', false, 'Motivo valido')) is not null, 'TC-357 [T-22] detail con l''elenco delle pause');
select is(tt.err(tt.ce(tt.lt6(), '2026-11-23 05:30', '2026-11-23 19:00', true, 'Arrivato in orario')), 'ok', 'TC-357 [T-22] correzione con flag tolto');
reset role;
select is((select oz_resolution::text from time_entries where id = tt.lt6()), 'admin_corrected', 'TC-357 [T-22] oz_resolution = admin_corrected');
select is((select corrected from time_entries where id = tt.lt6()), true, 'TC-357 [T-22] corrected = true');
select is((select clock_in_at from time_entries where id = tt.lt6()), tt.utc('2026-11-23 05:30'), 'TC-357 [T-22] nuovo orario');
select is((select count(*)::int from audit_log where action = 'time_entry.corrected' and before is not null and after is not null and reason = 'Arrivato in orario'), 1,
  'TC-357 [T-22] time_entry.corrected con before/after e motivo');

-- D-17: Sara sulla propria con Massimiliano attivo → SELF_DECISION (Sara lavora su s5)
insert into time_entries (client_op_id, shift_id, profile_id, clock_in_at, clock_out_at)
  values (gen_random_uuid(), tt.s('s7'), tt.uid('Sara Marini'), tt.utc('2026-11-25 22:00'), tt.utc('2026-11-26 06:00'));
select tt.login('Sara Marini', 'aal2');
select is(tt.err(tt.ce(tt.entry(tt.s('s7'), 'Sara Marini'), '2026-11-25 22:05', '2026-11-26 06:00', false, 'Motivo valido')), 'SELF_DECISION',
  'TC-357 [T-22] Sara sulla propria con un altro admin attivo → SELF_DECISION');
reset role;

-- ---------- TC-358 [T-22] la correzione che chiude l'ultima timbratura chiude il servizio (R-32b) ----------
update time_entries set clock_out_at = tt.utc('2026-11-26 11:00'), closed_by = 'team_leader'
  where shift_id = tt.s('s3') and profile_id in (tt.uid('Giulia Bianchi'), tt.uid('Marco Polo'));
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.ce(tt.entry(tt.s('s3'), 'Luca Testa'), '2026-11-26 07:31', '2026-11-26 11:30', false, 'Uscita dimenticata')), 'ok',
  'TC-358 [T-22] admin chiude l''ultima timbratura di s3');
reset role;
select is((select service_status::text from shifts where id = tt.s('s3')), 'closed', 'TC-358 [T-22] servizio closed nella stessa transazione');

select * from finish();
rollback;
