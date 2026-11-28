-- T-03. Funzioni di supporto, guardia dei profili, RLS e storage (docs/03; 04 guard_profile_update; 15 Accesso).
-- Le scritture di business passano dalle RPC (0003_rpc.sql): qui per i client restano solo lettura,
-- anagrafiche per l'admin (aal2), phone/locale sul proprio profilo e i messaggi di chat.

-- Le nuove funzioni di public non sono eseguibili da anon né da public (07; TC-216).
alter default privileges in schema public revoke execute on functions from public, anon;

-- ---------- funzioni di supporto (03) ----------
create function auth_role() returns text
language sql stable security definer set search_path = public as $$
  select system_role::text from profiles where id = auth.uid() and active
$$;

create function is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and active)
$$;

create function is_mfa() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

create function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth_role() = 'admin', false) and is_mfa()
$$;

create function is_tl_of(p_shift uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from shift_assignments
                where shift_id = p_shift and profile_id = auth.uid() and is_team_leader)
$$;

create function is_on_shift(p_shift uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from shift_assignments where shift_id = p_shift and profile_id = auth.uid())
$$;

create function shares_shift_with(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(
    select 1
    from shift_assignments me
    join shift_assignments other on other.shift_id = me.shift_id
    join shifts s on s.id = me.shift_id
    where me.profile_id = auth.uid() and other.profile_id = p_profile and s.deleted_at is null)
$$;

create function can_see_shift(p_shift uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or is_on_shift(p_shift)
      or exists(select 1 from shift_swaps
                where shift_id = p_shift and to_profile = auth.uid() and status = 'pending')
$$;

-- D-19: progetto fino a project_chat_access_days dopo la fine dell'ultimo turno (o turno futuro)
create function is_channel_member(p_channel uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_active_user() and coalesce((
    select case c.kind
      when 'announcements' then true
      when 'k9' then is_admin() or exists(select 1 from profiles where id = auth.uid() and is_k9)
      when 'project' then is_admin() or exists(
        select 1 from shifts s join shift_assignments a on a.shift_id = s.id
        where s.project_id = c.project_id and s.deleted_at is null and a.profile_id = auth.uid()
          and s.ends_at > app_now() - make_interval(days =>
                (select (value #>> '{}')::int from settings where key = 'project_chat_access_days')))
      else is_admin()
    end
    from chat_channels c where c.id = p_channel), false)
$$;

-- aiuti delle policy (security definer: niente RLS annidata)
create function can_see_live_shift(p_shift uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin()
      or (can_see_shift(p_shift) and exists(select 1 from shifts where id = p_shift and deleted_at is null))
$$;

create function can_see_project(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or exists(
    select 1 from shifts s where s.project_id = p_project and s.deleted_at is null and can_see_shift(s.id))
$$;

-- cani dei propri turni e il proprio cane
create function can_see_dog(p_dog uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin()
      or exists(select 1 from dogs where id = p_dog and owner_id = auth.uid())
      or exists(select 1 from shift_assignments a join shifts s on s.id = a.shift_id
                where a.dog_id = p_dog and s.deleted_at is null and can_see_shift(a.shift_id))
$$;

-- scontrino ancora collegato a una spesa: non si cancella (03, bucket receipts)
create function receipt_in_use(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from expenses where receipt_path = p_path)
$$;

-- profile_directory (03): nomi di tutti, niente telefono né email. Non è una vista.
create function profile_directory()
returns table (id uuid, full_name text, is_k9 boolean, works_shifts boolean, active boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.is_k9, p.works_shifts, p.active from profiles p where is_active_user()
$$;

revoke execute on function auth_role(), is_active_user(), is_mfa(), is_admin(), is_tl_of(uuid), is_on_shift(uuid),
  shares_shift_with(uuid), can_see_shift(uuid), is_channel_member(uuid), can_see_live_shift(uuid), can_see_project(uuid),
  can_see_dog(uuid), receipt_in_use(text), profile_directory() from public, anon;
grant execute on function auth_role(), is_active_user(), is_mfa(), is_admin(), is_tl_of(uuid), is_on_shift(uuid),
  shares_shift_with(uuid), can_see_shift(uuid), is_channel_member(uuid), can_see_live_shift(uuid), can_see_project(uuid),
  can_see_dog(uuid), receipt_in_use(text), profile_directory() to authenticated;

-- ---------- guard_profile_update (03 profiles; 04; 15 "Nessuno si chiude fuori da solo") ----------
-- Dai client (JWT presente): chi non è admin cambia solo phone e locale. Per tutti, anche service role e superuser:
-- nessuno si toglie active o il ruolo admin, e nessun cambio lascia zero admin attivi (LAST_ADMIN).
-- Gira con i permessi di chi aggiorna (non security definer): current_user = 'postgres' vuol dire superuser,
-- migrazioni o un trigger security definer (sync_is_k9), che possono scrivere is_k9.
create function other_active_admins(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id <> p_id and system_role = 'admin' and active)
$$;
revoke execute on function other_active_admins(uuid) from public, anon;
grant execute on function other_active_admins(uuid) to authenticated;

create function guard_profile_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not is_admin() and current_user <> 'postgres' and (
       new.id is distinct from old.id or new.full_name is distinct from old.full_name
    or new.email is distinct from old.email or new.system_role is distinct from old.system_role
    or new.works_shifts is distinct from old.works_shifts or new.is_k9 is distinct from old.is_k9
    or new.active is distinct from old.active or new.created_at is distinct from old.created_at) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if auth.uid() = old.id and (
       (old.active and not new.active)
    or (old.system_role = 'admin' and new.system_role <> 'admin')) then
    raise exception using errcode = 'P0001', message = 'LAST_ADMIN';
  end if;
  if old.system_role = 'admin' and old.active and not (new.system_role = 'admin' and new.active)
     and not other_active_admins(old.id) then
    raise exception using errcode = 'P0001', message = 'LAST_ADMIN';
  end if;
  return new;
end $$;
create trigger t_guard_profile_update before update on profiles
  for each row execute function guard_profile_update();
revoke execute on function guard_profile_update() from public, anon, authenticated;

-- ---------- privilegi delle tabelle ----------
-- In Supabase anon e authenticated hanno tutto sulle tabelle di public: si toglie ogni scrittura,
-- poi si ridà solo dove 03 permette scritture dirette. La lettura resta, filtrata dalla RLS.
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;

grant insert, update on profiles to authenticated;
grant insert, update, delete on operator_certifications, certification_types, dogs, dog_handlers, projects,
  project_types, project_type_requirements, settings, chat_channels to authenticated;
grant insert on chat_messages to authenticated;

-- ---------- RLS su tutte le tabelle ----------
do $$
declare t text;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- profiles
create policy profiles_select on profiles for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or id = (select auth.uid()) or shares_shift_with(id)));
create policy profiles_insert on profiles for insert to authenticated with check ((select is_admin()));
create policy profiles_update on profiles for update to authenticated
  using ((select is_admin()) or (id = (select auth.uid()) and (select is_active_user())))
  with check ((select is_admin()) or id = (select auth.uid()));

-- certificazioni
create policy certs_select on operator_certifications for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or profile_id = (select auth.uid())));
create policy certs_write on operator_certifications for all to authenticated
  using ((select is_admin())) with check ((select is_admin()));

-- cataloghi: lettura a ogni utente attivo, scrittura admin
create policy cert_types_select on certification_types for select to authenticated using ((select is_active_user()));
create policy cert_types_write on certification_types for all to authenticated
  using ((select is_admin())) with check ((select is_admin()));
create policy project_types_select on project_types for select to authenticated using ((select is_active_user()));
create policy project_types_write on project_types for all to authenticated
  using ((select is_admin())) with check ((select is_admin()));
create policy requirements_select on project_type_requirements for select to authenticated using ((select is_active_user()));
create policy requirements_write on project_type_requirements for all to authenticated
  using ((select is_admin())) with check ((select is_admin()));

-- cani e binomi
create policy dogs_select on dogs for select to authenticated
  using ((select is_active_user()) and can_see_dog(id));
create policy dogs_write on dogs for all to authenticated
  using ((select is_admin())) with check ((select is_admin()));
create policy handlers_select on dog_handlers for select to authenticated
  using ((select is_active_user()) and can_see_dog(dog_id));
create policy handlers_write on dog_handlers for all to authenticated
  using ((select is_admin())) with check ((select is_admin()));

-- progetti: luoghi e coordinate solo a chi ci lavora
create policy projects_select on projects for select to authenticated
  using ((select is_active_user()) and can_see_project(id));
create policy projects_write on projects for all to authenticated
  using ((select is_admin())) with check ((select is_admin()));

-- turni e assegnazioni
create policy shifts_select on shifts for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or (deleted_at is null and can_see_shift(id))));
create policy assignments_select on shift_assignments for select to authenticated
  using ((select is_active_user()) and can_see_live_shift(shift_id));

-- timbrature e pause
create policy entries_select on time_entries for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or profile_id = (select auth.uid()) or is_tl_of(shift_id)));
create policy breaks_select on breaks for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or profile_id = (select auth.uid()) or is_tl_of(shift_id)));

-- ferie e cambi
create policy leave_select on leave_requests for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or profile_id = (select auth.uid())));
create policy swaps_select on shift_swaps for select to authenticated
  using ((select is_active_user()) and ((select is_admin())
         or from_profile = (select auth.uid()) or to_profile = (select auth.uid())));

-- spese
create policy reports_select on expense_reports for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or profile_id = (select auth.uid())));
create policy expenses_select on expenses for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or profile_id = (select auth.uid())
         or (shift_id is not null and is_tl_of(shift_id))));

-- chat
create policy channels_select on chat_channels for select to authenticated using (is_channel_member(id));
create policy channels_write on chat_channels for all to authenticated
  using ((select is_admin())) with check ((select is_admin()));
create policy members_select on chat_members for select to authenticated
  using ((select is_active_user()) and profile_id = (select auth.uid()));
create policy messages_select on chat_messages for select to authenticated using (is_channel_member(channel_id));
create policy messages_insert on chat_messages for insert to authenticated
  with check (author_id = (select auth.uid()) and is_channel_member(channel_id)
              and ((select is_admin()) or not exists(select 1 from chat_channels c where c.id = channel_id and c.read_only)));

-- notifiche, token, SOS
create policy notifications_select on notifications for select to authenticated
  using ((select is_active_user()) and profile_id = (select auth.uid()));
create policy push_tokens_select on push_tokens for select to authenticated
  using ((select is_active_user()) and profile_id = (select auth.uid()));
create policy sos_select on sos_events for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or profile_id = (select auth.uid())
         or (shift_id is not null and is_tl_of(shift_id))));

-- solo admin in lettura; client_ops nessuno (nessuna policy)
create policy audit_select on audit_log for select to authenticated using ((select is_admin()));
create policy closures_select on month_closures for select to authenticated using ((select is_admin()));
create policy storage_usage_select on storage_usage for select to authenticated using ((select is_admin()));

-- impostazioni
create policy settings_select on settings for select to authenticated using ((select is_active_user()));
create policy settings_write on settings for all to authenticated
  using ((select is_admin())) with check ((select is_admin()));

-- ---------- storage (03, bucket receipts e archives) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('receipts', 'receipts', false, 2097152, array['image/jpeg']),
  ('archives', 'archives', false, null, array['application/pdf'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- {profile_id}/{yyyy-mm}/{expense_uuid}.jpg, solo nella propria cartella; niente update (nessuna policy)
create policy receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.is_active_user()
    and (storage.foldername(name))[1] = auth.uid()::text
    and name ~ '^[0-9a-f-]{36}/[0-9]{4}-[0-9]{2}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$');
create policy receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_active_user()
    and (public.is_admin() or (storage.foldername(name))[1] = auth.uid()::text));
create policy receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and public.is_active_user()
    and (storage.foldername(name))[1] = auth.uid()::text and not public.receipt_in_use(name));
-- archives: lettura admin; scrittura e cancellazione solo con la service role (Edge Function)
create policy archives_select on storage.objects for select to authenticated
  using (bucket_id = 'archives' and public.is_admin());
