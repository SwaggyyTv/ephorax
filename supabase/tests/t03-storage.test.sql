-- T-03 storage (docs/03, Storage bucket receipts e archives).
-- TC-59 TC-233 TC-234 TC-235. Dati: seed di T-04. Aiuti tt: vedi t03-rls-core.test.sql (copia identica).
-- Le policy si provano con insert/select/update/delete diretti su storage.objects, come fa la Storage API con il JWT
-- dell'utente. Tipo e dimensione (image/jpeg, 2 MB) sono limiti del bucket: la Storage API li applica leggendo
-- storage.buckets, quindi il test legge quei campi.
-- storage.allow_delete_query: le versioni recenti di Storage bloccano i delete SQL diretti con un trigger;
-- qui va permesso, perché si prova la policy di delete e non il trigger.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- ---------- aiuti ----------
create schema tt;
grant usage on schema tt to anon, authenticated;
create function tt.uid(p text) returns uuid language sql stable security definer set search_path = public as
  $$ select id from profiles where legal_name = p $$;
create function tt.shift(p_project text, p_day date) returns uuid language sql stable security definer set search_path = public as
  $$ select s.id from shifts s join projects p on p.id = s.project_id
     where p.code_name = p_project and (s.starts_at at time zone 'Europe/Rome')::date = p_day $$;
create function tt.leave(p_name text) returns uuid language sql stable security definer set search_path = public as
  $$ select id from leave_requests where profile_id = tt.uid(p_name) order by start_date limit 1 $$;
create function tt.login_id(p_id uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('request.jwt.claim.sub', p_id::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tt.login(p_name text, p_aal text default 'aal1') returns void language sql as
  $$ select tt.login_id(tt.uid(p_name), p_aal) $$;
create function tt.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('role', 'anon', true);
end $$;
create function tt.try(p_sql text) returns text language plpgsql as $$
declare n bigint;
begin
  execute p_sql; get diagnostics n = row_count; return 'ok:' || n;
exception when others then return 'err:' || sqlstate;
end $$;
grant execute on all functions in schema tt to anon, authenticated;
do $$ begin execute format('alter database %I set app.test_mode = %L', current_database(), 'on'); end $$;
select set_config('app.now', '2026-11-26 06:40:00+00', true);
select set_config('storage.allow_delete_query', 'true', true);
create function tt.receipt(p_name text, p_status text) returns text language sql stable security definer set search_path = public as
  $$ select receipt_path from expenses where profile_id = tt.uid(p_name) and status::text = p_status order by spent_on limit 1 $$;
grant execute on function tt.receipt(text, text) to authenticated;
create function tt.put(p_bucket text, p_name text, p_owner uuid, p_mime text default 'image/jpeg', p_size int default 200000)
  returns text language sql as
  $$ select tt.try(format($q$ insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
                             values (%L, %L, %L, %L, %L) $q$, p_bucket, p_name, p_owner, p_owner::text,
                             jsonb_build_object('mimetype', p_mime, 'size', p_size))) $$;
grant execute on function tt.put(text, text, uuid, text, int) to authenticated;

-- ---------- TC-233 [T-03] upload scontrini: percorso, nome, tipo, dimensione ----------
select results_eq($$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'receipts' $$,
  $$ values (false, 2097152::bigint, array['image/jpeg']::text[]) $$,
  'TC-233 [T-03] bucket receipts privato, massimo 2 MB, solo image/jpeg (PNG e 3 MB rifiutati dalla Storage API)');
select tt.login('Luca Testa');
select is(tt.put('receipts', tt.uid('Luca Testa') || '/2026-11/' || gen_random_uuid() || '.jpg', tt.uid('Luca Testa')), 'ok:1',
  'TC-233 [T-03] Luca carica {uid}/2026-11/{uuid}.jpg');
select is(tt.put('receipts', tt.uid('Marco Polo') || '/2026-11/' || gen_random_uuid() || '.jpg', tt.uid('Luca Testa')), 'err:42501',
  'TC-233 [T-03] Luca non carica nella cartella di Marco');
select is(tt.put('receipts', tt.uid('Luca Testa') || '/2026-11/scontrino.jpg', tt.uid('Luca Testa')), 'err:42501',
  'TC-233 [T-03] nome file non uuid rifiutato');
select is(tt.put('receipts', tt.uid('Luca Testa') || '/2026-11/' || gen_random_uuid() || '.png', tt.uid('Luca Testa')), 'err:42501',
  'TC-233 [T-03] estensione diversa da .jpg rifiutata');
reset role;

-- ---------- TC-59 [T-03] scontrino di spesa inviata: upload sullo stesso percorso e delete rifiutati ----------
-- Giulia ha note di ottobre inviate (seed, correzioni di docs/04).
do $$ begin perform tt.put('receipts', tt.receipt('Giulia Bianchi', 'sent'), tt.uid('Giulia Bianchi')); end $$;
select tt.login('Giulia Bianchi');
select ok(tt.receipt('Giulia Bianchi', 'sent') is not null, 'TC-59 [T-03] Giulia ha uno scontrino di una spesa inviata');
select ok(tt.put('receipts', tt.receipt('Giulia Bianchi', 'sent'), tt.uid('Giulia Bianchi')) ~ '^err:',
  'TC-59 [T-03] upload sullo stesso percorso rifiutato');
select ok(tt.try(format($$ update storage.objects set metadata = '{"mimetype":"image/jpeg","size":1}' where bucket_id = 'receipts' and name = %L $$,
                        tt.receipt('Giulia Bianchi', 'sent'))) ~ '^(ok:0|err:)',
  'TC-59 [T-03] sovrascrittura (update) rifiutata');
select ok(tt.try(format($$ delete from storage.objects where bucket_id = 'receipts' and name = %L $$,
                        tt.receipt('Giulia Bianchi', 'sent'))) ~ '^(ok:0|err:)',
  'TC-59 [T-03] delete dello scontrino di una spesa inviata rifiutato');
reset role;
select ok(exists(select 1 from storage.objects where bucket_id = 'receipts' and name = tt.receipt('Giulia Bianchi', 'sent')),
  'TC-59 [T-03] lo scontrino è ancora lì');

-- ---------- TC-234 [T-03] lettura e cancellazione scontrini ----------
do $$ begin perform tt.put('receipts', tt.receipt('Luca Testa', 'draft'), tt.uid('Luca Testa')); end $$;
do $$ begin perform tt.put('receipts', tt.uid('Luca Testa') || '/2026-11/0f0f0f0f-0000-4000-8000-000000000234.jpg', tt.uid('Luca Testa')); end $$;
select tt.login('Luca Testa');
select is((select count(*)::int from storage.objects where bucket_id = 'receipts' and name in
           (tt.receipt('Luca Testa', 'draft'), tt.uid('Luca Testa') || '/2026-11/0f0f0f0f-0000-4000-8000-000000000234.jpg')), 2,
  'TC-234 [T-03] Luca legge i suoi due scontrini');
select is(tt.try(format($$ delete from storage.objects where bucket_id = 'receipts' and name = %L $$, tt.receipt('Luca Testa', 'draft'))),
  'ok:0', 'TC-234 [T-03] Luca non cancella lo scontrino collegato a una spesa');
select is(tt.try(format($$ delete from storage.objects where bucket_id = 'receipts' and name = %L $$,
                        tt.uid('Luca Testa') || '/2026-11/0f0f0f0f-0000-4000-8000-000000000234.jpg')),
  'ok:1', 'TC-234 [T-03] Luca cancella lo scontrino orfano');
reset role;
select tt.login('Marco Polo');
select is_empty(format($$ select 1 from storage.objects where bucket_id = 'receipts' and name like %L $$, tt.uid('Luca Testa') || '/%'),
  'TC-234 [T-03] Marco non legge gli scontrini di Luca');
reset role;
select tt.login('Massimiliano', 'aal2');
select ok(not exists(select 1 from storage.objects where bucket_id = 'receipts' and name = tt.receipt('Luca Testa', 'draft')),
  'TC-234 [T-03] D-68 admin aal2 non legge lo scontrino di una spesa in bozza');
select ok(exists(select 1 from storage.objects where bucket_id = 'receipts' and name = tt.receipt('Giulia Bianchi', 'sent')),
  'TC-234 [T-03] admin aal2 legge lo scontrino di una spesa inviata');
reset role;

-- ---------- TC-235 [T-03] bucket archives solo admin in lettura ----------
select is((select public from storage.buckets where id = 'archives'), false, 'TC-235 [T-03] bucket archives privato');
do $$ begin perform tt.put('archives', '2026-10/' || tt.uid('Sara Marini') || '.pdf', null, 'application/pdf'); end $$;
select tt.login('Luca Testa');
select is(tt.try($$ select * from storage.objects where bucket_id = 'archives' $$), 'ok:0', 'TC-235 [T-03] Luca non legge archives');
select ok(tt.put('archives', '2026-10/' || tt.uid('Luca Testa') || '.pdf', tt.uid('Luca Testa'), 'application/pdf') ~ '^err:',
  'TC-235 [T-03] Luca non scrive in archives');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.try($$ select * from storage.objects where bucket_id = 'archives' $$), 'ok:1', 'TC-235 [T-03] admin aal2 legge archives');
select ok(tt.put('archives', '2026-10/' || tt.uid('Giulia Bianchi') || '.pdf', tt.uid('Massimiliano'), 'application/pdf') ~ '^err:',
  'TC-235 [T-03] admin non scrive in archives (solo la Edge Function)');
select ok(tt.try($$ delete from storage.objects where bucket_id = 'archives' $$) ~ '^(ok:0|err:)',
  'TC-235 [T-03] admin non cancella in archives (solo purge-receipts)');
reset role;

select * from finish();
rollback;
