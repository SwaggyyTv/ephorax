-- T-17 coda offline lato server (R-21, R-26; 07 regole 3b e 8b; 12 Coda locale).
-- TC-25 TC-26 TC-90 TC-91 TC-92 TC-116 TC-323 TC-324
begin;
\ir _tt.psql
select no_plan();
select tt.close_open_s3();
select tt.at('2026-11-27 07:00');
-- Giulia apre s4
select tt.login('Giulia Bianchi');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:00')), 'ok', 'preparazione: Giulia apre s4');
reset role;

-- ---------- TC-116 [T-17] rifiuto dalla coda → { ok: false }, client_ops, registro, punch_rejected ----------
-- Luca preme Inizia turno offline alle 07:00; poi un admin lo toglie da s4; la sua entrata arriva alle 07:20
delete from shift_assignments where shift_id = tt.s('s4') and profile_id = tt.uid('Luca Testa');
select tt.at('2026-11-27 07:20');
select tt.set('op116', gen_random_uuid()::text);
select tt.login('Luca Testa');
select tt.set('r116', tt.call(tt.punch_sql('s4', 0, '2026-11-27 07:00', p_offline => true, p_op => tt.get('op116')::uuid, p_now => '2026-11-27 07:20'))::text);
reset role;
select is((tt.get('r116')::jsonb)->>'ok', 'false', 'TC-116 [T-17] risposta { ok: false }');
select isnt((tt.get('r116')::jsonb)->>'error', null, 'TC-116 [T-17] con il codice di errore');
select is((select count(*)::int from client_ops where client_op_id = tt.get('op116')::uuid), 1, 'TC-116 [T-17] riga in client_ops');
select is(tt.audits('punch.rejected'), 1, 'TC-116 [T-17] punch.rejected nel registro');
select is(tt.notifs('punch_rejected', 'Giulia Bianchi'), 1, 'TC-116 [T-17] punch_rejected al TL');
select is(tt.notifs('punch_rejected', 'Massimiliano'), 1, 'TC-116 [T-17] punch_rejected agli admin');
select tt.login('Luca Testa');
select is(tt.call(tt.punch_sql('s4', 0, '2026-11-27 07:00', p_offline => true, p_op => tt.get('op116')::uuid, p_now => '2026-11-27 07:20')),
  tt.get('r116')::jsonb, 'TC-116 [T-17] la stessa chiamata ripetuta dà la stessa risposta');
reset role;
select is(tt.audits('punch.rejected'), 1, 'TC-116 [T-17] nessun secondo rifiuto nel registro');
insert into shift_assignments (shift_id, profile_id) values (tt.s('s4'), tt.uid('Luca Testa'));

-- ---------- TC-25 [T-17] stesso client_op_id due volte → una riga, stesso risultato ----------
select tt.set('op25', gen_random_uuid()::text);
select tt.login('Luca Testa');
select tt.set('r25', tt.call(tt.punch_sql('s4', 0, '2026-11-27 07:20', p_op => tt.get('op25')::uuid))::text);
select is(tt.call(tt.punch_sql('s4', 0, '2026-11-27 07:20', p_op => tt.get('op25')::uuid)), tt.get('r25')::jsonb,
  'TC-25 [T-17] seconda chiamata: stessa risposta');
reset role;
select is((tt.get('r25')::jsonb)->>'ok', 'true', 'TC-25 [T-17] prima chiamata riuscita');
select is((select count(*)::int from time_entries where client_op_id = tt.get('op25')::uuid), 1, 'TC-25 [T-17] una sola timbratura');

-- ---------- TC-26 [T-17] device_now 10 min avanti → clock_skew_flag, notifica admin ----------
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:30', p_now => '2026-11-27 07:30')), 'ok', 'TC-26 [T-17] Marco timbra con orologio 10 min avanti');
reset role;
select is((select clock_skew_flag from time_entries where id = tt.entry(tt.s('s4'), 'Marco Polo')), true, 'TC-26 [T-17] clock_skew_flag = true');
select is((select clock_in_at from time_entries where id = tt.entry(tt.s('s4'), 'Marco Polo')), tt.utc('2026-11-27 07:20'),
  'TC-26 [T-17] entrata corretta dello scarto (07:30 − 10 min)');
select is(tt.notifs('clock_skew', 'Sara Marini'), 1, 'TC-26 [T-17] clock_skew a Sara');
select is(tt.notifs('clock_skew', 'Massimiliano'), 1, 'TC-26 [T-17] clock_skew a Massimiliano');

-- ---------- TC-90 / TC-91 [T-17] entrata, pausa, fine pausa in coda con p_shift_id ----------
-- Sara su s5 (ven 18:00, TL Sara): tutto offline, inviato alle 21:00
select tt.at('2026-11-27 21:00');
select tt.set('op91', gen_random_uuid()::text);
select tt.login('Sara Marini');
select is((tt.call(tt.punch_sql('s5', 0, '2026-11-27 18:00', p_offline => true, p_now => '2026-11-27 21:00')))->>'ok', 'true', 'TC-90 [T-17] entrata dalla coda');
select is((tt.call(tt.op_sql('start_break', 's5', '2026-11-27 19:00', p_offline => true, p_now => '2026-11-27 21:00')))->>'ok', 'true', 'TC-90 [T-17] pausa dalla coda');
select tt.set('r91', tt.call(tt.op_sql('end_break', 's5', '2026-11-27 19:20', p_offline => true, p_op => tt.get('op91')::uuid, p_now => '2026-11-27 21:00'))::text);
select is((tt.get('r91')::jsonb)->>'ok', 'true', 'TC-90 [T-17] fine pausa dalla coda');
select is(tt.call(tt.op_sql('end_break', 's5', '2026-11-27 19:20', p_offline => true, p_op => tt.get('op91')::uuid, p_now => '2026-11-27 21:00')),
  tt.get('r91')::jsonb, 'TC-91 [T-17] end_break ripetuta → stessa risposta, nessun errore');
reset role;
select is((select clock_in_at from time_entries where id = tt.entry(tt.s('s5'), 'Sara Marini')), tt.utc('2026-11-27 18:00'), 'TC-90 [T-17] entrata a device_at');
select results_eq($$ select started_at, ended_at from breaks where time_entry_id = tt.entry(tt.s('s5'), 'Sara Marini') $$,
  $$ values (tt.utc('2026-11-27 19:00'), tt.utc('2026-11-27 19:20')) $$, 'TC-90 [T-17] pausa 19:00–19:20 sulla timbratura giusta');
select is((select created_offline from time_entries where id = tt.entry(tt.s('s5'), 'Sara Marini')), true, 'TC-90 [T-17] created_offline');

-- ---------- TC-92 [T-17] online con device_at 1 h prima → ora del server ----------
select tt.login('Davide Ricci');
select is(tt.err('select ' || tt.punch_sql('s5', 0, '2026-11-27 20:00', p_now => '2026-11-27 21:00')), 'ok', 'TC-92 [T-17] Davide online con device_at 1 h prima');
reset role;
select is((select clock_in_at from time_entries where id = tt.entry(tt.s('s5'), 'Davide Ricci')), tt.utc('2026-11-27 21:00'),
  'TC-92 [T-17] entrata = app_now(), non device_at');

-- ---------- TC-323 [T-17] limiti della coda ----------
-- fine pausa prima dell'inizio pausa (fuori ordine) dalla coda → { ok: false, INVALID_STATE }
select tt.login('Davide Ricci');
select is((tt.call(tt.op_sql('end_break', 's5', '2026-11-27 21:00', p_offline => true)))->>'error', 'INVALID_STATE',
  'TC-323 [T-17] end_break senza pausa dalla coda → { ok: false, INVALID_STATE }');
reset role;
-- preparazione: Davide esce da s5 prima di s7 (una sola timbratura aperta per persona, R-20; D-49)
update time_entries set clock_out_at = tt.utc('2026-11-28 04:00') where id = tt.entry(tt.s('s5'), 'Davide Ricci');
-- azione di 25 h fa: accettata con clock_skew_flag e notifica admin (max_offline_age_hours = 24)
select tt.at('2026-11-28 22:30');
select tt.login('Massimiliano');
select is((tt.call(tt.punch_sql('s7', 0, '2026-11-28 22:00', p_offline => true, p_now => '2026-11-28 22:30')))->>'ok', 'true', 'preparazione: Massimiliano apre s7');
reset role;
-- Davide su s7: entrata premuta sab 22:05, arrivata dom 23:10 (oltre 25 h)
select tt.at('2026-11-29 23:10');
select tt.login('Davide Ricci');
select is((tt.call(tt.punch_sql('s7', 0, '2026-11-28 22:05', p_offline => true, p_now => '2026-11-29 23:10')))->>'ok', 'true',
  'TC-323 [T-17] azione di 25 h fa accettata');
reset role;
select is((select clock_skew_flag from time_entries where id = tt.entry(tt.s('s7'), 'Davide Ricci')), true, 'TC-323 [T-17] vecchia: clock_skew_flag');
-- entrata offline prima che il TL apra: SERVICE_NOT_OPEN sollevato (si ritenta); dopo l'apertura vale da service_opened_at
-- preparazione: Davide esce da s7 (una sola timbratura aperta per persona, R-20)
update time_entries set clock_out_at = tt.utc('2026-11-29 05:00') where id = tt.entry(tt.s('s7'), 'Davide Ricci');
insert into shift_assignments (shift_id, profile_id) values (tt.s('s4'), tt.uid('Davide Ricci'));
update shifts set service_status = 'not_open', service_opened_at = null where id = tt.s('s4');
delete from time_entries where shift_id = tt.s('s4');
select tt.at('2026-11-27 07:10');
select tt.set('op323', gen_random_uuid()::text);
select tt.login('Davide Ricci');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:05', p_offline => true, p_op => tt.get('op323')::uuid, p_now => '2026-11-27 07:10')),
  'SERVICE_NOT_OPEN', 'TC-323 [T-17] servizio non aperto dalla coda: errore sollevato, si ritenta');
reset role;
select tt.at('2026-11-27 07:15');
select tt.login('Giulia Bianchi');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:15')), 'ok', 'TC-323 [T-17] Giulia apre s4 alle 07:15');
reset role;
select tt.at('2026-11-27 07:20');
select tt.login('Davide Ricci');
select is((tt.call(tt.punch_sql('s4', 0, '2026-11-27 07:05', p_offline => true, p_op => tt.get('op323')::uuid, p_now => '2026-11-27 07:20')))->>'ok', 'true',
  'TC-323 [T-17] ritentata dopo l''apertura: accettata');
reset role;
select is((select clock_in_at from time_entries where id = tt.entry(tt.s('s4'), 'Davide Ricci')),
  (select service_opened_at from shifts where id = tt.s('s4')), 'TC-323 [T-17] entrata = service_opened_at (R-21)');
select is((select corrected from time_entries where id = tt.entry(tt.s('s4'), 'Davide Ricci')), true, 'TC-323 [T-17] corrected = true');

-- ---------- TC-324 [T-17] idempotenza di start_break, request_end, send_sos, add_expense ----------
select tt.set('b', gen_random_uuid()::text);
select tt.set('e', gen_random_uuid()::text);
select tt.set('s', gen_random_uuid()::text);
select tt.set('x', gen_random_uuid()::text);
select tt.set('xid', gen_random_uuid()::text);
select tt.set('xsql', tt.expense_sql('Davide Ricci', '2026-11-27 07:25', p_op => tt.get('x')::uuid, p_id => tt.get('xid')::uuid));
select tt.login('Davide Ricci');
select is(tt.call(tt.op_sql('start_break', 's4', '2026-11-27 07:20', p_op => tt.get('b')::uuid)),
  tt.call(tt.op_sql('start_break', 's4', '2026-11-27 07:20', p_op => tt.get('b')::uuid)), 'TC-324 [T-17] start_break ripetuta: stessa risposta');
select is(tt.call(tt.sos_sql('2026-11-27 07:20', p_op => tt.get('s')::uuid)), tt.call(tt.sos_sql('2026-11-27 07:20', p_op => tt.get('s')::uuid)),
  'TC-324 [T-17] send_sos ripetuto: stessa risposta');
select is(tt.call(tt.get('xsql')), tt.call(tt.get('xsql')), 'TC-324 [T-17] add_expense ripetuta: stessa risposta');
select is(tt.call(tt.op_sql('request_end', 's4', '2026-11-27 07:20', p_op => tt.get('e')::uuid)),
  tt.call(tt.op_sql('request_end', 's4', '2026-11-27 07:20', p_op => tt.get('e')::uuid)), 'TC-324 [T-17] request_end ripetuta: stessa risposta');
reset role;
select is((select count(*)::int from breaks where client_op_id = tt.get('b')::uuid), 1, 'TC-324 [T-17] una pausa');
select is((select count(*)::int from sos_events where client_op_id = tt.get('s')::uuid), 1, 'TC-324 [T-17] un SOS');
select is((select count(*)::int from expenses where id = tt.get('xid')::uuid), 1, 'TC-324 [T-17] una spesa');

select * from finish();
rollback;
