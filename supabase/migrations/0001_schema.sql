-- T-02. Copiato così com'è da docs/04 (sezioni SQL, Valori iniziali, Canali chat), poi le aggiunte di T-02.
-- 0001_schema.sql
create extension if not exists pgcrypto;
create extension if not exists pg_cron;
create extension if not exists pg_net;      -- chiamate HTTP dai trigger alle Edge Functions (push, archivio R-78)

-- ---------- enum ----------
create type system_role      as enum ('admin','operator');   -- niente planner (D-08)
create type dog_ownership    as enum ('personal','pool');
create type dog_olfactory    as enum ('antidroga','edd','none');
create type dog_status       as enum ('operational','training','resting','injured');
create type shift_kind       as enum ('operational','training');
create type service_status   as enum ('not_open','open','closed');
create type entry_closed_by  as enum ('self','team_leader','admin');
create type oz_resolution    as enum ('confirmed_on_site','arrival_corrected','admin_corrected');
create type leave_status     as enum ('pending','approved','rejected','cancelled');
create type swap_status      as enum ('pending','accepted','declined','blocked','cancelled');
create type report_status    as enum ('draft','sent','approved','rejected');
create type expense_status   as enum ('draft','sent','approved','rejected');
create type expense_category as enum ('fuel','meals','hotel','taxi','parking','dog','other');
create type project_color    as enum ('blue','purple','pink','sand','sage');
create type channel_kind     as enum ('project','announcements','k9','custom');

-- ---------- persone ----------
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null check (length(full_name) between 2 and 80),
  email         text not null unique,          -- copia di auth.users.email, scritta da invite-user (serve ad A-13)
  phone         text,
  system_role   system_role not null default 'operator',
  works_shifts  boolean not null default true,
  is_k9         boolean not null default false, -- derivato: true se ha la certificazione 'k9'. Lo tiene allineato il trigger sync_is_k9, mai scritto dai client
  active        boolean not null default true,
  locale        text not null default 'it' check (locale in ('it','en')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint operator_works check (system_role <> 'operator' or works_shifts)
);

create table certification_types (
  code        text primary key,               -- 'gun_license','driving_license','defensive_driving','k9'
  label_it    text not null,
  label_en    text not null,
  has_expiry  boolean not null default true
);

create table operator_certifications (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles(id) on delete cascade,
  cert_code   text not null references certification_types(code),
  expires_on  date,                           -- null se e solo se has_expiry = false (trigger check_cert_expiry)
  unique (profile_id, cert_code)
);

-- ---------- cani ----------
create table dogs (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  ownership   dog_ownership not null,
  owner_id    uuid references profiles(id),
  olfactory   dog_olfactory not null default 'none',
  patrol      boolean not null default false,
  protection  boolean not null default false,
  status      dog_status not null default 'operational',
  notes       text,
  active      boolean not null default true,
  constraint personal_has_owner check ((ownership = 'personal') = (owner_id is not null))
);
create unique index one_personal_dog_per_owner on dogs(owner_id) where ownership = 'personal' and active;

create table dog_handlers (
  id          uuid primary key default gen_random_uuid(),
  dog_id      uuid not null references dogs(id) on delete cascade,
  profile_id  uuid not null references profiles(id) on delete cascade,
  is_primary  boolean not null default false,
  valid_from  date not null default current_date,
  valid_to    date,                           -- null = senza fine
  unique (dog_id, profile_id, valid_from),
  constraint handler_range check (valid_to is null or valid_to >= valid_from)
);
create unique index one_primary_handler on dog_handlers(dog_id) where is_primary and valid_to is null;

-- ---------- progetti ----------
create table project_types (
  code            text primary key,           -- 'escort','event','surveillance','training'
  label_it        text not null,
  label_en        text not null,
  is_operational  boolean not null default true
);

create table project_type_requirements (
  project_type  text not null references project_types(code) on delete cascade,
  cert_code     text not null references certification_types(code),
  primary key (project_type, cert_code)
);

create table projects (
  id             uuid primary key default gen_random_uuid(),
  code_name      text not null unique,        -- 'VIP-A'. Mai il nome reale
  project_type   text not null references project_types(code),
  color          project_color not null,
  location_name  text not null,               -- 'Hotel Principe'
  lat            double precision not null,
  lng            double precision not null,
  radius_m       integer not null default 150 check (radius_m between 25 and 2000),
  active         boolean not null default true
);

-- ---------- turni ----------
create table shifts (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references projects(id),
  starts_at          timestamptz not null,
  ends_at            timestamptz not null,     -- per i turni aperti: fine presunta
  is_open_ended      boolean not null default false,
  requires_k9        boolean not null default false,
  kind               shift_kind not null default 'operational',
  notes              text,
  -- eccezione al luogo del progetto (tutti e quattro null oppure tutti valorizzati)
  override_location_name text,
  override_lat       double precision,
  override_lng       double precision,
  override_radius_m  integer,
  service_status     service_status not null default 'not_open',
  service_opened_at  timestamptz,
  service_closed_at  timestamptz,
  service_closed_by  uuid references profiles(id), -- chi ha fatto l'azione che ha chiuso il servizio (R-32b)
  report_owner_id    uuid references profiles(id), -- chi scrive il report del servizio (R-32, R-34): il TL che chiude per tutti, anche se qualcuno resta in servizio
  tl_report_notes    text check (length(tl_report_notes) <= 2000), -- note e appunti del TL a fine servizio
  end_reminder_sent_at timestamptz,            -- promemoria fine presunta + 4 h già inviato
  created_by         uuid references profiles(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,              -- soft delete
  constraint ends_after_start check (ends_at > starts_at),
  constraint override_all_or_none check (
    (override_lat is null) = (override_lng is null)
    and (override_lat is null) = (override_radius_m is null)
    and (override_lat is null) = (override_location_name is null)),
  constraint override_radius check (override_radius_m is null or override_radius_m between 25 and 2000)
);
-- updated_at serve anche come versione: save_shift riceve l'updated_at letto e rifiuta se è cambiato (due admin sullo stesso turno, es. pannello e telefono)
create index shifts_time on shifts (starts_at, ends_at) where deleted_at is null;

create table shift_assignments (
  id               uuid primary key default gen_random_uuid(),
  shift_id         uuid not null references shifts(id) on delete cascade,
  profile_id       uuid not null references profiles(id),
  dog_id           uuid references dogs(id),
  is_team_leader   boolean not null default false,
  unique (shift_id, profile_id)
);
create unique index one_tl_per_shift on shift_assignments(shift_id) where is_team_leader;
create index assignments_profile on shift_assignments(profile_id);

-- ---------- timbrature ----------
create table time_entries (
  id                 uuid primary key default gen_random_uuid(),
  client_op_id       uuid not null unique,     -- idempotenza della coda offline
  shift_id           uuid not null references shifts(id),
  profile_id         uuid not null references profiles(id),
  clock_in_at        timestamptz not null,
  clock_out_at       timestamptz,
  clock_in_lat       double precision,
  clock_in_lng       double precision,
  clock_in_accuracy_m double precision,
  clock_in_distance_m integer,
  mock_location      boolean not null default false, -- Android: posizione simulata rilevata (12)
  out_of_zone        boolean not null default false,
  oz_resolution      oz_resolution,
  end_requested_at   timestamptz,              -- richiesta di fine turno in attesa del TL
  end_request_reminded_at timestamptz,         -- ultimo sollecito della richiesta a TL e admin (D-09)
  closed_by          entry_closed_by,
  created_offline    boolean not null default false,
  device_clock_skew_s integer,                 -- orologio telefono - orologio server, al momento dell'invio
  clock_skew_flag    boolean not null default false,
  corrected          boolean not null default false,
  created_at         timestamptz not null default now(),
  unique (shift_id, profile_id),
  constraint out_after_in check (clock_out_at is null or clock_out_at > clock_in_at),
  constraint end_req_after_in check (end_requested_at is null or end_requested_at >= clock_in_at)
);
-- una persona è in servizio su un solo turno alla volta
create unique index one_open_entry_per_person on time_entries(profile_id) where clock_out_at is null;

create table breaks (
  id             uuid primary key default gen_random_uuid(),
  client_op_id   uuid not null unique,
  time_entry_id  uuid not null references time_entries(id) on delete cascade,
  shift_id       uuid not null references shifts(id),     -- copiato dalla timbratura (trigger), per RLS e Realtime
  profile_id     uuid not null references profiles(id),   -- copiato dalla timbratura (trigger)
  started_at     timestamptz not null,
  ended_at       timestamptz,
  constraint break_end_after_start check (ended_at is null or ended_at > started_at)
);
create unique index one_open_break on breaks(time_entry_id) where ended_at is null;
create index breaks_shift on breaks(shift_id);
-- Vincoli controllati nelle RPC (non esprimibili come check): una pausa sta dentro [clock_in_at, clock_out_at]
-- e non si sovrappone a un'altra pausa della stessa timbratura.

-- ---------- ferie e cambi ----------
create table leave_requests (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references profiles(id),
  start_date    date not null,
  end_date      date not null,
  note          text check (length(note) <= 300),
  status        leave_status not null default 'pending',
  decided_by    uuid references profiles(id),
  decided_at    timestamptz,
  cancelled_by  uuid references profiles(id),   -- il richiedente (pending) o l'admin che annulla ferie approvate (R-52)
  cancelled_at  timestamptz,
  cancel_reason text check (length(cancel_reason) <= 300), -- obbligatorio quando annulla un admin (R-52)
  created_at    timestamptz not null default now(),
  constraint leave_range check (end_date >= start_date)
);
create index leave_profile on leave_requests(profile_id, start_date);

create table shift_swaps (
  id             uuid primary key default gen_random_uuid(),
  shift_id       uuid not null references shifts(id),
  from_profile   uuid not null references profiles(id),
  to_profile     uuid not null references profiles(id),
  status         swap_status not null default 'pending',
  block_reasons  text[] not null default '{}',
  created_at     timestamptz not null default now(),
  decided_at     timestamptz,
  constraint swap_different check (from_profile <> to_profile)
);
create unique index one_pending_swap on shift_swaps(shift_id, from_profile) where status = 'pending';
create index swaps_to on shift_swaps(to_profile) where status = 'pending';

-- ---------- spese ----------
create table expense_reports (
  id                uuid primary key default gen_random_uuid(),
  profile_id        uuid not null references profiles(id),
  period_month      date not null check (extract(day from period_month) = 1),
  status            report_status not null default 'draft',
  sent_at           timestamptz,
  decided_by        uuid references profiles(id),
  decided_at        timestamptz,
  rejection_reason  text,
  last_nudged_at    timestamptz,
  archive_status    text not null default 'none' check (archive_status in ('none','ready','purged')), -- R-78
  archive_path      text,                          -- '{yyyy-mm}/{profile_id}.pdf' dentro il bucket archives (senza il nome del bucket)
  archive_downloaded_at timestamptz,
  archive_backed_up_at  timestamptz,               -- PDF copiato su R2 dal backup notturno: senza, niente purge (R-78)
  unique (profile_id, period_month),
  unique (id, profile_id)                        -- per la FK composta da expenses
);

create table expenses (
  id            uuid primary key default gen_random_uuid(),
  report_id     uuid not null,
  profile_id    uuid not null references profiles(id),
  project_id    uuid not null references projects(id),
  shift_id      uuid references shifts(id),     -- collegata in automatico se c'era un turno attivo
  category      expense_category not null,
  amount_cents  integer not null check (amount_cents > 0 and amount_cents <= 500000),
  spent_on      date not null,
  vip_advance   boolean not null default false,
  receipt_path  text not null,                  -- obbligatorio (resta anche dopo l'archivio, come riferimento)
  receipt_deleted_at timestamptz,               -- foto originale cancellata dopo l'archivio (R-78)
  note          text check (length(note) <= 200),
  status        expense_status not null default 'draft',
  created_at    timestamptz not null default now(),
  -- la riga appartiene alla nota della stessa persona
  foreign key (report_id, profile_id) references expense_reports(id, profile_id) on delete cascade,
  constraint receipt_path_owner check (receipt_path like profile_id::text || '/%')
);
create index expenses_report on expenses(report_id);
create index expenses_shift on expenses(shift_id) where shift_id is not null;

-- ---------- mese ----------
create table month_closures (
  month          date primary key check (extract(day from month) = 1),
  closed_at      timestamptz not null default now(),
  closed_by      uuid not null references profiles(id),
  reopened_at    timestamptz,
  reopened_by    uuid references profiles(id),
  reopen_reason  text
);
-- un mese è chiuso se esiste la riga e reopened_at is null.
-- Richiudere un mese riaperto aggiorna la stessa riga (closed_at, closed_by nuovi, reopened_* = null):
-- la storia completa di chiusure e riaperture sta in audit_log.

-- ---------- chat ----------
create table chat_channels (
  id          uuid primary key default gen_random_uuid(),
  kind        channel_kind not null,
  project_id  uuid references projects(id),
  name        text not null,
  read_only   boolean not null default false,   -- true per Annunci: scrivono solo gli admin
  unique (project_id)
);
-- Chi è membro di un canale lo decide is_channel_member() (03), non questa tabella.
-- Qui c'è solo lo stato di lettura, scritto da mark_channel_read.
create table chat_members (
  channel_id  uuid not null references chat_channels(id) on delete cascade,
  profile_id  uuid not null references profiles(id) on delete cascade,
  last_read_at timestamptz,
  last_seen_at timestamptz,                     -- canale aperto sul telefono: niente push se < 60 s fa
  primary key (channel_id, profile_id)
);
create table chat_messages (
  id          uuid primary key default gen_random_uuid(),
  channel_id  uuid not null references chat_channels(id) on delete cascade,
  author_id   uuid not null references profiles(id),
  body        text not null check (length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index messages_channel_time on chat_messages(channel_id, created_at desc);

-- ---------- notifiche, SOS, registro ----------
create table notifications (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles(id) on delete cascade,
  kind        text not null,                    -- codici in 11-notifiche-e-job.md
  payload     jsonb not null default '{}',      -- ids per il deep link
  read_at     timestamptz,
  pushed_at   timestamptz,
  created_at  timestamptz not null default now()
);
create index notif_inbox on notifications(profile_id, created_at desc);
create index notif_unread on notifications(profile_id) where read_at is null;

create table push_tokens (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles(id) on delete cascade,
  token       text not null unique,             -- Expo push token, oppure endpoint della subscription Web Push
  platform    text not null check (platform in ('ios','android','web')),
  web_keys    jsonb,                            -- solo 'web': { p256dh, auth } della subscription
  updated_at  timestamptz not null default now()
);

create table sos_events (
  id           uuid primary key default gen_random_uuid(),
  client_op_id uuid not null unique,            -- idempotenza: un SOS in coda non parte due volte
  profile_id   uuid not null references profiles(id),
  shift_id     uuid references shifts(id),
  lat          double precision,
  lng          double precision,
  accuracy_m   double precision,
  device_at    timestamptz not null,            -- quando è stato premuto
  delayed      boolean not null default false,  -- arrivato dalla coda oltre sos_stale_minutes dopo device_at
  created_at   timestamptz not null default now(),
  resolved_by  uuid references profiles(id),
  resolved_at  timestamptz
);

create table audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor_id    uuid references profiles(id),
  action      text not null,                    -- codici in 05-regole-di-business.md, sezione Registro
  entity      text not null,                    -- nome tabella
  entity_id   text,                             -- id della riga come testo: uuid, oppure chiavi testuali (settings.key, certification_types.code, project_types.code, month_closures.month)
  before      jsonb,
  after       jsonb,
  reason      text
);
create index audit_time on audit_log(at desc);
create index audit_entity on audit_log(entity, entity_id);
create index audit_shift on audit_log((after->>'shift_id')) where after ? 'shift_id';
-- before/after: solo i campi che servono a capire il cambio. Mai coordinate, mai importi di altre persone.

-- idempotenza di tutte le RPC chiamate dalla coda offline (R-26)
create table client_ops (
  client_op_id uuid primary key,
  profile_id   uuid not null references profiles(id),
  rpc          text not null,
  result       jsonb not null,                  -- risposta restituita la prima volta
  created_at   timestamptz not null default now()
);

-- spazio usato, misurato ogni giorno (R-79)
create table storage_usage (
  day          date primary key,
  receipts_mb  numeric not null,
  archives_mb  numeric not null,
  db_mb        numeric not null
);

-- esecuzioni dei job, per non mandare due volte lo stesso promemoria (11).
-- Anche il backup notturno di GitHub Actions, se riesce, scrive qui (job = 'backup', run_key = data) con la service role:
-- job_backup_check() avvisa gli admin se manca (11)
create table job_runs (
  job      text not null,
  run_key  text not null,                       -- es. '2026-11-26' per i giornalieri
  ran_at   timestamptz not null default now(),
  primary key (job, run_key)
);

create table settings (
  key    text primary key,
  value  jsonb not null
);

-- ---------- updated_at ----------
create function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger t_profiles_touch before update on profiles for each row execute function touch_updated_at();
create trigger t_shifts_touch   before update on shifts   for each row execute function touch_updated_at();

-- ---------- valori iniziali (docs/04) ----------
insert into certification_types (code,label_it,label_en,has_expiry) values
 ('gun_license','Porto d''armi','Gun licence',true),
 ('driving_license','Patente','Driving licence',true),
 ('defensive_driving','Guida difensiva','Defensive driving',true),
 ('k9','Certificazione K9','K9 certification',false);

insert into project_types (code,label_it,label_en,is_operational) values
 ('escort','Scorta','Escort',true),
 ('event','Evento','Event',true),
 ('surveillance','Sorveglianza','Surveillance',true),
 ('training','Training','Training',false);

insert into project_type_requirements values
 ('escort','gun_license'),('event','gun_license'),('surveillance','gun_license');

insert into settings (key,value) values
 ('timezone','"Europe/Rome"'),
 ('retention_months','18'),
 ('rest_min_minutes','660'),                 -- 11 ore di riposo tra turni
 ('cert_expiry_warning_days','30'),
 ('end_reminder_after_minutes','240'),       -- promemoria 4 h dopo la fine presunta
 ('end_reminder_snooze_minutes','30'),
 ('punch_window_before_minutes','120'),      -- si può timbrare da 2 h prima dell'inizio
 ('punch_window_after_minutes','360'),       -- fino a 6 h dopo la fine presunta
 ('gps_accuracy_cap_m','50'),
 ('clock_skew_threshold_seconds','300'),
 ('expense_reminder_days','[1,2,3]'),        -- giorni del mese successivo per il sollecito automatico
 ('online_device_at_tolerance_seconds','120'), -- online: device_at può differire dall'ora del server al massimo di 2 min (R-26)
 ('max_offline_age_hours','24'),             -- un'azione in coda più vecchia di 24 h viene accettata ma segnalata (R-26)
 ('sos_stale_minutes','10'),                 -- SOS arrivato dalla coda oltre 10 min dopo la pressione: segnato "in ritardo"
 ('project_chat_access_days','30'),         -- chat di progetto visibile fino a 30 giorni dopo l'ultimo turno (D-19)
 ('end_request_reminder_minutes','30'),     -- ripete la richiesta di fine turno non confermata a TL e admin (D-09)
 ('min_android_version','"1.0.0"'),         -- sotto questa versione l'APK chiede di aggiornare (02, Rilascio)
 ('storage_limit_mb','1024'),               -- Supabase Free: 1 GB di storage (R-79)
 ('db_limit_mb','500'),                     -- Supabase Free: 500 MB di database (R-79)
 ('storage_warning_months','2'),            -- banner quando restano meno di 2 mesi (R-79)
 ('notification_keep_days','90'),           -- notifiche più vecchie cancellate da job_cleanup_ops (11)
 ('pwa_inactivity_days','30'),              -- PWA non aperta da 30 giorni: l'app esce da sola (15)
 ('backup_alert_after_hours','36');         -- nessun backup riuscito da 36 h: avviso agli admin (11, 15)

insert into chat_channels (kind,name,read_only) values
 ('announcements','Annunci',true),
 ('k9','Canale K9',false);

-- ---------- canale del progetto (docs/04, Canali chat) ----------
create function ensure_project_channel() returns trigger language plpgsql security definer as $$
begin
  insert into chat_channels(kind,project_id,name) values ('project',new.id,new.code_name || ' · Team')
  on conflict (project_id) do nothing;
  return new;
end $$;
create trigger t_project_channel after insert on projects for each row execute function ensure_project_channel();

-- =====================================================================
-- Fine della parte copiata da docs/04. Sotto: app_now() e trigger di integrità (docs/04, T-02).
-- guard_profile_update e audit_master_data arrivano con T-10, archive_on_approve con T-31b
-- (servono funzioni di 0002_rls.sql e Vault): vedi sviluppo/DECISIONI.md.
-- =====================================================================

-- ---------- app_now (07 regola 7; 13; 17 punto 7) ----------
-- Legge app.now solo se il DATABASE ha app.test_mode = 'on' (alter database ... set): una set_config di sessione non basta.
create function app_now() returns timestamptz
language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  mode text;
begin
  select split_part(c, '=', 2) into mode
  from pg_db_role_setting s, unnest(s.setconfig) c
  where s.setdatabase = (select oid from pg_database where datname = current_database())
    and s.setrole = 0
    and c like 'app.test_mode=%';
  if mode = 'on' then
    return coalesce(nullif(current_setting('app.now', true), '')::timestamptz, now());
  end if;
  return now();
end $$;

-- giorno di oggi a Roma secondo app_now()
create function app_today() returns date
language sql stable security definer set search_path = public, pg_catalog as $$
  select (app_now() at time zone 'Europe/Rome')::date
$$;

-- ---------- check_cert_expiry ----------
create function check_cert_expiry() returns trigger
language plpgsql set search_path = public as $$
declare
  needs boolean;
begin
  select has_expiry into needs from certification_types where code = new.cert_code;
  if needs and new.expires_on is null then
    raise exception 'la certificazione % richiede una scadenza', new.cert_code using errcode = 'check_violation';
  end if;
  if not needs and new.expires_on is not null then
    raise exception 'la certificazione % non ha scadenza', new.cert_code using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger t_cert_expiry before insert or update on operator_certifications
  for each row execute function check_cert_expiry();

-- ---------- sync_is_k9 (+ R-81) ----------
create function sync_is_k9() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  pid uuid;
  k9 boolean;
begin
  for pid in
    select x from unnest(array[case when tg_op <> 'INSERT' then old.profile_id end,
                               case when tg_op <> 'DELETE' then new.profile_id end]) x where x is not null
  loop
    k9 := exists(select 1 from operator_certifications where profile_id = pid and cert_code = 'k9');
    update profiles set is_k9 = k9 where id = pid and is_k9 is distinct from k9;
    if not k9 then
      -- R-81: chi perde il K9 perde il cane personale, che passa al pool
      update dogs set ownership = 'pool', owner_id = null where owner_id = pid and ownership = 'personal';
    end if;
  end loop;
  return null;
end $$;
create trigger t_sync_is_k9 after insert or update or delete on operator_certifications
  for each row execute function sync_is_k9();

-- ---------- fill_break_refs ----------
create function fill_break_refs() returns trigger
language plpgsql set search_path = public as $$
begin
  select shift_id, profile_id into new.shift_id, new.profile_id from time_entries where id = new.time_entry_id;
  return new;
end $$;
create trigger t_fill_break_refs before insert on breaks
  for each row execute function fill_break_refs();

-- ---------- personal_dog_handler (R-81, D-07) ----------
-- un cane personale ha come unico conduttore il proprietario
create function personal_dog_handler_check() returns trigger
language plpgsql set search_path = public as $$
declare
  d dogs;
begin
  select * into d from dogs where id = new.dog_id;
  if d.ownership = 'personal' and new.profile_id is distinct from d.owner_id and new.valid_to is null then
    raise exception 'il cane % è personale: solo il proprietario può esserne il conduttore', d.name
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger t_personal_dog_handler before insert or update on dog_handlers
  for each row execute function personal_dog_handler_check();

-- quando un cane diventa personale (o cambia proprietario) si chiudono i binomi con gli altri
create function personal_dog_close_others() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ownership = 'personal'
     and (tg_op = 'INSERT' or old.ownership is distinct from new.ownership or old.owner_id is distinct from new.owner_id) then
    update dog_handlers
      set valid_to = greatest(valid_from, app_today() - 1)
      where dog_id = new.id and profile_id <> new.owner_id and valid_to is null;
  end if;
  return null;
end $$;
create trigger t_personal_dog_close after insert or update on dogs
  for each row execute function personal_dog_close_others();

-- ---------- funzioni interne: nessun execute per i client (07; TC-216) ----------
revoke execute on function app_now(), app_today(), touch_updated_at(), ensure_project_channel(), check_cert_expiry(),
  sync_is_k9(), fill_break_refs(), personal_dog_handler_check(), personal_dog_close_others()
  from public, anon, authenticated;
