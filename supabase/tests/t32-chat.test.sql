-- T-32 chat (04 Canali chat, membership calcolata; 07 mark_channel_read; 11 push della chat). TC-406 TC-407 TC-408
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 10:00');
create function tt.ch(p_name text) returns uuid language sql stable security definer set search_path = public as
  $$ select id from chat_channels where name = p_name $$;
grant execute on function tt.ch(text) to authenticated;

-- ---------- TC-406 [T-32] mark_channel_read ----------
select tt.login('Luca Testa');
select is(tt.err(format('select mark_channel_read(p_channel_id => %L, p_seen => true)', tt.ch('VIP-A · Team'))), 'ok', 'TC-406 [T-32] Luca su VIP-A · Team');
select is(tt.err(format('select mark_channel_read(p_channel_id => %L, p_seen => false)', tt.ch('Canale K9'))), 'FORBIDDEN', 'TC-406 [T-32] Luca su Canale K9 → FORBIDDEN');
reset role;
select is((select last_read_at from chat_members where channel_id = tt.ch('VIP-A · Team') and profile_id = tt.uid('Luca Testa')), app_now(), 'TC-406 [T-32] last_read_at');
select is((select last_seen_at from chat_members where channel_id = tt.ch('VIP-A · Team') and profile_id = tt.uid('Luca Testa')), app_now(), 'TC-406 [T-32] last_seen_at con p_seen');
select tt.at('2026-11-26 10:05');
select tt.login('Luca Testa');
select tt.err(format('select mark_channel_read(p_channel_id => %L, p_seen => false)', tt.ch('VIP-A · Team'))) as _setup \gset
reset role;
select is((select last_seen_at from chat_members where channel_id = tt.ch('VIP-A · Team') and profile_id = tt.uid('Luca Testa')), tt.utc('2026-11-26 10:00'),
  'TC-406 [T-32] senza p_seen last_seen_at non cambia');

-- ---------- TC-407 [T-32] push della chat ----------
select tt.at('2026-11-26 10:10');
insert into chat_members (channel_id, profile_id, last_seen_at) values (tt.ch('VIP-A · Team'), tt.uid('Marco Polo'), tt.utc('2026-11-26 10:09:30'))
  on conflict (channel_id, profile_id) do update set last_seen_at = excluded.last_seen_at;
delete from notifications;
select tt.set('q0', (select coalesce(max(id), 0) from net.http_request_queue)::text);
select tt.login('Giulia Bianchi');
select is(tt.try(format($$ insert into chat_messages (channel_id, author_id, body) values (%L, %L, %L) $$, tt.ch('VIP-A · Team'), tt.uid('Giulia Bianchi'), repeat('x', 150))),
  'ok:1', 'TC-407 [T-32] Giulia scrive in VIP-A · Team');
reset role;
select is((select count(*)::int from notifications), 0, 'TC-407 [T-32] nessuna riga in notifications');
select is((select count(*)::int from net.http_request_queue where id > tt.get('q0')::bigint and url like '%/functions/v1/push%'), 1, 'TC-407 [T-32] una richiesta a push');
create function tt.chat_req() returns jsonb language sql as $$
  select convert_from(body, 'utf8')::jsonb from net.http_request_queue where id > tt.get('q0')::bigint and url like '%/functions/v1/push%' limit 1 $$;
select ok(not (tt.chat_req()::text like '%' || tt.uid('Giulia Bianchi') || '%'), 'TC-407 [T-32] non all''autrice');
select ok(not (tt.chat_req()::text like '%' || tt.uid('Marco Polo') || '%'), 'TC-407 [T-32] non a Marco (canale aperto da 30 s)');
select ok(tt.chat_req()::text like '%' || tt.uid('Luca Testa') || '%', 'TC-407 [T-32] sì a Luca');
select ok(tt.chat_req()::text like '%' || repeat('x', 100) || '%' and not (tt.chat_req()::text like '%' || repeat('x', 101) || '%'), 'TC-407 [T-32] testo troncato a 100 caratteri');

-- ---------- TC-408 [T-32] membri calcolati ----------
select tt.login('Davide Ricci');
select is((select count(*)::int from chat_channels where name = 'Canale K9'), 1, 'TC-408 [T-32] Davide (K9) vede Canale K9');
reset role;
select tt.login('Massimiliano', 'aal2');
select is((select count(*)::int from chat_channels where name = 'Canale K9'), 1, 'TC-408 [T-32] gli admin vedono Canale K9');
reset role;
select tt.login('Luca Testa');
select is((select count(*)::int from chat_channels where name = 'Canale K9'), 0, 'TC-408 [T-32] Luca non vede Canale K9');
select is((select count(*)::int from chat_channels where name = 'VIP-B · Team'), 1, 'TC-408 [T-32] Luca vede VIP-B · Team (turno del 23/11)');
reset role;
select tt.at('2026-12-24 10:00');   -- ultimo turno VIP-B di Luca 31 giorni fa
select tt.login('Luca Testa');
select is((select count(*)::int from chat_channels where name = 'VIP-B · Team'), 0, 'TC-408 [T-32] dopo 31 giorni Luca non vede più VIP-B · Team');
reset role;

select * from finish();
rollback;
