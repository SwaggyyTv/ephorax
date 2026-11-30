-- T-16 Timbratura online (05 R-20…R-27, R-30, R-31, R-32b; 07 punch_in, start_break, end_break, request_end; 11).
-- Orologio: app_now(). Orario ufficiale di ogni azione = device_at corretto dello scarto (R-26). Idempotenza con
-- client_ops: stesso client_op_id = stessa risposta, senza rifare niente.

-- ---------- parametri ----------
create function setting_int(p_key text, p_default int) returns int language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::int from settings where key = p_key), p_default) $$;

-- ---------- R-26: orario ufficiale dell'azione ----------
-- t = device_at - (device_now - app_now()). FUTURE_TIME se device_at > device_now o t > app_now(). Online: se t dista più
-- di 120 s da app_now() si usa app_now(). flagged: scarto oltre la soglia, o azione in coda più vecchia di max_offline_age_hours.
create function op_time(p_device_at timestamptz, p_device_now timestamptz, p_offline boolean,
  out t timestamptz, out skew_s int, out flagged boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_now timestamptz := app_now();
  v_skew interval;
begin
  if p_device_at is null or p_device_now is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"device_at":"required"}';
  end if;
  v_skew := p_device_now - v_now;
  t := p_device_at - v_skew;
  if p_device_at > p_device_now or t > v_now then
    raise exception using errcode = 'P0001', message = 'FUTURE_TIME';
  end if;
  if not coalesce(p_offline, false) and abs(extract(epoch from (v_now - t))) > 120 then
    t := v_now;
  end if;
  skew_s := round(extract(epoch from v_skew))::int;
  flagged := abs(skew_s) > setting_int('clock_skew_threshold_seconds', 300)
    or (coalesce(p_offline, false) and v_now - t > make_interval(hours => setting_int('max_offline_age_hours', 24)));
end $$;

-- notifica clock_skew agli admin (R-26)
create function notify_skew(p_profile uuid, p_skew_s int) returns void language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  for a in select id from profiles where system_role = 'admin' and active loop
    perform notify(a, 'clock_skew', jsonb_build_object('name', (select full_name from profiles where id = p_profile), 'minutes', round(abs(p_skew_s) / 60.0)::int));
  end loop;
end $$;

-- distanza in metri (R-22, haversine)
create function haversine_m(p_lat1 double precision, p_lng1 double precision, p_lat2 double precision, p_lng2 double precision)
returns int language sql immutable as $$
  select round(2 * 6371000 * asin(sqrt(
    power(sin(radians(p_lat2 - p_lat1) / 2), 2) + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2))))::int $$;

-- risposta già data per questo client_op_id (R-26 idempotenza)
create function op_replay(p_op uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select result from client_ops where client_op_id = p_op and profile_id = auth.uid() $$;
create function op_save(p_op uuid, p_rpc text, p_result jsonb) returns jsonb language sql security definer set search_path = public as $$
  insert into client_ops (client_op_id, profile_id, rpc, result, created_at) values (p_op, auth.uid(), p_rpc, p_result, app_now())
  on conflict (client_op_id) do nothing;
  select p_result $$;

-- R-32b: su un servizio aperto senza più timbrature aperte, il servizio si chiude nella stessa transazione
create function autoclose_service(p_shift uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare v shifts;
begin
  select * into v from shifts where id = p_shift for update;
  if v.service_status <> 'open' or exists(select 1 from time_entries where shift_id = p_shift and clock_out_at is null) then
    return false;
  end if;
  update shifts set service_status = 'closed',
    service_closed_at = (select max(clock_out_at) from time_entries where shift_id = p_shift),
    service_closed_by = auth.uid(),
    report_owner_id = coalesce(report_owner_id, (select profile_id from shift_assignments where shift_id = p_shift and is_team_leader))
  where id = p_shift;
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), auth.uid(), 'service.closed', 'shifts', p_shift::text, jsonb_build_object('shift_id', p_shift));
  return true;
end $$;

-- ---------- punch_in (07; R-20…R-24, R-26, R-41) ----------
create function punch_in(p_client_op_id uuid, p_shift_id uuid, p_device_at timestamptz, p_device_now timestamptz,
  p_lat double precision, p_lng double precision, p_accuracy_m double precision,
  p_confirm_out_of_zone boolean, p_mocked boolean, p_offline boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_prev jsonb := op_replay(p_client_op_id);
  v_shift shifts;
  v_proj projects;
  v_tl uuid;
  v_t record;
  v_at timestamptz;
  v_lat double precision;
  v_lng double precision;
  v_radius int;
  v_dist int;
  v_oz boolean;
  v_corrected boolean := false;
  v_opened boolean := false;
  v_id uuid;
  v_name text;
  v_payload jsonb;
  v_cur uuid;
  p uuid;
begin
  perform assert_active_user();
  if v_prev is not null then return v_prev; end if;

  -- assegnato, turno non rimosso, works_shifts
  select * into v_shift from shifts where id = p_shift_id;
  if not found or v_shift.deleted_at is not null then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if not exists(select 1 from shift_assignments where shift_id = p_shift_id and profile_id = v_me)
     or not (select works_shifts from profiles where id = v_me) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  v_t := op_time(p_device_at, p_device_now, p_offline);
  v_at := v_t.t;
  -- R-24, poi una sola timbratura aperta per persona (R-20)
  if exists(select 1 from time_entries where shift_id = p_shift_id and profile_id = v_me) then
    raise exception using errcode = 'P0001', message = 'ALREADY_CLOCKED_IN';
  end if;
  if exists(select 1 from time_entries where profile_id = v_me and clock_out_at is null) then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  -- R-20: il turno corrente all'ora t è quello con l'inizio più vicino tra quelli nella finestra
  select s.id into v_cur from shifts s join shift_assignments a on a.shift_id = s.id and a.profile_id = v_me
    where s.deleted_at is null
      and v_at between s.starts_at - make_interval(mins => setting_int('punch_window_before_minutes', 120))
                   and s.ends_at + make_interval(mins => setting_int('punch_window_after_minutes', 360))
    order by abs(extract(epoch from (s.starts_at - v_at))) limit 1;
  if v_cur is distinct from p_shift_id then
    raise exception using errcode = 'P0001', message = 'NO_CURRENT_SHIFT';
  end if;
  if month_is_closed(v_at) then
    raise exception using errcode = 'P0001', message = 'MONTH_CLOSED';
  end if;

  -- R-21: servizio
  select * into v_shift from shifts where id = p_shift_id for update;
  select profile_id into v_tl from shift_assignments where shift_id = p_shift_id and is_team_leader;
  if v_shift.service_status = 'closed' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  if v_shift.service_status = 'not_open' and v_tl is distinct from v_me then
    raise exception using errcode = 'P0001', message = 'SERVICE_NOT_OPEN';
  end if;
  if coalesce(p_offline, false) and v_shift.service_status = 'open' and v_shift.service_opened_at > v_at then
    -- dalla coda: non si lavora prima che il servizio esista
    v_at := v_shift.service_opened_at;
    v_corrected := true;
  end if;

  -- R-22: zona sul luogo del turno (override o progetto); posizione assente o simulata = fuori zona
  select * into v_proj from projects where id = v_shift.project_id;
  v_lat := coalesce(v_shift.override_lat, v_proj.lat);
  v_lng := coalesce(v_shift.override_lng, v_proj.lng);
  v_radius := coalesce(v_shift.override_radius_m, v_proj.radius_m);
  if p_lat is not null and p_lng is not null then
    v_dist := haversine_m(p_lat, p_lng, v_lat, v_lng);
  end if;
  v_oz := v_dist is null or coalesce(p_mocked, false) or v_dist > v_radius + least(coalesce(p_accuracy_m, 0), 50);
  -- R-23: online, fuori zona senza conferma → il client mostra il foglio e richiama
  if v_oz and not coalesce(p_confirm_out_of_zone, false) and not coalesce(p_offline, false) then
    raise exception using errcode = 'P0001', message = 'VALIDATION',
      detail = jsonb_build_object('out_of_zone', true, 'distance_m', v_dist)::text;
  end if;

  insert into time_entries (client_op_id, shift_id, profile_id, clock_in_at, clock_in_lat, clock_in_lng, clock_in_accuracy_m,
    clock_in_distance_m, mock_location, out_of_zone, created_offline, device_clock_skew_s, clock_skew_flag, corrected, created_at)
  values (p_client_op_id, p_shift_id, v_me, v_at, p_lat, p_lng, p_accuracy_m, v_dist, coalesce(p_mocked, false), v_oz,
    coalesce(p_offline, false), v_t.skew_s, v_t.flagged, v_corrected, app_now())
  returning id into v_id;

  v_name := (select full_name from profiles where id = v_me);
  v_payload := jsonb_build_object('shift_id', p_shift_id, 'project', v_proj.code_name);
  if v_shift.service_status = 'not_open' then
    update shifts set service_status = 'open', service_opened_at = v_at where id = p_shift_id;
    v_opened := true;
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
      values (app_now(), v_me, 'service.opened', 'shifts', p_shift_id::text, jsonb_build_object('shift_id', p_shift_id, 'at', v_at));
    for p in select profile_id from shift_assignments where shift_id = p_shift_id loop
      perform notify(p, 'service_opened', v_payload || jsonb_build_object('tl', v_name));
    end loop;
  end if;
  -- registro senza coordinate (15 Dati, TC-320)
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), v_me, 'punch.in', 'time_entries', v_id::text,
            jsonb_build_object('shift_id', p_shift_id, 'name', v_name, 'at', v_at, 'out_of_zone', v_oz,
                               'offline', coalesce(p_offline, false), 'corrected', v_corrected, 'clock_skew_flag', v_t.flagged));
  if v_oz then
    -- R-23: al TL; se è il TL stesso, agli admin
    if v_tl is not null and v_tl <> v_me then
      perform notify(v_tl, 'out_of_zone', v_payload || jsonb_build_object('name', v_name, 'distance', v_dist));
    else
      for p in select id from profiles where system_role = 'admin' and active loop
        perform notify(p, 'out_of_zone', v_payload || jsonb_build_object('name', v_name, 'distance', v_dist));
      end loop;
    end if;
  end if;
  if v_t.flagged then perform notify_skew(v_me, v_t.skew_s); end if;

  return op_save(p_client_op_id, 'punch_in', jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'time_entry_id', v_id, 'out_of_zone', v_oz, 'distance_m', v_dist, 'service_opened', v_opened)));
end $$;

-- timbratura aperta di chi chiama sul turno (07: si trova da shift_id + auth.uid())
create function my_open_entry(p_shift_id uuid) returns time_entries language plpgsql security definer set search_path = public as $$
declare v time_entries;
begin
  if not exists(select 1 from shift_assignments where shift_id = p_shift_id and profile_id = auth.uid())
     and not exists(select 1 from time_entries where shift_id = p_shift_id and profile_id = auth.uid()) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  select * into v from time_entries where shift_id = p_shift_id and profile_id = auth.uid() for update;
  if not found or v.clock_out_at is not null then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  if month_is_closed(v.clock_in_at) then
    raise exception using errcode = 'P0001', message = 'MONTH_CLOSED';
  end if;
  return v;
end $$;

-- ---------- start_break / end_break (07; R-25, R-26) ----------
create function start_break(p_client_op_id uuid, p_shift_id uuid, p_device_at timestamptz, p_device_now timestamptz, p_offline boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_prev jsonb := op_replay(p_client_op_id);
  v time_entries;
  v_t record;
  v_id uuid;
begin
  perform assert_active_user();
  if v_prev is not null then return v_prev; end if;
  v := my_open_entry(p_shift_id);
  v_t := op_time(p_device_at, p_device_now, p_offline);
  if v.end_requested_at is not null or exists(select 1 from breaks where time_entry_id = v.id and ended_at is null)
     or v_t.t < v.clock_in_at or exists(select 1 from breaks where time_entry_id = v.id and ended_at > v_t.t) then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  insert into breaks (client_op_id, time_entry_id, shift_id, profile_id, started_at)
    values (p_client_op_id, v.id, v.shift_id, v.profile_id, v_t.t) returning id into v_id;
  if v_t.flagged then perform notify_skew(v.profile_id, v_t.skew_s); end if;
  return op_save(p_client_op_id, 'start_break', jsonb_build_object('ok', true, 'data', jsonb_build_object('break_id', v_id, 'started_at', v_t.t)));
end $$;

create function end_break(p_client_op_id uuid, p_shift_id uuid, p_device_at timestamptz, p_device_now timestamptz, p_offline boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_prev jsonb := op_replay(p_client_op_id);
  v time_entries;
  v_t record;
  b breaks;
begin
  perform assert_active_user();
  if v_prev is not null then return v_prev; end if;
  v := my_open_entry(p_shift_id);
  v_t := op_time(p_device_at, p_device_now, p_offline);
  select * into b from breaks where time_entry_id = v.id and ended_at is null for update;
  if not found or v_t.t <= b.started_at then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  update breaks set ended_at = v_t.t where id = b.id;
  if v_t.flagged then perform notify_skew(v.profile_id, v_t.skew_s); end if;
  return op_save(p_client_op_id, 'end_break', jsonb_build_object('ok', true, 'data', jsonb_build_object('break_id', b.id, 'ended_at', v_t.t)));
end $$;

-- ---------- request_end (07; R-25, R-30, R-31, R-32b) ----------
create function request_end(p_client_op_id uuid, p_shift_id uuid, p_device_at timestamptz, p_device_now timestamptz, p_offline boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_prev jsonb := op_replay(p_client_op_id);
  v time_entries;
  v_t record;
  v_tl uuid;
  v_closed boolean := false;
  v_payload jsonb;
  p uuid;
begin
  perform assert_active_user();
  if v_prev is not null then return v_prev; end if;
  v := my_open_entry(p_shift_id);
  v_t := op_time(p_device_at, p_device_now, p_offline);
  if v.end_requested_at is not null or v_t.t < v.clock_in_at
     or exists(select 1 from breaks where time_entry_id = v.id and (started_at > v_t.t or ended_at > v_t.t)) then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  select profile_id into v_tl from shift_assignments where shift_id = p_shift_id and is_team_leader;
  v_payload := jsonb_build_object('shift_id', p_shift_id, 'project', (select p2.code_name from shifts s join projects p2 on p2.id = s.project_id where s.id = p_shift_id),
                                  'name', (select full_name from profiles where id = v.profile_id));
  -- R-25: la richiesta (o la fine) chiude la pausa aperta a quell'ora
  update breaks set ended_at = greatest(v_t.t, started_at + interval '1 second') where time_entry_id = v.id and ended_at is null;

  if v_tl = v.profile_id then
    -- R-31: il TL con altri in servizio usa transfer_team_leader o close_service
    if exists(select 1 from time_entries where shift_id = p_shift_id and clock_out_at is null and id <> v.id) then
      raise exception using errcode = 'P0001', message = 'INVALID_STATE';
    end if;
    update time_entries set clock_out_at = greatest(v_t.t, clock_in_at + interval '1 second'), closed_by = 'self' where id = v.id;
    update shifts set report_owner_id = coalesce(report_owner_id, v.profile_id) where id = p_shift_id;
    v_closed := autoclose_service(p_shift_id);
  else
    update time_entries set end_requested_at = v_t.t where id = v.id;
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
      values (app_now(), v.profile_id, 'end.requested', 'time_entries', v.id::text, v_payload || jsonb_build_object('at', v_t.t));
    -- R-30: al TL se è in servizio, altrimenti agli admin
    if v_tl is not null and exists(select 1 from time_entries where shift_id = p_shift_id and profile_id = v_tl and clock_out_at is null) then
      perform notify(v_tl, 'end_requested', v_payload);
    else
      for p in select id from profiles where system_role = 'admin' and active loop
        perform notify(p, 'end_requested', v_payload);
      end loop;
    end if;
  end if;
  if v_t.flagged then perform notify_skew(v.profile_id, v_t.skew_s); end if;
  return op_save(p_client_op_id, 'request_end', jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'status', case when v_tl = v.profile_id then 'closed' else 'requested' end, 'service_closed', v_closed)));
end $$;

-- ---------- permessi (07; TC-216): solo le RPC sono chiamabili dai client ----------
revoke execute on function setting_int(text, int), op_time(timestamptz, timestamptz, boolean), notify_skew(uuid, int),
  haversine_m(double precision, double precision, double precision, double precision), op_replay(uuid), op_save(uuid, text, jsonb),
  autoclose_service(uuid), my_open_entry(uuid) from public, anon, authenticated;
revoke execute on function punch_in(uuid, uuid, timestamptz, timestamptz, double precision, double precision, double precision, boolean, boolean, boolean),
  start_break(uuid, uuid, timestamptz, timestamptz, boolean), end_break(uuid, uuid, timestamptz, timestamptz, boolean),
  request_end(uuid, uuid, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function punch_in(uuid, uuid, timestamptz, timestamptz, double precision, double precision, double precision, boolean, boolean, boolean),
  start_break(uuid, uuid, timestamptz, timestamptz, boolean), end_break(uuid, uuid, timestamptz, timestamptz, boolean),
  request_end(uuid, uuid, timestamptz, timestamptz, boolean) to authenticated;

-- ---------- Realtime (02: chat_messages, time_entries, breaks, shifts, shift_assignments, notifications, sos_events) ----------
-- M-05: la card "Servizio non ancora aperto" si sblocca da sola quando il TL apre (R-21). RLS vale anche per Realtime.
do $$
declare t text;
begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['chat_messages', 'time_entries', 'breaks', 'shifts', 'shift_assignments', 'notifications', 'sos_events'] loop
      if not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
