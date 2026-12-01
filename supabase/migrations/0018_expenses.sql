-- T-30 Spese: nuova spesa e nota mensile (05 R-70…R-74; 07 Spese: add_expense, delete_expense, send_expense_report,
-- reopen_expense_report; regole 3b e 8b; 11 expense_late, expense_report_sent; 12 coda per add_expense).

-- importo come lo mostra l'app (formatMoney in packages/shared/src/format.ts): '1.234,50 €'
create function fn_money(p_cents bigint) returns text language sql immutable as $$
  select case when p_cents < 0 then '-' else '' end
    || replace(to_char(abs(p_cents) / 100, 'FM999G999G999G990'), ',', '.') || ',' || lpad((abs(p_cents) % 100)::text, 2, '0') || ' €' $$;

-- nota del mese della persona, creata se manca (R-70)
create function expense_report_of(p_profile uuid, p_month date) returns expense_reports
language plpgsql security definer set search_path = public as $$
declare v expense_reports;
begin
  insert into expense_reports (profile_id, period_month) values (p_profile, p_month) on conflict (profile_id, period_month) do nothing;
  select * into v from expense_reports where profile_id = p_profile and period_month = p_month;
  return v;
end $$;

-- ---------- add_expense (07; R-70, R-71, R-72, R-73) ----------
create function add_expense_core(p_client_op_id uuid, p_expense_id uuid, p_category expense_category, p_amount_cents integer,
  p_device_at timestamptz, p_device_now timestamptz, p_vip_advance boolean, p_project_id uuid, p_receipt_path text,
  p_note text, p_offline boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_prev jsonb := op_replay(p_client_op_id);
  v_t record;
  v_at timestamptz;
  v_day date;
  v_month date;
  v_shift uuid;
  v_project uuid;
  v_report expense_reports;
begin
  perform assert_active_user();
  if v_prev is not null then return v_prev; end if;
  -- R-26: FUTURE_TIME e scarto dell'orologio. R-70: la data è quella locale di device_at (corretto dello scarto), anche
  -- quando la spesa arriva dopo dalla coda: una spesa del 30/11 sincronizzata l'1/12 resta in novembre
  v_t := op_time(p_device_at, p_device_now, p_offline);
  v_at := p_device_at - (p_device_now - app_now());
  v_day := (v_at at time zone 'Europe/Rome')::date;
  v_month := date_trunc('month', v_day)::date;
  if p_expense_id is null or p_category is null or p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 500000
     or length(coalesce(p_note, '')) > 200 then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  -- 07: il percorso è esattamente {uid}/{yyyy-mm}/{expense_id}.jpg, con il mese di spent_on
  if p_receipt_path is distinct from v_me::text || '/' || to_char(v_month, 'YYYY-MM') || '/' || p_expense_id::text || '.jpg' then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"receipt_path":"invalid"}';
  end if;
  if not exists(select 1 from storage.objects where bucket_id = 'receipts' and name = p_receipt_path) then
    raise exception using errcode = 'P0001', message = 'RECEIPT_REQUIRED';
  end if;
  -- R-73: nota del mese non più in bozza (anche per la spesa arrivata dalla coda dopo l'invio, R-74)
  v_report := expense_report_of(v_me, v_month);
  if v_report.status <> 'draft' then
    raise exception using errcode = 'P0001', message = 'REPORT_LOCKED', detail = jsonb_build_object('month', to_char(v_month, 'YYYY-MM'))::text;
  end if;
  -- R-72: timbratura aperta (anche in pausa) a quell'ora → turno e progetto di quel turno. Una timbratura già chiusa
  -- conta se la chiusura è dopo quell'ora (spesa arrivata dalla coda) e non nel futuro
  select e.shift_id, s.project_id into v_shift, v_project
    from time_entries e join shifts s on s.id = e.shift_id
    where e.profile_id = v_me and e.clock_in_at <= v_at
      and (e.clock_out_at is null or (e.clock_out_at > v_at and e.clock_out_at <= app_now()))
    order by e.clock_in_at desc limit 1;
  if v_shift is null then
    -- senza turno attivo: un progetto dei propri turni degli ultimi 31 giorni
    if p_project_id is null or not exists(
         select 1 from shifts s join shift_assignments a on a.shift_id = s.id and a.profile_id = v_me
         where s.project_id = p_project_id and s.deleted_at is null
           and s.starts_at <= v_at and s.starts_at >= v_at - interval '31 days') then
      raise exception using errcode = 'P0001', message = 'VALIDATION', detail = '{"project_id":"not_recent"}';
    end if;
    v_project := p_project_id;
  end if;
  insert into expenses (id, report_id, profile_id, project_id, shift_id, category, amount_cents, spent_on, vip_advance, receipt_path, note)
    values (p_expense_id, v_report.id, v_me, v_project, v_shift, p_category, p_amount_cents, v_day, coalesce(p_vip_advance, false),
            p_receipt_path, nullif(btrim(coalesce(p_note, '')), ''));
  if v_t.flagged then perform notify_skew(v_me, v_t.skew_s); end if;
  return op_save(p_client_op_id, 'add_expense', jsonb_build_object('ok', true, 'data',
    jsonb_build_object('expense_id', p_expense_id, 'report_id', v_report.id, 'linked_shift_id', v_shift)));
end $$;

-- regola 8b per le spese: dalla coda un rifiuto definitivo non solleva. REPORT_LOCKED → expense_late agli admin (R-74),
-- gli altri codici → punch_rejected agli admin (nessun turno, quindi nessun TL). Nel registro niente punch.rejected:
-- il suo testo parla di timbrature (D-61).
create function add_expense(p_client_op_id uuid, p_expense_id uuid, p_category expense_category, p_amount_cents integer,
  p_device_at timestamptz, p_device_now timestamptz, p_vip_advance boolean, p_project_id uuid, p_receipt_path text,
  p_note text default null, p_offline boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_code text;
  v_detail text;
  v_det jsonb;
  v_name text;
  v_month text;
  a uuid;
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
  v_name := (select full_name from profiles where id = auth.uid());
  for a in select admin_ids() loop
    if v_code = 'REPORT_LOCKED' then
      v_month := fn_month_it(((v_det->>'month') || '-01')::date);
      perform notify(a, 'expense_late', jsonb_build_object('name', v_name, 'month', v_month, 'to_admin', true));
    else
      perform notify(a, 'punch_rejected', jsonb_build_object('name', v_name, 'reason', v_code, 'rpc', 'add_expense', 'to_admin', true));
    end if;
  end loop;
  return op_save(p_client_op_id, 'add_expense', jsonb_build_object('ok', false, 'error', v_code, 'detail', v_det));
end $$;

-- ---------- delete_expense (07; R-73) ----------
create function delete_expense(p_expense_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v expenses;
begin
  perform assert_active_user();
  select * into v from expenses where id = p_expense_id;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if v.profile_id <> auth.uid() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  if (select status from expense_reports where id = v.report_id) <> 'draft' then
    raise exception using errcode = 'P0001', message = 'REPORT_LOCKED';
  end if;
  delete from expenses where id = p_expense_id;
  -- il client poi cancella il file con la Storage API: la policy lo permette ora che nessuna spesa lo usa (03)
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('receipt_path', v.receipt_path));
end $$;

-- ---------- send_expense_report (07; R-74, D-15) ----------
create function send_expense_report(p_report_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v expense_reports;
  v_today date := (app_now() at time zone 'Europe/Rome')::date;
  v_n int;
  v_total bigint;
  v_name text;
  a uuid;
begin
  perform assert_active_user();
  select * into v from expense_reports where id = p_report_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if v.profile_id <> auth.uid() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  if v.status <> 'draft' then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  -- solo dall'ultimo giorno del mese (ora di Roma) in poi
  if v_today < (v.period_month + interval '1 month' - interval '1 day')::date then
    raise exception using errcode = 'P0001', message = 'REPORT_TOO_EARLY';
  end if;
  select count(*), coalesce(sum(amount_cents), 0) into v_n, v_total from expenses where report_id = v.id;
  if v_n = 0 then raise exception using errcode = 'P0001', message = 'REPORT_EMPTY'; end if;
  update expense_reports set status = 'sent', sent_at = app_now() where id = v.id;
  update expenses set status = 'sent' where report_id = v.id;
  v_name := (select full_name from profiles where id = v.profile_id);
  insert into audit_log (at, actor_id, action, entity, entity_id, after)
    values (app_now(), auth.uid(), 'expense_report.sent', 'expense_reports', v.id::text,
            jsonb_build_object('profile_id', v.profile_id, 'month', v.period_month, 'count', v_n, 'total_cents', v_total));
  for a in select admin_ids() loop
    perform notify(a, 'expense_report_sent', jsonb_build_object('report_id', v.id, 'name', v_name, 'total', fn_money(v_total),
      'month', fn_month_it(v.period_month), 'to_admin', true));
  end loop;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('report_id', v.id, 'count', v_n, 'total_cents', v_total));
end $$;

-- ---------- reopen_expense_report (07; R-75): solo da rejected, torna in bozza per correggere e reinviare ----------
create function reopen_expense_report(p_report_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v expense_reports;
begin
  perform assert_active_user();
  select * into v from expense_reports where id = p_report_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if v.profile_id <> auth.uid() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  if v.status <> 'rejected' then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  update expense_reports set status = 'draft' where id = v.id;
  update expenses set status = 'draft' where report_id = v.id;
  insert into audit_log (at, actor_id, action, entity, entity_id, after, reason)
    values (app_now(), auth.uid(), 'expense_report.reopened', 'expense_reports', v.id::text,
            jsonb_build_object('profile_id', v.profile_id, 'month', v.period_month), v.rejection_reason);
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('report_id', v.id));
end $$;

revoke all on function fn_money(bigint), expense_report_of(uuid, date),
  add_expense_core(uuid, uuid, expense_category, integer, timestamptz, timestamptz, boolean, uuid, text, text, boolean)
  from public, anon, authenticated;
revoke all on function add_expense(uuid, uuid, expense_category, integer, timestamptz, timestamptz, boolean, uuid, text, text, boolean),
  delete_expense(uuid), send_expense_report(uuid), reopen_expense_report(uuid) from public, anon;
grant execute on function add_expense(uuid, uuid, expense_category, integer, timestamptz, timestamptz, boolean, uuid, text, text, boolean),
  delete_expense(uuid), send_expense_report(uuid), reopen_expense_report(uuid) to authenticated;
