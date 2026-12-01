-- T-35 export dei dati di una persona (15 Diritto di accesso; supabase/scripts/export_person.sql). TC-416
-- Contratto (DECISIONI): lo script usa la variabile psql :person (uuid) e lascia il risultato in una tabella temporanea
-- export_person_result(doc jsonb), una riga. Così si usa da psql e si controlla da pgTAP.
begin;
\ir _tt.psql
select no_plan();
-- dati di Luca in ogni tabella
insert into sos_events (client_op_id, profile_id, shift_id, device_at) values (gen_random_uuid(), tt.uid('Luca Testa'), tt.s('s3'), tt.utc('2026-11-26 10:00'));
insert into chat_messages (channel_id, author_id, body) values ((select id from chat_channels where name = 'VIP-A · Team'), tt.uid('Luca Testa'), 'messaggio di Luca');
insert into chat_messages (channel_id, author_id, body) values ((select id from chat_channels where name = 'VIP-A · Team'), tt.uid('Giulia Bianchi'), 'messaggio di Giulia');
insert into notifications (profile_id, kind, payload) values (tt.uid('Luca Testa'), 'shift_assigned', '{}'), (tt.uid('Marco Polo'), 'shift_assigned', '{}');
insert into shift_swaps (shift_id, from_profile, to_profile) values (tt.s('s4'), tt.uid('Luca Testa'), tt.uid('Sara Marini'));

select tt.uid('Luca Testa') as person \gset
-- copia di supabase/scripts/export_person.sql: il container dei test monta solo supabase/tests
-- (uguaglianza controllata da scripts/checks/t35-export-person-copy.test.ts)
\ir _export_person.psql
create function tt.ex() returns jsonb language sql as $$ select doc from export_person_result limit 1 $$;

select ok(tt.ex() ?& array['profile','certifications','time_entries','breaks','leave_requests','shift_swaps','expenses','expense_reports','chat_messages','sos_events','notifications'],
  'TC-416 [T-35] tutte le sezioni');
select is(tt.ex()->'profile'->>'id', tt.uid('Luca Testa')::text, 'TC-416 [T-35] profilo di Luca');
select ok(jsonb_array_length(tt.ex()->'time_entries') >= 2, 'TC-416 [T-35] timbrature di Luca');
select ok(jsonb_array_length(tt.ex()->'expenses') >= 1, 'TC-416 [T-35] spese di Luca');
select ok(jsonb_array_length(tt.ex()->'sos_events') = 1, 'TC-416 [T-35] SOS di Luca');
select ok(jsonb_array_length(tt.ex()->'leave_requests') >= 1, 'TC-416 [T-35] ferie di Luca');
select ok(jsonb_array_length(tt.ex()->'shift_swaps') = 1, 'TC-416 [T-35] cambi di Luca');
select is((select count(*)::int from jsonb_array_elements(tt.ex()->'chat_messages') m where m->>'author_id' <> tt.uid('Luca Testa')::text), 0, 'TC-416 [T-35] solo i messaggi di Luca');
select is((select count(*)::int from jsonb_array_elements(tt.ex()->'notifications') n where n->>'profile_id' <> tt.uid('Luca Testa')::text), 0, 'TC-416 [T-35] solo le notifiche di Luca');
select is((select count(*)::int from jsonb_array_elements(tt.ex()->'time_entries') t where t->>'profile_id' <> tt.uid('Luca Testa')::text), 0, 'TC-416 [T-35] nessuna timbratura di altri');
select ok(not (tt.ex()::text like '%messaggio di Giulia%'), 'TC-416 [T-35] nessun dato di altri');

select * from finish();
rollback;
