-- T-17 Coda offline lato server (07 regole 3b e 8b; 05 R-21, R-26; 12 Coda locale, regola 5).
-- Un raise annulla tutta la transazione, registro e notifiche compresi. Dalla coda (p_offline = true) un rifiuto
-- definitivo (ogni codice tranne SERVICE_NOT_OPEN, che si ritenta) non solleva: le RPC di T-16 diventano *_core e un
-- involucro le chiama in un blocco con eccezione (le modifiche fatte prima del rifiuto si annullano da sole), poi scrive
-- punch.rejected, manda punch_rejected al TL del turno e agli admin, salva la risposta in client_ops e restituisce
-- { ok: false, error, detail }. Online si solleva come sempre. send_sos (T-24) e add_expense (T-20) seguono lo stesso schema.

alter function punch_in(uuid, uuid, timestamptz, timestamptz, double precision, double precision, double precision, boolean, boolean, boolean)
  rename to punch_in_core;
alter function start_break(uuid, uuid, timestamptz, timestamptz, boolean) rename to start_break_core;
alter function end_break(uuid, uuid, timestamptz, timestamptz, boolean) rename to end_break_core;
alter function request_end(uuid, uuid, timestamptz, timestamptz, boolean) rename to request_end_core;

-- regola 8b: registro, notifiche e risposta salvata per un'azione della coda rifiutata
create function queue_reject(p_op uuid, p_rpc text, p_shift_id uuid, p_code text, p_detail text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_name text := (select full_name from profiles where id = v_me);
  v_tl uuid := (select profile_id from shift_assignments where shift_id = p_shift_id and is_team_leader);
  v_detail jsonb;
  v_payload jsonb;
  p uuid;
begin
  begin
    v_detail := nullif(p_detail, '')::jsonb;
  exception when others then
    v_detail := to_jsonb(p_detail);
  end;
  -- reason: il codice di 07; il testo lo dà il client da errors.<codice> (D-49)
  v_payload := jsonb_build_object('shift_id', p_shift_id, 'name', v_name, 'reason', p_code, 'rpc', p_rpc,
    'project', (select pr.code_name from shifts s join projects pr on pr.id = s.project_id where s.id = p_shift_id));
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), v_me, 'punch.rejected', 'shifts', p_shift_id::text, v_payload);
  if v_tl is not null then perform notify(v_tl, 'punch_rejected', v_payload); end if;
  for p in select id from profiles where system_role = 'admin' and active and id is distinct from v_tl loop
    perform notify(p, 'punch_rejected', v_payload);
  end loop;
  return op_save(p_op, p_rpc, jsonb_build_object('ok', false, 'error', p_code, 'detail', v_detail));
end $$;

create function punch_in(p_client_op_id uuid, p_shift_id uuid, p_device_at timestamptz, p_device_now timestamptz,
  p_lat double precision, p_lng double precision, p_accuracy_m double precision,
  p_confirm_out_of_zone boolean, p_mocked boolean, p_offline boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text; v_detail text;
begin
  return punch_in_core(p_client_op_id, p_shift_id, p_device_at, p_device_now, p_lat, p_lng, p_accuracy_m, p_confirm_out_of_zone, p_mocked, p_offline);
exception when sqlstate 'P0001' then
  get stacked diagnostics v_code = message_text, v_detail = pg_exception_detail;
  if not coalesce(p_offline, false) or v_code in ('SERVICE_NOT_OPEN', 'NOT_AUTHENTICATED') then raise; end if;
  return queue_reject(p_client_op_id, 'punch_in', p_shift_id, v_code, v_detail);
end $$;

create function start_break(p_client_op_id uuid, p_shift_id uuid, p_device_at timestamptz, p_device_now timestamptz, p_offline boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code text; v_detail text;
begin
  return start_break_core(p_client_op_id, p_shift_id, p_device_at, p_device_now, p_offline);
exception when sqlstate 'P0001' then
  get stacked diagnostics v_code = message_text, v_detail = pg_exception_detail;
  if not coalesce(p_offline, false) or v_code = 'NOT_AUTHENTICATED' then raise; end if;
  return queue_reject(p_client_op_id, 'start_break', p_shift_id, v_code, v_detail);
end $$;

create function end_break(p_client_op_id uuid, p_shift_id uuid, p_device_at timestamptz, p_device_now timestamptz, p_offline boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code text; v_detail text;
begin
  return end_break_core(p_client_op_id, p_shift_id, p_device_at, p_device_now, p_offline);
exception when sqlstate 'P0001' then
  get stacked diagnostics v_code = message_text, v_detail = pg_exception_detail;
  if not coalesce(p_offline, false) or v_code = 'NOT_AUTHENTICATED' then raise; end if;
  return queue_reject(p_client_op_id, 'end_break', p_shift_id, v_code, v_detail);
end $$;

create function request_end(p_client_op_id uuid, p_shift_id uuid, p_device_at timestamptz, p_device_now timestamptz, p_offline boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code text; v_detail text;
begin
  return request_end_core(p_client_op_id, p_shift_id, p_device_at, p_device_now, p_offline);
exception when sqlstate 'P0001' then
  get stacked diagnostics v_code = message_text, v_detail = pg_exception_detail;
  if not coalesce(p_offline, false) or v_code = 'NOT_AUTHENTICATED' then raise; end if;
  return queue_reject(p_client_op_id, 'request_end', p_shift_id, v_code, v_detail);
end $$;

revoke execute on function queue_reject(uuid, text, uuid, text, text),
  punch_in_core(uuid, uuid, timestamptz, timestamptz, double precision, double precision, double precision, boolean, boolean, boolean),
  start_break_core(uuid, uuid, timestamptz, timestamptz, boolean), end_break_core(uuid, uuid, timestamptz, timestamptz, boolean),
  request_end_core(uuid, uuid, timestamptz, timestamptz, boolean) from public, anon, authenticated;
revoke execute on function punch_in(uuid, uuid, timestamptz, timestamptz, double precision, double precision, double precision, boolean, boolean, boolean),
  start_break(uuid, uuid, timestamptz, timestamptz, boolean), end_break(uuid, uuid, timestamptz, timestamptz, boolean),
  request_end(uuid, uuid, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function punch_in(uuid, uuid, timestamptz, timestamptz, double precision, double precision, double precision, boolean, boolean, boolean),
  start_break(uuid, uuid, timestamptz, timestamptz, boolean), end_break(uuid, uuid, timestamptz, timestamptz, boolean),
  request_end(uuid, uuid, timestamptz, timestamptz, boolean) to authenticated;
