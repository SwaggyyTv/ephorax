-- T-31 approvazione e solleciti delle note spese (05 R-75, R-76, R-77; D-17; 07 decide_expense_report,
-- nudge_expense_report; 11 expense_report_decided, expense_nudge). Registro: expense_report.decided, expense.nudge (R-90).

-- ---------- decide_expense_report (07; R-75): solo admin, solo nota sent, mai la propria se c'è un altro admin ----------
create function decide_expense_report(p_report_id uuid, p_approve boolean, p_approved_expense_ids uuid[] default null,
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
    -- gli id spuntati devono essere della nota; almeno uno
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
  perform notify(v.profile_id, 'expense_report_decided', jsonb_build_object('report_id', v.id, 'status', v_status,
    'approved', fn_money(v_ok), 'total', fn_money(v_total), 'reason', v_reason, 'month', fn_month_it(v.period_month)));
  v_after := jsonb_build_object('profile_id', v.profile_id, 'month', v.period_month, 'status', v_status,
    'approved_count', v_n, 'approved_cents', v_ok, 'total_cents', v_total, 'rejection_reason', v_reason);
  if v_self then v_after := v_after || jsonb_build_object('self_decision', true); end if;
  insert into audit_log (at, actor_id, action, entity, entity_id, before, after, reason)
    values (app_now(), auth.uid(), 'expense_report.decided', 'expense_reports', v.id::text, to_jsonb(v), v_after, v_reason);
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('report_id', v.id, 'status', v_status, 'approved_count', v_n));
end $$;

-- ---------- nudge_expense_report (07; R-77): una nota o tutte le bozze con almeno una riga ----------
-- D-62: p_all prende le note draft con righe dei mesi fino a quello corrente (ora di Roma), esclusa la propria.
create function nudge_expense_report(p_report_id uuid default null, p_all boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v expense_reports;
  v_admin text;
  v_month date := date_trunc('month', rome_local(app_now()))::date;
  n int := 0;
begin
  perform assert_active_user();
  if not is_admin() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  v_admin := (select full_name from profiles where id = auth.uid());
  if coalesce(p_all, false) then
    for v in
      select er.* from expense_reports er join profiles pr on pr.id = er.profile_id and pr.active
      where er.status = 'draft' and er.period_month <= v_month and er.profile_id <> auth.uid()
        and exists (select 1 from expenses e where e.report_id = er.id)
      order by er.period_month, er.profile_id
      for update of er
    loop
      perform notify(v.profile_id, 'expense_nudge', jsonb_build_object('report_id', v.id, 'admin', v_admin,
        'month', fn_month_it(v.period_month), 'month_key', to_char(v.period_month, 'YYYY-MM')));
      update expense_reports set last_nudged_at = app_now() where id = v.id;
      n := n + 1;
    end loop;
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
      values (app_now(), auth.uid(), 'expense.nudge', 'expense_reports', null, jsonb_build_object('all', true, 'count', n));
  else
    select * into v from expense_reports where id = p_report_id for update;
    if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
    if v.status <> 'draft' then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
    perform notify(v.profile_id, 'expense_nudge', jsonb_build_object('report_id', v.id, 'admin', v_admin,
      'month', fn_month_it(v.period_month), 'month_key', to_char(v.period_month, 'YYYY-MM')));
    update expense_reports set last_nudged_at = app_now() where id = v.id;
    insert into audit_log (at, actor_id, action, entity, entity_id, after)
      values (app_now(), auth.uid(), 'expense.nudge', 'expense_reports', v.id::text,
              jsonb_build_object('profile_id', v.profile_id, 'month', v.period_month));
    n := 1;
  end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('nudged_count', n));
end $$;

revoke all on function decide_expense_report(uuid, boolean, uuid[], text), nudge_expense_report(uuid, boolean) from public, anon;
grant execute on function decide_expense_report(uuid, boolean, uuid[], text), nudge_expense_report(uuid, boolean) to authenticated;
