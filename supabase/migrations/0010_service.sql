-- T-19 Servizio del TL (05 R-31, R-32, R-32b, R-34, R-35, R-36; 07 transfer_team_leader, close_service,
-- resolve_out_of_zone, save_service_report, service_summary, my_shift_report; 11 tl_transferred).
-- request_end del TL (R-31: solo → chiude il servizio; con altri → INVALID_STATE) è già in 0007.

-- minuti lavorati e di pausa di una timbratura, fino all'uscita o ad adesso (R-02)
create function entry_minutes(p_entry uuid, out worked_min int, out break_min int)
language sql stable security definer set search_path = public as $$
  with e as (select clock_in_at, coalesce(clock_out_at, app_now()) as out_at from time_entries where id = p_entry),
  b as (
    select coalesce(sum(extract(epoch from (least(coalesce(br.ended_at, e.out_at), e.out_at) - br.started_at))), 0) as s
    from breaks br, e where br.time_entry_id = p_entry and br.started_at < e.out_at
  )
  select greatest(0, round((extract(epoch from (e.out_at - e.clock_in_at)) - b.s) / 60))::int,
         greatest(0, round(b.s / 60))::int
  from e, b
$$;

-- chiude una timbratura a un'ora data: pause aperte chiuse alla stessa ora (R-25, R-32)
create function close_entry_at(p_entry uuid, p_at timestamptz, p_by entry_closed_by) returns void
language plpgsql security definer set search_path = public as $$
begin
  update breaks set ended_at = greatest(p_at, started_at + interval '1 second') where time_entry_id = p_entry and ended_at is null;
  update time_entries set clock_out_at = greatest(p_at, clock_in_at + interval '1 second'), closed_by = p_by where id = p_entry;
end $$;

-- ---------- transfer_team_leader (07; R-31) ----------
create function transfer_team_leader(p_shift_id uuid, p_to_profile uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_mine time_entries;
  v_payload jsonb;
  p uuid;
begin
  perform assert_active_user();
  if not is_tl_of(p_shift_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  select * into v_mine from time_entries where shift_id = p_shift_id and profile_id = v_me and clock_out_at is null for update;
  -- il nuovo TL è in servizio sullo stesso turno e non ha chiesto di finire
  if not found or p_to_profile = v_me or not exists(
    select 1 from time_entries where shift_id = p_shift_id and profile_id = p_to_profile and clock_out_at is null and end_requested_at is null
  ) then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  update shift_assignments set is_team_leader = false where shift_id = p_shift_id and profile_id = v_me;
  update shift_assignments set is_team_leader = true where shift_id = p_shift_id and profile_id = p_to_profile;
  perform close_entry_at(v_mine.id, app_now(), 'self');
  v_payload := jsonb_build_object('shift_id', p_shift_id,
    'project', (select pr.code_name from shifts s join projects pr on pr.id = s.project_id where s.id = p_shift_id),
    'from', (select full_name from profiles where id = v_me), 'to', (select full_name from profiles where id = p_to_profile));
  perform notify(p_to_profile, 'tl_transferred', v_payload);
  for p in select id from profiles where system_role = 'admin' and active and id <> p_to_profile loop
    perform notify(p, 'tl_transferred', v_payload);
  end loop;
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), v_me, 'tl.transferred', 'shifts', p_shift_id::text, v_payload);
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('service_closed', autoclose_service(p_shift_id)));
end $$;

-- ---------- close_service (07; R-32, R-32b) ----------
create function close_service(p_shift_id uuid, p_time_entry_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_tl boolean := is_tl_of(p_shift_id);
  v_ids uuid[] := coalesce(p_time_entry_ids, '{}');
  v_now timestamptz := app_now();
  v record;
  n int := 0;
begin
  perform assert_active_user();
  if not (v_tl or is_admin()) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  -- solo timbrature aperte di questo turno
  if exists(select 1 from unnest(v_ids) i where not exists(
    select 1 from time_entries where id = i and shift_id = p_shift_id and clock_out_at is null)) then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  -- il TL che chiude è sempre incluso (sta finendo il suo turno)
  if v_tl then
    v_ids := v_ids || array(select id from time_entries where shift_id = p_shift_id and profile_id = v_me and clock_out_at is null);
  end if;
  for v in select id, end_requested_at from time_entries where id = any(v_ids) and clock_out_at is null for update loop
    -- chi aveva già chiesto di finire esce all'ora della richiesta (non si pagano ore dopo)
    perform close_entry_at(v.id, coalesce(v.end_requested_at, v_now), case when v_tl then 'team_leader' else 'admin' end::entry_closed_by);
    n := n + 1;
  end loop;
  update shifts set report_owner_id = v_me where id = p_shift_id;
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (v_now, v_me, 'service.closed_for', 'shifts', p_shift_id::text, jsonb_build_object('shift_id', p_shift_id, 'count', n));
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('closed_count', n, 'service_closed', autoclose_service(p_shift_id)));
end $$;

-- ---------- resolve_out_of_zone (07; R-36) ----------
create function resolve_out_of_zone(p_time_entry_id uuid, p_mode oz_resolution, p_arrival_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v time_entries;
  v_start timestamptz;
  v_first_break timestamptz;
  v_after jsonb;
begin
  perform assert_active_user();
  select * into v from time_entries where id = p_time_entry_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  -- TL del turno o admin; il fuori zona del TL stesso solo un admin
  if not (is_admin() or (is_tl_of(v.shift_id) and v.profile_id <> auth.uid())) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if not v.out_of_zone or p_mode not in ('confirmed_on_site', 'arrival_corrected') then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  if month_is_closed(v.clock_in_at) then
    raise exception using errcode = 'P0001', message = 'MONTH_CLOSED';
  end if;
  if p_mode = 'arrival_corrected' then
    if p_arrival_at is null then
      raise exception using errcode = 'P0001', message = 'VALIDATION';
    end if;
    if p_arrival_at > app_now() then
      raise exception using errcode = 'P0001', message = 'FUTURE_TIME';
    end if;
    select starts_at into v_start from shifts where id = v.shift_id;
    select min(started_at) into v_first_break from breaks where time_entry_id = v.id;
    if (p_arrival_at at time zone 'Europe/Rome')::date <> (v.clock_in_at at time zone 'Europe/Rome')::date
       or p_arrival_at >= coalesce(v.clock_out_at, 'infinity') or p_arrival_at >= coalesce(v.end_requested_at, 'infinity')
       or p_arrival_at >= coalesce(v_first_break, 'infinity')
       or p_arrival_at < v_start - make_interval(mins => setting_int('punch_window_before_minutes', 120)) then
      raise exception using errcode = 'P0001', message = 'VALIDATION';
    end if;
    update time_entries set clock_in_at = p_arrival_at, out_of_zone = false, oz_resolution = 'arrival_corrected', corrected = true where id = v.id;
  else
    update time_entries set out_of_zone = false, oz_resolution = 'confirmed_on_site' where id = v.id;
  end if;
  v_after := end_payload(v) || jsonb_build_object('clock_in_at', coalesce(p_arrival_at, v.clock_in_at), 'out_of_zone', false, 'oz_resolution', p_mode);
  insert into audit_log (at, actor_id, action, entity, entity_id, before, after)
    values (app_now(), auth.uid(), case when p_mode = 'arrival_corrected' then 'oz.arrival_corrected' else 'oz.confirmed' end,
            'time_entries', v.id::text,
            jsonb_build_object('clock_in_at', v.clock_in_at, 'out_of_zone', v.out_of_zone, 'oz_resolution', v.oz_resolution), v_after);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- save_service_report (07; R-34) ----------
create function save_service_report(p_shift_id uuid, p_notes text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v shifts;
begin
  perform assert_active_user();
  select * into v from shifts where id = p_shift_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if not (is_admin() or v.report_owner_id = auth.uid()) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if v.report_owner_id is null then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  if length(coalesce(p_notes, '')) > 2000 then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  update shifts set tl_report_notes = nullif(btrim(p_notes), '') where id = p_shift_id;
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), auth.uid(), 'service.report_saved', 'shifts', p_shift_id::text, jsonb_build_object('shift_id', p_shift_id));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- service_summary (07; R-34): TL del turno, autore del report, admin ----------
create function service_summary(p_shift_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v shifts;
  v_people jsonb;
  v_costs boolean;
begin
  perform assert_active_user();
  select * into v from shifts where id = p_shift_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if not (is_admin() or is_tl_of(p_shift_id) or v.report_owner_id = auth.uid()) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  v_costs := is_admin() or is_tl_of(p_shift_id) or v.report_owner_id = auth.uid();
  select coalesce(jsonb_agg(jsonb_build_object('profile_id', e.profile_id, 'name', pr.full_name, 'in', e.clock_in_at, 'out', e.clock_out_at,
           'worked_min', m.worked_min, 'break_min', m.break_min) order by e.clock_in_at), '[]')
    into v_people
    from time_entries e join profiles pr on pr.id = e.profile_id, lateral entry_minutes(e.id) m
    where e.shift_id = p_shift_id;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'first_in', (select min(clock_in_at) from time_entries where shift_id = p_shift_id),
    -- ultima uscita solo quando nessuno è più in servizio
    'last_out', (select case when bool_and(clock_out_at is not null) then max(clock_out_at) end from time_entries where shift_id = p_shift_id),
    'people', v_people,
    'team_worked_min', (select coalesce(sum((x->>'worked_min')::int), 0) from jsonb_array_elements(v_people) x),
    'expenses_cents', case when v_costs then (select coalesce(sum(amount_cents), 0) from expenses where shift_id = p_shift_id) end,
    -- elenco delle spese del servizio per M-08 (R-34 "spese del servizio"; in più rispetto a 07, D-53)
    'expenses', case when v_costs then (select coalesce(jsonb_agg(jsonb_build_object('category', x.category, 'amount_cents', x.amount_cents,
      'name', pr.full_name) order by x.spent_on, x.created_at), '[]') from expenses x join profiles pr on pr.id = x.profile_id where x.shift_id = p_shift_id) end,
    'notes', v.tl_report_notes));
end $$;

-- ---------- my_shift_report (07; R-35): solo i propri dati ----------
create function my_shift_report(p_shift_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_entry uuid;
  m record;
  v_exp jsonb;
begin
  perform assert_active_user();
  select id into v_entry from time_entries where shift_id = p_shift_id and profile_id = auth.uid();
  if v_entry is not null then
    m := entry_minutes(v_entry);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('category', category, 'amount_cents', amount_cents) order by spent_on, created_at), '[]')
    into v_exp from expenses where shift_id = p_shift_id and profile_id = auth.uid();
  return jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'worked_min', coalesce(m.worked_min, 0), 'break_min', coalesce(m.break_min, 0), 'expenses', v_exp,
    'expenses_cents', (select coalesce(sum(amount_cents), 0) from expenses where shift_id = p_shift_id and profile_id = auth.uid())));
end $$;

revoke all on function entry_minutes(uuid), close_entry_at(uuid, timestamptz, entry_closed_by) from public, anon, authenticated;
revoke all on function transfer_team_leader(uuid, uuid), close_service(uuid, uuid[]), resolve_out_of_zone(uuid, oz_resolution, timestamptz),
  save_service_report(uuid, text), service_summary(uuid), my_shift_report(uuid) from public, anon;
grant execute on function transfer_team_leader(uuid, uuid), close_service(uuid, uuid[]), resolve_out_of_zone(uuid, oz_resolution, timestamptz),
  save_service_report(uuid, text), service_summary(uuid), my_shift_report(uuid) to authenticated;
