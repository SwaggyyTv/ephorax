-- T-10. Registro delle anagrafiche: trigger audit_master_data (04 Trigger di integrità; 05 Registro `master.updated`;
-- principio 4: ogni modifica ha un autore). TC-113, TC-285.
--
-- Scrive `master.updated` solo per le modifiche dirette dei client (pannello, ruolo `authenticated`): le RPC (security
-- definer, girano come `postgres`) e le Edge Functions (service role) scrivono già i loro codici (`user.created`, ...).
-- Il trigger gira con i permessi di chi aggiorna, così `current_user` dice chi è; la riga nel registro la scrive
-- `audit_master_write`, che accetta solo chiamate da dentro un trigger (pg_trigger_depth() > 0): un client non può
-- usarla come RPC per scrivere righe false nel registro.
-- before/after: per un update solo i campi cambiati (senza updated_at); per insert e delete la riga intera.
-- entity_id: id della riga, oppure la chiave testuale (settings.key, *.code); per i requisiti "tipo:certificazione".

create function audit_master_write(p_entity text, p_entity_id text, p_before jsonb, p_after jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() < 1 then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  insert into audit_log (at, actor_id, action, entity, entity_id, before, after)
  values (app_now(), auth.uid(), 'master.updated', p_entity, p_entity_id, p_before, p_after);
end $$;
revoke execute on function audit_master_write(text, text, jsonb, jsonb) from public, anon;
grant execute on function audit_master_write(text, text, jsonb, jsonb) to authenticated;

create function audit_master_data() returns trigger
language plpgsql set search_path = public as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'updated_at' end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'updated_at' end;
  r jsonb := coalesce(n, o);
  b jsonb;
  a jsonb;
  k text;
  id text;
begin
  if current_user <> 'authenticated' or auth.uid() is null then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    b := '{}'::jsonb;
    a := '{}'::jsonb;
    for k in select jsonb_object_keys(n) loop
      if (o -> k) is distinct from (n -> k) then
        b := b || jsonb_build_object(k, o -> k);
        a := a || jsonb_build_object(k, n -> k);
      end if;
    end loop;
    if a = '{}'::jsonb then
      return null; -- update senza cambi: niente riga
    end if;
  else
    b := o;
    a := n;
  end if;
  id := case tg_table_name
    when 'settings' then r ->> 'key'
    when 'certification_types' then r ->> 'code'
    when 'project_types' then r ->> 'code'
    when 'project_type_requirements' then (r ->> 'project_type') || ':' || (r ->> 'cert_code')
    else r ->> 'id'
  end;
  perform audit_master_write(tg_table_name, id, b, a);
  return null;
end $$;
revoke execute on function audit_master_data() from public, anon, authenticated;

create trigger t_audit_master after insert or update or delete on profiles
  for each row execute function audit_master_data();
create trigger t_audit_master after insert or update or delete on operator_certifications
  for each row execute function audit_master_data();
create trigger t_audit_master after insert or update or delete on dogs
  for each row execute function audit_master_data();
create trigger t_audit_master after insert or update or delete on dog_handlers
  for each row execute function audit_master_data();
create trigger t_audit_master after insert or update or delete on projects
  for each row execute function audit_master_data();
create trigger t_audit_master after insert or update or delete on project_types
  for each row execute function audit_master_data();
create trigger t_audit_master after insert or update or delete on project_type_requirements
  for each row execute function audit_master_data();
create trigger t_audit_master after insert or update or delete on certification_types
  for each row execute function audit_master_data();
create trigger t_audit_master after insert or update or delete on settings
  for each row execute function audit_master_data();

-- ---------- guard_profile_update (T-10, TC-286) ----------
-- La regola "nessuno si toglie da solo active o il ruolo admin" vale per chi modifica dal client (ruolo
-- authenticated): con la service role o da superuser auth.uid() può restare quello di una sessione precedente e non
-- dice chi sta modificando. La regola "mai zero admin attivi" resta per tutti.
create or replace function guard_profile_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not is_admin() and current_user <> 'postgres' and (
       new.id is distinct from old.id or new.full_name is distinct from old.full_name
    or new.email is distinct from old.email or new.system_role is distinct from old.system_role
    or new.works_shifts is distinct from old.works_shifts or new.is_k9 is distinct from old.is_k9
    or new.active is distinct from old.active or new.created_at is distinct from old.created_at) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if current_user = 'authenticated' and auth.uid() = old.id and (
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
revoke execute on function guard_profile_update() from public, anon, authenticated;

-- ---------- revoke_user_sessions (T-10: set-user-active e reset-mfa, 07) ----------
-- Revoca tutte le sessioni di un utente (cancellando le sessioni cadono anche i refresh token). L'API admin di Auth
-- ha signOut solo con il token dell'utente stesso: per questo una funzione SQL, solo per la service role.
create function revoke_user_sessions(p_user uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from auth.sessions where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function revoke_user_sessions(uuid) to service_role;
