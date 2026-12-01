-- T-24 notifiche push lato database (07 register_push_token, unregister_push_token, mark_notifications_read, push; 11 Regole).
-- TC-103 TC-367 TC-368 TC-369 TC-370
begin;
\ir _tt.psql
select plan(21);
select tt.at('2026-11-26 07:40');

-- ---------- TC-103 / TC-367 [T-24] register_push_token ----------
select tt.login('Davide Ricci');
select is(tt.err($$ select register_push_token(p_token => 'ExponentPushToken[abc]', p_platform => 'android', p_web_keys => null) $$), 'ok', 'TC-103 [T-24] Davide registra il token');
reset role;
select tt.login('Luca Testa');
select is(tt.err($$ select register_push_token(p_token => 'ExponentPushToken[abc]', p_platform => 'android', p_web_keys => null) $$), 'ok', 'TC-103 [T-24] Luca registra lo stesso token');
select is(tt.err($$ select register_push_token(p_token => 'ExponentPushToken[abc]', p_platform => 'android', p_web_keys => null) $$), 'ok', 'TC-367 [T-24] seconda registrazione');
select is(tt.err($$ select register_push_token(p_token => 'x', p_platform => 'symbian', p_web_keys => null) $$), 'VALIDATION', 'TC-367 [T-24] piattaforma non valida → VALIDATION');
reset role;
select is((select profile_id from push_tokens where token = 'ExponentPushToken[abc]'), tt.uid('Luca Testa'), 'TC-103 [T-24] il token passa a Luca');
select is((select count(*)::int from push_tokens where token = 'ExponentPushToken[abc]'), 1, 'TC-367 [T-24] una sola riga');
-- unregister: quello di un altro non ha effetto, il proprio si cancella
insert into push_tokens (profile_id, token, platform) values (tt.uid('Marco Polo'), 'ExponentPushToken[marco]', 'android');
select tt.login('Luca Testa');
select is(tt.err($$ select unregister_push_token(p_token => 'ExponentPushToken[marco]') $$), 'ok', 'TC-367 [T-24] unregister del token di un altro: nessun errore');
reset role;
select is((select count(*)::int from push_tokens where token = 'ExponentPushToken[marco]'), 1, 'TC-367 [T-24] il token di Marco resta');
select tt.login('Luca Testa');
select is(tt.err($$ select unregister_push_token(p_token => 'ExponentPushToken[abc]') $$), 'ok', 'TC-367 [T-24] unregister del proprio');
reset role;
select is((select count(*)::int from push_tokens where token = 'ExponentPushToken[abc]'), 0, 'TC-367 [T-24] cancellato');

-- ---------- TC-368 [T-24] mark_notifications_read solo sulle proprie ----------
insert into notifications (profile_id, kind, payload) values
  (tt.uid('Luca Testa'), 'shift_assigned', '{}'), (tt.uid('Luca Testa'), 'shift_changed', '{}'), (tt.uid('Marco Polo'), 'shift_assigned', '{}');
select tt.login('Luca Testa');
select is(tt.err(format('select mark_notifications_read(p_ids => array(select id from notifications)::uuid[] || %L::uuid, p_all => false)',
  (select id from notifications where profile_id = tt.uid('Marco Polo') limit 1))), 'ok', 'TC-368 [T-24] Luca con gli id suoi e di Marco');
reset role;
select is((select count(*)::int from notifications where profile_id = tt.uid('Marco Polo') and read_at is not null), 0, 'TC-368 [T-24] quelle di Marco restano non lette');
select is((select count(*)::int from notifications where profile_id = tt.uid('Luca Testa') and read_at is null), 0, 'TC-368 [T-24] quelle di Luca lette');
insert into notifications (profile_id, kind, payload) values (tt.uid('Luca Testa'), 'shift_deleted', '{}');
select tt.login('Luca Testa');
select is(tt.err('select mark_notifications_read(p_ids => null, p_all => true)'), 'ok', 'TC-368 [T-24] p_all');
reset role;
select is((select count(*)::int from notifications where profile_id = tt.uid('Luca Testa') and read_at is null), 0, 'TC-368 [T-24] tutte lette');
select is((select count(*)::int from notifications where profile_id = tt.uid('Marco Polo') and read_at is not null), 0, 'TC-368 [T-24] solo le proprie');

-- ---------- TC-369 [T-24] insert in notifications chiama push con l'header segreto ----------
select tt.set('before', (select count(*) from net.http_request_queue)::text);
insert into notifications (profile_id, kind, payload) values (tt.uid('Luca Testa'), 'shift_assigned', '{"shift_id":"x"}');
select ok((select count(*) from net.http_request_queue) > tt.get('before')::bigint, 'TC-369 [T-24] richiesta pg_net accodata');
select ok(exists(select 1 from net.http_request_queue where url like '%/functions/v1/push%'), 'TC-369 [T-24] verso la funzione push');
select ok(exists(select 1 from net.http_request_queue where url like '%/functions/v1/push%' and headers ? 'x-webhook-secret'), 'TC-369 [T-24] con l''header segreto');

-- ---------- TC-370 [T-24] nessuna notifica a chi fa l'azione ----------
-- scenario: Giulia apre s4, Luca timbra fuori zona, Marco chiede la fine, Giulia conferma, l'admin crea un turno
select tt.close_open_s3();
select tt.at('2026-11-27 07:00');
delete from notifications;
select tt.login('Giulia Bianchi');
select null from (select tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:00')) as r) _prep where r is null; -- preparazione: niente "ok" che pg_prove conterebbe come test
reset role;
select tt.login('Luca Testa');
select null from (select tt.err('select ' || tt.punch_sql('s4', 480, '2026-11-27 07:01', p_confirm => true)) as r) _prep where r is null; -- preparazione: niente "ok" che pg_prove conterebbe come test
reset role;
select tt.login('Marco Polo');
select null from (select tt.err('select ' || tt.punch_sql('s4', 0, '2026-11-27 07:02')) as r) _prep where r is null; -- preparazione: niente "ok" che pg_prove conterebbe come test
select null from (select tt.err('select ' || tt.op_sql('request_end', 's4', '2026-11-27 07:03')) as r) _prep where r is null; -- preparazione: niente "ok" che pg_prove conterebbe come test
reset role;
select tt.login('Giulia Bianchi');
select null from (select tt.err(format('select confirm_end(p_time_entry_id => %L)', tt.entry(tt.s('s4'), 'Marco Polo'))) as r) _prep where r is null; -- preparazione: niente "ok" che pg_prove conterebbe come test
reset role;
select tt.login('Massimiliano', 'aal2');
select null from (select tt.err(tt.save_sql(tt.draft('VIP-B', '2026-12-05 08:00', '2026-12-05 12:00', array['Massimiliano', 'Luca Testa']), true)) as r) _prep where r is null; -- preparazione: niente "ok" che pg_prove conterebbe come test
reset role;
select ok((select count(*) from notifications) >= 5, 'TC-370 [T-24] lo scenario ha prodotto notifiche');
select is(tt.notifs('service_opened', 'Giulia Bianchi') + tt.notifs('out_of_zone', 'Luca Testa') + tt.notifs('end_requested', 'Marco Polo')
  + tt.notifs('end_confirmed', 'Giulia Bianchi') + tt.notifs('shift_assigned', 'Massimiliano'), 0, 'TC-370 [T-24] nessuna all''autore per ciascuna azione');

select * from finish();
rollback;
