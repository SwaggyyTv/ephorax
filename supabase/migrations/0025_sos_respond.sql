-- S-2 SOS, Accetta / Rifiuta (D-69, Andrea 04/12/2026). Ogni destinatario (sos_alerts) risponde una volta o cambia
-- idea finché l'SOS non è chiuso. Chi l'ha mandato vede chi ha accettato (RLS di sos_alerts). Lo squillo ripetuto
-- fino alla risposta arriva con il canale SOS dell'app (S-2, seconda parte).

create function respond_sos(p_sos_id uuid, p_response text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_now timestamptz := app_now();
  v sos_events;
begin
  perform assert_active_user();
  if p_response is null or p_response not in ('accepted', 'declined') then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  select * into v from sos_events where id = p_sos_id;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if not exists (select 1 from sos_alerts where sos_id = p_sos_id and profile_id = v_me) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if v.resolved_at is not null then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  update sos_alerts set response = p_response, responded_at = v_now where sos_id = p_sos_id and profile_id = v_me;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('response', p_response, 'responded_at', v_now));
end $$;

revoke all on function respond_sos(uuid, text) from public, anon;
grant execute on function respond_sos(uuid, text) to authenticated;

-- la card SOS di chi l'ha mandato e M-22b si aggiornano dal vivo
do $$
begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'sos_alerts') then
    alter publication supabase_realtime add table public.sos_alerts;
  end if;
end $$;
