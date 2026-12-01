-- T-19 servizio del TL (R-31, R-32, R-32b, R-36; 06 Servizio; 07 transfer_team_leader, close_service, resolve_out_of_zone).
-- TC-32 TC-33 TC-34 TC-35 TC-36 TC-93 TC-94 TC-95 TC-110 TC-112 TC-337 TC-338 TC-339
-- Seed: s3 aperto, in servizio Giulia (TL), Marco, Luca (fuori zona). Ogni scenario riparte dal seed (savepoint).
begin;
\ir _tt.psql
-- plan fisso: con no_plan() i rollback to savepoint annullano anche il conteggio di pgTAP, che a fine file
-- dichiarerebbe 1 test (D-53, solo preparazione)
select plan(45);
select tt.at('2026-11-26 12:00');
create function tt.e(p_name text) returns uuid language sql stable as $$ select tt.entry(tt.s('s3'), p_name) $$;
grant execute on function tt.e(text) to authenticated;

-- ---------- TC-32 [T-19] Giulia TL con altri in servizio, request_end → INVALID_STATE ----------
select tt.login('Giulia Bianchi');
select is(tt.err('select ' || tt.op_sql('request_end', 's3', '2026-11-26 12:00')), 'INVALID_STATE', 'TC-32 [T-19] TL con altri in servizio → INVALID_STATE');
reset role;

-- ---------- TC-33 / TC-339 [T-19] transfer_team_leader ----------
savepoint sc;
select tt.login('Luca Testa');
select is(tt.err(format('select transfer_team_leader(p_shift_id => %L, p_to_profile => %L)', tt.s('s3'), tt.uid('Marco Polo'))), 'FORBIDDEN',
  'TC-339 [T-19] Luca non TL → FORBIDDEN');
reset role;
select tt.login('Giulia Bianchi');
select is(tt.err(format('select transfer_team_leader(p_shift_id => %L, p_to_profile => %L)', tt.s('s3'), tt.uid('Davide Ricci'))), 'INVALID_STATE',
  'TC-339 [T-19] verso Davide (non in servizio) → INVALID_STATE');
select is(tt.err(format('select transfer_team_leader(p_shift_id => %L, p_to_profile => %L)', tt.s('s3'), tt.uid('Marco Polo'))), 'ok',
  'TC-33 [T-19] Giulia passa il ruolo a Marco');
reset role;
select is((select profile_id from shift_assignments where shift_id = tt.s('s3') and is_team_leader), tt.uid('Marco Polo'), 'TC-33 [T-19] Marco è TL');
select isnt((select clock_out_at from time_entries where id = tt.e('Giulia Bianchi')), null, 'TC-33 [T-19] Giulia uscita');
select is(tt.notifs('tl_transferred', 'Massimiliano'), 1, 'TC-33 [T-19] tl_transferred agli admin');
select is(tt.notifs('tl_transferred', 'Marco Polo'), 1, 'TC-339 [T-19] tl_transferred a Marco');
select is(tt.audits('tl.transferred'), 1, 'TC-339 [T-19] tl.transferred nel registro');
rollback to savepoint sc;

-- ---------- TC-112 [T-19] transfer a chi ha chiesto di finire → INVALID_STATE ----------
savepoint sc;
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.op_sql('request_end', 's3', '2026-11-26 12:00')), 'ok', 'preparazione: Marco chiede la fine');
reset role;
select tt.login('Giulia Bianchi');
select is(tt.err(format('select transfer_team_leader(p_shift_id => %L, p_to_profile => %L)', tt.s('s3'), tt.uid('Marco Polo'))), 'INVALID_STATE',
  'TC-112 [T-19] transfer a chi ha chiesto di finire → INVALID_STATE');
reset role;
rollback to savepoint sc;

-- ---------- TC-34 / TC-337 [T-19] close_service ----------
savepoint sc;
select tt.login('Luca Testa');
select is(tt.err(format('select close_service(p_shift_id => %L, p_time_entry_ids => array[%L]::uuid[])', tt.s('s3'), tt.e('Marco Polo'))), 'FORBIDDEN',
  'TC-337 [T-19] Luca → FORBIDDEN');
reset role;
select tt.login('Giulia Bianchi');
select is(tt.err(format('select close_service(p_shift_id => %L, p_time_entry_ids => array[%L]::uuid[])', tt.s('s3'), tt.entry(tt.s('s1'), 'Marco Polo'))), 'VALIDATION',
  'TC-337 [T-19] id di un altro turno → VALIDATION');
select is((tt.call(format('close_service(p_shift_id => %L, p_time_entry_ids => array[%L]::uuid[])', tt.s('s3'), tt.e('Marco Polo'))))->'data'->>'closed_count', '2',
  'TC-34 [T-19] selezionato Marco: chiusi 2 (anche Giulia, aggiunta sempre)');
reset role;
select is((select count(*)::int from time_entries where shift_id = tt.s('s3') and clock_out_at is not null and closed_by = 'team_leader'), 2,
  'TC-34 [T-19] 2 chiusi con closed_by = team_leader');
select is((select service_status::text from shifts where id = tt.s('s3')), 'open', 'TC-34 [T-19] servizio ancora open (Luca resta)');
select is((select report_owner_id from shifts where id = tt.s('s3')), tt.uid('Giulia Bianchi'), 'TC-337 [T-19] report_owner_id = Giulia');
select is(tt.audits('service.closed_for'), 1, 'TC-337 [T-19] service.closed_for nel registro');

-- ---------- TC-110 / TC-94 [T-19] report con servizio ancora aperto, poi chiusura automatica ----------
select tt.login('Giulia Bianchi');
select is(tt.err(format('select save_service_report(p_shift_id => %L, p_notes => %L)', tt.s('s3'), 'Tutto regolare')), 'ok',
  'TC-110 [T-19] save_service_report con servizio ancora open');
reset role;
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.op_sql('request_end', 's3', '2026-11-26 12:30')), 'ok', 'TC-94 [T-19] Luca chiede la fine');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select confirm_end(p_time_entry_id => %L)', tt.e('Luca Testa'))), 'ok', 'TC-94 [T-19] un admin conferma la fine di Luca');
reset role;
select is((select service_status::text from shifts where id = tt.s('s3')), 'closed', 'TC-94 [T-19] servizio closed in automatico (R-32b)');
select is((select report_owner_id from shifts where id = tt.s('s3')), tt.uid('Giulia Bianchi'), 'TC-110 [T-19] report_owner_id resta Giulia');
rollback to savepoint sc;

-- close_service da admin non TL: closed_by = admin
savepoint sc;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select close_service(p_shift_id => %L, p_time_entry_ids => array[%L]::uuid[])', tt.s('s3'), tt.e('Marco Polo'))), 'ok',
  'TC-337 [T-19] admin chiude per Marco');
reset role;
select is((select closed_by::text from time_entries where id = tt.e('Marco Polo')), 'admin', 'TC-337 [T-19] closed_by = admin');
select is((select clock_out_at from time_entries where id = tt.e('Giulia Bianchi')), null, 'TC-337 [T-19] Giulia non aggiunta se chiama l''admin');
rollback to savepoint sc;

-- ---------- TC-93 [T-19] chiusura per tutti: uscita di Marco = ora della sua richiesta ----------
savepoint sc;
select tt.at('2026-11-26 11:50');
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.op_sql('request_end', 's3', '2026-11-26 11:50')), 'ok', 'TC-93 [T-19] Marco chiede la fine alle 11:50');
reset role;
select tt.at('2026-11-26 19:30');
select tt.login('Giulia Bianchi');
select is(tt.err(format('select close_service(p_shift_id => %L, p_time_entry_ids => array[%L, %L]::uuid[])', tt.s('s3'), tt.e('Marco Polo'), tt.e('Luca Testa'))), 'ok',
  'TC-93 [T-19] Giulia chiude per tutti alle 19:30');
reset role;
select is((select clock_out_at from time_entries where id = tt.e('Marco Polo')), tt.utc('2026-11-26 11:50'), 'TC-93 [T-19] uscita di Marco = 11:50');
select is((select clock_out_at from time_entries where id = tt.e('Luca Testa')), tt.utc('2026-11-26 19:30'), 'TC-93 [T-19] uscita di Luca = 19:30');
select is((select service_status::text from shifts where id = tt.s('s3')), 'closed', 'TC-93 [T-19] servizio closed');
rollback to savepoint sc;

-- ---------- TC-338 [T-19] TL rimasto solo ----------
savepoint sc;
update time_entries set clock_out_at = tt.utc('2026-11-26 11:00'), closed_by = 'self' where id in (tt.e('Marco Polo'), tt.e('Luca Testa'));
select tt.login('Giulia Bianchi');
select is(tt.call(tt.op_sql('request_end', 's3', '2026-11-26 12:00'))->'data', '{"status":"closed","service_closed":true}'::jsonb,
  'TC-338 [T-19] TL solo: { status: closed, service_closed: true }');
reset role;
select isnt((select clock_out_at from time_entries where id = tt.e('Giulia Bianchi')), null, 'TC-338 [T-19] timbratura di Giulia chiusa');
select is((select service_status::text from shifts where id = tt.s('s3')), 'closed', 'TC-338 [T-19] servizio closed');
select is((select report_owner_id from shifts where id = tt.s('s3')), tt.uid('Giulia Bianchi'), 'TC-338 [T-19] report_owner_id = Giulia');
select is(tt.audits('service.closed'), 1, 'TC-338 [T-19] service.closed nel registro');
rollback to savepoint sc;

-- ---------- TC-35 / TC-36 [T-19] resolve_out_of_zone ----------
savepoint sc;
select tt.login('Giulia Bianchi');
select is(tt.err(format('select resolve_out_of_zone(p_time_entry_id => %L, p_mode => %L, p_arrival_at => %L)', tt.e('Luca Testa'), 'arrival_corrected', tt.utc('2026-11-26 13:00'))),
  'FUTURE_TIME', 'TC-36 [T-19] arrivo nel futuro → FUTURE_TIME');
select is(tt.err(format('select resolve_out_of_zone(p_time_entry_id => %L, p_mode => %L, p_arrival_at => %L)', tt.e('Luca Testa'), 'arrival_corrected', tt.utc('2026-11-26 07:35'))),
  'ok', 'TC-35 [T-19] Giulia corregge l''arrivo di Luca alle 07:35');
reset role;
select is((select clock_in_at from time_entries where id = tt.e('Luca Testa')), tt.utc('2026-11-26 07:35'), 'TC-35 [T-19] clock_in_at = 07:35');
select is((select oz_resolution::text from time_entries where id = tt.e('Luca Testa')), 'arrival_corrected', 'TC-35 [T-19] oz_resolution');
select is((select out_of_zone from time_entries where id = tt.e('Luca Testa')), false, 'TC-35 [T-19] flag tolto');
select is((select clock_out_at from time_entries where id = tt.e('Luca Testa')), null, 'TC-35 [T-19] solo clock_in_at cambiato');
select is(tt.audits('oz.arrival_corrected'), 1, 'TC-35 [T-19] oz.arrival_corrected nel registro (R-90)');
rollback to savepoint sc;

-- ---------- TC-95 [T-19] Giulia sul proprio fuori zona → FORBIDDEN, admin sì ----------
savepoint sc;
update time_entries set out_of_zone = true where id = tt.e('Giulia Bianchi');
select tt.login('Giulia Bianchi');
select is(tt.err(format('select resolve_out_of_zone(p_time_entry_id => %L, p_mode => %L, p_arrival_at => null)', tt.e('Giulia Bianchi'), 'confirmed_on_site')),
  'FORBIDDEN', 'TC-95 [T-19] TL sul proprio fuori zona → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select resolve_out_of_zone(p_time_entry_id => %L, p_mode => %L, p_arrival_at => null)', tt.e('Giulia Bianchi'), 'confirmed_on_site')),
  'ok', 'TC-95 [T-19] un admin sì');
reset role;
rollback to savepoint sc;

select * from finish();
rollback;
