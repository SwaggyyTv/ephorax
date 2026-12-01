-- T-26 Registro e cronologia (05 R-90, R-91; 07 shift_history; 09 A-12, A-03 Transizioni).
-- Una sola funzione ricava i segnaposto di R-90 da una riga di audit_log (audit_params); il testo è il modello di
-- 0016_audit_texts.sql (generato da it.json) con i segnaposto sostituiti, come auditText in packages/shared.

create function audit_fill(p_tpl text, p_params jsonb) returns text
language plpgsql immutable set search_path = pg_catalog as $$
declare
  r record;
  s text := p_tpl;
begin
  for r in select key, value from jsonb_each_text(coalesce(p_params, '{}')) loop
    s := replace(s, '{{' || r.key || '}}', coalesce(r.value, ''));
  end loop;
  s := regexp_replace(s, '\{\{\w+\}\}', '', 'g');  -- mai graffe nel testo (TC-380)
  return btrim(regexp_replace(s, '\s+', ' ', 'g'));
end $$;

create function audit_name(p_id text) returns text language sql stable security definer set search_path = public as
  $$ select full_name from profiles where id::text = p_id $$;

create function audit_hm(p_at text) returns text language sql stable as
  $$ select to_char((p_at::timestamptz) at time zone 'Europe/Rome', 'HH24:MI') $$;

create function audit_dm(p_d text) returns text language sql immutable as
  $$ select to_char(p_d::date, 'DD/MM') $$;

-- R-90: azione mostrata (i parametri di settings passano da master.updated ma hanno il loro testo)
create function audit_kind(l audit_log) returns text language sql stable as
  $$ select case when l.action = 'master.updated' and l.entity = 'settings' then 'settings.updated' else l.action end $$;

create function audit_params(l audit_log) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  a jsonb := coalesce(l.after, '{}');
  b jsonb := coalesce(l.before, '{}');
  p jsonb;
  v_name text;
  v_notes text[];
  v_month date;
  v_fields text;
begin
  v_name := coalesce(a->>'name', a->>'nome', audit_name(a->>'profile_id'), audit_name(b->>'profile_id'),
                     case when l.entity = 'profiles' then coalesce(a->>'full_name', b->>'full_name', audit_name(l.entity_id)) end);
  p := jsonb_build_object('attore', coalesce(audit_name(l.actor_id::text), audit_label('system')));
  if v_name is not null then p := p || jsonb_build_object('nome', v_name); end if;
  if (a->>'self_decision')::boolean then p := p || jsonb_build_object('self_decision', true); end if;
  v_month := coalesce(left(coalesce(a->>'month', case when l.entity = 'month_closures' then l.entity_id end), 7) || '-01', null)::date;
  if v_month is not null then p := p || jsonb_build_object('mese', fn_month_it(v_month)); end if;

  case l.action
  when 'shift.tl_changed' then
    p := p || jsonb_build_object('a', coalesce(b->>'team_leader', '—'), 'b', coalesce(a->>'team_leader', '—'));
  when 'shift.updated' then
    if (a->>'starts_at') is distinct from (b->>'starts_at') or (a->>'ends_at') is distinct from (b->>'ends_at') then
      p := p || jsonb_build_object('variant', 'times',
        'prima', audit_hm(b->>'starts_at') || '-' || audit_hm(b->>'ends_at'), 'dopo', audit_hm(a->>'starts_at') || '-' || audit_hm(a->>'ends_at'));
    elsif jsonb_array_length(coalesce(a->'added', '[]')) > 0 then
      p := p || jsonb_build_object('variant', 'added', 'nome', (select string_agg(x, ', ') from jsonb_array_elements_text(a->'added') x));
    elsif jsonb_array_length(coalesce(b->'removed', '[]')) > 0 then
      p := p || jsonb_build_object('variant', 'removed', 'nome', (select string_agg(x, ', ') from jsonb_array_elements_text(b->'removed') x));
    else
      p := p || jsonb_build_object('variant', 'other');
    end if;
  when 'shift.forced', 'service.closed_for' then
    p := p || jsonb_build_object('n', coalesce(a->>'count', '0'));
  when 'tl.transferred' then
    p := p || jsonb_build_object('a', a->>'from', 'b', a->>'to');
  when 'punch.in' then
    v_notes := array_remove(array[
      case when (a->>'out_of_zone')::boolean then audit_label('punch', 'out_of_zone') end,
      case when (a->>'offline')::boolean then audit_label('punch', 'offline') end,
      case when (a->>'clock_skew_flag')::boolean then audit_label('punch', 'skew') end], null);
    p := p || jsonb_build_object('ora', audit_hm(a->>'at'), 'variant', case when cardinality(v_notes) > 0 then 'flags' else 'plain' end,
                                 'note', array_to_string(v_notes, ', '));
  when 'punch.rejected' then
    p := p || jsonb_build_object('motivo', coalesce(audit_label('error', a->>'reason'), a->>'reason'));
  when 'oz.arrival_corrected' then
    p := p || jsonb_build_object('ora', audit_hm(a->>'clock_in_at'));
  when 'time_entry.corrected' then
    p := p || jsonb_build_object('progetto', a->>'progetto', 'motivo', l.reason);
  when 'swap.requested', 'swap.declined', 'swap.blocked', 'swap.cancelled', 'swap.applied' then
    p := p || jsonb_build_object('a', a->>'a', 'b', a->>'b', 'motivi', a->>'motivi');
  when 'month.reopened' then
    p := p || jsonb_build_object('motivo', coalesce(l.reason, a->>'motivo'));
  when 'leave.requested', 'leave.cancelled', 'leave.decided', 'leave.revoked' then
    p := p || jsonb_build_object('dal', audit_dm(coalesce(a->>'from', a->>'start_date', b->>'start_date')),
                                 'al', audit_dm(coalesce(a->>'to', a->>'end_date', b->>'end_date')),
                                 'variant', case when (a->>'approved')::boolean is false then 'rejected' else 'approved' end,
                                 'motivo', coalesce(l.reason, a->>'reason'));
  when 'expense_report.decided' then
    p := p || jsonb_build_object('variant', case when a->>'status' = 'rejected' or (a->>'approved')::boolean is false then 'rejected' else 'approved' end,
                                 'motivo', coalesce(l.reason, a->>'rejection_reason', a->>'reason'));
  when 'expense.nudge' then
    p := p || jsonb_build_object('variant', case when (a->>'all')::boolean or (v_name is null and a ? 'count') then 'all' else 'one' end,
                                 'n', coalesce(a->>'count', '0'));
  when 'expense.archive_purged' then
    p := p || jsonb_build_object('n', coalesce(a->>'reports', a->>'n', '0'), 'm', coalesce(a->>'files', a->>'m', '0'));
  when 'hours.exported' then
    p := p || jsonb_build_object('formato', coalesce(audit_label('format', a->>'format'), a->>'format'));
  when 'retention.purged' then
    p := p || jsonb_build_object('n', coalesce(a#>>'{counts,time_entries}', '0'), 'm', coalesce(a#>>'{counts,chat_messages}', '0'),
                                 'k', coalesce(a#>>'{counts,sos_events}', '0'));
  when 'dog.status' then
    p := p || jsonb_build_object('cane', (select name from dogs where id::text = l.entity_id),
                                 'prima', coalesce(audit_label('dog', b->>'status'), b->>'status'),
                                 'dopo', coalesce(audit_label('dog', a->>'status'), a->>'status'));
  when 'master.updated' then
    if l.entity = 'settings' then
      p := p || jsonb_build_object('chiave', l.entity_id, 'prima', coalesce(b->>'value', '—'), 'dopo', coalesce(a->>'value', '—'));
    else
      select string_agg(k, ', ' order by k) into v_fields
        from (select key k from jsonb_each(a) union select key from jsonb_each(b)) x
        where k not in ('id', 'created_at', 'updated_at') and (a->k) is distinct from (b->k);
      p := p || jsonb_build_object('tabella', coalesce(audit_label('tables', l.entity), l.entity),
        'nome', coalesce(v_name, a->>'name', b->>'name', a->>'code_name', b->>'code_name', a->>'label_it', b->>'label_it',
                         a->>'code', b->>'code', l.entity_id),
        'campi', coalesce(v_fields, ''),
        'variant', case when l.before is null then 'created' when l.after is null then 'deleted' else 'changed' end);
    end if;
  else
    null;
  end case;
  return p;
end $$;

create function audit_row_text(l audit_log) returns text language sql stable security definer set search_path = public as $$
  select audit_fill(audit_template(audit_kind(l), x->>'variant'), x) from (select audit_params(l) x) q $$;

-- ---------- shift_history (07, R-90): righe del turno, più recenti prima, solo testo ----------
create or replace function shift_history(p_shift_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  perform assert_active_user();
  if not can_see_shift(p_shift_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'action', audit_kind(l), 'text', audit_row_text(l))
                            order by l.at desc, l.id desc), '[]')
    into v
    from audit_log l
    where (l.entity = 'shifts' and l.entity_id = p_shift_id::text) or l.after ->> 'shift_id' = p_shift_id::text;
  return jsonb_build_object('ok', true, 'data', v);
end $$;

-- ---------- audit_entries (09 A-12, R-91): Registro per gli admin, filtri per azione, persona e periodo ----------
create function audit_entries(p_action text default null, p_profile_id uuid default null, p_from date default null,
                              p_to date default null, p_limit int default 500) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
  v_person text := audit_name(p_profile_id::text);
begin
  perform assert_admin();
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'at', q.at, 'action', q.kind, 'text', q.txt,
                                               'self_decision', coalesce((q.prm->>'self_decision')::boolean, false))
                            order by q.at desc, q.id desc), '[]')
    into v
    from (
      select l.id, l.at, audit_kind(l) kind, audit_row_text(l) txt, audit_params(l) prm
      from audit_log l
      where (p_from is null or l.at >= (p_from::timestamp at time zone 'Europe/Rome'))
        and (p_to is null or l.at < ((p_to + 1)::timestamp at time zone 'Europe/Rome'))
        and (p_action is null or audit_kind(l) = p_action)
        and (p_profile_id is null or l.actor_id = p_profile_id or l.after->>'profile_id' = p_profile_id::text
             or (l.entity = 'profiles' and l.entity_id = p_profile_id::text)
             or v_person in (l.after->>'name', l.after->>'nome', l.after->>'a', l.after->>'b', l.after->>'from', l.after->>'to'))
      order by l.at desc, l.id desc
      limit greatest(1, least(coalesce(p_limit, 500), 2000))
    ) q;
  return jsonb_build_object('ok', true, 'data', v);
end $$;

revoke all on function audit_fill(text, jsonb), audit_name(text), audit_hm(text), audit_dm(text), audit_kind(audit_log),
  audit_params(audit_log), audit_row_text(audit_log) from public, anon, authenticated;
revoke all on function audit_entries(text, uuid, date, date, int) from public, anon;
grant execute on function audit_entries(text, uuid, date, date, int) to authenticated;
