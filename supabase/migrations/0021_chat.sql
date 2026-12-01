-- T-32 chat (04 Canali chat; 07 mark_channel_read; 11 chat_message; D-19). TC-56, TC-101, TC-406, TC-407, TC-408.
-- I membri non si salvano: li calcola is_channel_member() (0002). Qui lo stato di lettura e la push dei messaggi.

-- ora dei messaggi dall'orologio dell'app (test con l'ora finta, ordinamento con i dati di esempio). Con un trigger e
-- non con il default: app_now() non è eseguibile dai client (0001). Gli insert del service role (seed) restano come sono.
create function chat_message_time() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then new.created_at := app_now(); end if;
  return new;
end $$;
create trigger chat_messages_time before insert on chat_messages for each row execute function chat_message_time();

-- ---------- membri di un canale per un profilo qualsiasi (stessa regola di is_channel_member, 0002) ----------
create function channel_member_ids(p_channel uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id
  from chat_channels c
  join profiles p on p.active
  where c.id = p_channel
    and case c.kind
      when 'announcements' then true
      when 'k9' then p.system_role = 'admin' or p.is_k9
      when 'project' then p.system_role = 'admin' or exists(
        select 1 from shifts s join shift_assignments a on a.shift_id = s.id
        where s.project_id = c.project_id and s.deleted_at is null and a.profile_id = p.id
          and s.ends_at > app_now() - make_interval(days =>
                (select (value #>> '{}')::int from settings where key = 'project_chat_access_days')))
      else p.system_role = 'admin'
    end
$$;

-- ---------- mark_channel_read (07): membro del canale; last_read_at, e con p_seen anche last_seen_at ----------
create function mark_channel_read(p_channel_id uuid, p_seen boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform assert_active_user();
  if not is_channel_member(p_channel_id) then raise exception using errcode = 'P0001', message = 'FORBIDDEN'; end if;
  insert into chat_members (channel_id, profile_id, last_read_at, last_seen_at)
  values (p_channel_id, auth.uid(), app_now(), case when p_seen then app_now() end)
  on conflict (channel_id, profile_id) do update
    set last_read_at = excluded.last_read_at,
        last_seen_at = case when p_seen then excluded.last_seen_at else chat_members.last_seen_at end;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- push dei messaggi (11): niente righe in notifications; una chiamata a `push` con i destinatari ----------
-- Destinatari: i membri tranne l'autore e chi ha il canale aperto (last_seen_at meno di 60 s fa). Testo al massimo
-- 100 caratteri; il titolo è il nome del canale (per i progetti il nome in codice, mai luoghi: 11 Regole).
create function chat_push() returns trigger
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
  select split_part(full_name, ' ', 1) into v_author from profiles where id = new.author_id;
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

create trigger chat_messages_push after insert on chat_messages for each row execute function chat_push();

revoke all on function channel_member_ids(uuid), chat_push(), chat_message_time() from public, anon, authenticated;
revoke all on function mark_channel_read(uuid, boolean) from public, anon;
grant execute on function mark_channel_read(uuid, boolean) to authenticated;
