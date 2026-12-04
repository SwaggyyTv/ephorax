-- D-59 (deciso da Andrea il 04/12/2026): le scadenze delle certificazioni agli admin arrivano in un solo riepilogo
-- settimanale, non invasivo (priorità normale, senza suono), nel giorno scelto in Impostazioni (A-13,
-- settings.cert_summary_weekday, 1 = lunedì … 7 = domenica, default lunedì). L'operatore continua a ricevere il proprio
-- avviso a 30, 7 e 0 giorni (R-82). Il riepilogo elenca le scadenze dei prossimi cert_expiry_warning_days giorni.

insert into settings (key, value) values ('cert_summary_weekday', '1') on conflict (key) do nothing;

create or replace function job_cert_expiry() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_local timestamp := rome_local(app_now());
  v_today date := v_local::date;
  v_days int := coalesce((select value::text::int from settings where key = 'cert_expiry_warning_days'), 30);
  v_dow int := coalesce((select value::text::int from settings where key = 'cert_summary_weekday'), 1);
  v_items jsonb;
  n int := 0;
  c record;
  a uuid;
begin
  if extract(hour from v_local) <> 8 then return 0; end if;
  -- R-82: avviso all'operatore a 30, 7 e 0 giorni (agli admin solo il riepilogo, D-59)
  if job_claim('job_cert_expiry', v_today::text) then
    for c in
      select oc.profile_id, ct.label_it, pr.full_name, oc.expires_on
      from operator_certifications oc
      join certification_types ct on ct.code = oc.cert_code and ct.has_expiry  -- K9 senza scadenza: mai (R-82)
      join profiles pr on pr.id = oc.profile_id and pr.active
      where oc.expires_on - v_today in (30, 7, 0)
    loop
      perform notify(c.profile_id, 'cert_expiring', jsonb_build_object('profile_id', c.profile_id, 'cert', c.label_it,
        'name', c.full_name, 'date', to_char(c.expires_on, 'DD/MM/YYYY')));
      n := n + 1;
    end loop;
  end if;
  -- D-59: riepilogo settimanale agli admin, solo se c'è almeno una scadenza vicina
  if extract(isodow from v_today) = v_dow and job_claim('job_cert_summary', v_today::text) then
    select coalesce(jsonb_agg(jsonb_build_object('profile_id', oc.profile_id, 'name', pr.full_name, 'cert', ct.label_it,
             'date', to_char(oc.expires_on, 'DD/MM/YYYY')) order by oc.expires_on, pr.full_name), '[]')
      into v_items
    from operator_certifications oc
    join certification_types ct on ct.code = oc.cert_code and ct.has_expiry
    join profiles pr on pr.id = oc.profile_id and pr.active
    where oc.expires_on - v_today between 0 and v_days;
    if jsonb_array_length(v_items) > 0 then
      for a in select admin_ids() loop
        perform notify(a, 'cert_expiring_summary', jsonb_build_object('count', jsonb_array_length(v_items),
          'days', v_days, 'items', v_items));
        n := n + 1;
      end loop;
    end if;
  end if;
  return n;
end $$;
