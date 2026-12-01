-- T-20 Ferie (05 R-50, R-51, R-52; D-16, D-17; 07 request_leave, cancel_leave, decide_leave, revoke_leave; 11 leave_*).
-- request_leave e decide_leave sostituiscono i segnaposto di 0003. L'avviso `leave` in pianificazione (R-11) è già in check_conflicts (0006) e legge le ferie approvate.

create function leave_payload(v leave_requests) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('leave_id', v.id, 'from', v.start_date, 'to', v.end_date,
    'name', (select full_name from profiles where id = v.profile_id))
$$;

-- D-17: un admin non decide su sé stesso se esiste un altro admin attivo; se è l'unico, decide ed è segnato nel registro
create function self_decision(p_subject uuid) returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if p_subject is distinct from auth.uid() then
    return false;
  end if;
  if exists(select 1 from profiles where system_role = 'admin' and active and id <> auth.uid()) then
    raise exception using errcode = 'P0001', message = 'SELF_DECISION';
  end if;
  return true;
end $$;

-- ---------- request_leave (07; R-50) ----------
create or replace function request_leave(p_start date, p_end date, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v leave_requests;
  v_today date := (app_now() at time zone 'Europe/Rome')::date;
  a uuid;
begin
  perform assert_active_user();
  if not coalesce((select works_shifts from profiles where id = auth.uid()), false) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if p_start is null or p_end is null or p_end < p_start or p_start < v_today or length(coalesce(p_note, '')) > 300 then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  -- non si sovrappone a un'altra richiesta della stessa persona in attesa o approvata
  if exists(select 1 from leave_requests where profile_id = auth.uid() and status in ('pending', 'approved')
            and start_date <= p_end and end_date >= p_start) then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"dates":"overlap"}';
  end if;
  insert into leave_requests (profile_id, start_date, end_date, note, created_at)
    values (auth.uid(), p_start, p_end, nullif(btrim(p_note), ''), app_now()) returning * into v;
  for a in select id from profiles where system_role = 'admin' and active loop
    perform notify(a, 'leave_requested', leave_payload(v));
  end loop;
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), auth.uid(), 'leave.requested', 'leave_requests', v.id::text, to_jsonb(v));
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('id', v.id));
end $$;

-- ---------- cancel_leave (07; R-50): solo il richiedente, solo pending ----------
create function cancel_leave(p_leave_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v leave_requests;
begin
  perform assert_active_user();
  select * into v from leave_requests where id = p_leave_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if v.profile_id <> auth.uid() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if v.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  update leave_requests set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = app_now() where id = v.id;
  insert into audit_log (at, actor_id, action, entity, entity_id, before, after)
    values (app_now(), auth.uid(), 'leave.cancelled', 'leave_requests', v.id::text, to_jsonb(v), leave_payload(v));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- decide_leave (07; R-51) ----------
create or replace function decide_leave(p_leave_id uuid, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v leave_requests;
  v_self boolean;
  v_after jsonb;
begin
  perform assert_active_user();
  if not is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  select * into v from leave_requests where id = p_leave_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if v.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  v_self := self_decision(v.profile_id);
  update leave_requests set status = case when p_approve then 'approved' else 'rejected' end::leave_status,
    decided_by = auth.uid(), decided_at = app_now() where id = v.id;
  perform notify(v.profile_id, 'leave_decided', leave_payload(v) || jsonb_build_object('approved', p_approve));
  v_after := leave_payload(v) || jsonb_build_object('approved', p_approve);
  if v_self then
    v_after := v_after || jsonb_build_object('self_decision', true);
  end if;
  insert into audit_log (at, actor_id, action, entity, entity_id, before, after)
    values (app_now(), auth.uid(), 'leave.decided', 'leave_requests', v.id::text, to_jsonb(v), v_after);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- revoke_leave (07; R-52, D-16): ferie approvate non ancora finite, motivo ≥ 5 caratteri ----------
create function revoke_leave(p_leave_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v leave_requests;
  v_self boolean;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_after jsonb;
begin
  perform assert_active_user();
  if not is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  select * into v from leave_requests where id = p_leave_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if v.status <> 'approved' or v.end_date < (app_now() at time zone 'Europe/Rome')::date then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  if length(v_reason) < 5 or length(v_reason) > 300 then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED';
  end if;
  v_self := self_decision(v.profile_id);
  update leave_requests set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = app_now(), cancel_reason = v_reason
    where id = v.id;
  perform notify(v.profile_id, 'leave_revoked', leave_payload(v) || jsonb_build_object('reason', v_reason,
    'admin', (select full_name from profiles where id = auth.uid())));
  v_after := leave_payload(v) || jsonb_build_object('reason', v_reason);
  if v_self then
    v_after := v_after || jsonb_build_object('self_decision', true);
  end if;
  insert into audit_log (at, actor_id, action, entity, entity_id, before, after, reason)
    values (app_now(), auth.uid(), 'leave.revoked', 'leave_requests', v.id::text, to_jsonb(v), v_after, v_reason);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function leave_payload(leave_requests), self_decision(uuid) from public, anon, authenticated;
revoke all on function request_leave(date, date, text), cancel_leave(uuid), decide_leave(uuid, boolean), revoke_leave(uuid, text) from public, anon;
grant execute on function request_leave(date, date, text), cancel_leave(uuid), decide_leave(uuid, boolean), revoke_leave(uuid, text) to authenticated;
