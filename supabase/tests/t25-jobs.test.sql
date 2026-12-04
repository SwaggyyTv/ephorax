-- T-25 job pianificati (07 Job pianificati, job_runs; 11 Job; R-30, R-33, R-82; D-09; 15 Backup).
-- TC-50 TC-104 TC-120 TC-121 TC-375 TC-376 TC-377 TC-423 TC-427
begin;
\ir _tt.psql
select no_plan();

-- ---------- TC-50 [T-25] job_overtime alle 23:31 di giovedì: una sola volta ----------
select tt.at('2026-11-26 23:31');
select job_overtime();
select is(tt.notifs('overtime_reminder', 'Giulia Bianchi'), 1, 'TC-50 [T-25] overtime_reminder a Giulia (TL)');
select is(tt.notifs('overtime_reminder', 'Marco Polo'), 1, 'TC-50 [T-25] a Marco (in servizio)');
select is(tt.notifs('overtime_reminder', 'Luca Testa'), 1, 'TC-50 [T-25] a Luca (in servizio)');
select tt.at('2026-11-26 23:41');
select job_overtime();
select is(tt.notifs('overtime_reminder'), 3, 'TC-50 [T-25] una sola volta');

-- ---------- TC-104 [T-25] richiesta di fine non confermata ----------
update time_entries set end_requested_at = tt.utc('2026-11-26 12:00') where id = tt.entry(tt.s('s3'), 'Marco Polo');
delete from notifications;
select tt.at('2026-11-26 12:31');
select job_end_request_reminder();
select is(tt.notifs('end_requested', 'Giulia Bianchi'), 1, 'TC-104 [T-25] dopo 31 min: end_requested a Giulia');
select is(tt.notifs('end_requested', 'Massimiliano'), 1, 'TC-104 [T-25] e agli admin');
select tt.at('2026-11-26 12:41');
select job_end_request_reminder();
select is(tt.notifs('end_requested', 'Giulia Bianchi'), 1, 'TC-104 [T-25] nessuna dopo altri 10 min');

-- ---------- TC-375 / TC-377 [T-25] job_cert_expiry a 30, 7, 0 giorni ----------
delete from notifications;
update operator_certifications set expires_on = '2026-12-26' where profile_id = tt.uid('Marco Polo') and cert_code = 'driving_license';      -- 30 giorni
-- Sara Marini nel seed è admin (riceve tutte le scadenze, R-82): per "niente a 29 giorni" serve un operatore (D-59)
update operator_certifications set expires_on = '2026-12-25' where profile_id = tt.uid('Giulia Bianchi') and cert_code = 'driving_license';    -- 29
update operator_certifications set expires_on = '2026-12-03' where profile_id = tt.uid('Davide Ricci') and cert_code = 'driving_license';    -- 7
update operator_certifications set expires_on = '2026-11-26' where profile_id = tt.uid('Massimiliano') and cert_code = 'driving_license';    -- 0
select tt.at('2026-11-26 08:00');
select job_cert_expiry();
select is(tt.notifs('cert_expiring', 'Marco Polo'), 1, 'TC-375 [T-25] a 30 giorni');
select is(tt.notifs('cert_expiring', 'Giulia Bianchi'), 0, 'TC-375 [T-25] niente a 29 giorni');
select is(tt.notifs('cert_expiring', 'Davide Ricci'), 1, 'TC-375 [T-25] a 7 giorni');
select is(tt.notifs('cert_expiring', 'Massimiliano'), 1, 'TC-375 [T-25] a 0 giorni (la sua)');
-- D-59 (Andrea, 04/12/2026): agli admin non arriva l'avviso per ogni scadenza, solo il riepilogo settimanale
select is(tt.notifs('cert_expiring', 'Sara Marini'), 0, 'TC-375 [T-25] D-59: niente avviso singolo agli admin');
select is(tt.notifs('cert_expiring'), 3, 'TC-375 [T-25] solo i tre operatori');
select is(tt.notifs('cert_expiring_summary'), 0, 'TC-375 [T-25] D-59: giovedì niente riepilogo (default lunedì)');
select tt.set('n', tt.notifs('cert_expiring')::text);
select job_cert_expiry();
select is(tt.notifs('cert_expiring'), tt.get('n')::int, 'TC-375 [T-25] seconda esecuzione: niente');
select tt.at('2026-11-27 09:00');
select job_cert_expiry();
select is(tt.notifs('cert_expiring'), tt.get('n')::int, 'TC-375 [T-25] alle 09 niente');
-- cambio d'ora: due ore UTC che a Roma sono le 08 il 25/10 (non succede, ma job_runs fa da guardia)
delete from job_runs where job = 'job_cert_expiry';
select set_config('app.now', '2026-10-25 06:00+00', true);
select job_cert_expiry();
select set_config('app.now', '2026-10-25 07:00+00', true);
select job_cert_expiry();
select is((select count(*)::int from job_runs where job = 'job_cert_expiry' and run_key like '2026-10-25%'), 1, 'TC-377 [T-25] il 25/10 una sola esecuzione');

-- ---------- TC-427 [T-25] D-59 riepilogo settimanale delle scadenze agli admin ----------
delete from notifications;
delete from job_runs where job in ('job_cert_expiry', 'job_cert_summary');
select tt.at('2026-11-30 08:00');  -- lunedì
select job_cert_expiry();
select is(tt.notifs('cert_expiring_summary', 'Massimiliano'), 1, 'TC-427 [T-25] D-59 lunedì alle 08: un riepilogo a Massimiliano');
select is(tt.notifs('cert_expiring_summary', 'Sara Marini'), 1, 'TC-427 [T-25] D-59 e a Sara (admin)');
select is(tt.notifs('cert_expiring_summary', 'Marco Polo'), 0, 'TC-427 [T-25] D-59 non agli operatori');
select is((select (payload->>'count')::int from notifications where kind = 'cert_expiring_summary' limit 1),
  (select count(*)::int from operator_certifications oc join certification_types ct on ct.code = oc.cert_code and ct.has_expiry
     join profiles p on p.id = oc.profile_id and p.active where oc.expires_on - date '2026-11-30' between 0 and 30),
  'TC-427 [T-25] D-59 il riepilogo conta tutte le scadenze dei prossimi 30 giorni');
select job_cert_expiry();
select is(tt.notifs('cert_expiring_summary'), 2, 'TC-427 [T-25] D-59 seconda esecuzione: niente');
delete from notifications;
update settings set value = '3' where key = 'cert_summary_weekday';
select tt.at('2026-12-01 08:00');  -- martedì
select job_cert_expiry();
select is(tt.notifs('cert_expiring_summary'), 0, 'TC-427 [T-25] D-59 giorno scelto mercoledì: martedì niente');
select tt.at('2026-12-02 08:00');
select job_cert_expiry();
select is(tt.notifs('cert_expiring_summary'), 2, 'TC-427 [T-25] D-59 mercoledì sì');
update settings set value = '1' where key = 'cert_summary_weekday';

-- ---------- TC-120 [T-25] job_backup_check ----------
delete from notifications;
insert into job_runs (job, run_key, ran_at) values ('backup', '2026-11-24', tt.utc('2026-11-24 18:00'));
select tt.at('2026-11-26 10:00');
select job_backup_check();
select job_backup_check();
select is(tt.notifs('backup_missing', 'Massimiliano'), 1, 'TC-120 [T-25] backup_missing agli admin, una volta sola quel giorno');
select is(tt.notifs('backup_missing', 'Luca Testa'), 0, 'TC-120 [T-25] non agli operatori');

-- ---------- TC-121 / TC-423 [T-25] job_cleanup_ops ----------
delete from notifications;
insert into notifications (profile_id, kind, created_at) values
  (tt.uid('Luca Testa'), 'shift_assigned', tt.utc('2026-08-27 10:00')),   -- 91 giorni
  (tt.uid('Luca Testa'), 'shift_changed', tt.utc('2026-08-29 10:00'));    -- 89 giorni
insert into client_ops (client_op_id, profile_id, rpc, result, created_at) values
  (gen_random_uuid(), tt.uid('Luca Testa'), 'punch_in', '{}', tt.utc('2026-10-26 10:00')),  -- 31 giorni
  (gen_random_uuid(), tt.uid('Luca Testa'), 'punch_in', '{}', tt.utc('2026-10-28 10:00'));  -- 29 giorni
select tt.at('2026-11-26 10:00');
select job_cleanup_ops();
select is((select array_agg(kind) from notifications), array['shift_changed'], 'TC-121 [T-25] cancellata solo quella di 91 giorni');
select is((select count(*)::int from client_ops where created_at < tt.utc('2026-10-27 00:00')), 0, 'TC-423 [T-25] client_ops di 31 giorni cancellata');
select is((select count(*)::int from client_ops where created_at > tt.utc('2026-10-27 00:00')), 1, 'TC-423 [T-25] quella di 29 giorni resta');

-- ---------- TC-376 [T-25] pianificazione pg_cron ----------
select is((select count(*)::int from cron.job where command ilike '%job_overtime%'), 1, 'TC-376 [T-25] job_overtime pianificato');
select is((select count(distinct f)::int from unnest(array['job_overtime','job_cert_expiry','job_expense_reminder','job_end_request_reminder','job_swap_expiry',
  'job_retention','job_cleanup_ops','job_storage_usage','job_backup_check']) f where exists(select 1 from cron.job where command ilike '%' || f || '%')), 9,
  'TC-376 [T-25] un job pg_cron per ogni funzione job_*');
select is((select schedule from cron.job where command ilike '%job_overtime%'), '*/10 * * * *', 'TC-376 [T-25] job_overtime ogni 10 min');
select ok((select schedule from cron.job where command ilike '%job_retention%') ~ '^0 3 (1|\*) \* \*$', 'TC-376 [T-25] job_retention alle 03:00 UTC (07: ogni giorno, agisce il 1°)');

select * from finish();
rollback;
