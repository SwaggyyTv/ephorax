-- T-18 Fine turno e conferma del TL (05 R-25, R-30, R-32b; 06 Timbratura; 07 cancel_end_request, confirm_end, deny_end; 11).
-- request_end è già completo (0007, involucro della coda in 0008). Registro: end.cancelled, end.confirmed, end.denied
-- (05, tabella del registro).

-- dati comuni per notifiche e registro: turno, progetto, nome della persona
create function end_payload(v time_entries) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('shift_id', v.shift_id,
    'project', (select p.code_name from shifts s join projects p on p.id = s.project_id where s.id = v.shift_id),
    'name', (select full_name from profiles where id = v.profile_id))
$$;

-- ---------- cancel_end_request (07; R-30 punto 3): solo il proprietario, solo con richiesta in attesa. Online ----------
create function cancel_end_request(p_shift_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v time_entries;
begin
  perform assert_active_user();
  select * into v from time_entries
    where shift_id = p_shift_id and profile_id = auth.uid() and clock_out_at is null for update;
  if not found or v.end_requested_at is null then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  update time_entries set end_requested_at = null where id = v.id;
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), v.profile_id, 'end.cancelled', 'time_entries', v.id::text, end_payload(v));
  return jsonb_build_object('ok', true);
end $$;

-- TL del turno (non sulla propria timbratura) o admin; poi la richiesta deve esserci (TC-333)
create function lock_end_request(p_time_entry_id uuid) returns time_entries
language plpgsql security definer set search_path = public as $$
declare
  v time_entries;
begin
  perform assert_active_user();
  select * into v from time_entries where id = p_time_entry_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if not (is_admin() or (is_tl_of(v.shift_id) and v.profile_id <> auth.uid())) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if v.end_requested_at is null or v.clock_out_at is not null then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  return v;
end $$;

-- ---------- confirm_end (07; R-30 punto 4): uscita = ora della richiesta, pausa aperta chiusa, closed_by self ----------
create function confirm_end(p_time_entry_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v time_entries := lock_end_request(p_time_entry_id);
  v_closed boolean;
begin
  update breaks set ended_at = greatest(v.end_requested_at, started_at + interval '1 second')
    where time_entry_id = v.id and ended_at is null;
  update time_entries set clock_out_at = greatest(v.end_requested_at, clock_in_at + interval '1 second'), closed_by = 'self'
    where id = v.id;
  perform notify(v.profile_id, 'end_confirmed', end_payload(v));
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), auth.uid(), 'end.confirmed', 'time_entries', v.id::text, end_payload(v) || jsonb_build_object('at', v.end_requested_at));
  -- R-32b: con l'ultima uscita il servizio si chiude da solo
  v_closed := autoclose_service(v.shift_id);
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('service_closed', v_closed));
end $$;

-- ---------- deny_end (07; R-30 punto 4): la richiesta si toglie, end_denied all'operatore ----------
create function deny_end(p_time_entry_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v time_entries := lock_end_request(p_time_entry_id);
begin
  update time_entries set end_requested_at = null where id = v.id;
  perform notify(v.profile_id, 'end_denied', end_payload(v));
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), auth.uid(), 'end.denied', 'time_entries', v.id::text, end_payload(v));
  return jsonb_build_object('ok', true);
end $$;

revoke all on function end_payload(time_entries), lock_end_request(uuid) from public, anon, authenticated;
revoke all on function cancel_end_request(uuid), confirm_end(uuid), deny_end(uuid) from public, anon;
grant execute on function cancel_end_request(uuid), confirm_end(uuid), deny_end(uuid) to authenticated;
