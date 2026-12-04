-- TC-218 [T-03] funzioni di supporto di docs/03 (auth_role, is_active_user, is_mfa, is_admin, is_tl_of,
-- is_on_shift, shares_shift_with, can_see_shift, is_channel_member). Dati: seed di T-04.
-- Aiuti tt: vedi t03-rls-core.test.sql (copia identica).
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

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
create function tt.channel(p_kind text, p_project text default null) returns uuid language sql stable security definer
  set search_path = public as
  $$ select c.id from chat_channels c left join projects p on p.id = c.project_id
     where c.kind::text = p_kind and (p_project is null or p.code_name = p_project) $$;
grant execute on function tt.channel(text, text) to authenticated;
-- cambio pending di s5 da Davide a Marco (can_see_shift per il destinatario)
insert into shift_swaps (shift_id, from_profile, to_profile)
  values (tt.shift('Evento Milano', '2026-11-27'), tt.uid('Davide Ricci'), tt.uid('Marco Polo'));

-- ---------- ruolo, attivo, MFA, admin ----------
select tt.login('Luca Testa');
select is(auth_role(), 'operator', 'TC-218 [T-03] auth_role di Luca = operator');
select is(is_active_user(), true, 'TC-218 [T-03] Luca attivo');
select is(is_admin(), false, 'TC-218 [T-03] Luca non Ã¨ admin');
reset role;
select tt.login('Luca Testa', 'aal2');
select is(is_admin(), false, 'TC-218 [T-03] Luca con aal2 non Ã¨ admin');
reset role;
select tt.login('Massimiliano', 'aal1');
select is(auth_role(), 'admin', 'TC-218 [T-03] auth_role di Massimiliano = admin');
select is(is_mfa(), false, 'TC-218 [T-03] aal1: is_mfa = false');
select is(is_admin(), false, 'TC-218 [T-03] admin con aal1: is_admin = false');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(is_mfa(), true, 'TC-218 [T-03] aal2: is_mfa = true');
select is(is_admin(), true, 'TC-218 [T-03] admin con aal2: is_admin = true');
reset role;

-- ---------- turni ----------
select tt.login('Giulia Bianchi');
select is(is_tl_of(tt.shift('VIP-A', '2026-11-26')), true, 'TC-218 [T-03] Giulia is_tl_of(s3)');
reset role;
select tt.login('Luca Testa');
select is(is_tl_of(tt.shift('VIP-A', '2026-11-26')), false, 'TC-218 [T-03] Luca non Ã¨ TL di s3');
select is(is_on_shift(tt.shift('VIP-A', '2026-11-26')), true, 'TC-218 [T-03] Luca is_on_shift(s3)');
select is(is_on_shift(tt.shift('Evento Milano', '2026-11-27')), false, 'TC-218 [T-03] Luca non Ã¨ su s5');
select is(shares_shift_with(tt.uid('Giulia Bianchi')), true, 'TC-218 [T-03] Luca condivide turni con Giulia');
select is(shares_shift_with(tt.uid('Sara Marini')), false, 'TC-218 [T-03] Luca non condivide turni con Sara');
select is(can_see_shift(tt.shift('Evento Milano', '2026-11-27')), false, 'TC-218 [T-03] Luca non vede s5');
reset role;
select tt.login('Marco Polo');
select is(can_see_shift(tt.shift('Evento Milano', '2026-11-27')), true,
  'TC-218 [T-03] Marco vede s5: Ã¨ destinatario di un cambio pending');
reset role;

-- ---------- canali ----------
select tt.login('Luca Testa');
select is(is_channel_member(tt.channel('announcements')), true, 'TC-218 [T-03] Annunci: Luca membro');
select is(is_channel_member(tt.channel('k9')), false, 'TC-218 [T-03] Canale K9: Luca no');
select is(is_channel_member(tt.channel('project', 'VIP-A')), true, 'TC-218 [T-03] VIP-A: Luca membro (turni di questa settimana)');
reset role;
select tt.login('Marco Polo');
select is(is_channel_member(tt.channel('k9')), true, 'TC-218 [T-03] Canale K9: Marco (K9) membro');
select is(is_channel_member(tt.channel('project', 'VIP-B')), false, 'TC-218 [T-03] VIP-B: Marco mai assegnato, no');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(is_channel_member(tt.channel('k9')), true, 'TC-218 [T-03] Canale K9: admin membro');
reset role;
-- D-19: 30 giorni dopo l'ultimo turno. L'ultimo turno di Luca su VIP-A finisce ven 27/11 19:30.
select set_config('app.now', '2026-12-27 18:00:00+00', true);
select tt.login('Luca Testa');
select is(is_channel_member(tt.channel('project', 'VIP-A')), true, 'TC-218 [T-03] VIP-A dopo 30 giorni meno mezz''ora: ancora membro');
reset role;
select set_config('app.now', '2026-12-27 19:00:00+00', true);
select tt.login('Luca Testa');
select is(is_channel_member(tt.channel('project', 'VIP-A')), false, 'TC-218 [T-03] VIP-A oltre 30 giorni: non piÃ¹ membro');
reset role;
select set_config('app.now', '2026-11-26 06:40:00+00', true);

-- ---------- disattivato ----------
set local session_replication_role = replica;
update profiles set active = false where id = tt.uid('Luca Testa');
set local session_replication_role = origin;
select tt.login('Luca Testa');
select is(auth_role(), null, 'TC-218 [T-03] disattivato: auth_role NULL');
select is(is_active_user(), false, 'TC-218 [T-03] disattivato: is_active_user = false');
reset role;

select * from finish();
rollback;
