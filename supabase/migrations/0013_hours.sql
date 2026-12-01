-- T-22 Ore, correzioni, chiusura del mese (05 R-02, R-40, R-41, R-42; 06 Servizio mai aperto; 07 correct_time_entry,
-- close_month, reopen_month, hours_report). month_is_closed è in 0006; i controlli MONTH_CLOSED di turni, timbrature e
-- fuori zona sono già nelle loro RPC (0006, 0007, 0010).

-- R-02: copia SQL di workMinutes (packages/shared/src/rules/time.ts): minuti interi per difetto, mai negativi
create function fn_work_minutes(p_entry uuid, p_now timestamptz default null) returns int
language sql stable security definer set search_path = public as $$
  with n as (select coalesce(p_now, app_now()) as now),
  e as (select clock_in_at, coalesce(clock_out_at, n.now) as out_at from time_entries, n where id = p_entry),
  b as (select coalesce(sum(extract(epoch from (coalesce(br.ended_at, n.now) - br.started_at))) filter (where coalesce(br.ended_at, n.now) > br.started_at), 0) as s
        from breaks br, n where br.time_entry_id = p_entry)
  select greatest(0, floor((extract(epoch from (e.out_at - e.clock_in_at)) - b.s) / 60))::int from e, b
$$;

-- R-03: minuti di pausa
create function fn_break_minutes(p_entry uuid, p_now timestamptz default null) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(floor(sum(greatest(0, extract(epoch from (coalesce(ended_at, coalesce(p_now, app_now())) - started_at)))) / 60), 0)::int
  from breaks where time_entry_id = p_entry
$$;

-- ---------- correct_time_entry (07; R-40, R-41, R-32b; D-17) ----------
create function correct_time_entry(p_time_entry_id uuid, p_clock_in_at timestamptz, p_clock_out_at timestamptz,
  p_clear_out_of_zone boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v time_entries;
  v_now timestamptz := app_now();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_bad jsonb;
  v_self boolean;
  v_after time_entries;
  v_closed boolean := false;
  v_audit jsonb;
begin
  perform assert_active_user();
  if not is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  select * into v from time_entries where id = p_time_entry_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  -- R-41: né il mese della timbratura né quello della nuova entrata possono essere chiusi
  if month_is_closed(v.clock_in_at) or (p_clock_in_at is not null and month_is_closed(p_clock_in_at)) then
    raise exception using errcode = 'P0001', message = 'MONTH_CLOSED';
  end if;
  if length(v_reason) < 5 then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED';
  end if;
  v_self := self_decision(v.profile_id);
  if p_clock_in_at is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"clock_in_at":"required"}';
  end if;
  if p_clock_in_at > v_now or p_clock_out_at > v_now then
    raise exception using errcode = 'P0001', message = 'FUTURE_TIME';
  end if;
  -- una timbratura chiusa non si riapre
  if p_clock_out_at is null and v.clock_out_at is not null then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"clock_out_at":"cannot_reopen"}';
  end if;
  if p_clock_out_at is not null and p_clock_out_at <= p_clock_in_at then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"clock_out_at":"before_in"}';
  end if;
  -- nessuna sovrapposizione con le altre timbrature della stessa persona
  if exists(select 1 from time_entries o where o.profile_id = v.profile_id and o.id <> v.id
            and o.clock_in_at < coalesce(p_clock_out_at, 'infinity') and coalesce(o.clock_out_at, 'infinity') > p_clock_in_at) then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"clock_in_at":"overlap"}';
  end if;
  -- le pause restano dentro i nuovi orari: altrimenti l'elenco, l'admin le sistema prima
  select jsonb_agg(jsonb_build_object('break_id', id, 'started_at', started_at, 'ended_at', ended_at) order by started_at) into v_bad
    from breaks where time_entry_id = v.id
      and (started_at < p_clock_in_at or (p_clock_out_at is not null and coalesce(ended_at, 'infinity') > p_clock_out_at));
  if v_bad is not null then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = jsonb_build_object('breaks', v_bad)::text;
  end if;

  update time_entries set clock_in_at = p_clock_in_at, clock_out_at = p_clock_out_at, corrected = true,
    closed_by = case when v.clock_out_at is null and p_clock_out_at is not null then 'admin' else closed_by end,
    out_of_zone = case when p_clear_out_of_zone then false else out_of_zone end,
    oz_resolution = case when p_clear_out_of_zone and v.out_of_zone then 'admin_corrected' else oz_resolution end
  where id = v.id returning * into v_after;
  v_audit := jsonb_build_object('shift_id', v.shift_id, 'nome', (select full_name from profiles where id = v.profile_id),
    'progetto', (select p.code_name from shifts s join projects p on p.id = s.project_id where s.id = v.shift_id),
    'clock_in_at', v_after.clock_in_at, 'clock_out_at', v_after.clock_out_at, 'out_of_zone', v_after.out_of_zone,
    'oz_resolution', v_after.oz_resolution);
  if v_self then
    v_audit := v_audit || jsonb_build_object('self_decision', true);
  end if;
  insert into audit_log (at, actor_id, action, entity, entity_id, before, after, reason)
    values (v_now, auth.uid(), 'time_entry.corrected', 'time_entries', v.id::text,
            jsonb_build_object('clock_in_at', v.clock_in_at, 'clock_out_at', v.clock_out_at, 'out_of_zone', v.out_of_zone,
              'oz_resolution', v.oz_resolution), v_audit, v_reason);
  -- R-32b: se la correzione chiude l'ultima timbratura aperta, il servizio si chiude
  if v.clock_out_at is null and p_clock_out_at is not null then
    v_closed := autoclose_service(v.shift_id);
  end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('service_closed', v_closed));
end $$;

-- ---------- close_month / reopen_month (07; R-42) ----------
create function close_month(p_month date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_from timestamptz := (date_trunc('month', p_month)::timestamp at time zone 'Europe/Rome');
  v_to timestamptz := ((date_trunc('month', p_month) + interval '1 month')::timestamp at time zone 'Europe/Rome');
  v_open jsonb;
  v_m date := date_trunc('month', p_month)::date;
begin
  perform assert_active_user();
  if not is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if month_is_closed(v_from) then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  select jsonb_agg(jsonb_build_object('time_entry_id', e.id, 'name', p.full_name, 'clock_in_at', e.clock_in_at) order by e.clock_in_at)
    into v_open
    from time_entries e join profiles p on p.id = e.profile_id
    where e.clock_out_at is null and e.clock_in_at >= v_from and e.clock_in_at < v_to;
  if v_open is not null then
    raise exception using errcode = 'P0001', message = 'OPEN_ENTRIES', detail = jsonb_build_object('entries', v_open)::text;
  end if;
  -- una riga per mese: la richiusura aggiorna la stessa riga
  insert into month_closures (month, closed_at, closed_by) values (v_m, app_now(), auth.uid())
  on conflict (month) do update set closed_at = excluded.closed_at, closed_by = excluded.closed_by,
    reopened_at = null, reopened_by = null, reopen_reason = null;
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), auth.uid(), 'month.closed', 'month_closures', v_m::text, jsonb_build_object('month', v_m));
  return jsonb_build_object('ok', true);
end $$;

create function reopen_month(p_month date, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_m date := date_trunc('month', p_month)::date;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform assert_active_user();
  if not is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if length(v_reason) < 5 then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED';
  end if;
  update month_closures set reopened_at = app_now(), reopened_by = auth.uid(), reopen_reason = v_reason
    where month = v_m and reopened_at is null;
  if not found then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  insert into audit_log (at, actor_id, action, entity, entity_id, after, reason)
    values (app_now(), auth.uid(), 'month.reopened', 'month_closures', v_m::text, jsonb_build_object('month', v_m, 'motivo', v_reason), v_reason);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- hours_report (07, lettura; 06 Servizio mai aperto) ----------
create function hours_report(p_from date, p_to date, p_profile_id uuid default null, p_project_id uuid default null,
  p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_rows jsonb;
  v_tot jsonb;
begin
  perform assert_active_user();
  if not is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  with ent as (
    select e.id, e.profile_id, p.full_name, s.id as shift_id, s.project_id, pr.code_name, s.starts_at, s.ends_at, e.clock_in_at, e.clock_out_at,
      e.end_requested_at, coalesce((select a.is_team_leader from shift_assignments a where a.shift_id = s.id and a.profile_id = e.profile_id), false) as is_tl,
      fn_work_minutes(e.id) as worked_min,
      array_remove(array[
        case when e.out_of_zone then 'out_of_zone' end,
        case when e.clock_out_at is null then 'open' end,
        case when e.clock_out_at is null and e.end_requested_at is not null then 'end_requested' end,
        case when e.corrected then 'corrected' end,
        case when e.closed_by = 'team_leader' then 'closed_by_tl' end,
        case when e.clock_skew_flag then 'clock_skew' end], null) as flags
    from time_entries e join shifts s on s.id = e.shift_id join profiles p on p.id = e.profile_id join projects pr on pr.id = s.project_id
    where (s.starts_at at time zone 'Europe/Rome')::date between p_from and p_to
      and (p_profile_id is null or e.profile_id = p_profile_id) and (p_project_id is null or s.project_id = p_project_id)
  ),
  never as (
    -- turni passati con il servizio mai aperto: una riga per assegnato, senza timbratura
    select null::uuid as id, a.profile_id, p.full_name, s.id as shift_id, s.project_id, pr.code_name, s.starts_at, s.ends_at,
      null::timestamptz as clock_in_at, null::timestamptz as clock_out_at, null::timestamptz as end_requested_at, a.is_team_leader as is_tl,
      0 as worked_min, array['never_opened'] as flags
    from shifts s join shift_assignments a on a.shift_id = s.id join profiles p on p.id = a.profile_id join projects pr on pr.id = s.project_id
    where s.deleted_at is null and s.service_status = 'not_open' and s.ends_at < app_now()
      and (s.starts_at at time zone 'Europe/Rome')::date between p_from and p_to
      and (p_profile_id is null or a.profile_id = p_profile_id) and (p_project_id is null or s.project_id = p_project_id)
      and not exists(select 1 from time_entries x where x.shift_id = s.id)
  ),
  allr as (
    select * from ent where p_status is null or p_status = any(flags)
    union all
    select * from never where p_status is null or p_status = 'never_opened'
  )
  select coalesce(jsonb_agg(jsonb_build_object('time_entry_id', id, 'shift_id', shift_id, 'is_tl', is_tl, 'end_requested_at', end_requested_at,
           'profile_id', profile_id, 'profile', full_name,
           'project_id', project_id, 'project', code_name, 'day', (starts_at at time zone 'Europe/Rome')::date,
           'planned_start', starts_at, 'planned_end', ends_at, 'clock_in', clock_in_at, 'clock_out', clock_out_at,
           'worked_min', worked_min, 'flags', to_jsonb(flags)) order by starts_at, full_name), '[]'),
         coalesce((select jsonb_agg(jsonb_build_object('profile_id', t.profile_id, 'profile', t.full_name, 'project_id', t.project_id,
           'project', t.code_name, 'worked_min', t.m, 'entries', t.n) order by t.full_name, t.code_name)
           from (select profile_id, full_name, project_id, code_name, sum(worked_min)::int m, count(id)::int n
                 from allr group by profile_id, full_name, project_id, code_name) t), '[]')
    into v_rows, v_tot
    from allr;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('rows', v_rows, 'totals', v_tot));
end $$;

revoke all on function fn_work_minutes(uuid, timestamptz), fn_break_minutes(uuid, timestamptz) from public, anon, authenticated;
revoke all on function correct_time_entry(uuid, timestamptz, timestamptz, boolean, text), close_month(date), reopen_month(date, text),
  hours_report(date, date, uuid, uuid, text) from public, anon;
grant execute on function correct_time_entry(uuid, timestamptz, timestamptz, boolean, text), close_month(date), reopen_month(date, text),
  hours_report(date, date, uuid, uuid, text) to authenticated;
