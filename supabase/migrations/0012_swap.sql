-- T-21 Cambio turno (05 R-60…R-65; 06 Cambio turno; 07 swap_candidates, request_swap, respond_swap, cancel_swap,
-- job_swap_expiry; 11 swap_*). La cancellazione dei cambi quando l'admin modifica il turno è già in save_shift (0006, R-16).

-- blocchi (R-62) e avvisi (R-63) per un candidato: stessi controlli e testi di check_conflicts (R-11), sul turno com'è,
-- con il candidato al posto di chi chiede (e con il cane del pool di chi chiede, che resta sul turno)
create function swap_eval(p_shift uuid, p_from uuid, p_to uuid, out blocked text[], out warnings text[])
language plpgsql stable security definer set search_path = public as $$
declare
  s shifts;
  v_dog dogs;
  v_k9 boolean;
  w jsonb;
begin
  blocked := '{}';
  warnings := '{}';
  select * into s from shifts where id = p_shift;
  select d.* into v_dog from shift_assignments a join dogs d on d.id = a.dog_id where a.shift_id = p_shift and a.profile_id = p_from;
  if v_dog.id is not null and v_dog.ownership = 'personal' then
    blocked := array_append(blocked, 'Il cane personale segue il proprietario');
  end if;
  select is_k9 into v_k9 from profiles where id = p_to;
  if v_dog.id is not null and v_dog.ownership = 'pool' and not coalesce(v_k9, false) then
    blocked := array_append(blocked, 'Non ha la certificazione K9');
  end if;
  for w in
    select x from jsonb_array_elements(fn_conflicts(jsonb_build_object('shift_id', s.id, 'project_id', s.project_id,
      'starts_at', s.starts_at, 'ends_at', s.ends_at,
      'assignments', jsonb_build_array(jsonb_build_object('profile_id', p_to,
        'dog_id', case when v_dog.ownership = 'pool' then v_dog.id end))))) x
    where x ->> 'profile_id' = p_to::text
  loop
    if w ->> 'code' in ('cert_missing', 'cert_expired') then
      blocked := array_append(blocked, w ->> 'text');
    elsif w ->> 'code' in ('overlap', 'rest', 'leave', 'dog_unavailable', 'dog_overlap') then
      warnings := array_append(warnings, w ->> 'text');
    end if;
  end loop;
end $$;

-- R-61: profili attivi che lavorano sui turni, non già sul turno, diversi da chi chiede
create function swap_is_candidate(p_shift uuid, p_from uuid, p_to uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_to <> p_from and exists(select 1 from profiles where id = p_to and active and works_shifts)
    and not exists(select 1 from shift_assignments where shift_id = p_shift and profile_id = p_to)
$$;

create function swap_payload(p_shift uuid, p_from uuid, p_to uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('shift_id', p_shift,
    'project', (select p.code_name from shifts s join projects p on p.id = s.project_id where s.id = p_shift),
    'starts_at', (select starts_at from shifts where id = p_shift),
    'a', (select full_name from profiles where id = p_from), 'b', (select full_name from profiles where id = p_to))
$$;

-- ---------- swap_candidates (07, lettura; R-61…R-63) ----------
create function swap_candidates(p_shift_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  perform assert_active_user();
  if not exists(select 1 from shift_assignments a join shifts s on s.id = a.shift_id
                where a.shift_id = p_shift_id and a.profile_id = auth.uid() and s.deleted_at is null) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  -- niente telefono né email (07)
  select coalesce(jsonb_agg(jsonb_build_object('profile_id', p.id, 'name', p.full_name, 'is_k9', p.is_k9,
           'blocked', to_jsonb(e.blocked), 'warnings', to_jsonb(e.warnings)) order by p.full_name), '[]')
    into v
    from profiles p, lateral swap_eval(p_shift_id, auth.uid(), p.id) e
    where swap_is_candidate(p_shift_id, auth.uid(), p.id);
  return jsonb_build_object('ok', true, 'data', v);
end $$;

-- R-60: assegnato, turno non iniziato, nessuna timbratura su quel turno
create function swap_check_requester(p_shift uuid, p_from uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists(select 1 from shift_assignments a join shifts s on s.id = a.shift_id
                where a.shift_id = p_shift and a.profile_id = p_from and s.deleted_at is null) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if (select starts_at from shifts where id = p_shift) <= app_now()
     or exists(select 1 from time_entries where shift_id = p_shift and profile_id = p_from) then
    raise exception using errcode = 'P0001', message = 'SHIFT_STARTED';
  end if;
end $$;

-- ---------- request_swap (07; R-60…R-62) ----------
create function request_swap(p_shift_id uuid, p_to_profile uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  e record;
  v shift_swaps;
begin
  perform assert_active_user();
  perform swap_check_requester(p_shift_id, v_me);
  if not swap_is_candidate(p_shift_id, v_me, p_to_profile) then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"to_profile":"not_candidate"}';
  end if;
  -- R-60: una sola richiesta in attesa per turno e persona
  if exists(select 1 from shift_swaps where shift_id = p_shift_id and from_profile = v_me and status = 'pending') then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  e := swap_eval(p_shift_id, v_me, p_to_profile);
  if cardinality(e.blocked) > 0 then
    raise exception using errcode = 'P0001', message = 'SWAP_BLOCKED', detail = to_jsonb(e.blocked)::text;
  end if;
  insert into shift_swaps (shift_id, from_profile, to_profile, created_at)
    values (p_shift_id, v_me, p_to_profile, app_now()) returning * into v;
  perform notify(p_to_profile, 'swap_requested', swap_payload(p_shift_id, v_me, p_to_profile) || jsonb_build_object('swap_id', v.id));
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), v_me, 'swap.requested', 'shift_swaps', v.id::text, swap_payload(p_shift_id, v_me, p_to_profile));
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('id', v.id));
end $$;

-- ---------- respond_swap (07; R-64) ----------
create function respond_swap(p_swap_id uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v shift_swaps;
  s shifts;
  v_reasons text[] := '{}';
  v_payload jsonb;
  p uuid;
begin
  perform assert_active_user();
  select * into v from shift_swaps where id = p_swap_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if v.to_profile <> auth.uid() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if v.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  select * into s from shifts where id = v.shift_id for update;
  -- turno iniziato: errore senza scrivere, la richiesta la annulla job_swap_expiry
  if s.deleted_at is null and s.starts_at <= app_now() then
    raise exception using errcode = 'P0001', message = 'SHIFT_STARTED';
  end if;
  v_payload := swap_payload(v.shift_id, v.from_profile, v.to_profile) || jsonb_build_object('swap_id', v.id);

  if not p_accept then
    update shift_swaps set status = 'declined', decided_at = app_now() where id = v.id;
    perform notify(v.from_profile, 'swap_declined', v_payload);
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
      values (app_now(), auth.uid(), 'swap.declined', 'shift_swaps', v.id::text, v_payload);
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('status', 'declined'));
  end if;

  -- R-64: si ricontrolla tutto
  if s.deleted_at is not null then
    v_reasons := array_append(v_reasons, 'Il turno è stato rimosso');
  end if;
  if not exists(select 1 from shift_assignments where shift_id = v.shift_id and profile_id = v.from_profile)
     or exists(select 1 from time_entries where shift_id = v.shift_id and profile_id = v.from_profile) then
    v_reasons := array_append(v_reasons, format('%s non è più sul turno', v_payload ->> 'a'));
  end if;
  if not swap_is_candidate(v.shift_id, v.from_profile, v.to_profile) then
    v_reasons := array_append(v_reasons, format('%s non può prendere il turno', v_payload ->> 'b'));
  end if;
  v_reasons := v_reasons || (swap_eval(v.shift_id, v.from_profile, v.to_profile)).blocked;
  if cardinality(v_reasons) > 0 then
    update shift_swaps set status = 'blocked', block_reasons = v_reasons, decided_at = app_now() where id = v.id;
    perform notify(v.from_profile, 'swap_blocked', v_payload || jsonb_build_object('reasons', to_jsonb(v_reasons)));
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
      values (app_now(), auth.uid(), 'swap.blocked', 'shift_swaps', v.id::text,
              v_payload || jsonb_build_object('motivi', array_to_string(v_reasons, ', ')));
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('status', 'blocked', 'reasons', to_jsonb(v_reasons)));
  end if;

  -- in una transazione: l'assegnazione passa al candidato con il cane del pool e il flag TL
  update shift_assignments set profile_id = v.to_profile where shift_id = v.shift_id and profile_id = v.from_profile;
  update shift_swaps set status = 'accepted', decided_at = app_now() where id = v.id;
  perform notify(v.from_profile, 'swap_applied', v_payload);
  for p in
    select profile_id from shift_assignments where shift_id = v.shift_id and is_team_leader
    union select id from profiles where system_role = 'admin' and active
  loop
    if p is distinct from v.from_profile then
      perform notify(p, 'swap_applied', v_payload);
    end if;
  end loop;
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), auth.uid(), 'swap.applied', 'shifts', v.shift_id::text, v_payload);
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('status', 'accepted'));
end $$;

-- ---------- cancel_swap (07; R-65) ----------
create function cancel_swap(p_swap_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v shift_swaps;
begin
  perform assert_active_user();
  select * into v from shift_swaps where id = p_swap_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if v.from_profile <> auth.uid() then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if v.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  update shift_swaps set status = 'cancelled', decided_at = app_now() where id = v.id;
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), auth.uid(), 'swap.cancelled', 'shift_swaps', v.id::text, swap_payload(v.shift_id, v.from_profile, v.to_profile));
  return jsonb_build_object('ok', true);
end $$;

-- M-02: i miei cambi in attesa (chiesti e ricevuti) con nomi e turno; i profili dei colleghi non sono tutti leggibili
-- via RLS, qui solo nome, progetto e inizio del turno (D-55)
create function my_swaps() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  perform assert_active_user();
  select coalesce(jsonb_agg(swap_payload(w.shift_id, w.from_profile, w.to_profile) || jsonb_build_object('id', w.id,
           'from_profile', w.from_profile, 'to_profile', w.to_profile) order by w.created_at), '[]')
    into v
    from shift_swaps w
    where w.status = 'pending' and auth.uid() in (w.from_profile, w.to_profile);
  return jsonb_build_object('ok', true, 'data', v);
end $$;

-- ---------- job_swap_expiry (07 Job, ogni 10 minuti): cambi in attesa su turni iniziati → cancelled ----------
create function job_swap_expiry() returns int
language plpgsql security definer set search_path = public as $$
declare
  n int := 0;
  w record;
begin
  for w in
    update shift_swaps x set status = 'cancelled', decided_at = app_now()
    from shifts s
    where s.id = x.shift_id and x.status = 'pending' and s.starts_at <= app_now()
    returning x.id, x.shift_id, x.from_profile, x.to_profile
  loop
    perform notify(w.from_profile, 'swap_cancelled', swap_payload(w.shift_id, w.from_profile, w.to_profile));
    perform notify(w.to_profile, 'swap_cancelled', swap_payload(w.shift_id, w.from_profile, w.to_profile));
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
      values (app_now(), null, 'swap.cancelled', 'shift_swaps', w.id::text, swap_payload(w.shift_id, w.from_profile, w.to_profile));
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function swap_eval(uuid, uuid, uuid), swap_is_candidate(uuid, uuid, uuid), swap_payload(uuid, uuid, uuid),
  swap_check_requester(uuid, uuid), job_swap_expiry() from public, anon, authenticated;
revoke all on function my_swaps(), swap_candidates(uuid), request_swap(uuid, uuid), respond_swap(uuid, boolean), cancel_swap(uuid) from public, anon;
grant execute on function my_swaps(), swap_candidates(uuid), request_swap(uuid, uuid), respond_swap(uuid, boolean), cancel_swap(uuid) to authenticated;
