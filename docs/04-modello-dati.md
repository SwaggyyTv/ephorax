# 04 · Modello dati

Questo è lo schema completo. Va copiato **così com'è** in `supabase/migrations/0001_schema.sql`. Le policy RLS vanno in `0002_rls.sql` (regole in `03-ruoli-e-permessi.md`), le funzioni RPC in `0003_rpc.sql` (contratti in `07-api.md`).

## Diagramma

```
profiles ─┬─< operator_certifications >── certification_types
          ├─< dog_handlers >── dogs (owner_id → profiles)
          ├─< shift_assignments >── shifts >── projects >── project_types ─< project_type_requirements
          ├─< time_entries ─< breaks          (time_entries.shift_id → shifts)
          ├─< leave_requests
          ├─< shift_swaps (from/to)
          ├─< expense_reports ─< expenses     (expenses.project_id, shift_id)
          ├─< chat_members >── chat_channels ─< chat_messages
          ├─< notifications, push_tokens, sos_events
          ├─< client_ops (idempotenza della coda offline)
          └─< audit_log (actor_id)
month_closures, settings, job_runs
```

## SQL

```sql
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
  full_name     text not null check (length(full_name) between 2 and 80), -- NOME MOSTRATO (D-64.2): alias, se c'è, oppure "Cognome N."; lo scrive il trigger profiles_names
  first_name    text not null,                  -- D-64.2 N1: nome e cognome separati (gli esistenti divisi all'ultimo spazio)
  last_name     text not null,
  alias         text check (alias is null or length(btrim(alias)) between 2 and 40), -- nome in codice, unico (N3, ALIAS_TAKEN)
  legal_name    text generated always as (btrim(first_name || ' ' || last_name)) stored, -- nome completo: solo A-05/A-06, M-28 ed export (N2)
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
  sent_pdf_path     text,                         -- D-68: PDF dell'invio in archives, '{yyyy-mm}/{profile_id}-inviata.pdf'; cancellato col PDF finale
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
  position_at  timestamptz,                    -- D-69 S-8: ultimo aggiornamento dal vivo di lat/lng/accuracy_m (null: posizione dell'invio)
  live_at      timestamptz,                    -- D-69 S-9: diretta audio/video attiva da (null: nessuna diretta; D-75)
  device_at    timestamptz not null,            -- quando è stato premuto
  delayed      boolean not null default false,  -- arrivato dalla coda oltre sos_stale_minutes dopo device_at
  created_at   timestamptz not null default now(),
  resolved_by  uuid references profiles(id),  -- chi l'ha chiuso (D-69 S-6)
  resolved_at  timestamptz,
  closed_reason text,                         -- motivo se chiuso da admin o TL al posto di chi l'ha mandato
  report       text check (report is null or length(report) between 5 and 2000),
  report_by    uuid references profiles(id),  -- chi ha accettato per primo, o un admin
  report_at    timestamptz
);

-- D-69 S-1: chi ha ricevuto ogni SOS e a che livello (full = allarme, low = notifica normale); Accetta/Rifiuta (S-2)
create table sos_alerts (
  sos_id       uuid not null references sos_events(id) on delete cascade,
  profile_id   uuid not null references profiles(id),
  level        text not null check (level in ('full','low')),
  response     text check (response in ('accepted','declined')),
  responded_at timestamptz,
  primary key (sos_id, profile_id)
);

-- D-69 S-9 (D-75): sessioni del Cloudflare Realtime SFU della diretta, di chi manda (publisher) e di chi guarda (viewer).
-- RLS senza policy: la leggono e scrivono solo le RPC sos_live_* (07). Niente audio né video: solo id e tracce.
create table sos_live_sessions (
  session_id text primary key,
  sos_id     uuid not null references sos_events(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  role       text not null check (role in ('publisher','viewer')),
  tracks     jsonb not null default '[]',      -- [{ "mid": "0", "trackName": "audio" }, ...]
  started_at timestamptz not null,
  ended_at   timestamptz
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
```

## Trigger di integrità (vanno in `0001_schema.sql`)

| Trigger | Tabella | Cosa fa |
|---|---|---|
| `sync_is_k9` | `operator_certifications` (insert/delete di `k9`) | Imposta `profiles.is_k9`. Se diventa false e la persona ha un cane personale, applica R-81 (il cane passa al pool). Mockup: K9 e certificazione K9 sono la stessa cosa |
| `check_cert_expiry` | `operator_certifications` | `expires_on` obbligatoria se `certification_types.has_expiry`, null altrimenti |
| `guard_profile_update` | `profiles` | Vedi `03`: solo un admin cambia `system_role`, `works_shifts`, `active`, `is_k9`, `email`. In più, per tutti: nessuno toglie a sé stesso `active` o il ruolo admin, e nessun cambio può lasciare zero admin attivi (`LAST_ADMIN`, vedi `15`) |
| `archive_on_approve` | `expense_reports` (after update, `when (old.status is distinct from new.status and new.status in ('sent', 'approved'))`, D-68) | Chiama con `net.http_post` la Edge Function `archive-expense-report` con l'id della nota e l'header segreto (letto da Supabase Vault). Non si usa un "Database webhook" della dashboard: scatterebbe a ogni update della tabella, anche per un sollecito. Se la chiamata fallisce, la nota resta `archive_status = 'none'` e A-10 mostra **Genera** (R-78) |
| `fill_break_refs` | `breaks` (before insert) | Copia `shift_id` e `profile_id` dalla timbratura |
| `personal_dog_handler` | `dog_handlers`, `dogs` | Un cane `personal` ha come unico conduttore il proprietario (D-07): rifiuta altri conduttori e, quando un cane diventa personale, chiude (`valid_to`) i binomi con altri |
| `audit_master_data` | `profiles`, `operator_certifications`, `dogs`, `dog_handlers`, `projects`, `project_types`, `project_type_requirements`, `certification_types`, `settings` | Scrive in `audit_log` (`master.updated`, con before/after dei campi cambiati) ogni modifica diretta fatta dal pannello. Principio 4: ogni modifica ha un autore |

I profili non si cancellano mai: `auth.users` → `profiles` è `on delete cascade`, ma timbrature, spese e registro puntano al profilo senza cascade, quindi la cancellazione fallirebbe. Si disattiva (`active = false`).

## Valori iniziali (vanno in `0001_schema.sql`, dopo le tabelle)

```sql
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
 ('backup_alert_after_hours','36'),         -- nessun backup riuscito da 36 h: avviso agli admin (11, 15)
 ('cert_summary_weekday','1');              -- giorno del riepilogo settimanale delle scadenze agli admin, 1 = lunedì (D-59)

insert into chat_channels (kind,name,read_only) values
 ('announcements','Annunci',true),
 ('k9','Canale K9',false);
```

## Canali chat

Il canale del progetto si crea con il progetto. **L'appartenenza ai canali non si salva**: la calcola `is_channel_member()` (vedi `03`). Così un cambio turno, un'assegnazione tolta, un operatore che diventa K9 o un nuovo admin sono gestiti senza trigger, e chi non lavora più a un progetto smette di leggerne la chat dopo `project_chat_access_days`.

(Versione precedente: un trigger `after insert` su `shift_assignments`. Non copriva il cambio turno, che fa un `update` dell'assegnazione, e non toglieva mai nessuno.)

```sql
create function ensure_project_channel() returns trigger language plpgsql security definer as $$
begin
  insert into chat_channels(kind,project_id,name) values ('project',new.id,new.code_name || ' · Team')
  on conflict (project_id) do nothing;
  return new;
end $$;
create trigger t_project_channel after insert on projects for each row execute function ensure_project_channel();
```

Tutti gli utenti attivi leggono Annunci. I profili con `is_k9 = true` e gli admin leggono e scrivono nel Canale K9.

## Dati di esempio (`supabase/seed.sql`)

Ricrea i dati del mockup, settimana 23–29 novembre 2026, ora "adesso" = **giovedì 26, 07:40** (il mockup usava 07:26, ma le entrate di Marco 07:28 e Luca 07:31 sarebbero state nel futuro; il mockup è stato allineato).

| Persona | Ruolo | K9 | Cane | Certificazioni (scadenza) |
|---|---|---|---|---|
| Massimiliano | admin, lavora | no | — | porto d'armi (+500 g), patente (+800 g) |
| Sara Marini | admin, lavora | no | — | porto d'armi (+300 g), guida difensiva (+120 g) |
| Giulia Bianchi | operator | no | — | porto d'armi (+22 g), patente (+700 g) |
| Luca Testa | operator | no | — | porto d'armi (+4 g), patente (+500 g) |
| Marco Polo | operator | sì | Max (personale) | porto d'armi, patente, K9 |
| Davide Ricci | operator | sì | pool | porto d'armi, patente, K9 |

Cani: Max (personale di Marco, antidroga, patrol, protezione), Zeus (pool, EDD, patrol), Ila (pool, antidroga), Bruno (pool, antidroga, patrol, protezione), Tess (pool, EDD).

Progetti: VIP-A (escort, blu, Hotel Principe, 150 m), VIP-B (escort, viola, Residenza Via Verdi, 100 m), Evento Milano (event, rosa, Fiera Rho, 300 m), Sorveglianza sede (surveillance, sabbia, Sede cliente, 200 m), Training K9 (training, salvia, Campo addestramento, 400 m).

Turni: copia la funzione `seed()` del mockup (`Ephorax Mockup.html`, cerca `function seed()`). Note dei turni, timbrature, ferie, spese e messaggi di chat sono tutti lì.

Correzioni rispetto al mockup, da applicare nel seed perché i dati rispettino le regole:
- **le note inviate di Sara e Giulia sono di ottobre**, non di novembre. Il mockup le mostra inviate giovedì 26/11 alle 06:10 e 06:40, ma una nota si invia solo dall'ultimo giorno del mese (R-74, D-15). Nel seed: note di ottobre 2026 inviate sabato 31/10 (Sara alle 18:10, Giulia alle 18:40), ancora `sent` in attesa di decisione, con le righe datate ottobre: Carburante di Sara 62,40 € del 30/10 su Evento Milano; Pasti di Giulia 38 € del 30/10 su VIP-A, anticipata per il VIP, **non** collegata a un turno (s3 è di novembre); Taxi di Giulia 24 € del 29/10 su VIP-A. Restano 6 spese in tutto;
- le note di novembre esistono solo per chi ha spese di novembre (Luca, Marco, Davide: una nota nasce con la prima spesa, R-70) e sono tutte in `draft`: nessuna si può inviare prima del 30/11;
- la spesa Carburante di Sara su Evento Milano resta così (il seed scrive direttamente, R-72 vale solo per `add_expense`).

Password di test: generane una per persona, salvala in `supabase/seed.local.md` (in `.gitignore`), mai nel repository.
