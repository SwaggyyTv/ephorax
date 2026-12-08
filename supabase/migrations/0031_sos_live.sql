-- S-9 SOS, diretta audio/video (D-69, Andrea 04/12/2026: "S-9 solo diretta, audio e video non si registrano"; D-75).
-- Finché il suo SOS è aperto e l'app è davanti (solo APK, D-71), il telefono di chi l'ha mandato manda microfono e
-- telecamera al Cloudflare Realtime SFU; chi vede l'SOS (admin, TL del turno, chi l'ha ricevuto: come sos_select)
-- guarda e ascolta in M-22b, anche dalla PWA. Niente registrazione da nessuna parte: l'SFU inoltra e basta.
-- Il token dell'app SFU non arriva mai ai telefoni: le chiamate all'SFU le fa la Edge Function sos-live, che prima
-- chiede a queste RPC (con il JWT di chi chiama) se può. Le sessioni SFU stanno in sos_live_sessions, che i client
-- non leggono (RLS senza policy): l'app vede solo sos_events.live_at (diretta attiva da; null = nessuna diretta).
-- Alla chiusura dell'SOS il trigger sos_live_on_resolve spegne la diretta e chiede alla funzione di chiudere le
-- tracce sull'SFU (pg_net con l'header segreto, come archive_on_approve).

alter table sos_events add column live_at timestamptz; -- D-69 S-9: diretta attiva da (null: nessuna diretta)

create table sos_live_sessions (
  session_id text primary key,                 -- sessione del Cloudflare Realtime SFU
  sos_id     uuid not null references sos_events(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  role       text not null check (role in ('publisher', 'viewer')),
  tracks     jsonb not null default '[]',      -- [{ "mid": "0", "trackName": "audio" }, ...]
  started_at timestamptz not null,
  ended_at   timestamptz
);
create index sos_live_sessions_sos on sos_live_sessions (sos_id) where ended_at is null;
create unique index sos_live_one_publisher on sos_live_sessions (sos_id) where role = 'publisher' and ended_at is null;
alter table sos_live_sessions enable row level security; -- nessuna policy: solo le funzioni security definer
revoke all on sos_live_sessions from anon, authenticated;

-- chi può guardare: come sos_select (0024), ma non chi l'ha mandato. Argomenti semplici e non la riga di sos_events:
-- una funzione che prende la riga PostgREST la esporrebbe come colonna calcolata.
create function sos_live_can_view(p_sos uuid, p_sender uuid, p_shift uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_sender <> auth.uid()
     and (is_admin() or (p_shift is not null and is_tl_of(p_shift)) or is_sos_recipient(p_sos)) $$;

create function sos_live_get(p_sos_id uuid) returns sos_events
language plpgsql stable security definer set search_path = public as $$
declare
  v sos_events;
begin
  perform assert_active_user();
  select * into v from sos_events where id = p_sos_id;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  return v;
end $$;

-- ---------- chi l'ha mandato: può mandare la diretta? ----------
create function sos_live_publish_check(p_sos_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v sos_events := sos_live_get(p_sos_id);
begin
  if v.profile_id <> auth.uid() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  if v.resolved_at is not null then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  return jsonb_build_object('ok', true, 'data', null);
end $$;

-- la diretta è partita: nuova sessione di chi l'ha mandato. Restituisce le sessioni da chiudere sull'SFU (la diretta
-- precedente, per esempio dopo un ritorno in primo piano, e chi la guardava: si ricollega alla nuova).
create function sos_live_started(p_sos_id uuid, p_session_id text, p_tracks jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v sos_events;
  v_now timestamptz := app_now();
  v_old jsonb;
begin
  perform sos_live_publish_check(p_sos_id);
  if coalesce(p_session_id, '') = '' or jsonb_typeof(p_tracks) <> 'array' or jsonb_array_length(p_tracks) = 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  select * into v from sos_events where id = p_sos_id for update;
  select coalesce(jsonb_agg(jsonb_build_object('session_id', session_id, 'tracks', tracks)), '[]') into v_old
    from sos_live_sessions where sos_id = p_sos_id and ended_at is null;
  update sos_live_sessions set ended_at = v_now where sos_id = p_sos_id and ended_at is null;
  insert into sos_live_sessions (session_id, sos_id, profile_id, role, tracks, started_at)
    values (p_session_id, p_sos_id, auth.uid(), 'publisher', p_tracks, v_now);
  update sos_events set live_at = v_now where id = p_sos_id;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('live_at', v_now, 'close', v_old));
end $$;

-- chi l'ha mandato ferma la diretta (app in secondo piano o chiusa): restituisce le sessioni da chiudere
create function sos_live_stop(p_sos_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v sos_events := sos_live_get(p_sos_id);
  v_close jsonb;
begin
  if v.profile_id <> auth.uid() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('session_id', session_id, 'tracks', tracks)), '[]') into v_close
    from sos_live_sessions where sos_id = p_sos_id and ended_at is null;
  update sos_live_sessions set ended_at = app_now() where sos_id = p_sos_id and ended_at is null;
  update sos_events set live_at = null where id = p_sos_id and live_at is not null;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('close', v_close));
end $$;

-- ---------- chi guarda: può? quale sessione e quali tracce prendere ----------
create function sos_live_view_check(p_sos_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v sos_events := sos_live_get(p_sos_id);
  p sos_live_sessions;
begin
  if not sos_live_can_view(v.id, v.profile_id, v.shift_id) then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  if v.resolved_at is not null or v.live_at is null then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  select * into p from sos_live_sessions where sos_id = p_sos_id and role = 'publisher' and ended_at is null;
  if not found then raise exception using errcode = 'P0001', message = 'INVALID_STATE'; end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('session_id', p.session_id, 'tracks', p.tracks));
end $$;

create function sos_live_viewer_started(p_sos_id uuid, p_session_id text, p_tracks jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform sos_live_view_check(p_sos_id);
  if coalesce(p_session_id, '') = '' or jsonb_typeof(p_tracks) <> 'array' then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  insert into sos_live_sessions (session_id, sos_id, profile_id, role, tracks, started_at)
    values (p_session_id, p_sos_id, auth.uid(), 'viewer', p_tracks, app_now());
  return jsonb_build_object('ok', true, 'data', null);
end $$;

-- una sessione aperta di chi chiama (per la risposta SDP e per chiuderla): solo la propria, a SOS aperto
create function sos_live_session(p_session_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s sos_live_sessions;
begin
  perform assert_active_user();
  select * into s from sos_live_sessions where session_id = p_session_id;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if s.profile_id <> auth.uid() then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  if s.ended_at is not null or exists (select 1 from sos_events where id = s.sos_id and resolved_at is not null) then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('sos_id', s.sos_id, 'role', s.role, 'tracks', s.tracks));
end $$;

create function sos_live_viewer_ended(p_session_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s sos_live_sessions;
begin
  perform assert_active_user();
  select * into s from sos_live_sessions where session_id = p_session_id;
  if not found then raise exception using errcode = 'P0001', message = 'NOT_FOUND'; end if;
  if s.profile_id <> auth.uid() or s.role <> 'viewer' then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  update sos_live_sessions set ended_at = coalesce(ended_at, app_now()) where session_id = p_session_id;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('tracks', s.tracks));
end $$;

-- ---------- SOS chiuso: la diretta finisce per tutti ----------
create function sos_live_on_resolve() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_close jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('session_id', session_id, 'tracks', tracks)), '[]') into v_close
    from sos_live_sessions where sos_id = new.id and ended_at is null;
  update sos_live_sessions set ended_at = app_now() where sos_id = new.id and ended_at is null;
  update sos_events set live_at = null where id = new.id and live_at is not null;
  if jsonb_array_length(v_close) > 0 then
    perform net.http_post(
      url := coalesce(vault_secret('edge_base_url'), 'http://supabase_kong_Ephorax:8000') || '/functions/v1/sos-live',
      body := jsonb_build_object('action', 'close', 'sessions', v_close),
      headers := jsonb_build_object('content-type', 'application/json', 'x-webhook-secret', coalesce(vault_secret('push_webhook_secret'), '')),
      timeout_milliseconds := 5000);
  end if;
  return null;
end $$;

create trigger sos_events_live_resolve after update on sos_events
  for each row when (old.resolved_at is null and new.resolved_at is not null)
  execute function sos_live_on_resolve();

revoke all on function sos_live_can_view(uuid, uuid, uuid), sos_live_get(uuid), sos_live_on_resolve() from public, anon, authenticated;
revoke all on function sos_live_publish_check(uuid), sos_live_started(uuid, text, jsonb), sos_live_stop(uuid),
  sos_live_view_check(uuid), sos_live_viewer_started(uuid, text, jsonb), sos_live_session(text), sos_live_viewer_ended(text)
  from public, anon;
-- le chiama la Edge Function sos-live con il JWT di chi chiama (così auth.uid() e is_admin() con aal2 valgono)
grant execute on function sos_live_publish_check(uuid), sos_live_started(uuid, text, jsonb), sos_live_stop(uuid),
  sos_live_view_check(uuid), sos_live_viewer_started(uuid, text, jsonb), sos_live_session(text), sos_live_viewer_ended(text)
  to authenticated;
