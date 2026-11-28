-- T-22 ore e chiusura del mese (R-40, R-41, R-42; 06 Servizio mai aperto; 07 hours_report, close_month). TC-37 TC-38 TC-119 TC-360
begin;
\ir _tt.psql
select no_plan();
create function tt.hr(p_status text default null, p_from date default '2026-11-01', p_to date default '2026-11-30') returns text language sql immutable as
  $$ select format('hours_report(p_from => %L::date, p_to => %L::date, p_profile_id => null, p_project_id => null, p_status => %s)',
     p_from, p_to, coalesce(quote_literal(p_status), 'null')) $$;
grant execute on function tt.hr(text, date, date) to authenticated;

-- ---------- TC-38 [T-22] close_month con timbrature aperte → OPEN_ENTRIES ----------
select tt.at('2026-12-01 10:00');
select tt.login('Massimiliano', 'aal2');
select is(tt.err($$ select close_month(p_month => '2026-11-01') $$), 'OPEN_ENTRIES', 'TC-38 [T-22] novembre con s3 aperto → OPEN_ENTRIES');
select ok((tt.detail($$ select close_month(p_month => '2026-11-01') $$)) is not null, 'TC-38 [T-22] detail con le timbrature aperte');
reset role;

-- ---------- TC-37 [T-22] mese chiuso, correct_time_entry → MONTH_CLOSED ----------
select tt.close_open_s3();
select tt.login('Massimiliano', 'aal2');
select is(tt.err($$ select close_month(p_month => '2026-11-01') $$), 'ok', 'TC-37 [T-22] novembre chiuso');
select is(tt.err(format('select correct_time_entry(p_time_entry_id => %L, p_clock_in_at => %L, p_clock_out_at => %L, p_clear_out_of_zone => false, p_reason => %L)',
  tt.entry(tt.s('s6'), 'Luca Testa'), tt.utc('2026-11-23 05:30'), tt.utc('2026-11-23 19:00'), 'Correzione di prova')), 'MONTH_CLOSED', 'TC-37 [T-22] correct_time_entry → MONTH_CLOSED');
reset role;

-- ---------- TC-119 / TC-360 [T-22] hours_report ----------
select tt.at('2026-11-28 10:00');
delete from month_closures where month = '2026-11-01';
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.hr()), 'FORBIDDEN', 'TC-360 [T-22] operatore → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select tt.set('n', tt.call(tt.hr('never_opened'))::text);
select tt.set('all', tt.call(tt.hr())::text);
select tt.set('oz', tt.call(tt.hr('out_of_zone'))::text);
select tt.set('cor', tt.call(tt.hr('corrected'))::text);
reset role;
create function tt.rows(p text) returns setof jsonb language sql as $$
  select r from jsonb_array_elements(coalesce((tt.get(p)::jsonb)->'data'->'rows', (tt.get(p)::jsonb)->'data')) r $$;
select is((select count(*)::int from tt.rows('n') r where r->'flags' = '["never_opened"]'::jsonb and r->>'project' = 'VIP-A'), 3,
  'TC-119 [T-22] s4 mai aperto: una riga per Giulia, Marco, Luca con flags = [never_opened]');
select ok((select count(*) from tt.rows('all') r where r->'flags' ? 'never_opened') >= 3, 'TC-360 [T-22] senza filtro include i turni mai aperti');
select ok((select bool_and(r->'flags' ? 'out_of_zone') from tt.rows('oz') r), 'TC-360 [T-22] filtro out_of_zone');
select ok((select count(*) from tt.rows('oz') r) >= 2, 'TC-360 [T-22] Luca fuori zona su s6 e s3');
select ok((select bool_and(r->'flags' ? 'corrected') from tt.rows('cor') r), 'TC-360 [T-22] filtro corrected');
select ok((tt.get('all')::jsonb)->'data' ? 'totals', 'TC-360 [T-22] totali per operatore × progetto');
select is((select (r->>'worked_min')::int from tt.rows('all') r where r->>'time_entry_id' = tt.entry(tt.s('s1'), 'Marco Polo')::text), 703,
  'TC-360 [T-22] worked_min = fn_work_minutes (Marco su s1: 703, TC-01)');

select * from finish();
rollback;
