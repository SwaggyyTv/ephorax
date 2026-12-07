-- S-8 SOS, posizione dal vivo (D-69, Andrea 04/12/2026). Finché il suo SOS è aperto, il telefono di chi l'ha mandato
-- aggiorna la posizione (app in primo piano; sull'APK anche con il servizio SOS). Si tiene solo l'ultima posizione,
-- nelle stesse colonne lat/lng/accuracy_m dell'SOS, con l'ora dell'ultimo aggiornamento: niente storico del percorso.
-- Chi riceve l'SOS la vede cambiare in M-22b (Realtime su sos_events). Scelta durante lo sviluppo, da confermare (D-72).

alter table sos_events add column position_at timestamptz; -- ultimo aggiornamento dal vivo (null: solo quella dell'invio)

create function update_sos_position(p_sos_id uuid, p_lat double precision, p_lng double precision, p_accuracy_m double precision)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := app_now();
  v sos_events;
begin
  perform assert_active_user();
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or (p_accuracy_m is not null and p_accuracy_m not between 0 and 100000) then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  select * into v from sos_events where id = p_sos_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if v.profile_id <> v_me then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  if v.resolved_at is not null then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  update sos_events set lat = p_lat, lng = p_lng, accuracy_m = p_accuracy_m, position_at = v_now where id = p_sos_id;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('position_at', v_now));
end $$;

revoke all on function update_sos_position(uuid, double precision, double precision, double precision) from public, anon;
grant execute on function update_sos_position(uuid, double precision, double precision, double precision) to authenticated;
