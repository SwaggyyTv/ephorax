-- D-68 (Andrea 04/12/2026): nuovo flusso delle note spese, parte 1.
-- S3 opzione A: ogni spesa con la foto va subito al server come copia di sicurezza, ma finché la nota è in bozza la vede
-- solo chi l'ha fatta: admin e TL vedono note, righe e scontrini solo dopo l'invio (R-73, R-74).
-- Niente notifiche sulle spese: via expense_late, expense_report_sent, expense_report_decided, expense_nudge,
-- expense_reminder (11). Al posto dei solleciti (R-77) un promemoria dentro l'app (S1): nudge_expense_report e
-- job_expense_reminder non esistono più. Restano "Rifiuta la nota" e "Correggi e reinvia" (S2).

-- ---------- visibilità: le bozze solo a chi le fa ----------
drop policy reports_select on expense_reports;
create policy reports_select on expense_reports for select to authenticated
  using ((select is_active_user()) and (profile_id = (select auth.uid()) or ((select is_admin()) and status <> 'draft')));
drop policy expenses_select on expenses;
create policy expenses_select on expenses for select to authenticated
  using ((select is_active_user()) and (profile_id = (select auth.uid())
         or (status <> 'draft' and ((select is_admin()) or (shift_id is not null and is_tl_of(shift_id))))));

-- scontrino visibile all'admin solo se la sua spesa è stata inviata
create function receipt_sent(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from expenses where receipt_path = p_path and status <> 'draft')
$$;
revoke all on function receipt_sent(text) from public, anon;
grant execute on function receipt_sent(text) to authenticated;
drop policy receipts_select on storage.objects;
create policy receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_active_user()
    and ((storage.foldername(name))[1] = auth.uid()::text or (public.is_admin() and public.receipt_sent(name))));

-- ---------- service_summary (07; R-34): le spese degli altri nel riepilogo solo se inviate ----------
create or replace function service_summary(p_shift_id uuid) returns jsonb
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
    'last_out', (select case when bool_and(clock_out_at is not null) then max(clock_out_at) end from time_entries where shift_id = p_shift_id),
    'people', v_people,
    'team_worked_min', (select coalesce(sum((x->>'worked_min')::int), 0) from jsonb_array_elements(v_people) x),
    -- D-68 S3: le bozze degli altri non si vedono
    'expenses_cents', case when v_costs then (select coalesce(sum(amount_cents), 0) from expenses
      where shift_id = p_shift_id and (status <> 'draft' or profile_id = auth.uid())) end,
    'expenses', case when v_costs then (select coalesce(jsonb_agg(jsonb_build_object('category', x.category, 'amount_cents', x.amount_cents,
      'name', pr.full_name) order by x.spent_on, x.created_at), '[]') from expenses x join profiles pr on pr.id = x.profile_id
      where x.shift_id = p_shift_id and (x.status <> 'draft' or x.profile_id = auth.uid())) end,
    'notes', v.tl_report_notes));
end $$;

-- ---------- add_expense (07; regola 8b): dalla coda un rifiuto definitivo non solleva e non avvisa nessuno ----------
create or replace function add_expense(p_client_op_id uuid, p_expense_id uuid, p_category expense_category, p_amount_cents integer,
  p_device_at timestamptz, p_device_now timestamptz, p_vip_advance boolean, p_project_id uuid, p_receipt_path text,
  p_note text default null, p_offline boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_code text;
  v_detail text;
  v_det jsonb;
begin
  return add_expense_core(p_client_op_id, p_expense_id, p_category, p_amount_cents, p_device_at, p_device_now, p_vip_advance,
                          p_project_id, p_receipt_path, p_note, p_offline);
exception when sqlstate 'P0001' then
  get stacked diagnostics v_code = message_text, v_detail = pg_exception_detail;
  if not coalesce(p_offline, false) or v_code = 'NOT_AUTHENTICATED' then raise; end if;
  begin
    v_det := nullif(v_detail, '')::jsonb;
  exception when others then
    v_det := to_jsonb(v_detail);
  end;
  return op_save(p_client_op_id, 'add_expense', jsonb_build_object('ok', false, 'error', v_code, 'detail', v_det));
end $$;

-- ---------- send_expense_report (07; R-74, D-15): niente notifica agli admin ----------
create or replace function send_expense_report(p_report_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v expense_reports;
  v_today date := (app_now() at time zone 'Europe/Rome')::date;
  v_n int;
  v_total bigint;
begin
  perform assert_active_user();
  select * into v from expense_reports where id = p_report_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if v.profile_id <> auth.uid() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  if v.status <> 'draft' then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  if v_today < (v.period_month + interval '1 month' - interval '1 day')::date then
    raise exception using errcode = 'P0001', message = 'REPORT_TOO_EARLY';
  end if;
  select count(*), coalesce(sum(amount_cents), 0) into v_n, v_total from expenses where report_id = v.id;
  if v_n = 0 then raise exception using errcode = 'P0001', message = 'REPORT_EMPTY'; end if;
  update expense_reports set status = 'sent', sent_at = app_now() where id = v.id;
  update expenses set status = 'sent' where report_id = v.id;
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), auth.uid(), 'expense_report.sent', 'expense_reports', v.id::text,
            jsonb_build_object('profile_id', v.profile_id, 'month', v.period_month, 'count', v_n, 'total_cents', v_total));
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('report_id', v.id, 'count', v_n, 'total_cents', v_total));
end $$;

-- ---------- decide_expense_report (07; R-75): come prima, senza notifica all'operatore ----------
create or replace function decide_expense_report(p_report_id uuid, p_approve boolean, p_approved_expense_ids uuid[] default null,
  p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v expense_reports;
  v_self boolean;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ids uuid[] := coalesce(p_approved_expense_ids, '{}');
  v_total bigint;
  v_ok bigint;
  v_n int;
  v_status report_status;
  v_after jsonb;
begin
  perform assert_active_user();
  if not is_admin() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  select * into v from expense_reports where id = p_report_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if v.status <> 'sent' then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  v_self := self_decision(v.profile_id);
  if p_approve then
    if exists (select 1 from unnest(v_ids) i where not exists (select 1 from expenses e where e.id = i and e.report_id = v.id)) then
      raise exception using errcode = 'P0001', message = 'VALIDATION', detail = jsonb_build_object('p_approved_expense_ids', 'not_in_report')::text;
    end if;
    if cardinality(v_ids) = 0 then raise exception using errcode = 'P0001', message = 'NOTHING_SELECTED'; end if;
    update expenses set status = case when id = any(v_ids) then 'approved' else 'rejected' end::expense_status where report_id = v.id;
    v_status := 'approved';
    v_reason := null;
  else
    if v_reason is null then raise exception using errcode = 'P0001', message = 'REASON_REQUIRED'; end if;
    update expenses set status = 'rejected' where report_id = v.id;
    v_status := 'rejected';
  end if;
  update expense_reports set status = v_status, decided_by = auth.uid(), decided_at = app_now(), rejection_reason = v_reason
    where id = v.id;
  select count(*) filter (where status = 'approved'), coalesce(sum(amount_cents), 0),
         coalesce(sum(amount_cents) filter (where status = 'approved'), 0)
    into v_n, v_total, v_ok from expenses where report_id = v.id;
  v_after := jsonb_build_object('profile_id', v.profile_id, 'month', v.period_month, 'status', v_status,
    'approved_count', v_n, 'approved_cents', v_ok, 'total_cents', v_total, 'rejection_reason', v_reason);
  if v_self then v_after := v_after || jsonb_build_object('self_decision', true); end if;
  insert into audit_log (at, actor_id, action, entity, entity_id, before, after, reason)
    values (app_now(), auth.uid(), 'expense_report.decided', 'expense_reports', v.id::text, to_jsonb(v), v_after, v_reason);
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('report_id', v.id, 'status', v_status, 'approved_count', v_n));
end $$;

-- ---------- niente più solleciti (S1) ----------
do $$ begin
  perform cron.unschedule('job_expense_reminder');
exception when others then null;
end $$;
drop function if exists job_expense_reminder();
drop function if exists nudge_expense_report(uuid, boolean);
delete from settings where key = 'expense_reminder_days';
