-- T-25 Promemoria e job pianificati (07 Job pianificati, job_runs; 11 Job; R-30, R-33, R-77, R-79, R-82, R-95; D-09; 15 Backup).
-- I job usano app_now(). pg_cron lavora in UTC: i job a ora di Roma girano ogni ora e controllano l'ora locale.
-- Ogni job giornaliero o mensile scrive job_runs(job, run_key) prima di agire: se la riga c'è già, non fa niente (TC-377).

-- ---------- utilità ----------
-- vero solo nel database locale e in CI (alter database ... set app.test_mode = 'on'): lì pg_cron non fa girare i job,
-- che con l'orologio vero toccherebbero i dati del seed durante i test (D-59)
create function app_test_mode() returns boolean
language sql stable security definer set search_path = pg_catalog as $$
  select coalesce((select split_part(c, '=', 2) = 'on'
    from pg_db_role_setting s, unnest(s.setconfig) c
    where s.setdatabase = (select oid from pg_database where datname = current_database())
      and s.setrole = 0 and c like 'app.test_mode=%' limit 1), false) $$;

-- un'esecuzione per chiave: true se questa è la prima (07, job_runs)
create function job_claim(p_job text, p_key text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into job_runs (job, run_key, ran_at) values (p_job, p_key, app_now()) on conflict do nothing;
  return found;
end $$;

create function rome_local(p_at timestamptz) returns timestamp language sql immutable as
  $$ select p_at at time zone 'Europe/Rome' $$;

-- mese in italiano per {{month}} (11), es. "novembre 2026" (D-59)
create function fn_month_it(p_month date) returns text language sql immutable as $$
  select (array['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'])
    [extract(month from p_month)::int] || ' ' || extract(year from p_month)::int $$;

create function admin_ids() returns setof uuid language sql stable security definer set search_path = public as
  $$ select id from profiles where system_role = 'admin' and active $$;

-- ---------- job_overtime (ogni 10 min, R-33): servizio oltre fine presunta + 4 h → al TL e a chi è in servizio, una volta ----------
create function job_overtime() returns int
language plpgsql security definer set search_path = public as $$
declare
  n int := 0;
  s record;
  p uuid;
begin
  for s in
    update shifts x set end_reminder_sent_at = app_now()
    where x.deleted_at is null and x.end_reminder_sent_at is null
      and app_now() >= x.ends_at + make_interval(mins => coalesce((select value::int from settings where key = 'end_reminder_after_minutes'), 240))
      and exists(select 1 from time_entries e where e.shift_id = x.id and e.clock_out_at is null)
    returning x.id, x.ends_at, x.project_id
  loop
    for p in
      select profile_id from shift_assignments where shift_id = s.id and is_team_leader
      union
      select profile_id from time_entries where shift_id = s.id and clock_out_at is null
    loop
      perform notify(p, 'overtime_reminder', jsonb_build_object('shift_id', s.id,
        'project', (select code_name from projects where id = s.project_id),
        'end', to_char(rome_local(s.ends_at), 'HH24:MI')));
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

-- ---------- job_end_request_reminder (ogni 10 min, R-30, D-09): richieste in attesa da 30 min dall'ultimo avviso ----------
create function job_end_request_reminder() returns int
language plpgsql security definer set search_path = public as $$
declare
  n int := 0;
  e record;
  p uuid;
begin
  for e in
    update time_entries t set end_request_reminded_at = app_now()
    where t.clock_out_at is null and t.end_requested_at is not null
      and coalesce(t.end_request_reminded_at, t.end_requested_at)
          <= app_now() - make_interval(mins => coalesce((select value::int from settings where key = 'end_request_reminder_minutes'), 30))
    returning t.shift_id, t.profile_id
  loop
    for p in
      select profile_id from shift_assignments where shift_id = e.shift_id and is_team_leader and profile_id <> e.profile_id
      union
      select admin_ids()
    loop
      perform notify(p, 'end_requested', jsonb_build_object('shift_id', e.shift_id,
        'project', (select pr.code_name from shifts s join projects pr on pr.id = s.project_id where s.id = e.shift_id),
        'name', (select full_name from profiles where id = e.profile_id)));
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

-- ---------- job_cert_expiry (ogni ora, agisce alle 08 di Roma, R-82): scadenze a 30, 7 e 0 giorni ----------
create function job_cert_expiry() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_local timestamp := rome_local(app_now());
  v_today date := v_local::date;
  n int := 0;
  c record;
  p uuid;
begin
  if extract(hour from v_local) <> 8 or not job_claim('job_cert_expiry', v_today::text) then return 0; end if;
  for c in
    select oc.profile_id, ct.label_it, pr.full_name, oc.expires_on
    from operator_certifications oc
    join certification_types ct on ct.code = oc.cert_code and ct.has_expiry  -- K9 senza scadenza: mai (R-82)
    join profiles pr on pr.id = oc.profile_id and pr.active
    where oc.expires_on - v_today in (30, 7, 0)
  loop
    for p in select c.profile_id union select admin_ids() loop
      perform notify(p, 'cert_expiring', jsonb_build_object('profile_id', c.profile_id, 'cert', c.label_it,
        'name', c.full_name, 'date', to_char(c.expires_on, 'DD/MM/YYYY')));
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;

-- ---------- job_expense_reminder (ogni ora, agisce alle 09 di Roma nei giorni 1, 2, 3; R-77 automatico) ----------
create function job_expense_reminder() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_local timestamp := rome_local(app_now());
  v_month date := (date_trunc('month', v_local) - interval '1 month')::date;
  n int := 0;
  r record;
begin
  if not (extract(day from v_local)::int in (select jsonb_array_elements_text(coalesce(
       (select value::jsonb from settings where key = 'expense_reminder_days'), '[1,2,3]'))::int))
     or extract(hour from v_local) <> 9
     or not job_claim('job_expense_reminder', v_local::date::text) then return 0; end if;
  for r in
    select er.profile_id, count(x.id)::int as cnt
    from expense_reports er join expenses x on x.report_id = er.id
    join profiles pr on pr.id = er.profile_id and pr.active
    where er.period_month = v_month and er.status = 'draft'
    group by er.profile_id
  loop
    perform notify(r.profile_id, 'expense_reminder', jsonb_build_object('month', fn_month_it(v_month), 'count', r.cnt));
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- job_backup_check (ogni ora, agisce alle 10 di Roma; 15): nessun backup riuscito da backup_alert_after_hours ----------
create function job_backup_check() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_local timestamp := rome_local(app_now());
  v_limit int := coalesce((select value::int from settings where key = 'backup_alert_after_hours'), 36);
  v_last timestamptz;
  v_hours int;
  n int := 0;
  p uuid;
begin
  if extract(hour from v_local) <> 10 or not job_claim('job_backup_check', v_local::date::text) then return 0; end if;
  select max(ran_at) into v_last from job_runs where job = 'backup';
  if v_last is not null and v_last > app_now() - make_interval(hours => v_limit) then return 0; end if;
  v_hours := coalesce(floor(extract(epoch from app_now() - v_last) / 3600)::int, v_limit);
  for p in select admin_ids() loop
    perform notify(p, 'backup_missing', jsonb_build_object('hours', v_hours));
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- job_cleanup_ops (ogni giorno): client_ops dopo 30 giorni, notifiche dopo notification_keep_days ----------
create function job_cleanup_ops() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_keep int := coalesce((select value::int from settings where key = 'notification_keep_days'), 90);
  a int;
  b int;
begin
  if not job_claim('job_cleanup_ops', rome_local(app_now())::date::text) then return 0; end if;
  delete from client_ops where created_at < app_now() - interval '30 days';
  get diagnostics a = row_count;
  delete from notifications where created_at < app_now() - make_interval(days => v_keep);
  get diagnostics b = row_count;
  return a + b;
end $$;

-- ---------- job_retention (ogni giorno alle 03 UTC, agisce il 1° del mese; R-95, D-21) ----------
create function job_retention() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_now timestamptz := app_now();
  v_cut date := (date_trunc('month', rome_local(v_now)) - make_interval(months => coalesce(
    (select value::int from settings where key = 'retention_months'), 18)))::date;
  v_cut_at timestamptz := v_cut::timestamp at time zone 'Europe/Rome';
  m date;
  v_from timestamptz;
  v_to timestamptz;
  v_ok boolean;
  n_te int;
  n_br int;
  n_sos int := 0;
  n_chat int := 0;
  total int := 0;
  p uuid;
begin
  if extract(day from (v_now at time zone 'UTC')) <> 1 or not job_claim('job_retention', to_char(v_now at time zone 'UTC', 'YYYY-MM')) then
    return 0;
  end if;
  -- SOS e chat più vecchi si cancellano comunque
  delete from sos_events where created_at < v_cut_at;
  get diagnostics n_sos = row_count;
  delete from chat_messages where created_at < v_cut_at;
  get diagnostics n_chat = row_count;
  -- ore: mese per mese, solo se il mese è chiuso ed esportato dopo l'ultima riapertura
  for m in
    select distinct date_trunc('month', rome_local(clock_in_at))::date from time_entries where clock_in_at < v_cut_at order by 1
  loop
    v_from := m::timestamp at time zone 'Europe/Rome';
    v_to := (m + interval '1 month')::timestamp at time zone 'Europe/Rome';
    v_ok := exists(select 1 from month_closures where month = m and reopened_at is null)
      -- il mese nel registro può essere 'yyyy-mm' o 'yyyy-mm-01' (entity_id o after.month): conta il prefisso
      and exists(select 1 from audit_log a where a.action = 'hours.exported'
        and left(coalesce(a.after->>'month', a.entity_id), 7) = to_char(m, 'YYYY-MM')
        and a.at > coalesce((select max(r.at) from audit_log r where r.action = 'month.reopened'
          and left(coalesce(r.after->>'month', r.entity_id), 7) = to_char(m, 'YYYY-MM')), '-infinity'));
    if v_ok then
      select count(*) into n_br from breaks b join time_entries t on t.id = b.time_entry_id where t.clock_in_at >= v_from and t.clock_in_at < v_to;
      delete from time_entries where clock_in_at >= v_from and clock_in_at < v_to;  -- le pause vanno con on delete cascade
      get diagnostics n_te = row_count;
      -- R-95: una riga per mese cancellato, con il numero di righe; SOS e chat di questa esecuzione vanno nel primo mese
      insert into audit_log (at, actor_id, action, entity, entity_id, after)
        values (v_now, null, 'retention.purged', 'month_closures', m::text,
                jsonb_build_object('month', m, 'rows', n_te + n_br + n_sos + n_chat, 'counts', jsonb_build_object(
                  'time_entries', n_te, 'breaks', n_br, 'sos_events', n_sos, 'chat_messages', n_chat)));
      total := total + n_te + n_br + n_sos + n_chat;
      n_sos := 0;
      n_chat := 0;
    else
      for p in select admin_ids() loop
        perform notify(p, 'retention_blocked', jsonb_build_object('month', fn_month_it(m), 'month_start', m));
      end loop;
    end if;
  end loop;
  return total + n_sos + n_chat;
end $$;

-- ---------- job_storage_usage (ogni giorno alle 04 UTC, R-79) ----------
create function job_storage_usage() returns int
language plpgsql security definer set search_path = public, storage as $$
declare
  v_now timestamptz := app_now();
  v_day date := rome_local(v_now)::date;
  v_rec numeric;
  v_arc numeric;
  v_db numeric;
  v_st_lim numeric := coalesce((select value::numeric from settings where key = 'storage_limit_mb'), 1024);
  v_db_lim numeric := coalesce((select value::numeric from settings where key = 'db_limit_mb'), 500);
  v_months numeric := coalesce((select value::numeric from settings where key = 'storage_warning_months'), 2);
  f record;
  v_span int;
  v_days_st numeric;
  v_days_db numeric;
  v_days int;
  v_low boolean;
  n int := 0;
  p uuid;
begin
  if not job_claim('job_storage_usage', v_day::text) then return 0; end if;
  select coalesce(sum((metadata->>'size')::numeric) filter (where bucket_id = 'receipts'), 0) / 1048576,
         coalesce(sum((metadata->>'size')::numeric) filter (where bucket_id = 'archives'), 0) / 1048576
    into v_rec, v_arc from storage.objects;
  v_db := pg_database_size(current_database())::numeric / 1048576;
  insert into storage_usage (day, receipts_mb, archives_mb, db_mb) values (v_day, v_rec, v_arc, v_db)
    on conflict (day) do update set receipts_mb = excluded.receipts_mb, archives_mb = excluded.archives_mb, db_mb = excluded.db_mb;
  -- crescita media degli ultimi 3 mesi (o dei giorni misurati); con meno di 30 giorni di misure vale solo l'80%
  select day, receipts_mb + archives_mb as st, db_mb into f from storage_usage
    where day >= v_day - 90 order by day limit 1;
  v_span := v_day - f.day;
  if v_span >= 30 then
    v_days_st := case when v_rec + v_arc > f.st then (v_st_lim - v_rec - v_arc) / ((v_rec + v_arc - f.st) / v_span) end;
    v_days_db := case when v_db > f.db_mb then (v_db_lim - v_db) / ((v_db - f.db_mb) / v_span) end;
  end if;
  v_days := floor(least(v_days_st, v_days_db))::int;
  v_low := (v_days is not null and v_days < v_months * 30) or v_rec + v_arc > 0.8 * v_st_lim or v_db > 0.8 * v_db_lim;
  if v_low and job_claim('storage_low', to_char(rome_local(v_now), 'IYYY-IW')) then  -- una volta a settimana
    for p in select admin_ids() loop
      perform notify(p, 'storage_low', jsonb_build_object('days', coalesce(v_days, 0),
        'database', v_db > 0.8 * v_db_lim or coalesce(v_days_db < v_months * 30, false)));
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;

revoke all on function app_test_mode(), job_claim(text, text), rome_local(timestamptz), fn_month_it(date), admin_ids(),
  job_overtime(), job_end_request_reminder(), job_cert_expiry(), job_expense_reminder(), job_backup_check(),
  job_cleanup_ops(), job_retention(), job_storage_usage() from public, anon, authenticated;

-- ---------- pianificazione pg_cron (07 Job pianificati, TC-376) ----------
-- nel database di test (app.test_mode) i job non girano da soli: i test li chiamano con l'orologio spostato (D-59)
select cron.schedule('job_overtime',             '*/10 * * * *', $$select job_overtime() where not app_test_mode()$$);
select cron.schedule('job_end_request_reminder', '*/10 * * * *', $$select job_end_request_reminder() where not app_test_mode()$$);
select cron.schedule('job_swap_expiry',          '*/10 * * * *', $$select job_swap_expiry() where not app_test_mode()$$);
select cron.schedule('job_cert_expiry',          '0 * * * *',    $$select job_cert_expiry() where not app_test_mode()$$);
select cron.schedule('job_expense_reminder',     '0 * * * *',    $$select job_expense_reminder() where not app_test_mode()$$);
select cron.schedule('job_backup_check',         '0 * * * *',    $$select job_backup_check() where not app_test_mode()$$);
select cron.schedule('job_retention',            '0 3 * * *',    $$select job_retention() where not app_test_mode()$$);
select cron.schedule('job_cleanup_ops',          '30 3 * * *',   $$select job_cleanup_ops() where not app_test_mode()$$);
select cron.schedule('job_storage_usage',        '0 4 * * *',    $$select job_storage_usage() where not app_test_mode()$$);
