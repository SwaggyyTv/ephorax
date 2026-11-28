-- T-03 profili (docs/03 profiles, guard_profile_update, profile_directory).
-- TC-51 TC-52 TC-118. Dati: seed di T-04. Aiuti tt: vedi t03-rls-core.test.sql (copia identica).
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- ---------- aiuti ----------
create schema tt;
grant usage on schema tt to anon, authenticated;
create function tt.uid(p text) returns uuid language sql stable security definer set search_path = public as
  $$ select id from profiles where full_name = p $$;
create function tt.shift(p_project text, p_day date) returns uuid language sql stable security definer set search_path = public as
  $$ select s.id from shifts s join projects p on p.id = s.project_id
     where p.code_name = p_project and (s.starts_at at time zone 'Europe/Rome')::date = p_day $$;
create or replace function tt.leave(p_name text) returns uuid language sql stable security definer set search_path = public as
  $$ select id from leave_requests where profile_id = tt.uid(p_name) order by start_date limit 1 $$;
create function tt.login_id(p_id uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('request.jwt.claim.sub', p_id::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tt.login(p_name text, p_aal text default 'aal1') returns void language sql as
  $$ select tt.login_id(tt.uid(p_name), p_aal) $$;
create function tt.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('role', 'anon', true);
end $$;
create function tt.try(p_sql text) returns text language plpgsql as $$
declare n bigint;
begin
  execute p_sql; get diagnostics n = row_count; return 'ok:' || n;
exception when others then return 'err:' || sqlstate;
end $$;
grant execute on all functions in schema tt to anon, authenticated;
do $$ begin execute format('alter database %I set app.test_mode = %L', current_database(), 'on'); end $$;
select set_config('app.now', '2026-11-26 06:40:00+00', true);
create function tt.n_profiles() returns int language sql stable security definer set search_path = public as
  $$ select count(*)::int from profiles $$;
grant execute on function tt.n_profiles() to authenticated;

-- ---------- TC-51 [T-03] Luca non cambia works_shifts / is_k9 su sé stesso ----------
select tt.login('Luca Testa');
select throws_ok($$ update profiles set works_shifts = false where id = tt.uid('Luca Testa') $$, null, null,
  'TC-51 [T-03] Luca: works_shifts su sé stesso rifiutato');
select throws_ok($$ update profiles set is_k9 = true where id = tt.uid('Luca Testa') $$, null, null,
  'TC-51 [T-03] Luca: is_k9 su sé stesso rifiutato');

-- ---------- TC-52 [T-03] operatore non cambia system_role / active; phone e locale passano ----------
select throws_ok($$ update profiles set system_role = 'admin' where id = tt.uid('Luca Testa') $$, null, null,
  'TC-52 [T-03] Luca: system_role su sé stesso rifiutato');
select throws_ok($$ update profiles set active = false where id = tt.uid('Luca Testa') $$, null, null,
  'TC-52 [T-03] Luca: active su sé stesso rifiutato');
select is(tt.try($$ update profiles set phone = '+39 333 000 0000' where id = tt.uid('Luca Testa') $$), 'ok:1',
  'TC-52 [T-03] Luca: phone su sé stesso passa');
select is(tt.try($$ update profiles set locale = 'en' where id = tt.uid('Luca Testa') $$), 'ok:1',
  'TC-52 [T-03] Luca: locale su sé stesso passa');
select isnt(tt.try($$ update profiles set phone = '+39 333 000 0000' where id = tt.uid('Giulia Bianchi') $$), 'ok:1',
  'TC-52 [T-03] Luca: phone di Giulia non passa');
reset role;
select results_eq($$ select system_role::text, active, works_shifts, is_k9, phone, locale from profiles where id = tt.uid('Luca Testa') $$,
  $$ values ('operator'::text, true, true, false, '+39 333 000 0000'::text, 'en'::text) $$,
  'TC-52 [T-03] sul profilo di Luca sono cambiati solo phone e locale');

-- ---------- TC-118 [T-03] profile_directory(): tutti i profili, niente telefono né email ----------
select tt.login('Davide Ricci');
select is((select count(*)::int from profile_directory()), tt.n_profiles(),
  'TC-118 [T-03] Davide: profile_directory ha tutti i profili');
-- docs/13 dice "anche Sara con cui non ha turni", ma nel seed Davide è con Sara su s5 e s7 (DECISIONI.md, Test).
-- La parte "persona senza turni in comune" si prova con Luca, che non lavora mai con Sara.
reset role;
select tt.login('Luca Testa');
select ok(exists(select 1 from profile_directory() where full_name = 'Sara Marini'),
  'TC-118 [T-03] Luca vede Sara, con cui non ha turni, nella directory');
select set_eq($$ select jsonb_object_keys(to_jsonb(d)) from profile_directory() d $$,
  $$ values ('id'), ('full_name'), ('is_k9'), ('works_shifts'), ('active') $$,
  'TC-118 [T-03] solo id, nome, K9, turni, attivo: niente telefono né email');
reset role;
select tt.as_anon();
select throws_ok($$ select * from profile_directory() $$, '42501', null, 'TC-118 [T-03] anon non chiama profile_directory');
reset role;

select * from finish();
rollback;
