-- T-31b spazio usato (R-79; 07 storage_status, job_storage_usage; 11 storage_low). TC-109 TC-109b TC-109c TC-401
-- Limiti da settings: storage_limit_mb = 1024, db_limit_mb = 500.
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 10:00');
create function tt.usage(p_days int, p_end_mb numeric, p_mb_month numeric) returns void language sql as $$
  delete from storage_usage;
  insert into storage_usage (day, receipts_mb, archives_mb, db_mb)
  select (date '2026-11-26' - g), p_end_mb - p_mb_month * g / 30.0, 0, 50 from generate_series(0, p_days - 1) g $$;
create function tt.warn() returns boolean language plpgsql as $$
declare r jsonb; begin
  perform tt.login('Massimiliano', 'aal2'); r := tt.call('storage_status()'); reset role; return (r->'data'->>'warn')::boolean; end $$;

-- ---------- TC-109 [T-31b] 3 mesi, 700 MB, +200 MB/mese → autonomia 1,6 mesi ----------
select tt.usage(92, 700, 200);
select is(tt.warn(), true, 'TC-109 [T-31b] warn per l''autonomia: (1024 − 700) / 200 = 1,6 mesi');
-- ---------- TC-109b [T-31b] 3 mesi, 850 MB, +10 MB/mese → 83% ----------
select tt.usage(92, 850, 10);
select is(tt.warn(), true, 'TC-109b [T-31b] warn per la regola dell''80%');
-- ---------- TC-109c [T-31b] 10 giorni di misure, 400 MB, +300 MB/mese apparenti ----------
select tt.usage(10, 400, 300);
select is(tt.warn(), false, 'TC-109c [T-31b] sotto i 30 giorni vale solo l''80%');
-- caso di controllo: 3 mesi, 300 MB, +10 MB/mese
select tt.usage(92, 300, 10);
select is(tt.warn(), false, 'TC-109 [T-31b] spazio sufficiente: warn = false');

-- ---------- TC-401 [T-31b] job_storage_usage ----------
delete from storage_usage;
insert into storage.buckets (id, name) values ('receipts', 'receipts'), ('archives', 'archives') on conflict do nothing;
insert into storage.objects (bucket_id, name, metadata) values
  ('receipts', tt.uid('Luca Testa') || '/2026-11/a.jpg', '{"size": 2097152}'),
  ('archives', '2026-10/' || tt.uid('Sara Marini') || '.pdf', '{"size": 1048576}');
select tt.at('2026-11-26 04:00');
select job_storage_usage();
select job_storage_usage();
select is((select count(*)::int from storage_usage where day = '2026-11-26'), 1, 'TC-401 [T-31b] una riga al giorno');
select ok((select receipts_mb >= 2 and archives_mb >= 1 and db_mb > 0 from storage_usage where day = '2026-11-26'), 'TC-401 [T-31b] receipts, archives e database misurati');
-- condizione vera (90% occupato): storage_low una volta a settimana
delete from notifications;
update settings set value = '3' where key = 'storage_limit_mb';
select tt.at('2026-11-26 04:00'); select job_storage_usage();
select tt.at('2026-11-27 04:00'); select job_storage_usage();
select tt.at('2026-12-02 04:00'); select job_storage_usage();
select is(tt.notifs('storage_low', 'Massimiliano'), 1, 'TC-401 [T-31b] storage_low agli admin una volta nella settimana');
select tt.at('2026-12-03 04:00'); select job_storage_usage();
select is(tt.notifs('storage_low', 'Massimiliano'), 2, 'TC-401 [T-31b] di nuovo dopo 7 giorni');
select is(tt.notifs('storage_low', 'Luca Testa'), 0, 'TC-401 [T-31b] non agli operatori');

select * from finish();
rollback;
