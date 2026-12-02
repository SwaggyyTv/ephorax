-- T-33 SOS (05 R-85; 06 SOS; 07 send_sos, resolve_sos; 11 sos, sos_resolved). TC-69, TC-71, TC-117, TC-410, TC-411.
-- Registro: sos.sent, sos.resolved.

-- turno "corrente" di chi manda l'SOS: quello con la timbratura aperta, altrimenti quello assegnato in corso all'ora
-- della pressione (null se nessuno: l'SOS va solo agli admin)
create function sos_shift(p_profile uuid, p_at timestamptz) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select te.shift_id from time_entries te where te.profile_id = p_profile and te.clock_out_at is null
      order by te.clock_in_at desc limit 1),
    (select s.id from shifts s join shift_assignments a on a.shift_id = s.id
      where a.profile_id = p_profile and s.deleted_at is null and p_at between s.starts_at and s.ends_at
      order by s.starts_at desc limit 1))
$$;

-- destinatari di un SOS (R-85): il TL del turno (se non è chi lo manda) e tutti gli admin attivi, mai chi lo manda
create function sos_recipients(p_sender uuid, p_shift uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct r from (
    select a.profile_id as r from shift_assignments a where p_shift is not null and a.shift_id = p_shift and a.is_team_leader
    union all
    select admin_ids()
  ) x where r <> p_sender
$$;

-- ---------- send_sos (07; R-85): idempotente su client_op_id; dalla coda oltre sos_stale_minutes → delayed ----------
-- Un SOS non si rifiuta mai per l'orario: l'ora della pressione è device_at corretto dello scarto dell'orologio,
-- mai nel futuro. Notifica `sos` (priorità alta) ai destinatari; registro sos.sent.
create function send_sos(p_client_op_id uuid, p_lat double precision, p_lng double precision, p_accuracy_m double precision,
  p_device_at timestamptz, p_device_now timestamptz, p_offline boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_prev jsonb;
  v_now timestamptz := app_now();
  v_t timestamptz;
  v_shift uuid;
  v_delayed boolean;
  v_id uuid;
  v_payload jsonb;
  r uuid;
begin
  perform assert_active_user();
  if p_client_op_id is null or p_device_at is null or p_device_now is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  v_prev := op_replay(p_client_op_id);
  if v_prev is not null then return v_prev; end if;
  v_t := least(p_device_at - (p_device_now - v_now), v_now);
  v_delayed := coalesce(p_offline, false)
    and v_now - v_t > make_interval(mins => (select (value #>> '{}')::int from settings where key = 'sos_stale_minutes'));
  v_shift := sos_shift(v_me, v_t);
  insert into sos_events (client_op_id, profile_id, shift_id, lat, lng, accuracy_m, device_at, delayed, created_at)
    values (p_client_op_id, v_me, v_shift,
            case when p_lat is not null and p_lng is not null then p_lat end,
            case when p_lat is not null and p_lng is not null then p_lng end,
            case when p_lat is not null and p_lng is not null then p_accuracy_m end,
            v_t, v_delayed, v_now)
    returning id into v_id;
  -- 11: solo nome e nome in codice del progetto, mai luoghi o coordinate
  v_payload := jsonb_build_object('sos_id', v_id, 'shift_id', v_shift,
    'name', (select full_name from profiles where id = v_me),
    'project', (select pr.code_name from shifts s join projects pr on pr.id = s.project_id where s.id = v_shift),
    'time', to_char(v_t at time zone 'Europe/Rome', 'HH24:MI'), 'delayed', v_delayed);
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (v_now, v_me, 'sos.sent', 'sos_events', v_id::text, v_payload || jsonb_build_object('has_position', p_lat is not null));
  for r in select sos_recipients(v_me, v_shift) loop
    perform notify(r, 'sos', v_payload);
  end loop;
  return op_save(p_client_op_id, 'send_sos', jsonb_build_object('ok', true, 'data',
    jsonb_build_object('sos_id', v_id, 'delayed', v_delayed)));
end $$;

-- ---------- resolve_sos (07; R-85): admin o TL del turno, non il proprio, una volta sola ----------
create function resolve_sos(p_sos_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v sos_events;
  v_now timestamptz := app_now();
  v_payload jsonb;
  r uuid;
begin
  perform assert_active_user();
  select * into v from sos_events where id = p_sos_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if v.profile_id = v_me or not (is_admin() or (v.shift_id is not null and is_tl_of(v.shift_id))) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if v.resolved_at is not null then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  update sos_events set resolved_by = v_me, resolved_at = v_now where id = p_sos_id;
  v_payload := jsonb_build_object('sos_id', v.id, 'shift_id', v.shift_id,
    'actor', (select full_name from profiles where id = v_me),
    'name', (select full_name from profiles where id = v.profile_id));
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (v_now, v_me, 'sos.resolved', 'sos_events', v.id::text, v_payload);
  -- a chi l'ha mandato ("…del tuo SOS") e agli altri destinatari, non a chi l'ha gestito
  perform notify(v.profile_id, 'sos_resolved', v_payload || jsonb_build_object('self', true));
  for r in select sos_recipients(v.profile_id, v.shift_id) loop
    if r <> v_me then perform notify(r, 'sos_resolved', v_payload || jsonb_build_object('self', false)); end if;
  end loop;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('resolved_at', v_now));
end $$;

revoke all on function sos_shift(uuid, timestamptz), sos_recipients(uuid, uuid) from public, anon, authenticated;
revoke all on function send_sos(uuid, double precision, double precision, double precision, timestamptz, timestamptz, boolean),
  resolve_sos(uuid) from public, anon;
grant execute on function send_sos(uuid, double precision, double precision, double precision, timestamptz, timestamptz, boolean),
  resolve_sos(uuid) to authenticated;
