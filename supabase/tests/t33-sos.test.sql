-- T-33 SOS (R-85; 07 send_sos, resolve_sos; 11 sos, sos_resolved). TC-117 TC-410 TC-411 TC-429 TC-431 TC-433 TC-434 TC-441
-- D-69 S-1 (Andrea, 04/12/2026): allarme a tutti gli operatori in servizio, TL e admin; fuori turno sos_low a chi è fuori servizio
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
select is(tt.notifs('sos', 'Marco Polo'), 1, 'TC-410 [T-33] D-69: a Marco (in servizio)');
select is(tt.notifs('sos', 'Davide Ricci'), 0, 'TC-410 [T-33] D-69: non a Davide (non ha timbrato)');
select is(tt.notifs('sos_low'), 0, 'TC-410 [T-33] D-69: chi lo manda è in turno, niente sos_low');
select is((select count(*)::int from sos_alerts where sos_id = tt.sos_of('Luca Testa') and level = 'full'), 4, 'TC-410 [T-33] D-69: 4 destinatari in sos_alerts (Giulia, Marco, 2 admin)');
select is(tt.audits('sos.sent'), 1, 'TC-410 [T-33] sos.sent nel registro');
-- il TL manda un SOS: agli admin e agli operatori in servizio (D-69)
delete from notifications;
select tt.login('Giulia Bianchi');
select is(tt.err('select ' || tt.sos_sql('2026-11-26 10:00', p_nopos => true)), 'ok', 'TC-410 [T-33] Giulia (TL) manda un SOS senza posizione');
reset role;
select is(tt.notifs('sos', 'Massimiliano') + tt.notifs('sos', 'Sara Marini'), 2, 'TC-410 [T-33] agli admin');
select is(tt.notifs('sos', 'Marco Polo') + tt.notifs('sos', 'Luca Testa'), 2, 'TC-410 [T-33] D-69: e a Marco e Luca (in servizio)');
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

-- ---------- TC-431 [T-33] D-69 S-2: respond_sos ----------
select tt.login('Marco Polo');
select is(tt.err(format('select respond_sos(p_sos_id => %L, p_response => %L)', tt.sos_of('Luca Testa'), 'forse')), 'VALIDATION', 'TC-431 [T-33] risposta non valida → VALIDATION');
select is(tt.err(format('select respond_sos(p_sos_id => %L, p_response => %L)', tt.sos_of('Luca Testa'), 'declined')), 'ok', 'TC-431 [T-33] respond_sos: Marco rifiuta');
select is(tt.err(format('select respond_sos(p_sos_id => %L, p_response => %L)', tt.sos_of('Luca Testa'), 'accepted')), 'ok', 'TC-431 [T-33] e poi accetta (cambia idea)');
reset role;
select is((select response from sos_alerts where sos_id = tt.sos_of('Luca Testa') and profile_id = tt.uid('Marco Polo')), 'accepted', 'TC-431 [T-33] risposta salvata');
select tt.login('Davide Ricci');
select is(tt.err(format('select respond_sos(p_sos_id => %L, p_response => %L)', tt.sos_of('Luca Testa'), 'accepted')), 'FORBIDDEN', 'TC-431 [T-33] Davide (non destinatario) → FORBIDDEN');
reset role;
select tt.login('Luca Testa');
select is((select count(*)::int from sos_alerts where sos_id = tt.sos_of('Luca Testa') and response = 'accepted'), 1, 'TC-431 [T-33] Luca vede chi ha accettato');
reset role;

-- ---------- TC-411 / TC-117 [T-33] resolve_sos ----------
select tt.login('Marco Polo');
select ok(exists(select 1 from sos_events where id = tt.sos_of('Luca Testa')), 'TC-429 [T-33] D-69: Marco (destinatario) vede l''SOS di Luca');
select is(tt.err(format('select resolve_sos(p_sos_id => %L)', tt.sos_of('Luca Testa'))), 'FORBIDDEN', 'TC-411 [T-33] Marco (non TL né admin) → FORBIDDEN');
reset role;
delete from notifications;
select tt.login('Giulia Bianchi');
select is(tt.err(format('select resolve_sos(p_sos_id => %L)', tt.sos_of('Luca Testa'))), 'REASON_REQUIRED', 'TC-411 [T-33] D-69 S-6: la TL senza motivo → REASON_REQUIRED');
select is(tt.err(format('select resolve_sos(p_sos_id => %L, p_reason => %L)', tt.sos_of('Luca Testa'), ' ok ')), 'REASON_REQUIRED', 'TC-411 [T-33] motivo troppo corto → REASON_REQUIRED');
select is(tt.err(format('select resolve_sos(p_sos_id => %L, p_reason => %L)', tt.sos_of('Luca Testa'), 'Luca è con me, tutto a posto')), 'ok', 'TC-117 [T-33] Giulia chiude l''SOS di Luca con il motivo');
reset role;
select is((select resolved_by from sos_events where id = tt.sos_of('Luca Testa')), tt.uid('Giulia Bianchi'), 'TC-117 [T-33] resolved_by = Giulia');
select is((select closed_reason from sos_events where id = tt.sos_of('Luca Testa')), 'Luca è con me, tutto a posto', 'TC-411 [T-33] motivo salvato');
select is((select (after->>'reason') from audit_log where action = 'sos.resolved'), 'Luca è con me, tutto a posto', 'TC-411 [T-33] motivo nel registro');
select is(tt.notifs('sos_resolved', 'Luca Testa'), 1, 'TC-117 [T-33] sos_resolved a Luca');
select is(tt.notifs('sos_resolved', 'Massimiliano'), 1, 'TC-117 [T-33] e agli admin');
select is(tt.notifs('sos_resolved', 'Marco Polo'), 1, 'TC-117 [T-33] D-69: e agli altri destinatari');
select is(tt.notifs('sos_resolved', 'Giulia Bianchi'), 0, 'TC-411 [T-33] non a chi l''ha gestito');
select is(tt.audits('sos.resolved'), 1, 'TC-411 [T-33] sos.resolved nel registro');
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select resolve_sos(p_sos_id => %L, p_reason => %L)', tt.sos_of('Luca Testa'), 'chiusura doppia')), 'INVALID_STATE', 'TC-117 [T-33] secondo resolve_sos → INVALID_STATE');
reset role;
select tt.login('Marco Polo');
select is(tt.err(format('select respond_sos(p_sos_id => %L, p_response => %L)', tt.sos_of('Luca Testa'), 'declined')), 'INVALID_STATE', 'TC-431 [T-33] SOS chiuso → INVALID_STATE');
reset role;

-- ---------- TC-433 [T-33] D-69 S-6: report_sos (chi ha accettato per primo; l'admin completa) ----------
select tt.login('Davide Ricci');
select is(tt.err(format('select report_sos(p_sos_id => %L, p_text => %L)', tt.sos_of('Luca Testa'), 'Non c''ero')), 'FORBIDDEN', 'TC-433 [T-33] report_sos: Davide (non ha accettato) → FORBIDDEN');
reset role;
select tt.login('Giulia Bianchi');
select is(tt.err(format('select report_sos(p_sos_id => %L, p_text => %L)', tt.sos_of('Luca Testa'), 'Arrivata io')), 'FORBIDDEN', 'TC-433 [T-33] Giulia (TL, non ha accettato per prima) → FORBIDDEN');
reset role;
select tt.login('Marco Polo');
select is(tt.err(format('select report_sos(p_sos_id => %L, p_text => %L)', tt.sos_of('Luca Testa'), 'ok')), 'VALIDATION', 'TC-433 [T-33] report troppo corto → VALIDATION');
select is(tt.err(format('select report_sos(p_sos_id => %L, p_text => %L)', tt.sos_of('Luca Testa'), 'Luca è caduto, nessuna ferita. Gestito da Giulia.')), 'ok', 'TC-433 [T-33] Marco (primo ad accettare) scrive il report');
reset role;
select is((select report_by from sos_events where id = tt.sos_of('Luca Testa')), tt.uid('Marco Polo'), 'TC-433 [T-33] report di Marco');
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select report_sos(p_sos_id => %L, p_text => %L)', tt.sos_of('Luca Testa'), 'Luca è caduto, nessuna ferita. Gestito da Giulia. Avvisata la famiglia.')), 'ok', 'TC-433 [T-33] l''admin completa il report');
reset role;
select is((select report_by from sos_events where id = tt.sos_of('Luca Testa')), tt.uid('Massimiliano'), 'TC-433 [T-33] report completato dall''admin');

-- ---------- TC-429 [T-33] D-69 S-1: SOS fuori turno ----------
-- solo Luca resta in servizio (timbratura aperta); Davide manda un SOS il 28/11 alle 03, senza turni in corso
update time_entries set clock_out_at = tt.utc('2026-11-26 19:30'), closed_by = 'team_leader'
  where clock_out_at is null and profile_id <> tt.uid('Luca Testa');
delete from notifications;
select tt.at('2026-11-28 03:00');
select tt.login('Davide Ricci');
select is(tt.err('select ' || tt.sos_sql('2026-11-28 03:00')), 'ok', 'TC-429 [T-33] Davide fuori turno manda un SOS');
reset role;
select is((select shift_id from sos_events where id = tt.sos_of('Davide Ricci')), null, 'TC-429 [T-33] nessun turno corrente');
select is(tt.notifs('sos', 'Massimiliano') + tt.notifs('sos', 'Sara Marini'), 2, 'TC-429 [T-33] allarme pieno agli admin');
select is(tt.notifs('sos', 'Luca Testa'), 1, 'TC-429 [T-33] allarme pieno a Luca (in servizio)');
select is(tt.notifs('sos_low', 'Giulia Bianchi') + tt.notifs('sos_low', 'Marco Polo'), 2, 'TC-429 [T-33] notifica normale a Giulia e Marco (fuori servizio)');
select is(tt.notifs('sos', 'Giulia Bianchi') + tt.notifs('sos', 'Marco Polo') + tt.notifs('sos_low', 'Luca Testa'), 0, 'TC-429 [T-33] nessun doppione');
select is(tt.notifs('sos') + tt.notifs('sos_low'), 5, 'TC-429 [T-33] mai a chi lo manda');
select tt.login('Giulia Bianchi');
select ok(exists(select 1 from sos_events where id = tt.sos_of('Davide Ricci')), 'TC-429 [T-33] Giulia (sos_low) apre M-22b');
select is((select level from sos_alerts where sos_id = tt.sos_of('Davide Ricci')), 'low', 'TC-429 [T-33] vede solo la propria riga di sos_alerts');
reset role;
select tt.login('Davide Ricci');
select is((select count(*)::int from sos_alerts where sos_id = tt.sos_of('Davide Ricci')), 5, 'TC-429 [T-33] chi l''ha mandato vede chi l''ha ricevuto');
reset role;

-- ---------- TC-441 [T-33] D-69 S-8: posizione dal vivo, solo chi l'ha mandato e solo a SOS aperto ----------
select tt.login('Davide Ricci');
select is(tt.err(format('select update_sos_position(p_sos_id => %L, p_lat => 45.4700, p_lng => 9.1900, p_accuracy_m => 8)', tt.sos_of('Davide Ricci'))), 'ok', 'TC-441 [T-33] Davide aggiorna la posizione del suo SOS');
select is(tt.err(format('select update_sos_position(p_sos_id => %L, p_lat => 91, p_lng => 9.19, p_accuracy_m => 8)', tt.sos_of('Davide Ricci'))), 'VALIDATION', 'TC-441 [T-33] latitudine 91 → VALIDATION');
select is(tt.err(format('select update_sos_position(p_sos_id => %L, p_lat => null, p_lng => 9.19, p_accuracy_m => null)', tt.sos_of('Davide Ricci'))), 'VALIDATION', 'TC-441 [T-33] senza latitudine → VALIDATION');
reset role;
select is((select (lat, lng, accuracy_m)::text from sos_events where id = tt.sos_of('Davide Ricci')), '(45.47,9.19,8)', 'TC-441 [T-33] lat, lng e precisione sovrascritte');
select is((select position_at from sos_events where id = tt.sos_of('Davide Ricci')), app_now(), 'TC-441 [T-33] position_at = app_now()');
select tt.login('Marco Polo');
select is((select lat from sos_events where id = tt.sos_of('Davide Ricci')), 45.47::double precision, 'TC-441 [T-33] Marco (destinatario) legge la nuova posizione');
select is(tt.err(format('select update_sos_position(p_sos_id => %L, p_lat => 45.0, p_lng => 9.0, p_accuracy_m => 5)', tt.sos_of('Davide Ricci'))), 'FORBIDDEN', 'TC-441 [T-33] Marco non può aggiornarla → FORBIDDEN');
reset role;

-- ---------- TC-434 [T-33] D-69 S-6: chi l'ha mandato chiude il proprio SOS, senza motivo ----------
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select report_sos(p_sos_id => %L, p_text => %L)', tt.sos_of('Davide Ricci'), 'Ancora aperto')), 'INVALID_STATE', 'TC-434 [T-33] report su SOS aperto → INVALID_STATE');
reset role;
delete from notifications;
select tt.login('Davide Ricci');
select is(tt.err(format('select resolve_sos(p_sos_id => %L)', tt.sos_of('Davide Ricci'))), 'ok', 'TC-434 [T-33] Davide chiude il proprio SOS');
reset role;
select is((select resolved_by from sos_events where id = tt.sos_of('Davide Ricci')), tt.uid('Davide Ricci'), 'TC-434 [T-33] chiuso da Davide');
select is(tt.notifs('sos_resolved', 'Davide Ricci'), 0, 'TC-434 [T-33] niente a chi lo chiude');
select is(tt.notifs('sos_resolved'), 5, 'TC-434 [T-33] sos_resolved a tutti quelli che l''hanno ricevuto');
select tt.login('Davide Ricci');
select is(tt.err(format('select update_sos_position(p_sos_id => %L, p_lat => 45.48, p_lng => 9.20, p_accuracy_m => 8)', tt.sos_of('Davide Ricci'))), 'INVALID_STATE', 'TC-441 [T-33] a SOS chiuso → INVALID_STATE');
reset role;

select * from finish();
rollback;
