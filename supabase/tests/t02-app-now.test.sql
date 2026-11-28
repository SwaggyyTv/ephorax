-- TC-206 [T-02] app_now() legge app.now solo con app.test_mode (07 regola 7, 13, 15; 17 punto 7).
-- "Il database ha app.test_mode = 'on'" (07): conta l'impostazione del database (alter database ... set),
-- non una set_config di sessione, altrimenti chiunque potrebbe accenderla e spostare l'orologio (17 punto 7).
-- alter database è transazionale: il rollback finale rimette com'era.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select has_function('public', 'app_now', 'TC-206 [T-02] app_now esiste');

-- off nel database: ora reale, anche se la sessione imposta app.test_mode e app.now
do $$ begin execute format('alter database %I set app.test_mode = %L', current_database(), 'off'); end $$;
select set_config('app.test_mode', 'on', true);
select set_config('app.now', '2026-11-26 06:40:00+00', true);
select ok(abs(extract(epoch from (public.app_now() - clock_timestamp()))) < 5,
  'TC-206 [T-02] test_mode off: app_now() = ora reale, app.now ignorato');
select ok(abs(extract(epoch from (public.app_now() - clock_timestamp()))) < 5,
  'TC-206 [T-02] test_mode acceso solo nella sessione non basta');

-- on nel database: legge app.now
do $$ begin execute format('alter database %I set app.test_mode = %L', current_database(), 'on'); end $$;
select is(public.app_now(), '2026-11-26 06:40:00+00'::timestamptz,
  'TC-206 [T-02] test_mode on: app_now() = app.now (gio 26/11 07:40 Europe/Rome)');

-- nessun execute per authenticated e anon (07: funzioni interne senza grant)
select ok(not has_function_privilege('authenticated', 'public.app_now()', 'execute'),
  'TC-206 [T-02] authenticated non ha execute su app_now');
select ok(not has_function_privilege('anon', 'public.app_now()', 'execute'),
  'TC-206 [T-02] anon non ha execute su app_now');

select * from finish();
rollback;
