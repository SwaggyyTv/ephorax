-- T-16 pause (R-25; 07 start_break, end_break). TC-317
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 10:00');

select tt.login('Marco Polo');
select is(tt.err('select ' || tt.op_sql('start_break', 's3', '2026-11-26 10:00')), 'ok', 'TC-317 [T-16] Marco inizia la pausa');
select is(tt.err('select ' || tt.op_sql('start_break', 's3', '2026-11-26 10:00')), 'INVALID_STATE', 'TC-317 [T-16] seconda pausa aperta → INVALID_STATE');
reset role;
select is((select count(*)::int from breaks where time_entry_id = tt.entry(tt.s('s3'), 'Marco Polo') and ended_at is null), 1,
  'TC-317 [T-16] una sola pausa aperta');

select tt.at('2026-11-26 10:20');
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.op_sql('end_break', 's3', '2026-11-26 10:20')), 'ok', 'TC-317 [T-16] Marco riprende');
select is(tt.err('select ' || tt.op_sql('end_break', 's3', '2026-11-26 10:20')), 'INVALID_STATE', 'TC-317 [T-16] end_break senza pausa aperta → INVALID_STATE');
reset role;
select is((select ended_at from breaks where time_entry_id = tt.entry(tt.s('s3'), 'Marco Polo')), tt.utc('2026-11-26 10:20'),
  'TC-317 [T-16] pausa chiusa all''ora della ripresa');

select tt.at('2026-11-26 11:00');
select tt.login('Marco Polo');
select is(tt.err('select ' || tt.op_sql('request_end', 's3', '2026-11-26 11:00')), 'ok', 'TC-317 [T-16] Marco chiede la fine');
select is(tt.err('select ' || tt.op_sql('start_break', 's3', '2026-11-26 11:01')), 'INVALID_STATE', 'TC-317 [T-16] pausa con fine richiesta → INVALID_STATE');
reset role;

select tt.login('Davide Ricci');
select is(tt.err('select ' || tt.op_sql('start_break', 's4', '2026-11-26 11:01')), 'FORBIDDEN', 'TC-317 [T-16] Davide non è su s4 → FORBIDDEN');
reset role;

select * from finish();
rollback;
