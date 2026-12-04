-- D-68 (Andrea 04/12/2026): nuovo flusso delle note spese, parte 2. All'invio parte un solo PDF con tutte le spese e le
-- foto (pdf-lib, archive-expense-report); l'admin approva o toglie riga per riga e, chiuse le approvazioni
-- (decide_expense_report), il PDF finale si rigenera con il totale approvato (R-78, archive_path) e quello dell'invio
-- si cancella. Il PDF dell'invio sta in un file a parte, così il PDF finale è sempre un file nuovo per il backup (R-78).
alter table expense_reports add column sent_pdf_path text; -- '{yyyy-mm}/{profile_id}-inviata.pdf' in archives, finché la nota è sent o rejected

create or replace function archive_on_approve() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := coalesce(vault_secret('edge_base_url'), 'http://supabase_kong_Ephorax:8000') || '/functions/v1/archive-expense-report',
    body := jsonb_build_object('report_id', new.id),
    headers := jsonb_build_object('content-type', 'application/json', 'x-webhook-secret', coalesce(vault_secret('push_webhook_secret'), '')),
    timeout_milliseconds := 5000);
  return null;
end $$;

drop trigger expense_reports_archive on expense_reports;
-- all'invio (PDF dell'invio) e all'approvazione (PDF finale); mai per un altro update
create trigger expense_reports_archive after update on expense_reports
  for each row when (old.status is distinct from new.status and new.status in ('sent', 'approved'))
  execute function archive_on_approve();
