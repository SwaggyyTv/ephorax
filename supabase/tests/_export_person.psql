-- Diritto di accesso (15 Dati): export dei dati di una persona. T-35, TC-416.
-- Uso (con il ruolo postgres, mai dal client):
--   psql "$DB_URL" -v person=<uuid del profilo> -f supabase/scripts/export_person.sql \
--        -c '\copy (select jsonb_pretty(doc) from export_person_result) to export.json'
-- Lascia una riga in export_person_result(doc jsonb), una tabella temporanea della sessione.
-- Solo i dati della persona: righe sue (o dove è una delle due parti, nei cambi), mai messaggi o notifiche di altri.
-- Gli scontrini (file) non sono qui: si scaricano dal bucket `receipts` con i percorsi in expenses.receipt_path.

drop table if exists pg_temp.export_person_result;
create temp table export_person_result (doc jsonb);

insert into export_person_result (doc)
select jsonb_build_object(
  'exported_at', now(),
  'profile', (select to_jsonb(p) from profiles p where p.id = :'person'::uuid),
  'email', (select u.email from auth.users u where u.id = :'person'::uuid),
  'certifications', coalesce((select jsonb_agg(to_jsonb(x) order by x.cert_code) from operator_certifications x where x.profile_id = :'person'::uuid), '[]'),
  'time_entries', coalesce((select jsonb_agg(to_jsonb(x) order by x.clock_in_at) from time_entries x where x.profile_id = :'person'::uuid), '[]'),
  'breaks', coalesce((select jsonb_agg(to_jsonb(x) order by x.started_at) from breaks x where x.profile_id = :'person'::uuid), '[]'),
  'leave_requests', coalesce((select jsonb_agg(to_jsonb(x) order by x.start_date) from leave_requests x where x.profile_id = :'person'::uuid), '[]'),
  'shift_swaps', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from shift_swaps x
                           where x.from_profile = :'person'::uuid or x.to_profile = :'person'::uuid), '[]'),
  'expense_reports', coalesce((select jsonb_agg(to_jsonb(x) order by x.period_month) from expense_reports x where x.profile_id = :'person'::uuid), '[]'),
  'expenses', coalesce((select jsonb_agg(to_jsonb(x) order by x.spent_on) from expenses x where x.profile_id = :'person'::uuid), '[]'),
  'chat_messages', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from chat_messages x where x.author_id = :'person'::uuid), '[]'),
  'sos_events', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from sos_events x where x.profile_id = :'person'::uuid), '[]'),
  'notifications', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from notifications x where x.profile_id = :'person'::uuid), '[]')
);
