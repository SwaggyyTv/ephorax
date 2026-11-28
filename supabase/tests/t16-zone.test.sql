-- T-16 zona dell'entrata (R-22, R-23; 12 Posizione simulata). TC-315 TC-316
begin;
\ir _tt.psql
select no_plan();
select tt.close_open_s3();
select tt.at('2026-11-27 07:00');

-- ---------- TC-316 [T-16] TL fuori zona: notifica agli admin, non al TL ----------
select tt.login('Giulia Bianchi');
select is(tt.err('select ' || tt.punch_sql('s4', 480, '2026-11-27 07:00', p_confirm => true)), 'ok', 'TC-316 [T-16] Giulia TL timbra fuori zona confermando');
reset role;
select is(tt.notifs('out_of_zone', 'Sara Marini'), 1, 'TC-316 [T-16] out_of_zone a Sara (admin)');
select is(tt.notifs('out_of_zone', 'Massimiliano'), 1, 'TC-316 [T-16] out_of_zone a Massimiliano (admin)');
select is(tt.notifs('out_of_zone', 'Giulia Bianchi'), 0, 'TC-316 [T-16] niente a Giulia');

-- ---------- TC-315 [T-16] override del luogo, posizione assente, posizione simulata ----------
-- override 2 km più a nord del progetto, raggio 100
update shifts set override_location_name = 'Punto B', override_lat = tt.lat(tt.s('s4'), 2000),
  override_lng = tt.lng(tt.s('s4')), override_radius_m = 100 where id = tt.s('s4');
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.punch_sql('s4', 10, '2026-11-27 07:01')), 'ok', 'TC-315 [T-16] in zona rispetto all''override');
reset role;
select is((select out_of_zone from time_entries where id = tt.entry(tt.s('s4'), 'Marco Polo')), false, 'TC-315 [T-16] Marco in zona sull''override');
select ok((select clock_in_distance_m from time_entries where id = tt.entry(tt.s('s4'), 'Marco Polo')) between 0 and 20,
  'TC-315 [T-16] distanza misurata dall''override');

select tt.login('Luca Testa');
select is(tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:02', p_confirm => true, p_nopos => true)), 'ok',
  'TC-315 [T-16] senza posizione, confermato');
reset role;
select is((select out_of_zone from time_entries where id = tt.entry(tt.s('s4'), 'Luca Testa')), true, 'TC-315 [T-16] posizione assente = fuori zona');
select is((select clock_in_distance_m from time_entries where id = tt.entry(tt.s('s4'), 'Luca Testa')), null, 'TC-315 [T-16] distanza null');

-- posizione simulata: Sara su s5 (ven 18:00), sul punto esatto
select tt.at('2026-11-27 17:55');
select tt.login('Sara Marini');
select is(tt.err('select ' || tt.punch_sql('s5', 0, '2026-11-27 17:55', p_confirm => true, p_mocked => true)), 'ok',
  'TC-315 [T-16] posizione simulata, confermata');
reset role;
select is((select mock_location from time_entries where id = tt.entry(tt.s('s5'), 'Sara Marini')), true, 'TC-315 [T-16] mock_location = true');
select is((select out_of_zone from time_entries where id = tt.entry(tt.s('s5'), 'Sara Marini')), true, 'TC-315 [T-16] simulata = fuori zona');

select * from finish();
rollback;
