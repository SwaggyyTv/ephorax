-- T-31b archivio degli scontrini e spazio (05 R-78, R-79; 04 trigger archive_on_approve; 07 mark_archive_downloaded,
-- storage_status; D-29 header segreto).

-- ---------- archive_on_approve (04): solo al passaggio ad approved, mai per un sollecito o un altro update ----------
create function archive_on_approve() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := coalesce(vault_secret('edge_base_url'), 'http://supabase_kong_Ephorax:8000') || '/functions/v1/archive-expense-report',
    body := jsonb_build_object('report_id', new.id),
    headers := jsonb_build_object('content-type', 'application/json', 'x-webhook-secret', coalesce(vault_secret('push_webhook_secret'), '')),
    timeout_milliseconds := 5000);
  return null;
end $$;

create trigger expense_reports_archive after update on expense_reports
  for each row when (old.status is distinct from new.status and new.status = 'approved')
  execute function archive_on_approve();

-- ---------- mark_archive_downloaded (07; R-78): il PDF è stato scaricato dal pannello ----------
create function mark_archive_downloaded(p_report_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  perform assert_active_user();
  if not is_admin() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  update expense_reports set archive_downloaded_at = app_now()
    where id = any(coalesce(p_report_ids, '{}')) and archive_status = 'ready';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('count', n));
end $$;

-- ---------- storage_calc (R-79): ultima misura, crescita mensile, autonomia, warn ----------
-- Crescita media degli ultimi 3 mesi (o dei giorni misurati); con meno di 30 giorni di misure vale solo l'80%.
create function storage_calc() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  l storage_usage;
  f storage_usage;
  v_st_lim numeric := coalesce((select value::numeric from settings where key = 'storage_limit_mb'), 1024);
  v_db_lim numeric := coalesce((select value::numeric from settings where key = 'db_limit_mb'), 500);
  v_months numeric := coalesce((select value::numeric from settings where key = 'storage_warning_months'), 2);
  v_span int;
  v_st numeric;
  v_g_st numeric;
  v_g_db numeric;
  v_days_st numeric;
  v_days_db numeric;
  v_days int;
begin
  select * into l from storage_usage order by day desc limit 1;
  if not found then return jsonb_build_object('warn', false, 'database', false); end if;
  select * into f from storage_usage where day >= l.day - 90 order by day limit 1;
  v_span := l.day - f.day;
  v_st := l.receipts_mb + l.archives_mb;
  if v_span >= 30 then
    v_g_st := (v_st - (f.receipts_mb + f.archives_mb)) / v_span * 30;
    v_g_db := (l.db_mb - f.db_mb) / v_span * 30;
    v_days_st := case when v_g_st > 0 then (v_st_lim - v_st) / (v_g_st / 30) end;
    v_days_db := case when v_g_db > 0 then (v_db_lim - l.db_mb) / (v_g_db / 30) end;
  end if;
  v_days := floor(least(v_days_st, v_days_db))::int;
  return jsonb_build_object(
    'day', l.day, 'receipts_mb', l.receipts_mb, 'archives_mb', l.archives_mb, 'db_mb', l.db_mb,
    'storage_limit_mb', v_st_lim, 'db_limit_mb', v_db_lim,
    'growth_mb_month', round(coalesce(v_g_st, 0), 1),
    'months_left', case when v_days is not null then round(v_days / 30.0, 1) end,
    'days_left', v_days,
    'database', l.db_mb > 0.8 * v_db_lim or coalesce(v_days_db < v_months * 30, false),
    'warn', (v_days is not null and v_days < v_months * 30) or v_st > 0.8 * v_st_lim or l.db_mb > 0.8 * v_db_lim);
end $$;

-- ---------- storage_status (07; R-79): solo admin, per il banner ----------
create function storage_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_active_user();
  if not is_admin() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  return jsonb_build_object('ok', true, 'data', storage_calc());
end $$;

-- ---------- notify_system: notifiche dei job (nessun autore). notify() salta chi agisce (auth.uid()); un job non ha
-- un autore, quindi la notifica va a tutti i destinatari anche se la sessione ha ancora le claim di un utente.
create function notify_system(p_profile uuid, p_kind text, p_payload jsonb) returns void
language sql security definer set search_path = public as $$
  insert into notifications (profile_id, kind, payload, created_at) values (p_profile, p_kind, p_payload, app_now()) $$;

-- ---------- job_storage_usage (R-79; sostituisce quella di 0015) ----------
-- Misura una volta al giorno; la condizione si controlla a ogni giro e storage_low parte se l'ultima è di almeno 7 giorni
-- prima (D-63: "una volta a settimana" = 7 giorni dall'ultima, non la settimana del calendario; TC-401).
create or replace function job_storage_usage() returns int
language plpgsql security definer set search_path = public, storage as $$
declare
  v_now timestamptz := app_now();
  v_day date := rome_local(v_now)::date;
  v_rec numeric;
  v_arc numeric;
  s jsonb;
  n int := 0;
  p uuid;
begin
  if job_claim('job_storage_usage', v_day::text) then
    select coalesce(sum((metadata->>'size')::numeric) filter (where bucket_id = 'receipts'), 0) / 1048576,
           coalesce(sum((metadata->>'size')::numeric) filter (where bucket_id = 'archives'), 0) / 1048576
      into v_rec, v_arc from storage.objects;
    insert into storage_usage (day, receipts_mb, archives_mb, db_mb)
      values (v_day, v_rec, v_arc, pg_database_size(current_database())::numeric / 1048576)
      on conflict (day) do update set receipts_mb = excluded.receipts_mb, archives_mb = excluded.archives_mb, db_mb = excluded.db_mb;
  end if;
  s := storage_calc();
  if (s->>'warn')::boolean
     and not exists (select 1 from job_runs where job = 'storage_low' and ran_at > v_now - interval '7 days')
     and job_claim('storage_low', v_day::text) then
    for p in select admin_ids() loop
      perform notify_system(p, 'storage_low', jsonb_build_object('days', coalesce((s->>'days_left')::int, 0),
        'database', (s->>'database')::boolean));
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;

revoke all on function archive_on_approve(), storage_calc(), notify_system(uuid, text, jsonb), job_storage_usage() from public, anon, authenticated;
revoke all on function mark_archive_downloaded(uuid[]), storage_status() from public, anon;
grant execute on function mark_archive_downloaded(uuid[]), storage_status() to authenticated;
