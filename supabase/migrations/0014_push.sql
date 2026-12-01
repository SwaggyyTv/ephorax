-- T-24 Notifiche push (07 register_push_token, unregister_push_token, mark_notifications_read, push; 11; D-29).
-- notify() (0006) non crea notifiche per chi fa l'azione (11 Regole, TC-370).

-- ---------- register_push_token / unregister_push_token (07) ----------
create function register_push_token(p_token text, p_platform text, p_web_keys jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform assert_active_user();
  if coalesce(btrim(p_token), '') = '' or p_platform is null or p_platform not in ('android', 'ios', 'web')
     or (p_platform = 'web' and (p_web_keys is null or p_web_keys->>'p256dh' is null or p_web_keys->>'auth' is null)) then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  -- stesso telefono, altra persona: il token passa a chi chiama (TC-103)
  insert into push_tokens (profile_id, token, platform, web_keys, updated_at)
    values (auth.uid(), p_token, p_platform, p_web_keys, app_now())
  on conflict (token) do update set profile_id = excluded.profile_id, platform = excluded.platform,
    web_keys = excluded.web_keys, updated_at = excluded.updated_at;
  return jsonb_build_object('ok', true);
end $$;

-- al logout: solo il proprio token; quello di un altro non ha effetto (nessun errore, TC-367)
create function unregister_push_token(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  delete from push_tokens where token = p_token and profile_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- ---------- mark_notifications_read (07): solo le proprie ----------
create function mark_notifications_read(p_ids uuid[] default null, p_all boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  perform assert_active_user();
  update notifications set read_at = app_now()
    where profile_id = auth.uid() and read_at is null and (coalesce(p_all, false) or id = any(coalesce(p_ids, '{}')));
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('read', n));
end $$;

-- ---------- webhook notifications → push (07, D-29) ----------
-- Indirizzo delle funzioni e segreto da Supabase Vault (nomi edge_base_url e push_webhook_secret); senza Vault
-- (stack locale, CI) l'indirizzo è il gateway dello stack locale e il segreto è vuoto: la funzione risponde 401.
create function vault_secret(p_name text) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  v text;
begin
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using p_name;
  return v;
exception when others then
  return null;
end $$;

create function push_webhook() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := coalesce(vault_secret('edge_base_url'), 'http://supabase_kong_Ephorax:8000') || '/functions/v1/push',
    body := jsonb_build_object('type', 'INSERT', 'table', 'notifications', 'record', to_jsonb(new)),
    headers := jsonb_build_object('content-type', 'application/json', 'x-webhook-secret', coalesce(vault_secret('push_webhook_secret'), '')),
    timeout_milliseconds := 5000);
  return null;
end $$;

create trigger notifications_push after insert on notifications for each row execute function push_webhook();

revoke all on function vault_secret(text), push_webhook() from public, anon, authenticated;
revoke all on function register_push_token(text, text, jsonb), unregister_push_token(text), mark_notifications_read(uuid[], boolean) from public, anon;
grant execute on function register_push_token(text, text, jsonb), unregister_push_token(text), mark_notifications_read(uuid[], boolean) to authenticated;
