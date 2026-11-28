-- T-19 vincoli di resolve_out_of_zone (R-36; 07 resolve_out_of_zone). TC-340
-- Seed: Luca fuori zona su s3 (entrata 07:31). Si aggiunge una sua pausa alle 07:50.
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 12:00');
insert into breaks (client_op_id, time_entry_id, started_at, ended_at)
values (gen_random_uuid(), tt.entry(tt.s('s3'), 'Luca Testa'), tt.utc('2026-11-26 07:50'), tt.utc('2026-11-26 08:00'));
create function tt.oz(p_mode text, p_at text) returns text language sql as $$
  select format('select resolve_out_of_zone(p_time_entry_id => %L, p_mode => %L, p_arrival_at => %s)',
    tt.entry(tt.s('s3'), 'Luca Testa'), p_mode, case when p_at is null then 'null' else quote_literal(tt.utc(p_at)) end) $$;
grant execute on function tt.oz(text, text) to authenticated;

select tt.login('Marco Polo');
select is(tt.err(tt.oz('confirmed_on_site', null)), 'FORBIDDEN', 'TC-340 [T-19] Marco non TL → FORBIDDEN');
reset role;

select tt.login('Giulia Bianchi');
select is(tt.err(tt.oz('arrival_corrected', '2026-11-25 07:35')), 'VALIDATION', 'TC-340 [T-19] arrivo il giorno prima → VALIDATION');
select is(tt.err(tt.oz('arrival_corrected', '2026-11-26 07:55')), 'VALIDATION', 'TC-340 [T-19] arrivo dopo la prima pausa → VALIDATION');
select is(tt.err(tt.oz('arrival_corrected', '2026-11-26 05:20')), 'VALIDATION', 'TC-340 [T-19] arrivo prima di starts_at − 120 min → VALIDATION');
select is(tt.err(tt.oz('arrival_corrected', null)), 'VALIDATION', 'TC-340 [T-19] arrival_corrected senza orario → VALIDATION');
select is(tt.err(tt.oz('confirmed_on_site', null)), 'ok', 'TC-340 [T-19] Era sul punto');
reset role;
select is((select clock_in_at from time_entries where id = tt.entry(tt.s('s3'), 'Luca Testa')), tt.utc('2026-11-26 07:31'), 'TC-340 [T-19] orario invariato');
select is((select oz_resolution::text from time_entries where id = tt.entry(tt.s('s3'), 'Luca Testa')), 'confirmed_on_site', 'TC-340 [T-19] confirmed_on_site');
select is(tt.audits('oz.confirmed'), 1, 'TC-340 [T-19] oz.confirmed nel registro');
select isnt((select before from audit_log where action = 'oz.confirmed'), null, 'TC-340 [T-19] registro con il vecchio valore');
select isnt((select after from audit_log where action = 'oz.confirmed'), null, 'TC-340 [T-19] registro con il nuovo valore');

select tt.login('Giulia Bianchi');
select is(tt.err(tt.oz('confirmed_on_site', null)), 'INVALID_STATE', 'TC-340 [T-19] timbratura non più fuori zona → INVALID_STATE');
reset role;

select * from finish();
rollback;
