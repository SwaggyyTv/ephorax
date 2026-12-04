-- S-6 SOS, chiusura e report (D-69, Andrea 04/12/2026).
-- Chiude l'SOS chi l'ha mandato; admin e TL del turno lo possono chiudere al suo posto solo con un motivo (almeno
-- 5 caratteri, REASON_REQUIRED) e una seconda conferma nell'app. A SOS chiuso il report (cosa è successo, chi l'ha
-- gestito) lo scrive chi l'ha accettato per primo; un admin lo può completare. resolved_by / resolved_at = chiusura.

alter table sos_events
  add column closed_reason text,
  add column report        text check (report is null or length(report) between 5 and 2000),
  add column report_by     uuid references profiles(id),
  add column report_at     timestamptz;

drop function resolve_sos(uuid);

create function resolve_sos(p_sos_id uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v sos_events;
  v_now timestamptz := app_now();
  v_payload jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  r uuid;
begin
  perform assert_active_user();
  select * into v from sos_events where id = p_sos_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if v.profile_id <> v_me then
    if not (is_admin() or (v.shift_id is not null and is_tl_of(v.shift_id))) then
      raise exception using errcode = 'P0001', message = 'FORBIDDEN';
    end if;
    if v_reason is null or length(v_reason) < 5 then
      raise exception using errcode = 'P0001', message = 'REASON_REQUIRED';
    end if;
  end if;
  if v.resolved_at is not null then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  update sos_events set resolved_by = v_me, resolved_at = v_now, closed_reason = v_reason where id = p_sos_id;
  v_payload := jsonb_build_object('sos_id', v.id, 'shift_id', v.shift_id,
    'actor', (select full_name from profiles where id = v_me),
    'name', (select full_name from profiles where id = v.profile_id));
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (v_now, v_me, 'sos.resolved', 'sos_events', v.id::text,
            v_payload || jsonb_build_object('reason', v_reason, 'by_sender', v.profile_id = v_me));
  if v.profile_id <> v_me then
    perform notify(v.profile_id, 'sos_resolved', v_payload || jsonb_build_object('self', true));
  end if;
  for r in select a.profile_id from sos_alerts a where a.sos_id = v.id loop
    if r <> v_me then perform notify(r, 'sos_resolved', v_payload || jsonb_build_object('self', false)); end if;
  end loop;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('resolved_at', v_now));
end $$;

-- report: dopo la chiusura; chi ha accettato per primo, oppure un admin (che lo completa o lo corregge)
create function report_sos(p_sos_id uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v sos_events;
  v_now timestamptz := app_now();
  v_first uuid;
  v_text text := btrim(coalesce(p_text, ''));
begin
  perform assert_active_user();
  select * into v from sos_events where id = p_sos_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  select a.profile_id into v_first from sos_alerts a
    where a.sos_id = p_sos_id and a.response = 'accepted' order by a.responded_at, a.profile_id limit 1;
  if not (is_admin() or v_first = v_me) then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  if v.resolved_at is null then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  if length(v_text) < 5 or length(v_text) > 2000 then raise exception using errcode = 'P0001', message = 'VALIDATION'; end if;
  update sos_events set report = v_text, report_by = v_me, report_at = v_now where id = p_sos_id;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('report_at', v_now));
end $$;

revoke all on function resolve_sos(uuid, text), report_sos(uuid, text) from public, anon;
grant execute on function resolve_sos(uuid, text), report_sos(uuid, text) to authenticated;
