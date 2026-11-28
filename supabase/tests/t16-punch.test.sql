-- T-16 timbratura online: punch_in (07 punch_in; R-20, R-21, R-23, R-24, R-26, R-41, R-90; 06 Servizio).
-- TC-23 TC-24 TC-27 TC-28 TC-102 TC-312 TC-313 TC-314 TC-318 TC-319 TC-320
begin;
\ir _tt.psql
select no_plan();

-- ---------- TC-102 [T-16] Marco ha una timbratura aperta su s3 → punch_in su un altro turno = INVALID_STATE ----------
select tt.at('2026-11-27 07:00');
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:00')), 'INVALID_STATE',
  'TC-102 [T-16] Marco con timbratura aperta su s3: punch_in su s4 → INVALID_STATE');
reset role;

-- Da qui: s3 chiuso (RISPOSTE B4), adesso = ven 27 07:00
select tt.close_open_s3();

-- ---------- TC-23 [T-16] s4 non aperto, Luca non TL → SERVICE_NOT_OPEN ----------
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:00')), 'SERVICE_NOT_OPEN',
  'TC-23 [T-16] punch_in su servizio non aperto → SERVICE_NOT_OPEN');
reset role;

-- ---------- TC-24 [T-16] Giulia TL apre s4 ----------
select tt.login('Giulia Bianchi');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:00')), 'ok', 'TC-24 [T-16] Giulia TL timbra su s4');
reset role;
select is((select service_status::text from shifts where id = tt.s('s4')), 'open', 'TC-24 [T-16] service_status = open');
select isnt((select service_opened_at from shifts where id = tt.s('s4')), null, 'TC-24 [T-16] service_opened_at valorizzato');
select is(tt.notifs('service_opened', 'Marco Polo'), 1, 'TC-24 [T-16] service_opened a Marco');
select is(tt.notifs('service_opened', 'Luca Testa'), 1, 'TC-24 [T-16] service_opened a Luca');
select is(tt.notifs('service_opened', 'Giulia Bianchi'), 0, 'TC-24 [T-16] nessuna notifica a chi apre (11 Regole)');

-- ---------- TC-320 [T-16] registro dell'entrata senza coordinate ----------
select is(tt.audits('punch.in'), 1, 'TC-320 [T-16] punch.in nel registro');
select is(tt.audits('service.opened'), 1, 'TC-320 [T-16] service.opened nel registro');
select is((select count(*)::int from audit_log where action = 'punch.in'
  and (coalesce(after, '{}') ?| array['clock_in_lat','clock_in_lng','lat','lng'] or coalesce(before, '{}') ?| array['clock_in_lat','clock_in_lng','lat','lng'])),
  0, 'TC-320 [T-16] nessuna coordinata in before/after (15 Dati)');

-- ---------- TC-27 [T-16] fuori zona online senza conferma → VALIDATION out_of_zone ----------
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.punch_sql('s4', 480, '2026-11-27 07:05')), 'VALIDATION', 'TC-27 [T-16] fuori zona senza conferma → VALIDATION');
select is(tt.detail('select ' || tt.punch_sql('s4', 480, '2026-11-27 07:05'))->>'out_of_zone', 'true', 'TC-27 [T-16] detail con out_of_zone');
select ok((tt.detail('select ' || tt.punch_sql('s4', 480, '2026-11-27 07:05'))->>'distance_m')::int between 450 and 510, 'TC-27 [T-16] detail con distance_m ~480');
reset role;
select is((select count(*)::int from time_entries where shift_id = tt.s('s4') and profile_id = tt.uid('Luca Testa')), 0,
  'TC-27 [T-16] nessuna timbratura creata');

-- ---------- TC-28 [T-16] fuori zona confermato, notifica al TL ----------
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.punch_sql('s4', 480, '2026-11-27 07:05', p_confirm => true)), 'ok', 'TC-28 [T-16] fuori zona confermato accettato');
reset role;
select is((select out_of_zone from time_entries where id = tt.entry(tt.s('s4'), 'Luca Testa')), true, 'TC-28 [T-16] out_of_zone = true');
select is(tt.notifs('out_of_zone', 'Giulia Bianchi'), 1, 'TC-28 [T-16] notifica out_of_zone al TL');

-- ---------- TC-313 [T-16] seconda entrata → ALREADY_CLOCKED_IN (R-24) ----------
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:06')), 'ALREADY_CLOCKED_IN', 'TC-313 [T-16] seconda entrata su s4 → ALREADY_CLOCKED_IN');
reset role;

-- ---------- TC-318 [T-16] orari dal telefono online (R-26) ----------
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:01', p_now => '2026-11-27 07:00')), 'FUTURE_TIME',
  'TC-318 [T-16] device_at dopo device_now → FUTURE_TIME');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 06:59', p_now => '2026-11-27 07:00')), 'ok', 'TC-318 [T-16] device_at 60 s prima accettato');
reset role;
select is((select clock_in_at from time_entries where id = tt.entry(tt.s('s4'), 'Marco Polo')), tt.utc('2026-11-27 06:59'),
  'TC-318 [T-16] entrata = device_at corretto dello scarto (scarto 0)');

-- ---------- TC-314 [T-16] non assegnato, turno rimosso, mese chiuso ----------
select tt.login('Davide Ricci');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:10')), 'FORBIDDEN', 'TC-314 [T-16] Davide non assegnato a s4 → FORBIDDEN');
reset role;
-- s5 (Sara, Davide) ven 18:00: Davide entro la finestra, poi il turno viene rimosso
select tt.at('2026-11-27 17:50');
update shifts set deleted_at = tt.utc('2026-11-27 12:00') where id = tt.s('s5');
select tt.login('Sara Marini');
select is(tt.err('select ' || tt.punch_sql('s5', 0, '2026-11-27 17:50')), 'NOT_FOUND', 'TC-314 [T-16] turno rimosso → NOT_FOUND');
reset role;
update shifts set deleted_at = null where id = tt.s('s5');
insert into month_closures (month, closed_by) values ('2026-11-01', tt.uid('Massimiliano'));
select tt.login('Sara Marini');
select is(tt.err('select ' || tt.punch_sql('s5', 0, '2026-11-27 17:50')), 'MONTH_CLOSED', 'TC-314 [T-16] mese chiuso online → MONTH_CLOSED');
reset role;
delete from month_closures where month = '2026-11-01';

-- ---------- TC-312 [T-16] turno corrente e NO_CURRENT_SHIFT (R-20) ----------
select tt.at('2026-11-26 07:40');
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.punch_sql('s7', 0, '2026-11-26 07:40')), 'FORBIDDEN', 'TC-312 [T-16] Luca non è su s7 → FORBIDDEN');
reset role;
-- Davide: s7 sab 22:00, adesso gio 07:40 → fuori finestra
select tt.login('Davide Ricci');
select is(tt.err('select ' || tt.punch_sql('s7', 0, '2026-11-26 07:40')), 'NO_CURRENT_SHIFT', 'TC-312 [T-16] s7 fuori finestra → NO_CURRENT_SHIFT');
reset role;

-- ---------- TC-319 [T-16] servizio closed non si riapre (06 Servizio) ----------
select tt.at('2026-11-23 06:00');
insert into shift_assignments (shift_id, profile_id) values (tt.s('s6'), tt.uid('Davide Ricci'));
select tt.login('Davide Ricci');
select is(tt.err('select ' || tt.punch_sql('s6', 0, '2026-11-23 06:00')), 'INVALID_STATE', 'TC-319 [T-16] punch_in su s6 closed → INVALID_STATE');
reset role;

select * from finish();
rollback;
