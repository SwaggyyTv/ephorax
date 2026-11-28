-- T-03 controlli sul catalogo (docs/03 Policy RLS, 07, 15 Controlli in CI, 14 T-03).
-- TC-215 RLS su ogni tabella · TC-216 execute di anon e delle funzioni interne · TC-217 viste security_invoker.
-- Sono esclusi gli oggetti delle estensioni (pg_depend deptype 'e').
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- ---------- TC-215 [T-03] RLS attiva su ogni tabella ----------
select ok((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r','p')) >= 28,
  'TC-215 [T-03] le tabelle di 04 ci sono (il controllo non è vuoto)');
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity
       and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e') $$,
  'TC-215 [T-03] relrowsecurity = true su ogni tabella di public');

-- ---------- TC-216 [T-03] nessuna funzione di public eseguibile da anon; interne non esposte ----------
select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') $$,
  'TC-216 [T-03] anon non ha execute su nessuna funzione di public');
select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
       and (p.proname in ('fn_conflicts', 'fn_work_minutes', 'app_now') or p.proname like 'job\_%'
            or p.prorettype = 'trigger'::regtype)
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') $$,
  'TC-216 [T-03] fn_conflicts, fn_work_minutes, app_now, job_* e trigger senza execute per authenticated');
select ok(exists(select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.prorettype = 'trigger'::regtype),
  'TC-216 [T-03] ci sono funzioni di trigger (il controllo non è vuoto)');

-- ---------- TC-217 [T-03] ogni vista con security_invoker ----------
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('v','m')
       and not exists (select 1 from unnest(coalesce(c.reloptions, '{}')) o
                       where lower(o) in ('security_invoker=true', 'security_invoker=on', 'security_invoker=1'))
       and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e') $$,
  'TC-217 [T-03] ogni vista di public ha security_invoker = true');

select * from finish();
rollback;
