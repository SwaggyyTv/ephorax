-- S-1 SOS, nuovi destinatari (D-69, Andrea 04/12/2026; sostituisce la parte "destinatari" di R-85 e D-65).
-- Allarme pieno (`sos`, priorità critica): tutti gli operatori in servizio (timbratura aperta), di qualsiasi team, il TL
-- del turno di chi lo manda e tutti gli admin. Se chi lo manda è fuori turno (nessun turno corrente, D-65.1), gli
-- operatori fuori servizio lo ricevono come notifica normale (`sos_low`); quelli in servizio sempre come allarme pieno.
-- Chi l'ha ricevuto e a che livello resta in `sos_alerts` (servirà ad Accetta/Rifiuta, S-2).

create table sos_alerts (
  sos_id       uuid not null references sos_events(id) on delete cascade,
  profile_id   uuid not null references profiles(id),
  level        text not null check (level in ('full', 'low')),
  response     text check (response in ('accepted', 'declined')),
  responded_at timestamptz,
  primary key (sos_id, profile_id)
);
create index sos_alerts_profile on sos_alerts (profile_id);
alter table sos_alerts enable row level security;

-- aiuti delle policy (security definer: le due policy non si leggono a vicenda, niente ricorsione)
create function is_sos_sender(p_sos uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from sos_events e where e.id = p_sos and e.profile_id = auth.uid()) $$;
create function is_sos_recipient(p_sos uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from sos_alerts a where a.sos_id = p_sos and a.profile_id = auth.uid()) $$;

-- le proprie righe; chi ha mandato l'SOS vede chi l'ha ricevuto; gli admin tutto. Scritture solo dalle RPC.
create policy sos_alerts_select on sos_alerts for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or profile_id = (select auth.uid()) or is_sos_sender(sos_id)));
grant select on sos_alerts to authenticated;

-- chi ha ricevuto l'SOS lo vede (M-22b), oltre a chi l'ha mandato, al TL del turno e agli admin
drop policy sos_select on sos_events;
create policy sos_select on sos_events for select to authenticated
  using ((select is_active_user()) and ((select is_admin()) or profile_id = (select auth.uid())
         or (shift_id is not null and is_tl_of(shift_id))
         or is_sos_recipient(id)));

-- destinatari e livello; mai chi lo manda
create function sos_targets(p_sender uuid, p_shift uuid) returns table (profile_id uuid, level text)
language sql stable security definer set search_path = public as $$
  with full_ as (
    select a.profile_id as r from shift_assignments a where p_shift is not null and a.shift_id = p_shift and a.is_team_leader
    union select admin_ids()
    union select te.profile_id from time_entries te join profiles p on p.id = te.profile_id and p.active
      where te.clock_out_at is null
  )
  select r, 'full' from full_ where r <> p_sender
  union all
  select p.id, 'low' from profiles p
  where p_shift is null and p.active and p.works_shifts and p.system_role = 'operator'
    and p.id <> p_sender and p.id not in (select r from full_)
$$;

create or replace function send_sos(p_client_op_id uuid, p_lat double precision, p_lng double precision, p_accuracy_m double precision,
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
  r record;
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
  for r in select * from sos_targets(v_me, v_shift) loop
    insert into sos_alerts (sos_id, profile_id, level) values (v_id, r.profile_id, r.level);
    perform notify(r.profile_id, case r.level when 'full' then 'sos' else 'sos_low' end, v_payload);
  end loop;
  return op_save(p_client_op_id, 'send_sos', jsonb_build_object('ok', true, 'data',
    jsonb_build_object('sos_id', v_id, 'delayed', v_delayed)));
end $$;

-- resolve_sos: sos_resolved a chi l'ha mandato e a chi l'aveva ricevuto (da sos_alerts), non a chi l'ha gestito
create or replace function resolve_sos(p_sos_id uuid) returns jsonb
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
  perform notify(v.profile_id, 'sos_resolved', v_payload || jsonb_build_object('self', true));
  for r in select a.profile_id from sos_alerts a where a.sos_id = v.id loop
    if r <> v_me then perform notify(r, 'sos_resolved', v_payload || jsonb_build_object('self', false)); end if;
  end loop;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('resolved_at', v_now));
end $$;

drop function sos_recipients(uuid, uuid);
revoke all on function sos_targets(uuid, uuid) from public, anon, authenticated;
-- le usano le policy (eseguite come authenticated); mai anon (TC-216)
revoke all on function is_sos_sender(uuid), is_sos_recipient(uuid) from public, anon;
grant execute on function is_sos_sender(uuid), is_sos_recipient(uuid) to authenticated;
