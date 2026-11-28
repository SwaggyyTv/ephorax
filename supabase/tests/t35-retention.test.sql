-- T-35 conservazione (R-95, R-41, R-42; D-04, D-21; 07 job_retention). TC-114 TC-417
-- Oggi 1/6/2028: con retention_months = 18 il mese più vecchio da trattare è novembre 2026 (19 mesi fa).
begin;
\ir _tt.psql
select no_plan();
select tt.close_open_s3();
insert into month_closures (month, closed_by, closed_at) values ('2026-11-01', tt.uid('Massimiliano'), tt.utc('2026-12-02 10:00'));
insert into sos_events (client_op_id, profile_id, shift_id, device_at, created_at)
  values (gen_random_uuid(), tt.uid('Luca Testa'), tt.s('s3'), tt.utc('2026-11-26 10:00'), tt.utc('2026-11-26 10:00'));
insert into chat_messages (channel_id, author_id, body, created_at)
  values ((select id from chat_channels where name = 'VIP-A · Team'), tt.uid('Giulia Bianchi'), 'ciao', tt.utc('2026-11-26 10:00'));
select tt.set('exp', (select count(*) from expenses)::text);
select tt.set('rep', (select count(*) from expense_reports)::text);
select tt.set('aud', (select count(*) from audit_log)::text);

-- ---------- TC-114 / TC-417 [T-35] mese chiuso ma non esportato ----------
select tt.at('2028-06-01 04:00');
select job_retention();
select ok((select count(*) from time_entries where clock_in_at < tt.utc('2026-12-01 00:00')) > 0, 'TC-114 [T-35] nessuna timbratura di novembre 2026 cancellata');
select ok((select count(*) from breaks b join time_entries t on t.id = b.time_entry_id where t.clock_in_at < tt.utc('2026-12-01 00:00')) > 0, 'TC-417 [T-35] pause intatte');
select is(tt.notifs('retention_blocked', 'Massimiliano'), 1, 'TC-114 [T-35] retention_blocked agli admin');
select is((select count(*)::int from sos_events where created_at < tt.utc('2026-12-01 00:00')), 0, 'TC-417 [T-35] SOS cancellati comunque');
select is((select count(*)::int from chat_messages where created_at < tt.utc('2026-12-01 00:00')), 0, 'TC-417 [T-35] chat cancellata comunque');
select is((select count(*) from expenses), tt.get('exp')::bigint, 'TC-417 [T-35] spese intatte (D-04)');
select is((select count(*) from expense_reports), tt.get('rep')::bigint, 'TC-417 [T-35] note spese intatte');
select ok((select count(*) from audit_log) >= tt.get('aud')::bigint, 'TC-417 [T-35] audit_log non toccato');
-- una sola esecuzione al mese; il 2 niente
select tt.set('n', tt.notifs('retention_blocked')::text);
select job_retention();
select tt.at('2028-06-02 04:00');
select job_retention();
select is(tt.notifs('retention_blocked'), tt.get('n')::int, 'TC-417 [T-35] una sola esecuzione; il 2 niente');

-- ---------- TC-114 [T-35] dopo l'export del mese intero il job cancella ----------
insert into audit_log (actor_id, action, entity, entity_id, after, at)
  values (tt.uid('Massimiliano'), 'hours.exported', 'month', '2026-11', '{"month": "2026-11-01"}', tt.utc('2028-06-01 09:00'));
select tt.at('2028-07-01 04:00');
delete from job_runs where job = 'job_retention';
select job_retention();
select is((select count(*)::int from time_entries where clock_in_at < tt.utc('2026-12-01 00:00')), 0, 'TC-114 [T-35] timbrature di novembre 2026 cancellate');
select is(tt.audits('retention.purged'), 1, 'TC-114 [T-35] retention.purged nel registro');
select ok((select (after->>'rows')::int > 0 or after ? 'counts' from audit_log where action = 'retention.purged'), 'TC-114 [T-35] con il numero di righe cancellate');
select is((select count(*) from expenses), tt.get('exp')::bigint, 'TC-417 [T-35] spese ancora intatte');

select * from finish();
rollback;
