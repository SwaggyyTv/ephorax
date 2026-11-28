-- T-11 stato dei cani (R-80; 07 set_dog_status). TC-291
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 07:40');

select tt.login('Luca Testa');
select is(tt.err(format($$ select set_dog_status(p_dog_id => %L, p_status => 'injured') $$, tt.dog('Zeus'))), 'FORBIDDEN', 'TC-291 [T-11] operatore → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select tt.set('r', tt.call(format($$ set_dog_status(p_dog_id => %L, p_status => 'injured') $$, tt.dog('Zeus')))::text);
reset role;
select ok((tt.get('r')::jsonb)->'data'->'affected_shift_ids' ? tt.s('s5')::text, 'TC-291 [T-11] affected_shift_ids contiene s5');
select ok(not ((tt.get('r')::jsonb)->'data'->'affected_shift_ids' ? tt.s('s9')::text), 'TC-291 [T-11] non i turni passati (s9)');
select is((select status::text from dogs where name = 'Zeus'), 'injured', 'TC-291 [T-11] Zeus infortunato');
select is(tt.audits('dog.status'), 1, 'TC-291 [T-11] dog.status nel registro');
select tt.login('Massimiliano', 'aal2');
select ok(exists(select 1 from jsonb_array_elements((tt.call(format('check_conflicts(p_draft => %L::jsonb)', tt.draft_of(tt.s('s5')))))->'data'->'warnings') w
  where w->>'code' = 'dog_unavailable'), 'TC-291 [T-11] avviso dog_unavailable su s5');
reset role;

select * from finish();
rollback;
