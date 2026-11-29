-- T-13 Avvisi e salvataggio dei turni (05 R-10…R-17; 07 check_conflicts, save_shift, delete_shift; 11 notifiche).
-- fn_conflicts è la copia SQL di conflicts() in packages/shared/src/rules/conflicts.ts: stessi codici, livelli, persone
-- e testi (TC-296 le confronta su 10 casi). I testi sono quelli di packages/shared/i18n/it.json (conflicts.*): il
-- server non legge i file dell'app, quindi qui sono copiati; se cambia it.json cambia anche qui (TC-296 lo scopre).
-- Orari in UTC, giorni e ore nei testi in Europe/Rome (R-01). Orologio: app_now().

-- ---------- formattatori per i testi (come packages/shared/src/format.ts) ----------
create function fmt_wd(p_day date) returns text language sql immutable as $$
  select (array['Lun','Mar','Mer','Gio','Ven','Sab','Dom'])[extract(isodow from p_day)::int] $$;
-- "Ven 27" (formatWeekdayNum)
create function fmt_wd_num(p_at timestamptz) returns text language sql stable as $$
  select fmt_wd((p_at at time zone 'Europe/Rome')::date) || ' ' || extract(day from (p_at at time zone 'Europe/Rome'))::int $$;
-- "Ven 27/11" (formatWeekdayDate)
create function fmt_wd_date(p_at timestamptz) returns text language sql stable as $$
  select fmt_wd((p_at at time zone 'Europe/Rome')::date) || ' ' || to_char(p_at at time zone 'Europe/Rome', 'DD/MM') $$;
-- "Ven 27/11" da una data locale (formatLocalDate)
create function fmt_local_date(p_day date) returns text language sql immutable as $$
  select fmt_wd(p_day) || ' ' || to_char(p_day, 'DD/MM') $$;
-- "07:30" (formatTime)
create function fmt_time(p_at timestamptz) returns text language sql stable as $$
  select to_char(p_at at time zone 'Europe/Rome', 'HH24:MI') $$;

-- mese chiuso (R-41): mese locale del giorno, chiusura non riaperta
create function month_is_closed(p_at timestamptz) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from month_closures
    where month = date_trunc('month', (p_at at time zone 'Europe/Rome'))::date and reopened_at is null) $$;

-- ---------- fn_conflicts (R-11) ----------
-- p_draft: { shift_id|null, project_id, starts_at, ends_at, requires_k9, assignments: [{ profile_id, dog_id }] }
-- ritorna [{ profile_id|null, code, level: 'warning'|'info', text }]
create function fn_conflicts(p_draft jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_id uuid := nullif(p_draft ->> 'shift_id', '')::uuid;
  v_s timestamptz := (p_draft ->> 'starts_at')::timestamptz;
  v_e timestamptz := (p_draft ->> 'ends_at')::timestamptz;
  v_rest interval := make_interval(mins => coalesce((select (value #>> '{}')::int from settings where key = 'rest_min_minutes'), 660));
  v_warn int := coalesce((select (value #>> '{}')::int from settings where key = 'cert_expiry_warning_days'), 30);
  v_first date := (v_s at time zone 'Europe/Rome')::date;
  v_last date := (greatest(v_s, v_e - interval '1 millisecond') at time zone 'Europe/Rome')::date;
  v_type text := (select project_type from projects where id = (p_draft ->> 'project_id')::uuid);
  v_out jsonb := '[]';
  a record;
  o record;
  r record;
  v_dog dogs;
  v_k9 boolean;
  v_have record;
begin
  for a in
    select (x ->> 'profile_id')::uuid as op, nullif(x ->> 'dog_id', '')::uuid as dog
    from jsonb_array_elements(coalesce(p_draft -> 'assignments', '[]')) x
  loop
    -- altri turni non rimossi della persona, escluso il turno stesso
    for o in
      select s.starts_at, s.ends_at, p.code_name
      from shifts s join projects p on p.id = s.project_id
      where s.deleted_at is null and s.id is distinct from v_id
        and exists(select 1 from shift_assignments x where x.shift_id = s.id and x.profile_id = a.op)
    loop
      if v_s < o.ends_at and v_e > o.starts_at then
        v_out := v_out || jsonb_build_object('profile_id', a.op, 'code', 'overlap', 'level', 'warning',
          'text', format('Già assegnato su %s, %s %s-%s', o.code_name, fmt_wd_num(o.starts_at), fmt_time(o.starts_at), fmt_time(o.ends_at)));
      elsif v_s < o.ends_at + v_rest and v_e > o.starts_at - v_rest then
        v_out := v_out || jsonb_build_object('profile_id', a.op, 'code', 'rest', 'level', 'warning',
          'text', format('Meno di 11 ore di riposo rispetto a %s (%s %s)', o.code_name, fmt_wd_num(o.starts_at), fmt_time(o.starts_at)));
      end if;
    end loop;

    -- ferie approvate che toccano un giorno del turno
    for r in
      select start_date, end_date from leave_requests
      where profile_id = a.op and status = 'approved' and start_date <= v_last and end_date >= v_first
    loop
      v_out := v_out || jsonb_build_object('profile_id', a.op, 'code', 'leave', 'level', 'warning',
        'text', case when r.start_date = r.end_date then format('Ferie approvate %s', fmt_local_date(r.start_date))
                     else format('Ferie approvate %s - %s', fmt_local_date(r.start_date), fmt_local_date(r.end_date)) end);
    end loop;

    -- certificazioni richieste dal tipo di progetto (giorno del turno = giorno locale di inizio)
    for r in
      select q.cert_code, c.label_it from project_type_requirements q join certification_types c on c.code = q.cert_code
      where q.project_type = v_type
    loop
      select expires_on into v_have from operator_certifications where profile_id = a.op and cert_code = r.cert_code;
      if not found then
        v_out := v_out || jsonb_build_object('profile_id', a.op, 'code', 'cert_missing', 'level', 'warning', 'text', format('Manca: %s', r.label_it));
      elsif v_have.expires_on is not null and v_have.expires_on < v_first then
        v_out := v_out || jsonb_build_object('profile_id', a.op, 'code', 'cert_expired', 'level', 'warning',
          'text', format('%s scaduto il %s', r.label_it, fmt_local_date(v_have.expires_on)));
      elsif v_have.expires_on is not null and v_have.expires_on <= v_first + v_warn then
        v_out := v_out || jsonb_build_object('profile_id', a.op, 'code', 'cert_expiring', 'level', 'info',
          'text', format('%s scade il %s', r.label_it, fmt_local_date(v_have.expires_on)));
      end if;
    end loop;

    continue when a.dog is null;
    select is_k9 into v_k9 from profiles where id = a.op;
    if found and not v_k9 then
      v_out := v_out || jsonb_build_object('profile_id', a.op, 'code', 'not_k9', 'level', 'warning', 'text', 'Non ha la certificazione K9');
    end if;
    select * into v_dog from dogs where id = a.dog;
    continue when not found;
    if v_dog.status <> 'operational' then
      v_out := v_out || jsonb_build_object('profile_id', a.op, 'code', 'dog_unavailable', 'level', 'warning',
        'text', format('%s risulta: %s', v_dog.name,
          case v_dog.status when 'training' then 'in training' when 'resting' then 'a riposo' when 'injured' then 'infortunato' end));
    end if;
    if v_dog.owner_id is not null and v_dog.owner_id <> a.op then
      v_out := v_out || jsonb_build_object('profile_id', a.op, 'code', 'dog_owned_by_other', 'level', 'warning',
        'text', format('%s è il cane personale di %s', v_dog.name, (select full_name from profiles where id = v_dog.owner_id)));
    end if;
    for o in
      select s.starts_at, p.code_name
      from shifts s join projects p on p.id = s.project_id
      where s.deleted_at is null and s.id is distinct from v_id and v_s < s.ends_at and v_e > s.starts_at
        and exists(select 1 from shift_assignments x where x.shift_id = s.id and x.dog_id = a.dog)
    loop
      v_out := v_out || jsonb_build_object('profile_id', a.op, 'code', 'dog_overlap', 'level', 'warning',
        'text', format('%s è già su %s, %s %s', v_dog.name, o.code_name, fmt_wd_num(o.starts_at), fmt_time(o.starts_at)));
    end loop;
  end loop;

  if coalesce((p_draft ->> 'requires_k9')::boolean, false)
     and not exists(select 1 from jsonb_array_elements(coalesce(p_draft -> 'assignments', '[]')) x where nullif(x ->> 'dog_id', '') is not null) then
    v_out := v_out || jsonb_build_object('profile_id', null, 'code', 'k9_without_dog', 'level', 'warning', 'text', 'Turno K9 senza nessun cane assegnato');
  end if;
  return v_out;
end $$;

-- numero di avvisi: le informazioni non contano (R-11)
create function fn_conflicts_count(p_list jsonb) returns int language sql immutable as $$
  select count(*)::int from jsonb_array_elements(p_list) w where w ->> 'level' = 'warning' $$;

-- ---------- check_conflicts (07, lettura) ----------
create function check_conflicts(p_draft jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  w jsonb;
begin
  perform assert_admin();
  w := fn_conflicts(p_draft);
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('warnings', w, 'count', fn_conflicts_count(w)));
end $$;

-- notifica a una persona (11), mai all'autore dell'azione (TC-370)
create function notify(p_profile uuid, p_kind text, p_payload jsonb) returns void
language sql security definer set search_path = public as $$
  insert into notifications (profile_id, kind, payload, created_at)
  select p_profile, p_kind, p_payload, app_now() where p_profile is distinct from auth.uid() $$;

-- R-16: le richieste di cambio in attesa sul turno passano a cancelled, con swap_cancelled ai due interessati.
-- p_only: se non null, solo le richieste di chi è in quell'elenco (persone tolte dal turno)
create function cancel_pending_swaps(p_shift uuid, p_only uuid[], p_payload jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  w record;
begin
  for w in
    update shift_swaps set status = 'cancelled', decided_at = app_now()
    where shift_id = p_shift and status = 'pending' and (p_only is null or from_profile = any(p_only))
    returning from_profile, to_profile
  loop
    perform notify(w.from_profile, 'swap_cancelled', p_payload);
    perform notify(w.to_profile, 'swap_cancelled', p_payload);
  end loop;
end $$;

-- ---------- save_shift (07; R-10…R-17) ----------
create or replace function save_shift(p_draft jsonb, p_force boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := nullif(p_draft ->> 'shift_id', '')::uuid;
  v_project uuid := (p_draft ->> 'project_id')::uuid;
  v_s timestamptz := (p_draft ->> 'starts_at')::timestamptz;
  v_e timestamptz := (p_draft ->> 'ends_at')::timestamptz;
  v_old shifts;
  v_proj projects;
  v_kind shift_kind;
  v_a jsonb := coalesce(p_draft -> 'assignments', '[]');
  v_new uuid[];
  v_before uuid[] := '{}';
  v_removed uuid[];
  v_added uuid[];
  v_tl uuid;
  v_old_tl uuid;
  v_w jsonb;
  v_prev jsonb := '[]';
  v_n int;
  v_times_changed boolean := false;
  v_payload jsonb;
  v_updated timestamptz;
  x record;
  p uuid;
begin
  perform assert_admin();

  -- ---- validazioni (07): almeno un operatore, profili attivi con works_shifts, cani attivi, progetto attivo ----
  if jsonb_typeof(v_a) <> 'array' or jsonb_array_length(v_a) = 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"assignments":"required"}';
  end if;
  if v_s is null or v_e is null or v_e <= v_s then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"ends_at":"before_start"}';
  end if;
  select array_agg((y ->> 'profile_id')::uuid order by i) into v_new from jsonb_array_elements(v_a) with ordinality t(y, i);
  if (select count(distinct u) from unnest(v_new) u) <> cardinality(v_new) then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"assignments":"duplicate"}';
  end if;
  if exists(select 1 from unnest(v_new) u left join profiles pr on pr.id = u where pr.id is null or not pr.active or not pr.works_shifts) then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"assignments":"profile_not_available"}';
  end if;
  if exists(select 1 from jsonb_array_elements(v_a) y left join dogs d on d.id = nullif(y ->> 'dog_id', '')::uuid
            where nullif(y ->> 'dog_id', '') is not null and (d.id is null or not d.active)) then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"assignments":"dog_not_available"}';
  end if;
  if (select count(*) from jsonb_array_elements(v_a) y where (y ->> 'is_team_leader')::boolean) > 1 then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"assignments":"one_team_leader"}';
  end if;
  select * into v_proj from projects where id = v_project;
  if not found or not v_proj.active then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"project_id":"not_active"}';
  end if;

  -- ---- vincoli sulle modifiche (R-16) ----
  if v_id is not null then
    select * into v_old from shifts where id = v_id for update;
    if not found or v_old.deleted_at is not null then
      raise exception using errcode = 'P0001', message = 'NOT_FOUND';
    end if;
    if month_is_closed(v_old.starts_at) then
      raise exception using errcode = 'P0001', message = 'MONTH_CLOSED';
    end if;
    if (p_draft ->> 'updated_at') is null or (p_draft ->> 'updated_at')::timestamptz is distinct from v_old.updated_at then
      raise exception using errcode = 'P0001', message = 'STALE';
    end if;
    select coalesce(array_agg(profile_id), '{}') into v_before from shift_assignments where shift_id = v_id;
    select profile_id into v_old_tl from shift_assignments where shift_id = v_id and is_team_leader;
    if exists(select 1 from time_entries where shift_id = v_id) then
      if v_project <> v_old.project_id then
        raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"project_id":"has_entries"}';
      end if;
      if exists(select 1 from time_entries where shift_id = v_id and not (profile_id = any(v_new))) then
        raise exception using errcode = 'P0001', message = 'ASSIGNMENT_HAS_ENTRY';
      end if;
    end if;
    v_times_changed := v_s <> v_old.starts_at or v_e <> v_old.ends_at;
  end if;
  if month_is_closed(v_s) then
    raise exception using errcode = 'P0001', message = 'MONTH_CLOSED';
  end if;

  -- ---- avvisi (R-10) ----
  -- su una modifica bloccano solo gli avvisi nuovi: quelli che il turno aveva già sono stati accettati quando è stato
  -- salvato (scelta T-13, D-45). Per un turno nuovo contano tutti.
  v_w := fn_conflicts(p_draft);
  if v_old.id is not null then
    v_prev := fn_conflicts(jsonb_build_object('shift_id', v_old.id, 'project_id', v_old.project_id, 'starts_at', v_old.starts_at,
      'ends_at', v_old.ends_at, 'requires_k9', v_old.requires_k9,
      'assignments', (select coalesce(jsonb_agg(jsonb_build_object('profile_id', profile_id, 'dog_id', dog_id)), '[]')
                      from shift_assignments where shift_id = v_old.id)));
  end if;
  select count(*)::int into v_n from jsonb_array_elements(v_w) w
    where w ->> 'level' = 'warning'
      and not exists(select 1 from jsonb_array_elements(v_prev) q
                     where q ->> 'code' = w ->> 'code' and q -> 'profile_id' = w -> 'profile_id' and q ->> 'text' = w ->> 'text');
  if v_n > 0 and not coalesce(p_force, false) then
    raise exception using errcode = 'P0001', message = 'CONFLICTS', detail = jsonb_build_object('warnings', v_w)::text;
  end if;

  -- ---- tipo (R-15) e team leader (R-13: senza TL diventa TL il primo dell'elenco) ----
  v_kind := case when (select is_operational from project_types where code = v_proj.project_type) then 'operational' else 'training' end;
  select (y ->> 'profile_id')::uuid into v_tl from jsonb_array_elements(v_a) y where (y ->> 'is_team_leader')::boolean;
  v_tl := coalesce(v_tl, v_new[1]);

  if v_id is null then
    insert into shifts (project_id, starts_at, ends_at, is_open_ended, requires_k9, kind, notes,
                        override_location_name, override_lat, override_lng, override_radius_m)
    values (v_project, v_s, v_e, coalesce((p_draft ->> 'is_open_ended')::boolean, false), coalesce((p_draft ->> 'requires_k9')::boolean, false),
            v_kind, nullif(p_draft ->> 'notes', ''), p_draft ->> 'override_location_name', (p_draft ->> 'override_lat')::double precision,
            (p_draft ->> 'override_lng')::double precision, (p_draft ->> 'override_radius_m')::int)
    returning id into v_id;
  else
    update shifts set
      project_id = v_project, starts_at = v_s, ends_at = v_e,
      is_open_ended = coalesce((p_draft ->> 'is_open_ended')::boolean, false),
      requires_k9 = coalesce((p_draft ->> 'requires_k9')::boolean, false),
      kind = v_kind, notes = nullif(p_draft ->> 'notes', ''),
      override_location_name = case when p_draft ? 'override_location_name' then p_draft ->> 'override_location_name' else override_location_name end,
      override_lat = case when p_draft ? 'override_lat' then (p_draft ->> 'override_lat')::double precision else override_lat end,
      override_lng = case when p_draft ? 'override_lng' then (p_draft ->> 'override_lng')::double precision else override_lng end,
      override_radius_m = case when p_draft ? 'override_radius_m' then (p_draft ->> 'override_radius_m')::int else override_radius_m end
    where id = v_id;
  end if;

  -- ---- assegnazioni: prima si toglie il flag TL al vecchio, poi si mette al nuovo (one_tl_per_shift, R-13) ----
  update shift_assignments set is_team_leader = false where shift_id = v_id and is_team_leader and profile_id <> v_tl;
  delete from shift_assignments where shift_id = v_id and not (profile_id = any(v_new));
  for x in select (y ->> 'profile_id')::uuid as op, nullif(y ->> 'dog_id', '')::uuid as dog from jsonb_array_elements(v_a) y loop
    insert into shift_assignments (shift_id, profile_id, dog_id, is_team_leader) values (v_id, x.op, x.dog, false)
    on conflict (shift_id, profile_id) do update set dog_id = excluded.dog_id;
  end loop;
  update shift_assignments set is_team_leader = true where shift_id = v_id and profile_id = v_tl and not is_team_leader;

  select array(select u from unnest(v_before) u where not (u = any(v_new))) into v_removed;
  select array(select u from unnest(v_new) u where not (u = any(v_before))) into v_added;
  v_payload := jsonb_build_object('shift_id', v_id, 'project', v_proj.code_name, 'day', fmt_wd_date(v_s), 'start', fmt_time(v_s));

  -- ---- registro (05) e notifiche (R-17, 11) ----
  if v_old.id is null then
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
      values (app_now(), auth.uid(), 'shift.created', 'shifts', v_id::text, p_draft - 'updated_at');
    foreach p in array v_new loop
      perform notify(p, 'shift_assigned', v_payload);
    end loop;
  else
    insert into audit_log (at, actor_id, action, entity, entity_id, before, after)
      values (app_now(), auth.uid(), 'shift.updated', 'shifts', v_id::text,
              jsonb_build_object('starts_at', v_old.starts_at, 'ends_at', v_old.ends_at, 'project_id', v_old.project_id, 'notes', v_old.notes,
                                 'removed', (select coalesce(jsonb_agg(full_name), '[]') from profiles where id = any(v_removed))),
              jsonb_build_object('starts_at', v_s, 'ends_at', v_e, 'project_id', v_project, 'notes', nullif(p_draft ->> 'notes', ''),
                                 'added', (select coalesce(jsonb_agg(full_name), '[]') from profiles where id = any(v_added))));
    if v_times_changed or cardinality(v_removed) > 0 or cardinality(v_added) > 0 then
      for p in select distinct u from unnest(v_before || v_new) u loop
        perform notify(p, 'shift_changed', v_payload || jsonb_build_object('change', fmt_time(v_s) || '-' || fmt_time(v_e)));
      end loop;
    end if;
    -- R-16: chi aveva chiesto un cambio ed è stato tolto, oppure orari cambiati → cambi in attesa annullati
    if v_times_changed then
      perform cancel_pending_swaps(v_id, null, v_payload);
    elsif cardinality(v_removed) > 0 then
      perform cancel_pending_swaps(v_id, v_removed, v_payload);
    end if;
    -- R-13: cambio del team leader → notifica al nuovo TL e agli admin
    if v_old_tl is distinct from v_tl then
      insert into audit_log (at, actor_id, action, entity, entity_id, before, after)
        values (app_now(), auth.uid(), 'shift.tl_changed', 'shifts', v_id::text,
                jsonb_build_object('team_leader', (select full_name from profiles where id = v_old_tl)),
                jsonb_build_object('team_leader', (select full_name from profiles where id = v_tl)));
      for p in select v_tl union select id from profiles where system_role = 'admin' and active loop
        perform notify(p, 'tl_transferred', v_payload || jsonb_build_object('from', coalesce((select full_name from profiles where id = v_old_tl), '')));
      end loop;
    end if;
  end if;
  if v_n > 0 then
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
      values (app_now(), auth.uid(), 'shift.forced', 'shifts', v_id::text,
              jsonb_build_object('count', v_n, 'warnings', (select jsonb_agg(w ->> 'text') from jsonb_array_elements(v_w) w where w ->> 'level' = 'warning')));
  end if;

  select updated_at into v_updated from shifts where id = v_id;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('shift_id', v_id, 'forced_count', v_n, 'updated_at', v_updated));
end $$;

-- ---------- delete_shift (07; R-16) ----------
create function delete_shift(p_shift_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v shifts;
  v_payload jsonb;
  p uuid;
begin
  perform assert_admin();
  select * into v from shifts where id = p_shift_id for update;
  if not found or v.deleted_at is not null then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if month_is_closed(v.starts_at) then
    raise exception using errcode = 'P0001', message = 'MONTH_CLOSED';
  end if;
  if exists(select 1 from time_entries where shift_id = p_shift_id) then
    raise exception using errcode = 'P0001', message = 'SHIFT_HAS_ENTRIES';
  end if;
  update shifts set deleted_at = app_now() where id = p_shift_id;
  v_payload := jsonb_build_object('shift_id', p_shift_id, 'project', (select code_name from projects where id = v.project_id),
                                  'day', fmt_wd_date(v.starts_at), 'start', fmt_time(v.starts_at));
  for p in select profile_id from shift_assignments where shift_id = p_shift_id loop
    perform notify(p, 'shift_deleted', v_payload);
  end loop;
  perform cancel_pending_swaps(p_shift_id, null, v_payload);
  insert into audit_log (at, actor_id, action, entity, entity_id, before)
    values (app_now(), auth.uid(), 'shift.deleted', 'shifts', p_shift_id::text,
            jsonb_build_object('starts_at', v.starts_at, 'ends_at', v.ends_at, 'project_id', v.project_id));
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('shift_id', p_shift_id));
end $$;

-- ---------- permessi (07; TC-216): solo le RPC sono chiamabili dai client ----------
revoke execute on function fmt_wd(date), fmt_wd_num(timestamptz), fmt_wd_date(timestamptz), fmt_local_date(date), fmt_time(timestamptz),
  month_is_closed(timestamptz), fn_conflicts(jsonb), fn_conflicts_count(jsonb), notify(uuid, text, jsonb),
  cancel_pending_swaps(uuid, uuid[], jsonb) from public, anon, authenticated;
revoke execute on function check_conflicts(jsonb), delete_shift(uuid) from public, anon;
grant execute on function check_conflicts(jsonb), delete_shift(uuid) to authenticated;
