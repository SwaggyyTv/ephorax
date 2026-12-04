-- T-03 RLS e permessi di base (docs/03, 07 regole 1-2, 15).
-- TC-20 TC-21 TC-22 TC-49 TC-53 TC-54 TC-55 TC-236. Dati: seed di T-04 (docs/13: "adesso" = gio 26/11 07:40).
--
-- Aiuti del test nello schema tt (creato e buttato con il rollback):
--   tt.uid(nome), tt.shift(progetto, giorno), tt.login(nome, aal), tt.as_anon(), tt.try(sql)
--   tt.login cambia ruolo e JWT: prima di chiamarlo di nuovo serve "reset role".
--   tt.try esegue uno statement con i permessi del ruolo corrente e restituisce 'ok:<righe>' o 'err:<sqlstate>'.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- ---------- aiuti ----------
create schema tt;
grant usage on schema tt to anon, authenticated;
create function tt.uid(p text) returns uuid language sql stable security definer set search_path = public as
  $$ select id from profiles where legal_name = p $$;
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

-- ---------- TC-20 [T-03] Davide legge solo le sue time_entries ----------
select tt.login('Davide Ricci');
select results_eq($$ select distinct profile_id from time_entries $$, $$ values (tt.uid('Davide Ricci')) $$,
  'TC-20 [T-03] Davide vede solo le sue timbrature');
select is((select count(*)::int from time_entries), 1, 'TC-20 [T-03] Davide vede la sua timbratura di s9');
reset role;

-- ---------- TC-21 [T-03] Giulia TL di s3 vede tutte le time_entries di s3 ----------
select tt.login('Giulia Bianchi');
select is((select count(*)::int from time_entries where shift_id = tt.shift('VIP-A', '2026-11-26')), 3,
  'TC-21 [T-03] Giulia TL di s3 vede le 3 timbrature di s3 (Giulia, Marco, Luca)');
reset role;

-- ---------- TC-22 [T-03] operatore save_shift → FORBIDDEN ----------
select tt.login('Luca Testa');
select throws_ok($$ select save_shift(p_draft => '{}'::jsonb, p_force => false) $$, 'P0001', 'FORBIDDEN',
  'TC-22 [T-03] operatore chiama save_shift: FORBIDDEN');
reset role;

-- ---------- TC-54 [T-03] admin aal1: save_shift, decide_leave → FORBIDDEN ----------
select tt.login('Massimiliano', 'aal1');
select throws_ok($$ select save_shift(p_draft => '{}'::jsonb, p_force => false) $$, 'P0001', 'FORBIDDEN',
  'TC-54 [T-03] admin senza MFA: save_shift FORBIDDEN');
select throws_ok(
  $$ select decide_leave(p_leave_id => tt.leave('Luca Testa'), p_approve => true) $$, 'P0001', 'FORBIDDEN',
  'TC-54 [T-03] admin senza MFA: decide_leave FORBIDDEN');
reset role;

-- ---------- TC-55 [T-03] anon non esegue nessuna RPC ----------
select tt.as_anon();
select throws_ok($$ select save_shift(p_draft => '{}'::jsonb, p_force => false) $$, '42501', null,
  'TC-55 [T-03] anon: save_shift senza execute');
select throws_ok($$ select request_leave(p_start => '2026-12-10', p_end => '2026-12-11', p_note => null) $$, '42501', null,
  'TC-55 [T-03] anon: request_leave senza execute');
reset role;

-- ---------- TC-49 e TC-53 [T-03] utente disattivato con JWT ancora valido ----------
-- La disattivazione è fatta qui senza trigger (session_replication_role), il test riguarda solo cosa vede dopo.
set local session_replication_role = replica;
update profiles set active = false where id = tt.uid('Luca Testa');
set local session_replication_role = origin;
select tt.login('Luca Testa');
select throws_ok($$ select request_leave(p_start => '2026-12-10', p_end => '2026-12-11', p_note => null) $$,
  'P0001', 'NOT_AUTHENTICATED', 'TC-49 [T-03] utente disattivato: request_leave NOT_AUTHENTICATED');
select is_empty($$ select 1 from shifts $$, 'TC-53 [T-03] utente disattivato non legge shifts');
select is_empty($$ select 1 from time_entries $$, 'TC-53 [T-03] utente disattivato non legge time_entries');
reset role;

-- ---------- TC-236 [T-03] utente Auth senza profilo ----------
insert into auth.users (id, email) values ('f0f00000-0000-4000-a000-0000000003a1', 't03.noprofile@test.invalid');
select tt.login_id('f0f00000-0000-4000-a000-0000000003a1');
select throws_ok($$ select request_leave(p_start => '2026-12-10', p_end => '2026-12-11', p_note => null) $$,
  'P0001', 'NOT_AUTHENTICATED', 'TC-236 [T-03] senza profilo: NOT_AUTHENTICATED');
select is_empty($$ select 1 from shifts union all select 1 from profiles $$, 'TC-236 [T-03] senza profilo: select senza righe');
reset role;

select * from finish();
rollback;
