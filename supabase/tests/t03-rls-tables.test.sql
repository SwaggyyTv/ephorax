-- T-03 policy RLS tabella per tabella (docs/03, Policy RLS e matrice; 02 Flusso dei dati; 15 Registro).
-- TC-56 TC-57 TC-58 TC-219…TC-232. Dati: seed di T-04 più le righe aggiunte qui sotto.
-- Aiuti tt: vedi t03-rls-core.test.sql (copia identica). tt.try → 'ok:<righe>' o 'err:<sqlstate>'.
begin;
create extension if not exists pgtap with schema extensions;
select plan(75);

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
create function tt.dog(p text) returns uuid language sql stable security definer set search_path = public as
  $$ select id from dogs where name = p $$;
create function tt.channel(p_kind text, p_project text default null) returns uuid language sql stable security definer
  set search_path = public as
  $$ select c.id from chat_channels c left join projects p on p.id = c.project_id
     where c.kind::text = p_kind and (p_project is null or p.code_name = p_project) $$;
create function tt.n(p_table text) returns int language plpgsql stable security definer set search_path = public as
  $$ declare n int; begin execute format('select count(*) from %I', p_table) into n; return n; end $$;
grant execute on all functions in schema tt to anon, authenticated;

-- ---------- righe aggiunte (come postgres) ----------
insert into shift_swaps (shift_id, from_profile, to_profile)
  values (tt.shift('Evento Milano', '2026-11-27'), tt.uid('Davide Ricci'), tt.uid('Marco Polo'));
insert into audit_log (actor_id, action, entity, entity_id, before, after)
  values (tt.uid('Massimiliano'), 'shift.updated', 'shifts', tt.shift('VIP-A', '2026-11-26')::text,
          '{"notes":"prima"}', jsonb_build_object('shift_id', tt.shift('VIP-A', '2026-11-26'), 'notes', 'dopo'));
insert into month_closures (month, closed_by) values ('2026-10-01', tt.uid('Massimiliano'));
insert into storage_usage (day, receipts_mb, archives_mb, db_mb) values ('2026-11-25', 1, 0, 12);
insert into notifications (profile_id, kind) values (tt.uid('Luca Testa'), 'shift_assigned'), (tt.uid('Giulia Bianchi'), 'shift_assigned');
insert into push_tokens (profile_id, token, platform) values
  (tt.uid('Luca Testa'), 'ExponentPushToken[t03-luca]', 'android'), (tt.uid('Giulia Bianchi'), 'ExponentPushToken[t03-giulia]', 'ios');
insert into client_ops (client_op_id, profile_id, rpc, result) values (gen_random_uuid(), tt.uid('Luca Testa'), 'punch_in', '{"ok":true}');
insert into chat_members (channel_id, profile_id, last_read_at) values
  (tt.channel('project', 'VIP-A'), tt.uid('Luca Testa'), '2026-11-26 06:00+00'),
  (tt.channel('project', 'VIP-A'), tt.uid('Giulia Bianchi'), '2026-11-26 06:00+00');
insert into sos_events (client_op_id, profile_id, shift_id, device_at)
  values (gen_random_uuid(), tt.uid('Luca Testa'), tt.shift('VIP-A', '2026-11-26'), '2026-11-26 06:35+00');

-- ---------- TC-56 [T-03] Luca non scrive in chat con author_id di Giulia ----------
select tt.login('Luca Testa');
select is(tt.try(format($$ insert into chat_messages (channel_id, author_id, body) values (%L, %L, 'ciao') $$,
                        tt.channel('project', 'VIP-A'), tt.uid('Giulia Bianchi'))), 'err:42501',
  'TC-56 [T-03] Luca: messaggio con author_id di Giulia rifiutato');
select is(tt.try(format($$ insert into chat_messages (channel_id, author_id, body) values (%L, %L, 'ciao') $$,
                        tt.channel('project', 'VIP-A'), tt.uid('Luca Testa'))), 'ok:1',
  'TC-56 [T-03] Luca: messaggio suo nel canale VIP-A accettato');
reset role;

-- ---------- TC-57 [T-03] Davide non vede VIP-B ----------
select tt.login('Davide Ricci');
select is_empty($$ select 1 from projects where code_name = 'VIP-B' $$, 'TC-57 [T-03] Davide non vede VIP-B');
select ok(exists(select 1 from projects where code_name = 'VIP-A'), 'TC-57 [T-03] Davide vede VIP-A (è su s3)');

-- ---------- TC-58 [T-03] Davide: audit_log vuoto; shift_history(s3) senza before/after ----------
select is_empty($$ select 1 from audit_log $$, 'TC-58 [T-03] Davide non legge audit_log');
select ok((shift_history(p_shift_id => tt.shift('VIP-A', '2026-11-26')) ->> 'ok')::boolean,
  'TC-58 [T-03] Davide chiama shift_history(s3)');
select ok(not jsonb_path_exists(shift_history(p_shift_id => tt.shift('VIP-A', '2026-11-26')), 'strict $.**.before')
          and not jsonb_path_exists(shift_history(p_shift_id => tt.shift('VIP-A', '2026-11-26')), 'strict $.**.after'),
  'TC-58 [T-03] shift_history senza before/after');
reset role;

-- ---------- TC-219 [T-03] profiles: sé stessi e colleghi di turno ----------
select tt.login('Luca Testa');
select set_eq($$ select legal_name from profiles $$,
  $$ values ('Luca Testa'), ('Giulia Bianchi'), ('Marco Polo'), ('Davide Ricci') $$,
  'TC-219 [T-03] Luca vede sé, Giulia, Marco, Davide; non Sara né Massimiliano');
reset role;
select tt.login('Massimiliano', 'aal2');
select is((select count(*)::int from profiles), tt.n('profiles'), 'TC-219 [T-03] admin aal2 vede tutti i profili');
reset role;
select tt.login('Massimiliano', 'aal1');
select ok(not exists(select 1 from profiles where legal_name = 'Luca Testa'), 'TC-219 [T-03] admin aal1 vale come operatore: non vede Luca');
reset role;

-- ---------- TC-220 [T-03] certificazioni e cataloghi ----------
select tt.login('Luca Testa');
select results_eq($$ select distinct profile_id from operator_certifications $$, $$ values (tt.uid('Luca Testa')) $$,
  'TC-220 [T-03] Luca vede solo le sue certificazioni');
select is((select count(*)::int from certification_types), 4, 'TC-220 [T-03] Luca legge certification_types');
select is((select count(*)::int from project_types), 4, 'TC-220 [T-03] Luca legge project_types');
select is((select count(*)::int from project_type_requirements), 3, 'TC-220 [T-03] Luca legge project_type_requirements');
reset role;
select tt.as_anon();
select is(tt.try('select * from certification_types'), 'ok:0', 'TC-220 [T-03] anon: certification_types nessuna riga');
select is(tt.try('select * from operator_certifications'), 'ok:0', 'TC-220 [T-03] anon: operator_certifications nessuna riga');
select is(tt.try('select * from project_types'), 'ok:0', 'TC-220 [T-03] anon: project_types nessuna riga');
reset role;

-- ---------- TC-221 [T-03] cani dei propri turni e il proprio ----------
select tt.login('Luca Testa');
select set_eq($$ select name from dogs $$, $$ values ('Max'), ('Zeus') $$, 'TC-221 [T-03] Luca vede Max e Zeus, non Ila, Bruno, Tess');
select is_empty(format($$ select 1 from dog_handlers where dog_id not in (%L, %L) $$, tt.dog('Max'), tt.dog('Zeus')),
  'TC-221 [T-03] Luca vede solo i binomi di Max e Zeus');
reset role;
select tt.login('Marco Polo');
select ok(exists(select 1 from dogs where name = 'Max'), 'TC-221 [T-03] Marco vede il suo cane');
reset role;

-- ---------- TC-222 [T-03] turni visibili con can_see_shift ----------
update shifts set deleted_at = '2026-11-26 06:00+00' where id = tt.shift('VIP-A', '2026-11-27');
select tt.login('Luca Testa');
select is_empty(format('select 1 from shifts where id = %L', tt.shift('VIP-A', '2026-11-27')), 'TC-222 [T-03] Luca non vede s4 rimosso');
select is_empty(format('select 1 from shifts where id = %L', tt.shift('Evento Milano', '2026-11-27')), 'TC-222 [T-03] Luca non vede s5');
select is_empty(format('select 1 from shift_assignments where shift_id = %L', tt.shift('Evento Milano', '2026-11-27')),
  'TC-222 [T-03] Luca non vede le assegnazioni di s5');
select ok(exists(select 1 from shifts where id = tt.shift('VIP-A', '2026-11-26')), 'TC-222 [T-03] Luca vede s3');
reset role;
select tt.login('Marco Polo');
select ok(exists(select 1 from shifts where id = tt.shift('Evento Milano', '2026-11-27')), 'TC-222 [T-03] Marco vede s5 (cambio pending)');
select is((select count(*)::int from shift_assignments where shift_id = tt.shift('Evento Milano', '2026-11-27')), 2,
  'TC-222 [T-03] Marco vede le assegnazioni di s5');
reset role;
update shifts set deleted_at = null where id = tt.shift('VIP-A', '2026-11-27');

-- ---------- TC-223 [T-03] pause: le proprie, TL quelle dei suoi turni ----------
select tt.login('Luca Testa');
select results_eq($$ select shift_id, profile_id from breaks $$,
  $$ values (tt.shift('VIP-B', '2026-11-23'), tt.uid('Luca Testa')) $$, 'TC-223 [T-03] Luca vede la sua pausa di s6');
reset role;
select tt.login('Giulia Bianchi');
select is((select count(*)::int from breaks where shift_id in (tt.shift('VIP-B', '2026-11-23'), tt.shift('VIP-A', '2026-11-24'))), 4,
  'TC-223 [T-03] Giulia TL vede tutte le pause di s6 e s1');
reset role;
select tt.login('Davide Ricci');
select is_empty($$ select 1 from breaks $$, 'TC-223 [T-03] Davide non vede pause');
reset role;

-- ---------- TC-224 [T-03] ferie e cambi propri ----------
select tt.login('Luca Testa');
select results_eq($$ select distinct profile_id from leave_requests $$, $$ values (tt.uid('Luca Testa')) $$,
  'TC-224 [T-03] Luca vede solo le sue ferie');
select is_empty($$ select 1 from shift_swaps $$, 'TC-224 [T-03] Luca non vede il cambio Davide → Marco');
reset role;
select tt.login('Marco Polo');
select is((select count(*)::int from shift_swaps where to_profile = tt.uid('Marco Polo')), 1,
  'TC-224 [T-03] Marco vede il cambio di cui è destinatario');
reset role;
select tt.login('Davide Ricci');
select is((select count(*)::int from shift_swaps where from_profile = tt.uid('Davide Ricci')), 1,
  'TC-224 [T-03] Davide vede il cambio che ha chiesto');
reset role;

-- ---------- TC-225 [T-03] spese proprie e del servizio per il TL ----------
select tt.login('Luca Testa');
select results_eq($$ select distinct profile_id from expenses $$, $$ values (tt.uid('Luca Testa')) $$, 'TC-225 [T-03] Luca vede solo le sue spese');
select results_eq($$ select distinct profile_id from expense_reports $$, $$ values (tt.uid('Luca Testa')) $$, 'TC-225 [T-03] Luca vede solo la sua nota');
reset role;
select tt.login('Davide Ricci');
select ok(exists(select 1 from expenses where shift_id = tt.shift('Training K9', '2026-11-23')), 'TC-225 [T-03] Davide vede la sua spesa di s9');
select is_empty(format('select 1 from expenses where profile_id = %L', tt.uid('Sara Marini')), 'TC-225 [T-03] Davide non vede le spese di Sara');
reset role;
select tt.login('Giulia Bianchi');
select is_empty(format('select 1 from expenses where profile_id = %L', tt.uid('Sara Marini')), 'TC-225 [T-03] Giulia non vede le spese di Sara');
reset role;

-- ---------- TC-226 [T-03] chat ----------
select tt.login('Luca Testa');
select is_empty($$ select 1 from chat_channels where kind = 'k9' $$, 'TC-226 [T-03] Luca non vede il Canale K9');
select is_empty($$ select 1 from chat_messages m join chat_channels c on c.id = m.channel_id where c.kind = 'k9' $$,
  'TC-226 [T-03] Luca non legge i messaggi del Canale K9');
select is(tt.try(format($$ insert into chat_messages (channel_id, author_id, body) values (%L, %L, 'ciao') $$,
                        tt.channel('announcements'), tt.uid('Luca Testa'))), 'err:42501',
  'TC-226 [T-03] Luca non scrive negli Annunci');
select results_eq($$ select distinct profile_id from chat_members $$, $$ values (tt.uid('Luca Testa')) $$,
  'TC-226 [T-03] chat_members: Luca vede solo le sue righe');
select isnt(tt.try(format($$ update chat_members set last_read_at = '2026-11-26 06:30+00' where profile_id = %L $$, tt.uid('Luca Testa'))),
  'ok:1', 'TC-226 [T-03] chat_members: niente update diretto (RPC mark_channel_read)');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.try(format($$ insert into chat_messages (channel_id, author_id, body) values (%L, %L, 'Annuncio di prova') $$,
                        tt.channel('announcements'), tt.uid('Massimiliano'))), 'ok:1',
  'TC-226 [T-03] admin aal2 scrive negli Annunci');
select ok(tt.try($$ update chat_messages set body = 'MODIFICATO' $$) ~ '^(ok:0|err:)', 'TC-226 [T-03] admin non modifica messaggi');
select ok(tt.try($$ delete from chat_messages $$) ~ '^(ok:0|err:)', 'TC-226 [T-03] admin non cancella messaggi');
reset role;
select tt.login('Marco Polo');
select ok(tt.try($$ update chat_messages set body = 'MODIFICATO' where author_id = auth.uid() $$) ~ '^(ok:0|err:)',
  'TC-226 [T-03] l''autore non modifica i suoi messaggi');
select ok(tt.try($$ delete from chat_messages where author_id = auth.uid() $$) ~ '^(ok:0|err:)',
  'TC-226 [T-03] l''autore non cancella i suoi messaggi');
reset role;

-- ---------- TC-227 [T-03] notifiche e token propri, client_ops nessuno ----------
select tt.login('Luca Testa');
select results_eq($$ select distinct profile_id from notifications $$, $$ values (tt.uid('Luca Testa')) $$, 'TC-227 [T-03] Luca: solo le sue notifiche');
select results_eq($$ select distinct profile_id from push_tokens $$, $$ values (tt.uid('Luca Testa')) $$, 'TC-227 [T-03] Luca: solo i suoi token');
select is(tt.try('select * from client_ops'), 'ok:0', 'TC-227 [T-03] Luca: client_ops nessuna riga');
reset role;
select tt.login('Giulia Bianchi');
select results_eq($$ select distinct profile_id from notifications $$, $$ values (tt.uid('Giulia Bianchi')) $$, 'TC-227 [T-03] Giulia: solo le sue notifiche');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.try('select * from client_ops'), 'ok:0', 'TC-227 [T-03] admin aal2: client_ops nessuna riga');
reset role;

-- ---------- TC-228 [T-03] SOS: admin, TL del turno, autore ----------
select tt.login('Giulia Bianchi');
select ok(exists(select 1 from sos_events where profile_id = tt.uid('Luca Testa')), 'TC-228 [T-03] Giulia TL di s3 vede lo SOS di Luca');
reset role;
select tt.login('Luca Testa');
select ok(exists(select 1 from sos_events where profile_id = tt.uid('Luca Testa')), 'TC-228 [T-03] Luca vede il suo SOS');
reset role;
select tt.login('Massimiliano', 'aal2');
select ok(exists(select 1 from sos_events where profile_id = tt.uid('Luca Testa')), 'TC-228 [T-03] admin aal2 vede lo SOS');
reset role;
select tt.login('Davide Ricci');
select is_empty($$ select 1 from sos_events $$, 'TC-228 [T-03] Davide (su s3, non TL) non vede lo SOS');
reset role;

-- ---------- TC-229 [T-03] audit_log, month_closures, storage_usage solo admin; registro immutabile ----------
select tt.login('Luca Testa');
select is(tt.try('select * from audit_log'), 'ok:0', 'TC-229 [T-03] operatore: audit_log nessuna riga');
select is(tt.try('select * from month_closures'), 'ok:0', 'TC-229 [T-03] operatore: month_closures nessuna riga');
select is(tt.try('select * from storage_usage'), 'ok:0', 'TC-229 [T-03] operatore: storage_usage nessuna riga');
reset role;
select tt.login('Massimiliano', 'aal2');
select ok((select count(*) from audit_log) > 0, 'TC-229 [T-03] admin aal2 legge audit_log');
select ok((select count(*) from month_closures) > 0, 'TC-229 [T-03] admin aal2 legge month_closures');
select ok((select count(*) from storage_usage) > 0, 'TC-229 [T-03] admin aal2 legge storage_usage');
select ok(tt.try($$ update audit_log set reason = 'x' $$) ~ '^(ok:0|err:)', 'TC-229 [T-03] admin: update di audit_log rifiutato');
select ok(tt.try($$ delete from audit_log $$) ~ '^(ok:0|err:)', 'TC-229 [T-03] admin: delete di audit_log rifiutato');
select ok(tt.try($$ truncate audit_log $$) ~ '^err:', 'TC-229 [T-03] admin: truncate di audit_log rifiutato');
reset role;

-- ---------- TC-230 [T-03] settings: lettura per tutti, scrittura admin ----------
select tt.login('Luca Testa');
select is((select count(*)::int from settings), tt.n('settings'), 'TC-230 [T-03] Luca legge settings');
select ok(tt.try($$ update settings set value = '12' where key = 'sos_stale_minutes' $$) ~ '^(ok:0|err:)',
  'TC-230 [T-03] Luca non aggiorna settings');
reset role;
select tt.login('Massimiliano', 'aal2');
select is((select count(*)::int from settings), tt.n('settings'), 'TC-230 [T-03] admin legge settings');
select is(tt.try($$ update settings set value = '12' where key = 'sos_stale_minutes' $$), 'ok:1', 'TC-230 [T-03] admin aal2 aggiorna settings');
reset role;

-- ---------- TC-231 [T-03] niente scritture dirette sulle tabelle di business ----------
-- insert: rifiutato da privilegi o RLS (42501), prima di qualsiasi vincolo. update/delete: 0 righe o 42501.
create function tt.no_writes() returns text[] language plpgsql as $$
declare
  t record; r text; bad text[] := '{}';
begin
  for t in select * from (values ('time_entries','id'),('breaks','id'),('shifts','notes'),('shift_assignments','id'),
      ('leave_requests','note'),('shift_swaps','id'),('expense_reports','id'),('expenses','note'),('sos_events','id'),
      ('notifications','read_at'),('month_closures','reopen_reason')) v(tab, col) loop
    r := tt.try(format('insert into %I default values', t.tab));
    if r <> 'err:42501' then bad := bad || (t.tab || ' insert ' || r); end if;
    r := tt.try(format('update %I set %I = %I', t.tab, t.col, t.col));
    if r !~ '^(ok:0|err:42501)$' then bad := bad || (t.tab || ' update ' || r); end if;
    r := tt.try(format('delete from %I', t.tab));
    if r !~ '^(ok:0|err:42501)$' then bad := bad || (t.tab || ' delete ' || r); end if;
  end loop;
  return bad;
end $$;
grant execute on function tt.no_writes() to authenticated;
select tt.login('Luca Testa');
select is(tt.no_writes(), '{}'::text[], 'TC-231 [T-03] Luca: nessuna scrittura diretta sulle tabelle di business');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.no_writes(), '{}'::text[], 'TC-231 [T-03] admin aal2: nessuna scrittura diretta sulle tabelle di business');
reset role;

-- ---------- TC-232 [T-03] anagrafiche scritte solo da admin aal2 ----------
insert into auth.users (id, email) values
  ('f0f00000-0000-4000-a000-0000000032a2', 't03.new.aal2@test.invalid'),
  ('f0f00000-0000-4000-a000-0000000032a1', 't03.new.aal1@test.invalid'),
  ('f0f00000-0000-4000-a000-0000000032a0', 't03.new.luca@test.invalid');
create function tt.master_writes(p_tag text, p_user uuid) returns text[] language plpgsql as $$
declare r text[] := '{}';
begin
  r := r || tt.try(format($q$ insert into profiles (id, full_name, email) values (%L, 'Nuovo %s', %L) $q$,
                          p_user, p_tag, 't03.new.' || p_tag || '@test.invalid'));
  r := r || tt.try(format($q$ update profiles set phone = '+39 000 %s' where legal_name = 'Sara Marini' $q$, p_tag));
  r := r || tt.try(format($q$ insert into operator_certifications (profile_id, cert_code, expires_on) values (%L, 'defensive_driving', '2027-06-30') $q$,
                          tt.uid(case p_tag when 'aal2' then 'Luca Testa' when 'aal1' then 'Giulia Bianchi' else 'Marco Polo' end)));
  r := r || tt.try(format($q$ update operator_certifications set expires_on = '2027-12-31' where profile_id = %L and cert_code = 'gun_license' $q$,
                          tt.uid('Sara Marini')));
  r := r || tt.try(format($q$ insert into dogs (name, ownership) values ('Rex %s', 'pool') $q$, p_tag));
  r := r || tt.try($q$ update dogs set notes = 'nota' where name = 'Tess' $q$);
  r := r || tt.try(format($q$ insert into dog_handlers (dog_id, profile_id, valid_from) values (%L, %L, %L) $q$,
                          tt.dog('Ila'), tt.uid('Davide Ricci'),
                          case p_tag when 'aal2' then '2026-12-01' when 'aal1' then '2026-12-02' else '2026-12-03' end));
  r := r || tt.try(format($q$ insert into projects (code_name, project_type, color, location_name, lat, lng)
                             values ('T03-%s', 'event', 'sage', 'Luogo', 45.0, 9.0) $q$, p_tag));
  r := r || tt.try($q$ update projects set location_name = 'Fiera Rho' where code_name = 'Evento Milano' $q$);
  r := r || tt.try(format($q$ insert into project_types (code, label_it, label_en) values ('t03_%s', 'Prova', 'Test') $q$, p_tag));
  r := r || tt.try(format($q$ insert into certification_types (code, label_it, label_en) values ('t03_%s', 'Prova', 'Test') $q$, p_tag));
  r := r || tt.try($q$ update certification_types set label_en = 'Driving licence' where code = 'driving_license' $q$);
  return r;
end $$;
grant execute on function tt.master_writes(text, uuid) to authenticated;
select tt.login('Massimiliano', 'aal2');
select is(tt.master_writes('aal2', 'f0f00000-0000-4000-a000-0000000032a2'), array_fill('ok:1'::text, array[12]),
  'TC-232 [T-03] admin aal2: insert e update su profiles, certificazioni, cani, binomi, progetti, tipi riusciti');
reset role;
select tt.login('Massimiliano', 'aal1');
select is((select count(*)::int from unnest(tt.master_writes('aal1', 'f0f00000-0000-4000-a000-0000000032a1')) x where x = 'ok:1'), 0,
  'TC-232 [T-03] admin aal1: nessuna scrittura sulle anagrafiche');
reset role;
select tt.login('Luca Testa');
select is((select count(*)::int from unnest(tt.master_writes('luca', 'f0f00000-0000-4000-a000-0000000032a0')) x where x = 'ok:1'), 0,
  'TC-232 [T-03] Luca: nessuna scrittura sulle anagrafiche');
reset role;

select * from finish();
rollback;
