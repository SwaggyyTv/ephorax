-- D-64.2 (Andrea 04/12/2026): nome mostrato ovunque = nome in codice (se l'admin lo assegna) oppure "Cognome + iniziale"
-- (es. "Rossi M."). N1: nome e cognome in due campi; gli esistenti si dividono all'ultimo spazio. N2: il nome completo
-- (legal_name) solo nella scheda operatore dell'admin (A-05/A-06) e nei documenti esterni (export ore, PDF spese).
-- N3: il nome in codice è unico.
-- full_name resta la colonna che tutte le funzioni e le schermate leggono, ma diventa il NOME MOSTRATO: la tiene il
-- trigger profiles_names e non si scrive più a mano. Scrivere full_name (vecchi client, invite-user, seed) vale come
-- "nome completo": il trigger lo divide in first_name / last_name.

alter table profiles
  add column first_name text,
  add column last_name  text,
  add column alias      text check (alias is null or length(btrim(alias)) between 2 and 40),
  add column legal_name text generated always as (btrim(coalesce(first_name, '') || ' ' || coalesce(last_name, ''))) stored;

create unique index profiles_alias_unique on profiles (lower(btrim(alias))) where alias is not null;

create function profile_display_name(p_first text, p_last text, p_alias text) returns text
language sql immutable set search_path = pg_catalog as $$
  select coalesce(nullif(btrim(p_alias), ''),
                  btrim(p_last) || case when btrim(coalesce(p_first, '')) <> '' then ' ' || left(btrim(p_first), 1) || '.' else '' end)
$$;

create function profiles_names() returns trigger
language plpgsql set search_path = public as $$
declare
  v text;
begin
  if (tg_op = 'INSERT' and new.last_name is null)
     or (tg_op = 'UPDATE' and new.full_name is distinct from old.full_name
         and new.first_name is not distinct from old.first_name and new.last_name is not distinct from old.last_name) then
    v := btrim(new.full_name);
    if position(' ' in v) > 0 then
      new.first_name := btrim(regexp_replace(v, '\s+\S+$', ''));
      new.last_name := btrim(substring(v from '\S+$'));
    else
      new.first_name := '';
      new.last_name := v;
    end if;
  end if;
  new.first_name := btrim(coalesce(new.first_name, ''));
  new.last_name := btrim(coalesce(new.last_name, ''));
  new.alias := nullif(btrim(coalesce(new.alias, '')), '');
  if length(new.last_name) < 1 then raise exception using errcode = 'P0001', message = 'VALIDATION'; end if;
  -- N3: nome in codice unico (anche fra maiuscole e minuscole)
  if new.alias is not null and exists (select 1 from profiles o where o.id <> new.id and lower(o.alias) = lower(new.alias)) then
    raise exception using errcode = 'P0001', message = 'ALIAS_TAKEN';
  end if;
  new.full_name := profile_display_name(new.first_name, new.last_name, new.alias);
  return new;
end $$;

-- gli esistenti: divisione all'ultimo spazio (N1)
update profiles set
  first_name = case when position(' ' in btrim(full_name)) > 0 then btrim(regexp_replace(btrim(full_name), '\s+\S+$', '')) else '' end,
  last_name  = case when position(' ' in btrim(full_name)) > 0 then btrim(substring(btrim(full_name) from '\S+$')) else btrim(full_name) end;
update profiles set full_name = profile_display_name(first_name, last_name, alias);

alter table profiles alter column first_name set not null, alter column last_name set not null;

create trigger profiles_names before insert or update on profiles for each row execute function profiles_names();

-- push della chat: l'autore con il nome mostrato intero (prima era il solo nome)
create or replace function chat_push() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_to uuid[];
  v_channel text;
  v_author text;
begin
  select array_agg(m) into v_to
  from channel_member_ids(new.channel_id) m
  where m <> new.author_id
    and not exists(select 1 from chat_members cm where cm.channel_id = new.channel_id and cm.profile_id = m
                     and cm.last_seen_at > app_now() - interval '60 seconds');
  if v_to is null then return null; end if;
  select name into v_channel from chat_channels where id = new.channel_id;
  select full_name into v_author from profiles where id = new.author_id;
  perform net.http_post(
    url := coalesce(vault_secret('edge_base_url'), 'http://supabase_kong_Ephorax:8000') || '/functions/v1/push',
    body := jsonb_build_object('type', 'CHAT', 'table', 'chat_messages', 'chat', jsonb_build_object(
      'message_id', new.id, 'recipients', to_jsonb(v_to),
      'payload', jsonb_build_object('channel_id', new.channel_id, 'channel', v_channel, 'author', v_author,
                                    'text', left(new.body, 100)))),
    headers := jsonb_build_object('content-type', 'application/json', 'x-webhook-secret', coalesce(vault_secret('push_webhook_secret'), '')),
    timeout_milliseconds := 5000);
  return null;
end $$;

revoke all on function profiles_names(), chat_push() from public, anon, authenticated;
revoke all on function profile_display_name(text, text, text) from public, anon;
grant execute on function profile_display_name(text, text, text) to authenticated;

-- Testi del registro ed etichette rigenerati (scripts/gen-audit-sql.mjs) con ALIAS_TAKEN: copia di 0016 per i database
-- dove 0016 è già applicata (D-60).
create or replace function audit_template(p_action text, p_variant text default null) returns text
language sql immutable set search_path = pg_catalog as $$
  select coalesce((select v.t from (values
    ('shift.created', '', 'Turno creato da {{attore}}', 0),
    ('shift.tl_changed', '', 'Team leader cambiato da {{a}} a {{b}} ({{attore}})', 1),
    ('shift.updated', 'times', 'Orari modificati: {{prima}} → {{dopo}}', 2),
    ('shift.updated', 'added', 'Aggiunto {{nome}}', 3),
    ('shift.updated', 'removed', 'Rimosso {{nome}}', 4),
    ('shift.updated', 'other', 'Turno modificato ({{attore}})', 5),
    ('shift.forced', '', 'Salvato forzando {{n}} avvisi ({{attore}})', 6),
    ('shift.deleted', '', 'Turno rimosso ({{attore}})', 7),
    ('service.opened', '', 'Servizio aperto da {{attore}}', 8),
    ('service.closed_for', '', 'Turno chiuso per {{n}} operatori da {{attore}}', 9),
    ('service.closed', '', 'Servizio chiuso da {{attore}}', 10),
    ('service.report_saved', '', 'Report del servizio salvato da {{attore}}', 11),
    ('tl.transferred', '', 'Ruolo di team leader trasferito da {{a}} a {{b}}', 12),
    ('end.requested', '', '{{nome}} ha chiesto di terminare il turno', 13),
    ('end.confirmed', '', '{{attore}} ha confermato la fine turno di {{nome}}', 14),
    ('end.denied', '', '{{attore}} ha chiesto a {{nome}} di restare in servizio', 15),
    ('end.cancelled', '', '{{nome}} ha annullato la richiesta di fine turno', 16),
    ('punch.in', 'plain', 'Entrata di {{nome}} alle {{ora}}', 17),
    ('punch.in', 'flags', 'Entrata di {{nome}} alle {{ora}} ({{note}})', 18),
    ('punch.rejected', '', 'Timbratura di {{nome}} non accettata: {{motivo}}', 19),
    ('oz.confirmed', '', 'Fuori zona confermato per {{nome}}: era sul punto', 20),
    ('oz.arrival_corrected', '', 'Arrivo di {{nome}} corretto alle {{ora}} da {{attore}}', 21),
    ('time_entry.corrected', '', 'Correzione di {{nome}} ({{progetto}}): {{motivo}}. Fatta da {{attore}}', 22),
    ('swap.requested', '', 'Cambio chiesto da {{a}} a {{b}}', 23),
    ('swap.declined', '', 'Cambio da {{a}} a {{b}} rifiutato', 24),
    ('swap.blocked', '', 'Cambio da {{a}} a {{b}} non possibile: {{motivi}}', 25),
    ('swap.cancelled', '', 'Cambio da {{a}} a {{b}} annullato', 26),
    ('swap.applied', '', 'Cambio concordato: {{a}} → {{b}}', 27),
    ('month.closed', '', '{{mese}} chiuso da {{attore}}', 28),
    ('month.reopened', '', '{{mese}} riaperto da {{attore}} ({{motivo}})', 29),
    ('leave.requested', '', '{{nome}} ha chiesto le ferie {{dal}} - {{al}}', 30),
    ('leave.cancelled', '', '{{nome}} ha annullato le ferie {{dal}} - {{al}}', 31),
    ('leave.decided', 'approved', 'Ferie approvate a {{nome}}', 32),
    ('leave.decided', 'rejected', 'Ferie rifiutate a {{nome}}', 33),
    ('leave.revoked', '', 'Ferie {{dal}} - {{al}} di {{nome}} annullate da {{attore}}: {{motivo}}', 34),
    ('expense_report.decided', 'approved', 'Nota spese di {{nome}} approvata', 35),
    ('expense_report.decided', 'rejected', 'Nota spese di {{nome}} rifiutata: {{motivo}}', 36),
    ('expense_report.sent', '', 'Nota spese di {{nome}} inviata', 37),
    ('expense_report.reopened', '', 'Nota spese di {{nome}} riaperta per correzione', 38),
    ('expense.nudge', 'one', 'Sollecito nota spese a {{nome}}', 39),
    ('expense.nudge', 'all', 'Sollecito nota spese a {{n}} operatori', 40),
    ('expense.archive_purged', '', 'Scontrini di {{mese}} cancellati dopo l''archivio ({{n}} note, {{m}} file) da {{attore}}', 41),
    ('hours.exported', '', 'Ore di {{mese}} esportate da {{attore}} ({{formato}})', 42),
    ('retention.purged', '', 'Dati di {{mese}} cancellati dopo 18 mesi: {{n}} timbrature, {{m}} messaggi, {{k}} SOS', 43),
    ('dog.status', '', '{{cane}}: {{prima}} → {{dopo}}', 44),
    ('sos.sent', '', 'SOS di {{nome}}', 45),
    ('sos.resolved', '', 'SOS di {{nome}} gestito da {{attore}}', 46),
    ('user.created', '', 'Utente {{nome}} creato da {{attore}}', 47),
    ('user.deactivated', '', 'Utente {{nome}} disattivato da {{attore}}', 48),
    ('user.reactivated', '', 'Utente {{nome}} riattivato da {{attore}}', 49),
    ('user.mfa_reset', '', 'Autenticazione a due fattori di {{nome}} azzerata da {{attore}}', 50),
    ('master.updated', 'changed', '{{tabella}} di {{nome}}: {{campi}} modificati da {{attore}}', 51),
    ('master.updated', 'created', '{{tabella}} {{nome}} creato da {{attore}}', 52),
    ('master.updated', 'deleted', '{{tabella}} {{nome}} eliminato da {{attore}}', 53),
    ('settings.updated', '', 'Parametro {{chiave}}: {{prima}} → {{dopo}} ({{attore}})', 54)
  ) v(a, va, t, ord) where v.a = p_action order by (v.va = coalesce(p_variant, '')) desc, v.ord limit 1), p_action) $$;

create or replace function audit_label(p_group text, p_key text default '') returns text
language sql immutable set search_path = pg_catalog as $$
  select (select v.t from (values
    ('system', '', 'Sistema'),
    ('punch', 'out_of_zone', 'fuori zona'),
    ('punch', 'offline', 'dalla coda'),
    ('punch', 'skew', 'orario anomalo'),
    ('format', 'xlsx', 'Excel'),
    ('format', 'pdf', 'PDF'),
    ('tables', 'profiles', 'Profilo'),
    ('tables', 'operator_certifications', 'Certificazione'),
    ('tables', 'dogs', 'Cane'),
    ('tables', 'dog_handlers', 'Conduttore'),
    ('tables', 'projects', 'Progetto'),
    ('tables', 'project_types', 'Tipo di progetto'),
    ('tables', 'project_type_requirements', 'Requisito del tipo di progetto'),
    ('tables', 'certification_types', 'Tipo di certificazione'),
    ('tables', 'settings', 'Parametro'),
    ('error', 'NOT_AUTHENTICATED', 'Sessione scaduta. Accedi di nuovo.'),
    ('error', 'FORBIDDEN', 'Non hai i permessi per questa azione.'),
    ('error', 'NOT_FOUND', 'Elemento non trovato o rimosso.'),
    ('error', 'INVALID_STATE', 'Questa azione non è più possibile. Aggiorna la pagina.'),
    ('error', 'VALIDATION', 'Controlla i campi evidenziati. (detail: `{ field: messaggio }`)'),
    ('error', 'CONFLICTS', 'Ci sono avvisi. Puoi salvare comunque. (detail: elenco avvisi)'),
    ('error', 'SERVICE_NOT_OPEN', 'Il servizio non è ancora aperto. Lo apre il team leader.'),
    ('error', 'NO_CURRENT_SHIFT', 'Nessun turno da timbrare adesso.'),
    ('error', 'ALREADY_CLOCKED_IN', 'Hai già timbrato l''entrata su questo turno.'),
    ('error', 'MONTH_CLOSED', 'Il mese è chiuso: le ore non si modificano.'),
    ('error', 'OPEN_ENTRIES', 'Ci sono ancora timbrature aperte nel mese.'),
    ('error', 'SHIFT_HAS_ENTRIES', 'Il turno ha già timbrature e non si può rimuovere.'),
    ('error', 'SHIFT_STARTED', 'Il turno è già iniziato.'),
    ('error', 'REPORT_LOCKED', 'La nota è già stata inviata.'),
    ('error', 'REPORT_EMPTY', 'La nota è vuota.'),
    ('error', 'NOTHING_SELECTED', 'Seleziona almeno una spesa oppure rifiuta la nota.'),
    ('error', 'RECEIPT_REQUIRED', 'Lo scontrino è obbligatorio.'),
    ('error', 'SWAP_BLOCKED', 'Il cambio non è possibile. (detail: motivi)'),
    ('error', 'REASON_REQUIRED', 'Scrivi il motivo.'),
    ('error', 'ALIAS_TAKEN', 'Questo nome in codice è già usato.'),
    ('error', 'FUTURE_TIME', 'L''orario non può essere nel futuro.'),
    ('error', 'STALE', 'Il turno è stato modificato da un altro. Ricarica.'),
    ('error', 'ASSIGNMENT_HAS_ENTRY', 'Questa persona ha già timbrato sul turno: non si può togliere.'),
    ('error', 'REPORT_TOO_EARLY', 'Potrai inviare la nota dall''ultimo giorno del mese.'),
    ('error', 'SELF_DECISION', 'Non puoi decidere su te stesso: serve un altro admin.'),
    ('error', 'LAST_ADMIN', 'Deve restare almeno un admin attivo, e nessuno può togliersi da solo il ruolo o l''accesso.'),
    ('dog', 'operational', 'Operativo'),
    ('dog', 'training', 'In training'),
    ('dog', 'resting', 'A riposo'),
    ('dog', 'injured', 'Infortunato')
  ) v(g, k, t) where v.g = p_group and v.k = coalesce(p_key, '')) $$;

revoke all on function audit_template(text, text), audit_label(text, text) from public, anon, authenticated;
