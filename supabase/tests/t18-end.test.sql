-- T-18 fine turno (R-25, R-30; 06 Timbratura; 07 request_end, cancel_end_request, confirm_end, deny_end).
-- TC-29 TC-30 TC-31 TC-332 TC-333 TC-334. Seed: s3 aperto con Giulia (TL), Marco, Luca.
begin;
\ir _tt.psql
select no_plan();

-- ---------- TC-29 [T-18] request_end di Marco, notifica TL ----------
select tt.at('2026-11-26 12:00');
select tt.login('Marco Polo');
select is((tt.call(tt.op_sql('request_end', 's3', '2026-11-26 12:00')))->'data'->>'status', 'requested', 'TC-29 [T-18] request_end → requested');
reset role;
select is((select end_requested_at from time_entries where id = tt.entry(tt.s('s3'), 'Marco Polo')), tt.utc('2026-11-26 12:00'), 'TC-29 [T-18] end_requested_at valorizzato');
select is((select clock_out_at from time_entries where id = tt.entry(tt.s('s3'), 'Marco Polo')), null, 'TC-29 [T-18] clock_out_at ancora null');
select is(tt.notifs('end_requested', 'Giulia Bianchi'), 1, 'TC-29 [T-18] end_requested al TL');
select is(tt.audits('end.requested'), 1, 'TC-334 [T-18] end.requested nel registro');

-- ---------- TC-332 [T-18] cancel_end_request ----------
select tt.login('Luca Testa');
select is(tt.err(format('select cancel_end_request(p_shift_id => %L)', tt.s('s3'))), 'INVALID_STATE', 'TC-332 [T-18] Luca non ha una richiesta → INVALID_STATE');
reset role;
select tt.login('Marco Polo');
select is(tt.err(format('select cancel_end_request(p_shift_id => %L)', tt.s('s3'))), 'ok', 'TC-332 [T-18] Marco annulla la richiesta');
select is(tt.err(format('select cancel_end_request(p_shift_id => %L)', tt.s('s3'))), 'INVALID_STATE', 'TC-332 [T-18] seconda volta → INVALID_STATE');
reset role;
select is((select end_requested_at from time_entries where id = tt.entry(tt.s('s3'), 'Marco Polo')), null, 'TC-332 [T-18] Marco di nuovo working');
select is(tt.audits('end.cancelled'), 1, 'TC-332 [T-18] end.cancelled nel registro');

-- ---------- TC-31 [T-18] deny_end: richiesta tolta, end_denied ----------
select tt.at('2026-11-26 12:10');
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.op_sql('request_end', 's3', '2026-11-26 12:10')), 'ok', 'TC-31 [T-18] Marco chiede di nuovo');
reset role;
select tt.login('Giulia Bianchi');
select is(tt.err(format('select deny_end(p_time_entry_id => %L)', tt.entry(tt.s('s3'), 'Marco Polo'))), 'ok', 'TC-31 [T-18] Giulia nega');
reset role;
select is((select end_requested_at from time_entries where id = tt.entry(tt.s('s3'), 'Marco Polo')), null, 'TC-31 [T-18] end_requested_at null');
select is(tt.notifs('end_denied', 'Marco Polo'), 1, 'TC-31 [T-18] end_denied a Marco');

-- ---------- TC-334 [T-18] richiesta in pausa: la pausa si chiude all'ora della richiesta (R-25) ----------
select tt.at('2026-11-26 13:00');
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.op_sql('start_break', 's3', '2026-11-26 13:00')), 'ok', 'TC-334 [T-18] Marco in pausa');
reset role;
select tt.at('2026-11-26 13:20');
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.op_sql('request_end', 's3', '2026-11-26 13:20')), 'ok', 'TC-334 [T-18] richiesta durante la pausa');
reset role;
select is((select ended_at from breaks where time_entry_id = tt.entry(tt.s('s3'), 'Marco Polo') and started_at = tt.utc('2026-11-26 13:00')),
  tt.utc('2026-11-26 13:20'), 'TC-334 [T-18] pausa chiusa all''ora della richiesta');

-- ---------- TC-333 [T-18] chi conferma ----------
select tt.login('Luca Testa');
select is(tt.err(format('select confirm_end(p_time_entry_id => %L)', tt.entry(tt.s('s3'), 'Marco Polo'))), 'FORBIDDEN', 'TC-333 [T-18] Luca non TL → FORBIDDEN');
reset role;

-- ---------- TC-30 [T-18] confirm_end: uscita = richiesta ----------
select tt.at('2026-11-26 13:40');
select tt.login('Giulia Bianchi');
select is(tt.err(format('select confirm_end(p_time_entry_id => %L)', tt.entry(tt.s('s3'), 'Marco Polo'))), 'ok', 'TC-30 [T-18] Giulia conferma');
reset role;
select is((select clock_out_at from time_entries where id = tt.entry(tt.s('s3'), 'Marco Polo')), tt.utc('2026-11-26 13:20'), 'TC-30 [T-18] clock_out_at = end_requested_at');
select is((select count(*)::int from breaks where time_entry_id = tt.entry(tt.s('s3'), 'Marco Polo') and ended_at is null), 0, 'TC-30 [T-18] nessuna pausa aperta');
select is(tt.notifs('end_confirmed', 'Marco Polo'), 1, 'TC-30 [T-18] end_confirmed a Marco');
select is(tt.audits('end.confirmed'), 1, 'TC-333 [T-18] end.confirmed nel registro');
select tt.login('Giulia Bianchi');
select is(tt.err(format('select confirm_end(p_time_entry_id => %L)', tt.entry(tt.s('s3'), 'Marco Polo'))), 'INVALID_STATE', 'TC-333 [T-18] senza richiesta → INVALID_STATE');
reset role;

-- TL sulla propria richiesta e admin: Giulia non può confermare la propria; un admin sì
update time_entries set end_requested_at = tt.utc('2026-11-26 13:45') where id = tt.entry(tt.s('s3'), 'Giulia Bianchi');
select tt.login('Giulia Bianchi');
select is(tt.err(format('select confirm_end(p_time_entry_id => %L)', tt.entry(tt.s('s3'), 'Giulia Bianchi'))), 'FORBIDDEN', 'TC-333 [T-18] TL sulla propria → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select confirm_end(p_time_entry_id => %L)', tt.entry(tt.s('s3'), 'Giulia Bianchi'))), 'ok', 'TC-333 [T-18] admin conferma');
reset role;
select is(tt.notifs('end_confirmed', 'Giulia Bianchi'), 1, 'TC-333 [T-18] end_confirmed a Giulia');

-- ---------- TC-334 [T-18] TL non in servizio: end_requested agli admin ----------
select tt.at('2026-11-26 14:00');
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.op_sql('request_end', 's3', '2026-11-26 14:00')), 'ok', 'TC-334 [T-18] Luca chiede la fine con il TL uscito');
reset role;
select is(tt.notifs('end_requested', 'Sara Marini'), 1, 'TC-334 [T-18] end_requested a Sara (admin)');
select is(tt.notifs('end_requested', 'Massimiliano'), 1, 'TC-334 [T-18] end_requested a Massimiliano (admin)');

select * from finish();
rollback;
