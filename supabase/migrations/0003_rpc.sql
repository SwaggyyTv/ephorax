-- RPC (docs/07). T-03: controlli comuni (regole 1 e 2) e le RPC che i test di T-03 chiamano per i permessi.
-- save_shift (T-13), request_leave e decide_leave (T-20) qui hanno solo accesso e permessi: il resto lo scrive
-- il loro ticket. Fino ad allora, oltre i controlli, rispondono NOT_IMPLEMENTED (sviluppo/DECISIONI.md, T-03).
alter default privileges in schema public revoke execute on functions from public, anon;

-- 07 regola 1: utente loggato con profilo attivo
create function assert_active_user() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_active_user() then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED';
  end if;
end $$;

-- 07 regola 2 per le RPC admin: is_admin() richiede aal2
create function assert_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_active_user();
  if not is_admin() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
end $$;

revoke execute on function assert_active_user(), assert_admin() from public, anon, authenticated;

-- ---------- shift_history (07; 03 cronologia del turno; TC-58) ----------
-- solo data, azione e testo, mai before/after. Il testo di R-90 arriva con T-26 (per ora null).
create function shift_history(p_shift_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  perform assert_active_user();
  if not can_see_shift(p_shift_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'action', l.action, 'text', null) order by l.at, l.id), '[]')
    into v
    from audit_log l
    where (l.entity = 'shifts' and l.entity_id = p_shift_id::text) or l.after ->> 'shift_id' = p_shift_id::text;
  return jsonb_build_object('ok', true, 'data', v);
end $$;

-- ---------- save_shift (T-13) ----------
create function save_shift(p_draft jsonb, p_force boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform assert_admin();
  raise exception using errcode = 'P0001', message = 'NOT_IMPLEMENTED';
end $$;

-- ---------- ferie (T-20) ----------
create function request_leave(p_start date, p_end date, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform assert_active_user();
  raise exception using errcode = 'P0001', message = 'NOT_IMPLEMENTED';
end $$;

create function decide_leave(p_leave_id uuid, p_approve boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform assert_admin();
  raise exception using errcode = 'P0001', message = 'NOT_IMPLEMENTED';
end $$;

revoke all on function shift_history(uuid), save_shift(jsonb, boolean), request_leave(date, date, text),
  decide_leave(uuid, boolean) from public, anon;
grant execute on function shift_history(uuid), save_shift(jsonb, boolean), request_leave(date, date, text),
  decide_leave(uuid, boolean) to authenticated;
