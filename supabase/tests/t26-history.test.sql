-- T-26 cronologia del turno (R-90; 07 shift_history). TC-379
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 12:00');
-- azioni su s3 e su un altro turno
select tt.login('Marco Polo');
select null from (select tt.err('select ' || tt.op_sql('request_end', 's3', '2026-11-26 12:00')) as r) _prep where r is null;  -- preparazione: non stampa "ok" (pg_prove)
reset role;
select tt.login('Giulia Bianchi');
select null from (select tt.err(format('select deny_end(p_time_entry_id => %L)', tt.entry(tt.s('s3'), 'Marco Polo'))) as r) _prep where r is null;  -- preparazione: non stampa "ok" (pg_prove)
reset role;
select tt.login('Massimiliano', 'aal2');
select null from (select tt.err(tt.save_sql(jsonb_set(tt.draft_of(tt.s('s5')), '{notes}', '"nuove note"'), true)) as r) _prep where r is null;  -- preparazione: non stampa "ok" (pg_prove)
reset role;

select tt.login('Giulia Bianchi');
select tt.set('h', tt.call(format('shift_history(p_shift_id => %L)', tt.s('s3')))::text);
reset role;
create function tt.h() returns setof jsonb language sql as $$ select r from jsonb_array_elements(coalesce((tt.get('h')::jsonb)->'data', tt.get('h')::jsonb)) r $$;
select ok((select count(*) from tt.h()) >= 2, 'TC-379 [T-26] righe di s3');
select ok(not exists(select 1 from tt.h() r where r->>'action' = 'shift.updated'), 'TC-379 [T-26] nessuna riga dell''altro turno');
select ok((select bool_and(r ?& array['at','action','text']) from tt.h() r), 'TC-379 [T-26] at, action, text');
select ok((select bool_and(not (r ?| array['before','after'])) from tt.h() r), 'TC-379 [T-26] senza before/after');
select ok((select bool_and(a >= b) from (select (r->>'at')::timestamptz a, lead((r->>'at')::timestamptz) over () b from tt.h() r) q where b is not null),
  'TC-379 [T-26] in ordine decrescente');
select ok(exists(select 1 from tt.h() r where r->>'action' = 'end.requested' and r->>'text' like '%Marco Polo%'), 'TC-379 [T-26] testo di R-90 con il nome');
select tt.login('Luca Testa');
select is(tt.err(format('select shift_history(p_shift_id => %L)', tt.s('s5'))), 'FORBIDDEN', 'TC-379 [T-26] Luca su s5 → FORBIDDEN');
reset role;

select * from finish();
rollback;
